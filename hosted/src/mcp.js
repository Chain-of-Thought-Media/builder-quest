// The hosted connector: a remote MCP server at /mcp, so a player's AI assistant plays as them on this site.
// It signs in with the player's connector token (connector.js), never a cookie. submit_work goes through runAda, the
// same function as the web game's /api/ada/judge, so a verdict from the connector meets the same checks and daily
// limits, is recorded the same way, and moves the same server-owned progress record (progress.js).
//
// Transport: Streamable HTTP, answered with one JSON object per request (no SSE, no sessions). Both eras of the spec:
// - modern (2026-07-28): every request carries its version in _meta and in headers; server/discover; no initialize.
// - legacy (2025-11-25, 2025-06-18, 2025-03-26): an initialize handshake, answered statelessly.
//
// Left out from the local connector (mcp/): build_log, which reads session logs on the player's own computer and checks
// each build with the player's own GitHub sign-in (nothing to read here, and no GitHub check on our side yet), and
// build_line, which only formats a line for those local session logs, so it is no use without build_log.
import Rules from '../../core/rules.js';
import Suggest from '../../core/suggest.js';
import QUESTS from './quests.gen.js';
import { judgesLeft, judgeLimit, runAda } from './ada.js';
import { isLocal } from './auth.js';
import { tokenUser } from './connector.js';
import { suspensionOf } from './suspend.js';
import { logFailure, pastDeadline, randomToken, readJson, TOO_BIG } from './http.js';
import { passedQuests, progressFor } from './progress.js';
import { getDoc, saveWithinLimits } from './store.js';

const SUSPENDED_CONNECTOR = 'This Builder Quest account is suspended, so its connector is turned off. In the web game you can still look around, download your data, revoke this token or delete your account.';

const MODERN = ['2026-07-28'];
const LEGACY = ['2025-11-25', '2025-06-18', '2025-03-26'];
const SUPPORTED = [...MODERN, ...LEGACY];
const SERVER = { name: 'builder-quest', title: 'Builder Quest', version: '1.0.0' };
const TRACKS = ['maker', 'writer', 'founder', 'seller', 'show'];
const BY_ID = new Map(QUESTS.map(q => [q.id, q]));

const INSTRUCTIONS = `Builder Quest is a game that rewards people for making things. You are the player's coach, not their ghostwriter: the human makes the thing and you help.
This connector is signed in as the player on the Builder Quest site, so it is their real game: what Ada passes here shows in the web game straight away.
The loop:
1. If the player hasn't picked a quest, call suggest_quests (with a few words about their idea, or none if they're unsure) and let them choose.
2. Call get_quest for the checklist and starter prompt, then coach them through making it.
3. When it's made and the player says to send it, call submit_work with the actual work (or a concrete description and a link). Ada, the judge, checks it on the Builder Quest server against the checklist. Each player has a limited number of judgings a day, so send finished work, not drafts.
4. If Ada says not yet, help the player fix the missing items themselves, then call submit_work again. If they think she missed something that is already in the work, they can ask once for a second look (see submit_work).
get_profile shows the player's level, badges and recent verdicts.`;

