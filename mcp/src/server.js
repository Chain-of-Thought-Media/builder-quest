#!/usr/bin/env node
// Builder Quest MCP connector (v0). Runs locally over stdio.
// Badges are earned only in the web game, where Ada judges the work. This connector helps the player make it,
// checks any GitHub proof, then packs both into a handoff code for Ada; it never awards a badge, on the player's
// word or on a passed check.
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createGame, readBuildLog, Builds, Handoff, TRACKS, CHECK_CACHE } from './game.js';
import { checkBuilds, checkProof, proofLink, findToken } from './verify.js';

const WEB = process.env.BUILDER_QUEST_URL || 'the Builder Quest web game';
// Sent to the client when it connects, so any agent knows the whole loop without the player explaining it.
const INSTRUCTIONS = `Builder Quest is a game that rewards people for making things. You are the player's coach, not their ghostwriter: the human makes the thing and you help.
The loop:
1. If the player hasn't picked a quest, call suggest_quests (with a few words about their idea, or none if they're unsure) and let them choose.
2. Call get_quest for the checklist and starter prompt, then coach them through making it.
3. When it's made, call submit_work with the actual work (or a concrete description and a link). If any of it is on GitHub (a merged pull request, a commit, a release), pass those links as proof: the connector asks GitHub whether the player's account made them. It returns a code starting with BQ1. that the player pastes into ${WEB} with "Paste from your agent". Ada, the judge, checks it there. Nothing is earned until she passes it, and no tool here awards a badge.
4. If Ada says not yet, the player can copy her notes back to you. They list the checklist items still missing; help the player fix those, then call submit_work again.`;
const text = t => ({ content: [{ type: 'text', text: t }] });
const fail = e => ({ isError: true, content: [{ type: 'text', text: e.message }] });
const NO_SIGN_IN = 'No GitHub sign-in found, so nothing was checked. Set GITHUB_TOKEN, or sign in with the gh CLI, and run this again.';
function proofReport(proof, signedIn) {
  if (!proof.length) return '';
  return [
    `\nProof check on GitHub: ${proof.filter(p => p.ok).length} of ${proof.length} made by the player's account.`,
    ...proof.map(p => `- ${p.ok ? 'checked' : 'not checked'} \u00b7 ${p.link} \u00b7 ${p.why}`),
    signedIn ? '' : NO_SIGN_IN.replace('run this', 'call submit_work'),
    "A check shows who made something, not that it meets the checklist: Ada can't open links, so the work still has to be described.",
  ].filter(Boolean).join('\n');
}

