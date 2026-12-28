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
// Where the player opens the game. With no BUILDER_QUEST_URL the connector can't know it, so the agent asks.
const OPEN = process.env.BUILDER_QUEST_URL ? `open ${WEB}` : 'open the Builder Quest web game (wherever they play it; ask them if you don\'t know)';
// The web game's paste box: "Paste a code" on the map, and "Paste from your agent" under "Bring your own agent".
const PASTE = '"Paste a code" on the map (or "Paste from your agent" under "Bring your own agent")';
// The connector writes down what it packs but never hears Ada's verdicts, so its view of progress can lag the game's.
const LOCAL = 'Status is the connector\'s own record, which never hears Ada\'s verdicts: a quest the player has already passed in the web game can still show open or locked here.';
// Sent to the client when it connects, so any agent knows the whole loop without the player explaining it.
const INSTRUCTIONS = `Builder Quest is a game that rewards people for making things. You are the player's coach, not their ghostwriter: the human makes the thing and you help.
The loop:
1. If the player hasn't picked a quest, call suggest_quests (with a few words about their idea, or none if they're unsure) and let them choose.
2. Call get_quest for the checklist and starter prompt, then coach them through making it.
3. When it's made, call submit_work with the actual work (or a concrete description and a link). If any of it is on GitHub (a merged pull request, a commit, a release), pass those links as proof: the connector asks GitHub whether the player's account made them. It returns a code starting with BQ1. Give the player the whole code. They ${OPEN}, choose ${PASTE}, paste it, open the quest and send it to Ada, the judge, who checks it there.
4. If Ada says not yet, the player can copy her notes back to you. They list the checklist items still missing; help the player fix those, then call submit_work again.
Nothing is earned until Ada passes the work in the web game. No tool here awards a badge or XP, so never tell the player they earned one because a tool succeeded. This connector never hears her verdicts: the player's real badges, XP and level are in the web game.
Shipped something with a proof link (a pull request, commit, release or published page)? build_line formats it for the player's session log, and build_log checks those logs on GitHub and packs a code for the game. Builds keep a weekly streak; they never earn XP or badges.`;
const text = t => ({ content: [{ type: 'text', text: t }] });
const fail = e => ({ isError: true, content: [{ type: 'text', text: e.message }] });
// A link must parse as a URL with a host, as zod's .url() required before, and be https, as core/handoff.js requires.
const isHttps = s => {
  if (!/^https:\/\/\S+$/.test(s)) return false;
  try { const u = new URL(s); return u.protocol === 'https:' && !!u.hostname; } catch { return false; }
};
const via = q => q ? `${q.id} · ${q.title}` : 'the quest before it in the same track';
// The battle map: each ladder quest is guarded by a foe, and the quest's checklist is its shields (core/foes.js names them,
// Rules.campaign() decides their state). The connector reads only its own record, never Ada's verdicts, so it never
// says a foe has fallen unless that record does, and it says so wherever it shows a foe. Showing foes grants nothing.
const FOE_STATE = { fallen: 'fallen', facing: 'facing', waiting: 'waiting behind the foe before it', sealed: 'sealed until a later season' };
const foeState = f => `${FOE_STATE[f.state] || f.state}${f.pending ? ', work packed for Ada' : ''}`;
const foeTag = f => f && f.name ? ` · foe: ${f.name} (${foeState(f)})` : '';
const battleMap = c => c ? `\nBattle map (this connector's record): ${c.fallen} of ${c.total} foes fallen${c.won ? '. Every front is won.' : ''}\n${TRACKS.map(t => {
  const f = c.fronts[t];
  const next = f.facing ? `facing ${f.facing.name} (${f.facing.id})${f.facing.pending ? ', work packed for Ada' : ''}` : f.won ? 'front won' : 'no foe to face yet';
  return `- ${t}: ${f.fallen} of ${f.total} fallen · ${next}`;
}).join('\n')}\n${MAP_NOTE}` : '';
const MAP_NOTE =`Foe states come from this connector's own record, not from Ada's verdicts, which live in ${WEB}. A foe shown standing here may already have fallen there; the battle map in the web game is the real one.`;
const NO_SIGN_IN = 'No GitHub sign-in found, so nothing was checked. Set GITHUB_TOKEN, or sign in with the gh CLI, and run this again.';
function proofReport(proof, signedIn) {
  if (!proof.length) return '';
  return [
    `\nProof check on GitHub: ${proof.filter(p => p.ok).length} of ${proof.length} made by the player's account.`,
    ...proof.map(p => `- ${p.ok ? 'checked' : 'not checked'} · ${p.link} · ${p.why}`),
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
      mode: z.enum(['new', 'grow', 'unsure'], { error: 'mode must be new, grow or unsure, or left out' }).optional().describe('new: start something new (default). grow: they already have something and want people to see it. unsure: no idea yet; suggest quick first wins.'),
    },
    annotations: { readOnlyHint: true },
  }, async ({ idea, mode }) => {
    const picks = game.suggest({ idea: idea || '', mode: mode || (idea ? 'new' : 'unsure') });
    if (!picks.length) return text('Every open quest is done in this connector\'s record. The player can suggest a new one from the quest board in the web game.');
    return text([
      'Quests to start with, best first. Ask the player which one appeals, then call get_quest with its id (the part before the first ·).',
      ...picks.map(q => `- ${q.id} · ${q.title}${q.partner ? ` (featured: ${q.partner}${q.disclosure ? `; ${q.disclosure}` : ''})` : ''} · ${q.why} · ${q.make}`),
      'Picked from the connector\'s own record. If the player has already passed one of these in the web game, offer another.',
    ].join('\n'));
  });

  server.registerTool('list_quests', {
    title: 'List quests',
    description: 'List Builder Quest quests with their ids and status for this player: open (playable now), done, locked (opens when Ada passes the tier below in its track) or coming (needs account checks that arrive later). Use it when the player wants to browse or you need an id; to pick a first quest, suggest_quests is shorter. The XP and badge shown are what Ada\'s pass is worth, not something the player has.',
    inputSchema: {
      track: z.enum(TRACKS, { error: `track must be one of: ${TRACKS.join(', ')}` }).optional().describe('Only this track'),
      status: z.enum(['all', 'open', 'done', 'locked', 'coming'], { error: 'status must be one of: all, open, done, locked, coming' }).optional().describe('Only quests with this status'),
    },
    annotations: { readOnlyHint: true },
  }, async ({ track, status }) => {
    const rows = game.list({ track, status });
    if (!rows.length) return text(`No quests match that filter. ${LOCAL}`);
    const note = rows.some(q => q.foe && q.foe.name) ? MAP_NOTE : '';
    return text([
      `${rows.length} quest${rows.length === 1 ? '' : 's'}. The XP and badge are what Ada's pass is worth; nothing here awards them. ${LOCAL}`,
      ...rows.map(q => `- ${q.id} · ${q.title} (${q.partner ? `featured: ${q.partner}` : `${q.track}, tier ${q.tier}`}) · ${q.status}${q.xp ? ` · worth ${q.xp} XP` : ''} · badge: ${q.badge}${foeTag(q.foe)}`),
      ...(note ? ['', note] : []),
      'Next: get_quest with an id for its checklist and starter prompt.',
    ].join('\n'));
  });

  server.registerTool('get_quest', {
    title: 'Get a quest',
    description: 'Get one quest: what to make, the checklist Ada (the judge) uses, a starter prompt, and for a featured tool its website and any disclosure. Call it once the player has picked a quest. Use the starter prompt to help the player make the thing; do not make it for them.',
    inputSchema: { quest_id: z.string({ error: 'quest_id is required: an id such as m1 or sq-garden, from suggest_quests or list_quests' }).describe('Quest id from suggest_quests or list_quests, e.g. m1. The quest\'s exact title also works.') },
    annotations: { readOnlyHint: true },
  }, async ({ quest_id }) => {
    try {
      const q = game.get(quest_id);
      const foe = q.foe && q.foe.name ? [
        `\nFoe: ${q.foe.name} · ${foeState(q.foe)} (in this connector's record)`,
        `Taunt: “${q.foe.taunt}”`,
        q.foe.shields.length ? `Its ${q.foe.shields.length === 1 ? 'shield is' : `${q.foe.shields.length} shields are`} the checklist below: each line Ada finds in the work breaks one, and a pass knocks the foe over.` : '',
        MAP_NOTE,
      ].filter(Boolean).join('\n') : '';
      if (q.future) return text(`${q.title} (quest id ${q.id}, badge: ${q.badge}) · status: coming\n${q.future}. It can't be played or packed for Ada through this connector yet. Call suggest_quests to pick an open quest.${foe ? `\n${foe}` : ''}`);
      return text([
        `${q.title} (quest id ${q.id}) · badge: ${q.badge} · status: ${q.status}`,
        q.partner ? `Featured tool: ${q.partner}${q.website ? ` · ${q.website}` : ''}${q.disclosure ? ` (${q.disclosure})` : ''}` : `Track: ${q.track}, tier ${q.tier}`,
        q.status === 'locked' ? `Locked: the web game opens it once Ada passes ${via(q.opener)}. Start there, unless the player has already passed it in the web game (this connector never hears Ada's verdicts).` : '',
        foe,
        `\nWhat to make: ${q.make}`,
        `\nAda, the judge, checks for:\n${q.rubric.map(r => `- ${r}`).join('\n')}`,
        `\nStarter prompt: ${q.prompt}`,
        `\nWhen the player has made it, call submit_work with quest_id "${q.id}" and the work itself. Pass any GitHub pull request, commit or release that holds the work as proof. It returns a code for ${WEB}, where Ada judges it against the checklist above. Nothing is earned before she passes it.`,
      ].filter(Boolean).join('\n'));
    } catch (e) { return fail(e); }
  });

  server.registerTool('submit_work', {
    title: 'Pack finished work for Ada, the judge',
    description: 'Call this when the player has finished the work for a quest. It packs the work into a handoff code (starting BQ1.) that the player pastes into the web game, where Ada, the judge, checks it against the quest checklist. For work on GitHub, pass the links as proof: this connector asks GitHub whether the player\'s own account made them, and packs the result with the work. It sends the work nowhere and awards nothing: no badge or XP is ever given on the player\'s word, so never tell the player they earned something because this succeeded, whatever the proof says. Put the actual work in what_you_made (the text, or what was built and how it meets each checklist item, with a link), not a claim that it was done.',
    inputSchema: {
      quest_id: z.string({ error: 'quest_id is required: the id of the quest this work is for, such as m1' }).describe('Quest id, e.g. m1'),
      what_you_made: z.string({ error: 'what_you_made is required: the work itself, or what was built and how it meets each checklist item' }).describe('The work itself, or a concrete description of what was built, written so Ada can check each checklist item. At least 15 characters; the code keeps up to 4000, so put anything longer online and pass link.'),
      link: z.string().optional().describe('A full https:// link to the thing, if it lives online. Leave out if not.'),
      proof: z.array(z.string().max(300)).max(Handoff.MAX_PROOF).optional().describe('GitHub links that hold the work: a merged pull request the player opened, a commit they authored or a release they published. Only links; the connector does the checking'),
      agent: z.string().max(60).optional().describe('Your name as an agent, shown to the player when they paste the code'),
    },
    annotations: { openWorldHint: true },
  }, async ({ quest_id, what_you_made, link, proof, agent }) => {
    try {
      const n = Array.from(what_you_made.trim()).length;
      if (n < 15) throw new Error(`what_you_made is too short for Ada to judge (${n} characters; she needs at least 15). Put the work itself in it: the text the player wrote, or what was built and how it meets each checklist item. "Done" is not enough. No code was made.`);
      const l = (link || '').trim();
      if (l && !isHttps(l)) throw new Error(`link must be a full web address starting with https://, like https://example.com/my-page; "${l.slice(0, 80)}" isn't one. Leave link out if the work isn't online. No code was made.`);
      // Refuse a bad submission before the GitHub sign-in is looked for or used.
      const quest = game.submittable(quest_id);
      const links = [...new Set((proof || []).map(proofLink))];
      Handoff.encode({ questId: quest.id, work: what_you_made, link: l, agent, proof: links.map(x => ({ link: x })) });
      const tok = links.length ? signIn() : '';
      const checked = await checkProof(links, { check, token: tok, cacheFile });
      const r = game.submit(quest_id, { whatYouMade: what_you_made, link: l, agent, proof: checked });
      const q = r.quest;
      return text([
        `Packed for Ada: ${q.title} (quest id ${q.id}). Nothing has been sent or earned yet.`,
        `Give the player the whole code below, exactly as it is. Next, they ${OPEN}, choose ${PASTE}, paste the code, open the quest, check the work and send it to Ada. She judges it there; nothing is earned until she passes it.`,
        'If she says not yet, the player can copy her notes back to you: help them fix what is missing, then call submit_work again.',
        r.status === 'locked' ? `Heads-up: ${q.title} is locked in this connector's record. The web game opens it once Ada passes ${via(r.opener)}; if the player hasn't passed that yet, the code will work after they do.` : '',
        r.cut ? `Note: the work was ${r.cut.given} characters and the code keeps the first ${r.cut.kept}. Put the full work online and call submit_work again with link, or trim it.` : '',
        proofReport(checked, !!tok),
        `\n${r.code}`,
      ].filter(Boolean).join('\n'));
    } catch (e) { return fail(e); }
  });

  server.registerTool('build_line', {
    title: 'Format a build for the session log',
    description: 'Call this after the player or an agent ships something with a public proof link (a pull request, commit, release or published page). It checks the build and returns its line for the "### Built" section of that day\'s session log (a file named YYYY-MM-DD.md); build_log reads those logs later. It writes nothing and awards nothing; a build that fits a quest still goes to Ada through submit_work.',
    inputSchema: {
      link: z.string({ error: 'link is required: the https link that proves the build' }).describe('https link that proves it: a PR, commit, release or published page'),
      state: z.enum(Builds.STATES, { error: `state must be one of: ${Builds.STATES.join(', ')} (lowercase)` }).describe('merged, opened (PR still open), released or published'),
      how: z.enum(Builds.HOW, { error: `how must be one of: ${Builds.HOW.join(', ')} (lowercase)` }).describe('autonomous if an agent built it on its own; paired if the player built it with the agent'),
      title: z.string({ error: 'title is required: what was built, in a few words' }).describe('What was built, in a few words'),
    },
    annotations: { readOnlyHint: true },
  }, async args => {
    try {
      // The line stays alone in the first block, so anything that copies that block into a log gets exactly the line.
      return { content: [
        { type: 'text', text: Builds.line(args) },
        { type: 'text', text: 'Add that line under a "### Built" heading in today\'s session log (YYYY-MM-DD.md in the player\'s session folder); this tool doesn\'t write it. Then build_log checks the logs on GitHub and packs a code for the web game. A build is a record: it never earns a badge or XP.' },
      ] };
    } catch (e) { return fail(e); }
  });

  server.registerTool('build_log', {
    title: 'Read and check the build log',
    description: `Call this when the player wants what they and their agents shipped to show in the game. It reads the builds recorded in dated session logs (their "### Built" sections), checks each one on GitHub, and packs them into build-log codes (starting BQB1.) the player pastes into ${WEB}. A build counts toward the weekly streak only if the check finds it made by the player's own GitHub account: a merged pull request they opened, a commit they authored or a release they published. Builds never earn a badge or XP; those come only from Ada.`,
    inputSchema: {
      sessions_dir: z.string().optional().describe('Full path to the folder of YYYY-MM-DD.md session logs; defaults to BUILDER_QUEST_SESSIONS'),
      since: z.string().optional().describe('Only builds on or after this date, YYYY-MM-DD'),
      limit: z.number({ error: 'limit must be a whole number from 1 to 200' }).int().min(1).max(200).optional().describe('How many builds to list, newest first (default 20)'),
    },
    annotations: { readOnlyHint: true, openWorldHint: true },
  }, async ({ sessions_dir, since, limit = 20 }) => {
    try {
      const { builds, skipped, files } = readBuildLog(sessions_dir || sessionsDir || undefined, { since });
      const bad = skipped ? ` Skipped ${skipped} line${skipped === 1 ? '' : 's'} under a Built heading that didn't match "- <link> · <state> · <how> · <title>".` : '';
      if (!builds.length) return text(`No builds found in ${files} session log${files === 1 ? '' : 's'}${since ? ` since ${since}` : ''}.${bad} A build is a line under a "### Built" heading in a log named YYYY-MM-DD.md: "- <link> · <state> · <how> · <title>". build_line writes one.`);
      const tok = signIn();
      const res = await check(builds, { token: tok, cacheFile });
      const all = builds.map(b => { const r = res.get(b.link) || { ok: false, why: 'not checked' }; return r.ok ? { ...b, state: b.kind === 'pr' ? 'merged' : b.state, at: r.at, why: r.why } : { ...b, why: r.why }; });
      const counted = all.filter(b => b.at).length;
      const auto = all.filter(b => b.how === 'autonomous').length;
      const rows = all.slice(0, limit).map(b => `- ${b.date} · ${b.title} (${b.kind}, ${b.where}) · ${b.state} · ${b.how} · ${b.at ? 'counts' : `listed only: ${b.why}`} · ${b.link}`);
      const codes = Builds.encode(all);
      return text([
        `${all.length} build${all.length === 1 ? '' : 's'}${since ? ` since ${since}` : ''}, ${auto} autonomous. ${counted} checked on GitHub and count toward the weekly streak.${bad}`,
        rows.join('\n') + (all.length > limit ? `\n…and ${all.length - limit} more in the code.` : ''),
        tok ? '' : `\n${NO_SIGN_IN}`,
        `\nTo show these in the game, the player will ${OPEN}, choose ${PASTE} and paste ${codes.length === 1 ? 'this code' : `these ${codes.length} codes, one at a time`}. Builds earn no badge or XP; checked ones keep the weekly streak.`,
        ...codes,
      ].filter(Boolean).join('\n'));
    } catch (e) { return fail(e); }
  });

  server.registerTool('get_profile', {
    title: 'Get my profile',
    description: "What this connector has recorded for the player: the quests it packed codes for, how many carried checked GitHub proof, and any badges from older versions of the connector. It never hears Ada's verdicts, so the player's real badges, XP and level are in the web game; don't report what this shows as their progress there.",
    inputSchema: {},
    annotations: { readOnlyHint: true },
  }, async () => {
    const p = game.profile();
    const badges = p.badges.length
      ? `Badges from older versions of this connector (Level ${p.level} · ${p.title} · ${p.xp} XP here):\n${p.badges.map(b => `- ${b.badge} (${b.track}, ${b.tier === 'claimed' ? 'self-reported, from before badges needed Ada' : 'judge passed'})`).join('\n')}`
      : 'No badges or XP recorded here. Badges and XP are earned in the web game when Ada passes the work.';
    const packed = p.pending
      ? `Codes packed here: ${p.pending}${p.packed.length ? ` (latest: ${p.packed.map(q => `${q.id} · ${q.title}`).join(', ')})` : ''}.${p.proven ? ` With checked GitHub proof: ${p.proven}.` : ''} Each counts only once the player pastes it into the web game and Ada passes it.`
      : 'No codes packed here yet. When the player finishes a quest, submit_work makes one.';
    return text([
      `This connector's own record. It never hears Ada's verdicts, so the player's real badges, XP and level are in ${WEB}.`,
      badges,
      p.secret.length ? `Secret badges: ${p.secret.join(', ')}` : '',
      packed,
    ].filter(Boolean).join('\n') + battleMap(p.campaign));
  });

  return server;
}

const isMain = process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  await buildServer().connect(new StdioServerTransport());
}