const TOOLS = [
  {
    name: 'suggest_quests', title: 'What should I build today?',
    description: 'Suggest up to three open quests for what the player wants to build today. Use this first when a player connects, or whenever they ask what to do: pass a few words about their idea, or nothing if they are not sure yet. Then use get_quest on the one they pick.',
    inputSchema: { type: 'object', properties: {
      idea: { type: 'string', maxLength: 300, description: 'A few words about what the player wants to build, in their words. Leave out if they have no idea yet.' },
      mode: { type: 'string', enum: ['new', 'grow', 'unsure'], description: 'new: start something new (default). grow: they already have something and want people to see it. unsure: no idea yet; suggest quick first wins.' },
    } },
    annotations: { readOnlyHint: true },
  },
  {
    name: 'list_quests', title: 'List quests',
    description: 'List Builder Quest quests with their status for this player, from their record on the Builder Quest server: open (playable now), done, locked (finish the tier below first) or coming (needs account checks that arrive later).',
    inputSchema: { type: 'object', properties: {
      track: { type: 'string', enum: TRACKS, description: 'Only this track' },
      status: { type: 'string', enum: ['all', 'open', 'done', 'locked', 'coming'], description: 'Only quests with this status' },
    } },
    annotations: { readOnlyHint: true },
  },
  {
    name: 'get_quest', title: 'Get a quest',
    description: 'Get one quest: what to make, the checklist the judge uses, a starter prompt, and the disclosure for a featured tool. Use the starter prompt to help the player make the thing; do not make it for them.',
    inputSchema: { type: 'object', properties: { quest_id: { type: 'string', maxLength: 64, description: 'Quest id from list_quests, e.g. m1' } }, required: ['quest_id'] },
    annotations: { readOnlyHint: true },
  },
  {
    name: 'submit_work', title: 'Send finished work to Ada, the judge',
    description: "Send the work the player made for a quest to Ada, the judge, on the Builder Quest server. She checks it against the quest's checklist and passes it or says what's missing; a pass earns the badge and XP in the player's game at once. Include the actual work (the text, or a clear description of what was built and a link), not a claim that it was done. Each call uses one of the player's daily judgings, so send it only when the player says the work is ready. For a second look at a verdict of not yet, send the same quest_id, what_you_made and link again with second_look_of and second_look_note.",
    inputSchema: { type: 'object', properties: {
      quest_id: { type: 'string', maxLength: 64, description: 'Quest id' },
      what_you_made: { type: 'string', minLength: 15, maxLength: 20000, description: 'The work itself, or a concrete description of what was built, written so Ada can check each checklist item' },
      link: { type: 'string', maxLength: 2000, description: 'An https link to the thing, if it lives online' },
      second_look_of: { type: 'integer', description: "Only for a second look: the verdict id of Ada's first reading of this same work (once per reading)" },
      second_look_note: { type: 'string', maxLength: 600, description: 'Only for a second look: which checklist item the player met, and where it is in the work. It can point to something but not add anything new.' },
    }, required: ['quest_id', 'what_you_made'] },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  },
  {
    name: 'get_profile', title: 'Get my profile',
    description: "The player's level, XP, badges and secret badges as the Builder Quest server keeps them (the same record other players see), their latest verdicts from Ada, and how many judgings they have left today.",
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true },
  },
];

const text = (t, isError = false) => ({ content: [{ type: 'text', text: t }], ...(isError ? { isError: true } : {}) });
class BadArgs extends Error {}
function arg(args, name, { type = 'string', required = false, min = 0, max = Infinity, values = null } = {}) {
  const v = args[name];
  if (v === undefined || v === null) { if (required) throw new BadArgs(`${name} is required.`); return undefined; }
  if (type === 'integer' ? !Number.isSafeInteger(v) : typeof v !== 'string') throw new BadArgs(`${name} must be ${type === 'integer' ? 'a whole number' : 'text'}.`);
  if (type === 'string' && (v.length < min || v.length > max)) throw new BadArgs(`${name} must be ${min ? `${min} to ` : 'at most '}${max} characters.`);
  if (values && !values.includes(v)) throw new BadArgs(`${name} must be one of: ${values.join(', ')}.`);
  return v;
}
const statusOf = (q, done) => (done[q.id] ? 'done' : q.future ? 'coming' : Rules.isOpen(q, done, QUESTS) ? 'open' : 'locked');