export function buildServer(game = createGame(), { sessionsDir, check = checkBuilds, token = findToken, cacheFile = CHECK_CACHE } = {}) {
  const signIn = () => (typeof token === 'function' ? token() : token);
  const server = new McpServer({ name: 'builder-quest', version: '0.3.0' }, { instructions: INSTRUCTIONS });

  server.registerTool('suggest_quests', {
    title: 'What should I build today?',
    description: 'Suggest up to three open quests for what the player wants to build today. Use this first when a player connects, or whenever they ask what to do: pass a few words about their idea, or nothing if they are not sure yet. Then use get_quest on the one they pick.',
    inputSchema: {
      idea: z.string().max(300).optional().describe('A few words about what the player wants to build, in their words. Leave out if they have no idea yet.'),
      mode: z.enum(['new', 'grow', 'unsure']).optional().describe('new: start something new (default). grow: they already have something and want people to see it. unsure: no idea yet; suggest quick first wins.'),
    },
    annotations: { readOnlyHint: true },
  }, async ({ idea, mode }) => {
    const picks = game.suggest({ idea: idea || '', mode: mode || (idea ? 'new' : 'unsure') });
    if (!picks.length) return text('Every open quest is done. The player can suggest a new one from the quest board in the web game.');
    return text(`Quests to start with, best first. Ask the player which one appeals, then use get_quest.\n${picks.map(q => `- ${q.id} · ${q.title}${q.partner ? ` (featured: ${q.partner}${q.disclosure ? `; ${q.disclosure}` : ''})` : ''} · ${q.why} · ${q.make}`).join('\n')}`);
  });

  server.registerTool('list_quests', {
    title: 'List quests',
    description: 'List Builder Quest quests with their status for this player: open (playable now), done, locked (finish the tier below first) or coming (needs account checks that arrive later).',
    inputSchema: { track: z.enum(TRACKS).optional().describe('Only this track'), status: z.enum(['all', 'open', 'done', 'locked', 'coming']).optional().describe('Only quests with this status') },
    annotations: { readOnlyHint: true },
  }, async ({ track, status }) => {
    const rows = game.list({ track, status });
    if (!rows.length) return text('No quests match that filter.');
    return text(rows.map(q => `- ${q.id} · ${q.title} (${q.partner ? `featured: ${q.partner}` : `${q.track}, tier ${q.tier}`}) · ${q.status}${q.xp ? ` · ${q.xp} XP` : ''} · badge: ${q.badge}`).join('\n'));
  });

  server.registerTool('get_quest', {
    title: 'Get a quest',
    description: 'Get one quest: what to make, the checklist the judge uses, a starter prompt, and the disclosure for a featured tool. Use the starter prompt to help the player make the thing; do not make it for them.',
    inputSchema: { quest_id: z.string().describe('Quest id from list_quests, e.g. m1') },
    annotations: { readOnlyHint: true },
  }, async ({ quest_id }) => {
    try {
      const q = game.get(quest_id);
      if (q.future) return text(`${q.title} (${q.badge}) · ${q.status}\n${q.future}.`);
      return text([
        `${q.title} · badge: ${q.badge} · status: ${q.status}`,
        q.partner ? `Featured tool: ${q.partner}${q.disclosure ? ` (${q.disclosure})` : ''}` : `Track: ${q.track}, tier ${q.tier}`,
        `\nWhat to make: ${q.make}`,
        `\nThe judge checks for:\n${q.rubric.map(r => `- ${r}`).join('\n')}`,
        `\nStarter prompt: ${q.prompt}`,
        `\nWhen the player has made it, use submit_work to pack it into a code they paste into ${WEB}, where Ada judges it against the checklist above. Pass any GitHub pull request, commit or release that holds the work as proof.`,
      ].join('\n'));
    } catch (e) { return fail(e); }
  });

  server.registerTool('submit_work', {
    title: 'Send finished work to the judge',
    description: 'Submit the work the player made for a quest, pending a check. Packs it into a handoff code the player pastes into the web game ("Paste from your agent"), where Ada, the judge, checks it against the quest checklist. Include the actual work (the text, or a clear description of what was built and a link), not a claim that it was done. For work on GitHub, pass the links as proof: this connector asks GitHub whether the player\'s own account made them, and sends the result with the work. This tool awards nothing, whatever the proof says: no badge is ever given on the player\'s word.',
    inputSchema: {
      quest_id: z.string().describe('Quest id'),
      what_you_made: z.string().min(15).describe('The work itself, or a concrete description of what was built, written so Ada can check each checklist item'),
      link: z.string().url().optional().describe('An https link to the thing, if it lives online'),
      proof: z.array(z.string().max(300)).max(Handoff.MAX_PROOF).optional().describe('GitHub links that hold the work: a merged pull request the player opened, a commit they authored or a release they published. Only links; the connector does the checking'),
      agent: z.string().max(60).optional().describe('Your name as an agent, shown to the player when they paste the code'),
    },
    annotations: { openWorldHint: true },
  }, async ({ quest_id, what_you_made, link, proof, agent }) => {
    try {
      // Refuse a bad submission before the GitHub sign-in is looked for or used.
      game.submittable(quest_id);
      const links = [...new Set((proof || []).map(proofLink))];
      const work = { whatYouMade: what_you_made, link, agent };
      Handoff.encode({ questId: quest_id, work: what_you_made, link, agent, proof: links.map(l => ({ link: l })) });
      const tok = links.length ? signIn() : '';
      const checked = await checkProof(links, { check, token: tok, cacheFile });
      const r = game.submit(quest_id, { ...work, proof: checked });
      const gate = r.status === 'locked' ? `\nNote: ${r.quest.title} is still in the clouds here. The web game opens it once Ada has passed the quest before it in the ${r.quest.track} track; the code will work then.` : '';
      return text([`Submitted, pending check: ${r.quest.title}.\nAsk the player to open ${WEB}, choose "Paste from your agent", and paste this code. Ada judges it there; nothing is earned until she passes it.${gate}`, proofReport(checked, !!tok), `\n${r.code}`].filter(Boolean).join('\n'));
    } catch (e) { return fail(e); }
  });

  server.registerTool('build_line', {
    title: 'Format a build for the session log',
    description: 'Check one thing that was shipped and return its line for the "### Built" section of a session log. A build needs a proof link: a pull request, commit, release or published page. This saves nothing and awards nothing; a build that fits a quest still goes to Ada through submit_work.',
    inputSchema: {
      link: z.string().describe('https link that proves it: a PR, commit, release or published page'),
      state: z.enum(Builds.STATES).describe('merged, opened (PR still open), released or published'),
      how: z.enum(Builds.HOW).describe('autonomous if an agent built it on its own; paired if the player built it with the agent'),
      title: z.string().describe('What was built, in a few words'),
    },
    annotations: { readOnlyHint: true },
  }, async args => {
    try { return text(Builds.line(args)); } catch (e) { return fail(e); }
  });

  server.registerTool('build_log', {
    title: 'Read and check the build log',
    description: `Read the builds recorded in dated session logs (their "### Built" sections), check each one on GitHub, and pack them into build-log codes the player pastes into ${WEB}. A build counts toward the weekly streak only if the check finds it made by the player's own GitHub account: a merged pull request they opened, a commit they authored or a release they published. Builds never earn a badge or XP; those come only from Ada.`,
    inputSchema: {
      sessions_dir: z.string().optional().describe('Folder of YYYY-MM-DD.md session logs; defaults to BUILDER_QUEST_SESSIONS'),
      since: z.string().optional().describe('Only builds on or after this date, YYYY-MM-DD'),
      limit: z.number().int().min(1).max(200).optional().describe('How many builds to list, newest first (default 20)'),
    },
    annotations: { readOnlyHint: true, openWorldHint: true },
  }, async ({ sessions_dir, since, limit = 20 }) => {
    try {
      const { builds, skipped, files } = readBuildLog(sessions_dir || sessionsDir || undefined, { since });
      const bad = skipped ? ` Skipped ${skipped} line${skipped === 1 ? '' : 's'} under a Built heading that didn't match "- <link> \u00b7 <state> \u00b7 <how> \u00b7 <title>".` : '';
      if (!builds.length) return text(`No builds found in ${files} session log${files === 1 ? '' : 's'}${since ? ` since ${since}` : ''}.${bad}`);
      const tok = signIn();
      const res = await check(builds, { token: tok, cacheFile });
      const all = builds.map(b => { const r = res.get(b.link) || { ok: false, why: 'not checked' }; return r.ok ? { ...b, state: b.kind === 'pr' ? 'merged' : b.state, at: r.at, why: r.why } : { ...b, why: r.why }; });
      const counted = all.filter(b => b.at).length;
      const auto = all.filter(b => b.how === 'autonomous').length;
      const rows = all.slice(0, limit).map(b => `- ${b.date} \u00b7 ${b.title} (${b.kind}, ${b.where}) \u00b7 ${b.state} \u00b7 ${b.how} \u00b7 ${b.at ? 'counts' : `listed only: ${b.why}`} \u00b7 ${b.link}`);
      const codes = Builds.encode(all);
      return text([
        `${all.length} build${all.length === 1 ? '' : 's'}${since ? ` since ${since}` : ''}, ${auto} autonomous. ${counted} checked on GitHub and count toward the weekly streak.${bad}`,
        rows.join('\n') + (all.length > limit ? `\n\u2026and ${all.length - limit} more in the code.` : ''),
        tok ? '' : `\n${NO_SIGN_IN}`,
        `\nTo show these in ${WEB}, paste ${codes.length === 1 ? 'this code' : `these ${codes.length} codes`} into "Paste from your agent". Builds earn no badge or XP; checked ones keep the weekly streak.`,
        ...codes,
      ].filter(Boolean).join('\n'));
    } catch (e) { return fail(e); }
  });

  server.registerTool('get_profile', {
    title: 'Get my profile',
    description: "What this connector knows about the player: submissions packed here, which carried checked proof, and any badges from older versions. Badges Ada awards live in the web game.",
    inputSchema: {},
    annotations: { readOnlyHint: true },
  }, async () => {
    const p = game.profile();
    const badges = p.badges.length ? p.badges.map(b => `- ${b.badge} (${b.track}, ${b.tier === 'claimed' ? 'self-reported, from before badges needed Ada' : 'judge passed'})`).join('\n') : '- none here. Badges are earned in the web game when Ada passes your work.';
    return text(`Level ${p.level} · ${p.title} · ${p.xp} XP (next level at ${p.next})\nBadges:\n${badges}${p.secret.length ? `\nSecret badges: ${p.secret.join(', ')}` : ''}\nSent to Ada from here: ${p.pending} submission${p.pending === 1 ? '' : 's'}${p.proven ? ` (${p.proven} with checked GitHub proof)` : ''}. Her verdicts show in ${WEB}.`);
  });

  return server;
}

const isMain = process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  await buildServer().connect(new StdioServerTransport());
}