async function callTool(name, args, ctx) {
  const { env, user } = ctx;
  if (name === 'suggest_quests') {
    const idea = arg(args, 'idea', { max: 300 }) || '', mode = arg(args, 'mode', { values: ['new', 'grow', 'unsure'] }) || (idea ? 'new' : 'unsure');
    const done = await passedQuests(env, user.id);
    const picks = Suggest.suggest({ text: idea, mode, quests: QUESTS, done, isOpen: q => Rules.isOpen(q, done, QUESTS) }).map(p => ({ ...BY_ID.get(p.id), why: p.why }));
    if (!picks.length) return text('Every open quest is done. The player can suggest a new one from the quest board in the web game.');
    return text(`Quests to start with, best first. Ask the player which one appeals, then use get_quest.\n${picks.map(q => `- ${q.id} · ${q.title}${q.partner ? ` (featured: ${q.partner}${q.disclosure ? `; ${q.disclosure}` : ''})` : ''} · ${q.why} · ${q.make}`).join('\n')}`);
  }
  if (name === 'list_quests') {
    const track = arg(args, 'track', { values: TRACKS }), want = arg(args, 'status', { values: ['all', 'open', 'done', 'locked', 'coming'] }) || 'all';
    const done = await passedQuests(env, user.id);
    const rows = QUESTS.filter(q => !track || q.track === track).map(q => ({ q, status: statusOf(q, done) })).filter(r => want === 'all' || r.status === want);
    if (!rows.length) return text('No quests match that filter.');
    return text(rows.map(({ q, status }) => `- ${q.id} · ${q.title} (${q.partner ? `featured: ${q.partner}` : `${q.track}, tier ${q.tier}`}) · ${status}${q.future ? '' : ` · ${Rules.xpFor(q, 'judged')} XP`} · badge: ${q.badge}`).join('\n'));
  }
  if (name === 'get_quest') {
    const id = arg(args, 'quest_id', { required: true, max: 64 }), q = BY_ID.get(id);
    if (!q) return text(`No quest called "${id}". Use list_quests to see quest ids.`, true);
    const status = statusOf(q, await passedQuests(env, user.id));
    if (q.future) return text(`${q.title} (${q.badge}) · ${status}\n${q.future}.`);
    return text([
      `${q.title} · badge: ${q.badge} · status: ${status}`,
      q.partner ? `Featured tool: ${q.partner}${q.website ? ` · ${q.website}` : ''}${q.disclosure ? ` (${q.disclosure})` : ''}` : `Track: ${q.track}, tier ${q.tier}`,
      `\nWhat to make: ${q.make}`,
      `\nThe judge checks for:\n${q.rubric.map(r => `- ${r}`).join('\n')}`,
      `\nStarter prompt: ${q.prompt}`,
      status === 'locked' ? `\nThis quest is still in the clouds: it opens once Ada has passed the one before it in the ${q.track} track.` : `\nWhen the player has made it and says to send it, use submit_work. Ada judges it on the Builder Quest server against the checklist above.`,
    ].join('\n'));
  }
  if (name === 'submit_work') return submitWork(args, ctx);
  if (name === 'get_profile') return profile(ctx);
  return null;
}

async function submitWork(args, { env, user, local, started }) {
  const id = arg(args, 'quest_id', { required: true, max: 64 });
  const work = arg(args, 'what_you_made', { required: true, min: 15, max: 20000 });
  const link = arg(args, 'link', { max: 2000 }) || '';
  const first = arg(args, 'second_look_of', { type: 'integer' }), note = arg(args, 'second_look_note', { max: 600 });
  if (first !== undefined && !note) throw new BadArgs('A second look needs second_look_note: which checklist item the player met, and where.');
  if (first === undefined && note) throw new BadArgs('second_look_note goes with second_look_of, the verdict id of the first reading.');
  const q = BY_ID.get(id);
  if (!q) return text(`No quest called "${id}". Use list_quests to see quest ids.`, true);
  // Exactly what the web game sends to /api/ada/judge, through the same function. No tz: the connector doesn't know
  // the player's clock, so the server's UTC dates this verdict.
  const res = await runAda(env, user, 'judge', { quest: q.id, text: work, link, appeal: first === undefined ? null : { first, note } }, { local, started });
  const v = await res.json();
  if (!res.ok) return text(`${v.message || 'Ada couldn’t answer. Try again.'} (${v.code || res.status})`, true);
  // The verdict is recorded; the journal entry is a second write, so it too is made only within the deadline.
  const late = pastDeadline(started);
  const journal = late ? false : await saveToJournal(env, user, q, v, work, link, first !== undefined);
  const rec = (await getDoc(env.DB, 'players/' + user.id)).value || (await progressFor(env, user.id)).record;
  const left = await judgesLeft(env, user);
  const pass = v.verdict === 'pass';
  // As in the web game and the notes it copies for an agent (core/handoff.js): a check that is neither true nor false
  // is an item Ada's answer didn't settle (she said not yet with every item ticked), so it isn't listed as missing.
  const mark = i => (v.checks[i] === true ? 'x' : v.checks[i] === false ? ' ' : '?');
  const unsure = q.rubric.some((_, i) => mark(i) === '?');
  return text([
    `Ada's ${first === undefined ? 'verdict' : 'second look'} on ${q.title} (${q.id}): ${pass ? 'PASSED' : 'NOT YET'}`,
    `\nHer checklist:\n${q.rubric.map((r, i) => `- [${mark(i)}] ${r}`).join('\n')}${unsure ? '\n([?] means Ada didn’t settle that item; her note below says what she wants.)' : ''}`,
    `\nWhat Ada said: ${v.feedback || '(no note)'}${v.quote ? `\nShe quoted: "${v.quote}"` : ''}`,
    `\nVerdict id: ${v.id}`,
    pass
      ? `\n+${Rules.xpFor(q, 'judged')} XP · ${q.badge} badge earned. The player is now level ${rec.level} (${rec.title}) with ${rec.xp} XP; it shows in the web game and on their profile. Help them pick what to build next with suggest_quests.`
      : first === undefined
        ? `\nHelp the player finish ${unsure ? 'what Ada asked for' : 'the missing items'} themselves, then call submit_work again. If they think Ada missed something that is already in this work, they can ask once for a second look: call submit_work with the same quest_id, what_you_made and link, plus second_look_of: ${v.id} and second_look_note saying which item is met and where.`
        : '\nThat was the second look, so this verdict stands. Help the player add what is missing, then call submit_work again.',
    journal ? '' : late ? '\nThe verdict counts, but there was no time left to save its entry on the map and in the journal in the web game.' : '\nThe verdict counts, but its entry on the map and in the journal in the web game couldn’t be saved: the player is at a saving limit, or the site is full.',
    `\nJudgings left today: ${left} of ${judgeLimit(env)}.`,
  ].filter(Boolean).join('\n'));
}

/** The web game shows the player's own map and journal from their own submissions (data/users/<id>/...), which the
 *  page saves after each verdict. The connector has no page, so the server saves the same submission for it, and the
 *  game shows the verdict as if it had been judged there. Returns false if it couldn't be saved. */
async function saveToJournal(env, user, q, v, work, link, appeal) {
  try {
    const at = Date.now(), id = at.toString(36) + randomToken(3);
    // Inside the same limits as the page's own saves (store.js): quota, site-wide cap and daily writes.
    return !(await saveWithinLimits(env, user, `data/users/${user.id}/${id}`, { id, questId: q.id, tier: 'judged', verdict: v.verdict, feedback: v.feedback, quote: v.quote, evidence: work.slice(0, 4000), link, at, ...(appeal ? { appeal: true } : {}), via: 'connector' }));
  } catch (e) { logFailure('connector journal save failed', e); return false; }
}

async function profile({ env, user }) {
  const saved = await getDoc(env.DB, 'players/' + user.id);
  const p = saved.exists ? saved.value : (await progressFor(env, user.id)).record;
  const next = Rules.LEVELS[p.level] ? Rules.LEVELS[p.level][0] : null;
  const { results } = await env.DB.prepare('SELECT id, quest, verdict, appeal, at FROM verdicts WHERE user_id = ? ORDER BY at DESC, id DESC LIMIT 5').bind(user.id).all();
  const badges = (p.badges || []).map(id => BY_ID.get(id)).filter(Boolean);
  return text([
    `${user.name} · level ${p.level} · ${p.title} · ${p.xp} XP${next ? ` (next level at ${next})` : ''}`,
    `Badges:\n${badges.length ? badges.map(q => `- ${q.badge} (${q.id}, ${q.partner ? `featured: ${q.partner}` : q.track})`).join('\n') : '- none yet. Ada awards one when she passes a quest.'}`,
    (p.secret || []).length ? `Secret badges: ${p.secret.join(', ')}` : '',
    `Latest verdicts:\n${results.length ? results.map(r => `- ${new Date(r.at).toISOString().slice(0, 10)} · ${r.quest} · ${r.verdict === 'pass' ? 'passed' : 'not yet'}${r.appeal ? ' (second look)' : ''} · verdict id ${r.id}`).join('\n') : '- none yet'}`,
    `Judgings left today: ${await judgesLeft(env, user)} of ${judgeLimit(env)}.`,
  ].filter(Boolean).join('\n'));
}

// --- Transport ---
// Modern discover and tools/list results must carry caching hints. Both are the same for every player.
const CACHE = { ttlMs: 3_600_000, cacheScope: 'public' };
const HEADERS = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' };
const reply = (status, body) => new Response(JSON.stringify(body), { status, headers: HEADERS });
const rpcError = (status, id, code, message, data) => reply(status, { jsonrpc: '2.0', ...(id === undefined ? {} : { id }), error: { code, message, ...(data ? { data } : {}) } });
const validId = id => (typeof id === 'string' && id.length <= 200) || Number.isSafeInteger(id);
// Header values that aren't plain ASCII arrive as =?base64?...?= (modern Streamable HTTP, Value Encoding).
function headerValue(v) {
  const m = v == null ? null : /^=\?base64\?([A-Za-z0-9+/=]*)\?=$/.exec(v);
  if (!m) return v;
  try { return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(atob(m[1]), c => c.charCodeAt(0))); } catch { return null; }
}

// Calls per player per minute, counted per isolate in memory (like the game's polling), so a call costs no write.
const calls = new Map();
function callAllowed(uid, limit) {
  const k = uid + ':' + Math.floor(Date.now() / 60000);
  if (calls.size > 5000) calls.clear();
  const n = (calls.get(k) || 0) + 1; calls.set(k, n);
  return n <= limit;
}

/** POST /mcp. Checks, in order: Origin, method, token, then the message. Anything that throws, the token lookup
 *  included, is logged with logFailure here, never by the Worker's catch-all, which logs whole stacks. */
export async function handleMcp(req, env, url) {
  // The Ada deadline (ADA_DEADLINE_MS) counts from here, as handleAda's does: a request admitted before Ada was turned
  // off can't record a verdict later than that, however long its body took to arrive (README, restore steps).
  const started = Date.now();
  try { return await serve(req, env, url, started); }
  catch (e) { logFailure('mcp request failed', e); return rpcError(500, undefined, -32603, 'Something went wrong'); }
}

async function serve(req, env, url, started) {
  // A browser page on another site (DNS rebinding included) always sends its own Origin; our own page never calls
  // this endpoint, and AI assistants' servers send none. So any Origin but ours is turned away before anything else.
  const origin = req.headers.get('origin');
  if (origin !== null && origin !== url.origin) return rpcError(403, undefined, -32600, 'Origin not allowed');
  // No sessions and no server-sent stream: GET and DELETE (older clients' stream and session end) aren't offered.
  if (req.method !== 'POST') return new Response(null, { status: 405, headers: { allow: 'POST', 'cache-control': 'no-store' } });
  // ADA_OFF closes the whole connector too, before any token is looked up: with Ada off there is nothing to submit,
  // and the tools that only read aren't worth a database query. (A restore uses MAINTENANCE, which the worker checks
  // before /mcp is reached at all.)
  if (env.ADA_OFF === '1') return rpcError(503, undefined, -32000, 'Builder Quest’s connector is off for maintenance right now. Try again later.', { code: 'off' });
  const user = await tokenUser(req, env);
  if (!user) {
    const r = rpcError(401, undefined, -32600, 'Missing or unknown connector token. In the Builder Quest web game, open "AI assistant" to make one, then send it as "Authorization: Bearer <token>".');
    r.headers.set('www-authenticate', 'Bearer realm="Builder Quest", error="invalid_token"');
    return r;
  }
  // A suspended player's token is refused outright, before any tool runs, the reading ones included (suspend.js). The
  // token itself stays: the player can revoke it in the web game, and it works again once the suspension is lifted.
  if (await suspensionOf(env, user)) return rpcError(403, undefined, -32001, SUSPENDED_CONNECTOR, { code: 'suspended' });
  if (!callAllowed(user.id, Number(env.MCP_PER_MINUTE) || 60)) return rpcError(429, undefined, -32600, 'Too many requests. Slow down.');

  const version = req.headers.get('mcp-protocol-version');
  const msg = await readJson(req, 128_000);
  if (msg === TOO_BIG) return rpcError(413, undefined, -32600, 'That message is too large');
  if (msg === null || typeof msg !== 'object') return rpcError(400, undefined, -32700, 'Parse error');
  if (Array.isArray(msg)) return rpcError(400, undefined, -32600, 'Send one message per request');
  if (msg.jsonrpc !== '2.0') return rpcError(400, undefined, -32600, 'Not a JSON-RPC 2.0 message');
  if (typeof msg.method !== 'string') {
    // A client's response to a server request: this server never sends any, so there is nothing to do.
    return 'result' in msg || 'error' in msg ? new Response(null, { status: 202 }) : rpcError(400, undefined, -32600, 'Invalid request');
  }
  const isRequest = 'id' in msg;
  if (isRequest && !validId(msg.id)) return rpcError(400, undefined, -32600, 'Invalid request id');
  const id = isRequest ? msg.id : undefined;
  if (version !== null && !SUPPORTED.includes(version)) return rpcError(400, id, -32022, 'Unsupported protocol version', { supported: SUPPORTED, requested: version });
  const params = msg.params && typeof msg.params === 'object' && !Array.isArray(msg.params) ? msg.params : {};
  const meta = params._meta && typeof params._meta === 'object' ? params._meta : {};
  const modern = MODERN.includes(version);
  // Server validation (Streamable HTTP, 2026-07-28): a server that reads the body rejects any header that disagrees
  // with it. That holds whatever version the request names, so a body can't be routed on one value and run on another.
  const pv = meta['io.modelcontextprotocol/protocolVersion'];
  const method = req.headers.get('mcp-method'), name = req.headers.get('mcp-name');
  const target = typeof params.name === 'string' ? params.name : typeof params.uri === 'string' ? params.uri : undefined;
  if (pv !== undefined && pv !== version) return rpcError(400, id, -32020, `Header mismatch: MCP-Protocol-Version ${version === null ? 'is missing' : 'does not match _meta'}`);
  if (method !== null && method !== msg.method) return rpcError(400, id, -32020, 'Header mismatch: Mcp-Method');
  if (name !== null && headerValue(name) !== target) return rpcError(400, id, -32020, 'Header mismatch: Mcp-Name');
  if (modern) {
    // Modern requests carry their version and capabilities in _meta, and must send the headers that mirror them.
    const caps = meta['io.modelcontextprotocol/clientCapabilities'];
    if (isRequest && (typeof pv !== 'string' || !caps || typeof caps !== 'object')) return rpcError(400, id, -32602, 'Missing _meta protocolVersion or clientCapabilities');
    if (isRequest && method === null) return rpcError(400, id, -32020, 'Header mismatch: Mcp-Method is missing');
    if (['tools/call', 'resources/read', 'prompts/get'].includes(msg.method) && name === null) return rpcError(400, id, -32020, 'Header mismatch: Mcp-Name is missing');
  }
  if (!isRequest) return new Response(null, { status: 202 }); // notifications (initialized, cancelled): nothing to answer

  const done = result => reply(200, { jsonrpc: '2.0', id, result: modern ? { resultType: 'complete', ...result, _meta: { ...(result._meta || {}), 'io.modelcontextprotocol/serverInfo': SERVER } } : result });
  const unknown = () => rpcError(modern ? 404 : 200, id, -32601, 'Method not found');
  try {
    switch (msg.method) {
      case 'initialize': {
        if (modern) return unknown();
        const asked = params.protocolVersion;
        return done({ protocolVersion: LEGACY.includes(asked) ? asked : LEGACY[0], capabilities: { tools: {} }, serverInfo: SERVER, instructions: INSTRUCTIONS });
      }
      case 'server/discover':
        if (!modern) return unknown();
        return done({ supportedVersions: SUPPORTED, capabilities: { tools: {} }, instructions: INSTRUCTIONS, ...CACHE });
      case 'ping': return done({});
      case 'tools/list': return done({ tools: TOOLS, ...(modern ? CACHE : {}) });
      case 'tools/call': {
        const args = params.arguments == null ? {} : params.arguments;
        if (typeof params.name !== 'string' || typeof args !== 'object' || Array.isArray(args)) return rpcError(modern ? 400 : 200, id, -32602, 'Expected a tool name and an arguments object');
        if (!TOOLS.some(t => t.name === params.name)) return rpcError(modern ? 400 : 200, id, -32602, `Unknown tool: ${String(params.name).slice(0, 60)}`);
        let out;
        try { out = await callTool(params.name, args, { env, user, local: isLocal(req.url), started }); }
        catch (e) { if (e instanceof BadArgs) out = text(e.message, true); else throw e; }
        return done(out);
      }
      default: return unknown();
    }
  } catch (e) {
    logFailure('mcp request failed', e);
    return rpcError(500, id, -32603, 'Something went wrong');
  }
}
