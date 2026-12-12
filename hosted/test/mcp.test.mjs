// The hosted connector: /mcp with a player's connector token, and the token's life in the web game.
process.env.TZ = 'UTC';
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { makeD1 } from './d1.mjs';
import worker from '../src/worker.js';
import { setClientForTests } from '../src/ada.js';
import { sha256 } from '../src/http.js';

const BASE = 'http://localhost:8787';
const env = (extra = {}) => ({ DB: makeD1(), DEV_LOGIN: '1', ASSETS: { fetch: async () => new Response('<game>') }, ANTHROPIC_API_KEY: 'test-key', ADA_MODEL: 'claude-haiku-5-5', ...extra });
async function signIn(e, as) {
  const r = await worker.fetch(new Request(`${BASE}/auth/dev?as=${as}&name=${as}`), e);
  return r.headers.get('set-cookie').split(';')[0];
}
const call = (e, cookie, method, path, body, headers = { 'x-bq': '1' }) => worker.fetch(new Request(BASE + path, { method, headers: { cookie, ...headers, ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined }), e);
const me = async (e, c) => (await (await call(e, c, 'GET', '/api/me')).json()).id;
const newToken = async (e, c) => (await (await call(e, c, 'POST', '/api/connector')).json()).token;

const LEGACY = { 'mcp-protocol-version': '2025-11-25' };
const post = (e, token, msg, headers = LEGACY) => worker.fetch(new Request(BASE + '/mcp', { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', ...(token ? { authorization: 'Bearer ' + token } : {}), ...headers }, body: JSON.stringify(msg) }), e);
let ids = 1;
async function rpc(e, token, method, params, headers) { const r = await post(e, token, { jsonrpc: '2.0', id: ids++, method, ...(params ? { params } : {}) }, headers); return { status: r.status, body: await r.json() }; }
async function tool(e, token, name, args = {}) {
  const { status, body } = await rpc(e, token, 'tools/call', { name, arguments: args });
  assert.equal(status, 200, JSON.stringify(body));
  return { text: body.result.content[0].text, isError: !!body.result.isError };
}

function fakeClient(reply, seen = []) { const create = async p => { seen.push(p); return reply(p); }; return () => ({ messages: { create } }); }
const verdict = (v, checks) => () => ({ stop_reason: 'end_turn', model: 'claude-haiku-5-5', usage: { input_tokens: 10, output_tokens: 5 }, content: [{ type: 'text', text: JSON.stringify({ checks, verdict: v, feedback: 'Noted.', quote: '' }) }] });
const pass = verdict('pass', [true, true, true]), more = verdict('needs_more', [true, false, true]);
const TOWN = 'My town is Lanternfall, and its welcome sign says hello to everyone.';

test('tools/list offers the hosted tools, and initialize answers without a session', async () => {
  const e = env(); const t = await newToken(e, await signIn(e, 'ann'));
  const init = await post(e, t, { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 'test', version: '0' } } });
  assert.equal(init.status, 200);
  assert.equal(init.headers.get('mcp-session-id'), null);
  const r = (await init.json()).result;
  assert.equal(r.protocolVersion, '2025-11-25'); assert.deepEqual(r.capabilities, { tools: {} }); assert.match(r.instructions, /submit_work/);
  assert.equal((await post(e, t, { jsonrpc: '2.0', method: 'notifications/initialized' })).status, 202);
  const list = await rpc(e, t, 'tools/list');
  assert.deepEqual(list.body.result.tools.map(x => x.name), ['suggest_quests', 'list_quests', 'get_quest', 'submit_work', 'get_profile']);
  for (const x of list.body.result.tools) assert.equal(x.inputSchema.type, 'object');
  // An older client asking for a version we don't speak is offered ours.
  assert.equal((await (await post(e, t, { jsonrpc: '2.0', id: 2, method: 'initialize', params: { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'x', version: '0' } } })).json()).result.protocolVersion, '2025-11-25');
  // No server-sent stream and no sessions to end.
  for (const method of ['GET', 'DELETE']) assert.equal((await worker.fetch(new Request(BASE + '/mcp', { method, headers: { authorization: 'Bearer ' + t } }), e)).status, 405);
});

test('a real MCP client (the SDK the local connector uses) connects, lists tools and submits work', { skip: !existsSync(fileURLToPath(new URL('../../mcp/node_modules/@modelcontextprotocol/sdk/package.json', import.meta.url))) && 'run npm install in mcp/ first' }, async () => {
  const sdk = new URL('../../mcp/node_modules/@modelcontextprotocol/sdk/dist/esm/', import.meta.url);
  const { Client } = await import(new URL('client/index.js', sdk));
  const { StreamableHTTPClientTransport } = await import(new URL('client/streamableHttp.js', sdk));
  setClientForTests(fakeClient(pass));
  const e = env(); const c = await signIn(e, 'ann'); const t = await newToken(e, c); const id = await me(e, c);
  const transport = new StreamableHTTPClientTransport(new URL(BASE + '/mcp'), { requestInit: { headers: { authorization: 'Bearer ' + t } }, fetch: (u, init) => worker.fetch(new Request(u, init), e) });
  const client = new Client({ name: 'test', version: '0' });
  await client.connect(transport);
  assert.match(client.getInstructions(), /Builder Quest/);
  assert.deepEqual((await client.listTools()).tools.map(x => x.name).sort(), ['get_profile', 'get_quest', 'list_quests', 'submit_work', 'suggest_quests']);
  const r = await client.callTool({ name: 'submit_work', arguments: { quest_id: 'm1', what_you_made: TOWN } });
  assert.ok(!r.isError, r.content[0].text); assert.match(r.content[0].text, /PASSED/);
  assert.deepEqual(JSON.parse(e.DB.raw.prepare('SELECT value FROM docs WHERE path = ?').get('players/' + id).value).badges, ['m1']);
  await client.close();
});

test('list_quests, get_quest, suggest_quests and get_profile read the server’s record of this player', async ctx => {
  // The base XP assertions need a daytime pass, independent of the runner's clock.
  ctx.mock.method(Date, 'now', () => Date.UTC(2026, 11, 12, 12));
  setClientForTests(fakeClient(pass));
  const e = env(); const c = await signIn(e, 'ann'); const t = await newToken(e, c);
  let open = (await tool(e, t, 'list_quests', { status: 'open' })).text;
  assert.match(open, /- m1 /); assert.doesNotMatch(open, /- m2 /);
  assert.match((await tool(e, t, 'list_quests', { track: 'seller', status: 'coming' })).text, /First Sale to a Stranger/);
  assert.equal((await tool(e, t, 'list_quests', { status: 'nope' })).isError, true);
  const q = (await tool(e, t, 'get_quest', { quest_id: 'm1' })).text;
  assert.match(q, /The judge checks for/); assert.match(q, /Starter prompt/); assert.match(q, /status: open/);
  assert.match((await tool(e, t, 'get_quest', { quest_id: 'm2' })).text, /status: locked/);
  // A featured quest names its tool's site, as the local connector does.
  assert.match((await tool(e, t, 'get_quest', { quest_id: 'p-suno' })).text, /Featured tool: Suno · https:\/\/suno\.com/);
  assert.equal((await tool(e, t, 'get_quest', { quest_id: 'nope' })).isError, true);
  assert.equal((await tool(e, t, 'get_quest', {})).isError, true);
  assert.match((await tool(e, t, 'suggest_quests', {})).text, /Quests to start with/);
  assert.match((await tool(e, t, 'get_profile')).text, /level 1 · Dreamer · 0 XP[\s\S]*none yet[\s\S]*Judgings left today: 20 of 20/);
  // A pass judged in the web game shows here: the same record.
  assert.equal((await call(e, c, 'POST', '/api/ada/judge', { quest: 'm1', text: TOWN })).status, 200);
  open = (await tool(e, t, 'list_quests', { status: 'open' })).text;
  assert.match(open, /- m2 /);
  assert.match((await tool(e, t, 'list_quests', { status: 'done' })).text, /- m1 /);
  const p = (await tool(e, t, 'get_profile')).text;
  assert.match(p, /level 2 · Tinkerer · 100 XP/); assert.match(p, /Town Founder \(m1/); assert.match(p, /m1 · passed/); assert.match(p, /19 of 20/);
});

test('a night pass on the connector includes the owl bonus in both the verdict and profile', async ctx => {
  ctx.mock.method(Date, 'now', () => Date.UTC(2026, 11, 12, 1));
  setClientForTests(fakeClient(pass));
  const e = env();
  const token = await newToken(e, await signIn(e, 'night'));
  const r = await tool(e, token, 'submit_work', { quest_id: 'm1', what_you_made: TOWN });
  assert.equal(r.isError, false, r.text);
  assert.match(r.text, /level 2 \(Tinkerer\) with 150 XP/);
  const profile = await tool(e, token, 'get_profile');
  assert.match(profile.text, /Tinkerer · 150 XP/);
  assert.match(profile.text, /Secret badges: owl/);
});

test('submit_work goes through the web judge: same prompt, verdict row, progress record and journal entry', async ctx => {
  // The base XP assertions need a daytime pass, independent of the runner's clock.
  ctx.mock.method(Date, 'now', () => Date.UTC(2026, 11, 12, 12));
  const seen = []; setClientForTests(fakeClient(pass, seen));
  const e = env(); const web = await signIn(e, 'web'), con = await signIn(e, 'con'); const webId = await me(e, web), conId = await me(e, con);
  const t = await newToken(e, con);
  assert.equal((await call(e, web, 'POST', '/api/ada/judge', { quest: 'm1', text: TOWN, link: 'https://x.test/town' })).status, 200);
  const r = await tool(e, t, 'submit_work', { quest_id: 'm1', what_you_made: TOWN, link: 'https://x.test/town' });
  assert.equal(r.isError, false, r.text);
  assert.match(r.text, /PASSED/); assert.match(r.text, /level 2 \(Tinkerer\) with 100 XP/); assert.match(r.text, /Judgings left today: 19 of 20/);
  // The same prompt went to the model, built by the server from the quest id.
  assert.equal(seen.length, 2); assert.equal(seen[0].messages[0].content, seen[1].messages[0].content);
  const row = id => e.DB.raw.prepare('SELECT quest, verdict, checks, appeal, work_hash, model FROM verdicts WHERE user_id = ?').all(id);
  assert.deepEqual(row(conId), row(webId));
  const rec = id => { const v = JSON.parse(e.DB.raw.prepare('SELECT value FROM docs WHERE path = ?').get('players/' + id).value); delete v.updatedAt; return v; };
  assert.deepEqual(rec(conId), rec(webId));
  assert.deepEqual(rec(conId).badges, ['m1']);
  // The player's own journal gets the submission the page would have saved, so their map shows it too.
  const j = e.DB.raw.prepare("SELECT value, by FROM docs WHERE path LIKE 'data/users/' || ? || '/%'").all(conId);
  assert.equal(j.length, 1); assert.equal(j[0].by, conId);
  const sub = JSON.parse(j[0].value);
  assert.equal(sub.questId, 'm1'); assert.equal(sub.verdict, 'pass'); assert.equal(sub.tier, 'judged'); assert.equal(sub.evidence, TOWN); assert.equal(sub.via, 'connector');
  // A locked quest is refused before Ada is asked, as on the web.
  const locked = await tool(e, await newToken(e, web), 'submit_work', { quest_id: 'w2', what_you_made: 'A second piece of writing, long enough.' });
  assert.equal(locked.isError, true); assert.match(locked.text, /locked/); assert.equal(seen.length, 2);
  assert.equal((await tool(e, t, 'submit_work', { quest_id: 'm1', what_you_made: 'too short' })).isError, true);
});

test('the daily judging limit is shared with the web game: a 21st judging is refused either way', async () => {
  const seen = []; setClientForTests(fakeClient(more, seen));
  const e = env(); const c = await signIn(e, 'ann'); const t = await newToken(e, c);
  for (let i = 0; i < 10; i++) assert.equal((await call(e, c, 'POST', '/api/ada/judge', { quest: 'm1', text: TOWN + i })).status, 200);
  for (let i = 0; i < 10; i++) assert.equal((await tool(e, t, 'submit_work', { quest_id: 'm1', what_you_made: TOWN + 'c' + i })).isError, false);
  const r = await tool(e, t, 'submit_work', { quest_id: 'm1', what_you_made: TOWN + ' once more' });
  assert.equal(r.isError, true); assert.match(r.text, /\(limit\)/);
  assert.equal((await (await call(e, c, 'POST', '/api/ada/judge', { quest: 'm1', text: TOWN })).json()).code, 'limit');
  assert.equal(seen.length, 20);
  assert.equal(e.DB.raw.prepare('SELECT COUNT(*) n FROM verdicts').get().n, 20);
});

test('a second look through the connector follows the web rules: once, on the same work', async () => {
  setClientForTests(fakeClient(more));
  const e = env(); const c = await signIn(e, 'ann'); const t = await newToken(e, c);
  const first = await tool(e, t, 'submit_work', { quest_id: 'm1', what_you_made: TOWN });
  assert.match(first.text, /NOT YET/);
  const vid = Number(first.text.match(/second_look_of: (\d+)/)[1]);
  assert.equal((await tool(e, t, 'submit_work', { quest_id: 'm1', what_you_made: TOWN, second_look_of: vid })).isError, true, 'needs a note');
  assert.match((await tool(e, t, 'submit_work', { quest_id: 'm1', what_you_made: TOWN + ' changed', second_look_of: vid, second_look_note: 'Item 2 is in the first line.' })).text, /no_first_reading/);
  const second = await tool(e, t, 'submit_work', { quest_id: 'm1', what_you_made: TOWN, second_look_of: vid, second_look_note: 'Item 2 is in the first line.' });
  assert.equal(second.isError, false); assert.match(second.text, /second look/); assert.match(second.text, /this verdict stands/);
  assert.match((await tool(e, t, 'submit_work', { quest_id: 'm1', what_you_made: TOWN, second_look_of: vid, second_look_note: 'Again.' })).text, /no_first_reading/);
  assert.equal(e.DB.raw.prepare('SELECT COUNT(*) n FROM verdicts WHERE appeal = 1').get().n, 1);
});

test('Ada ticks every item but says not yet: no item is met or missed, and the second look rereads every item', async () => {
  const seen = []; setClientForTests(fakeClient(verdict('needs_more', [true, true, true]), seen));
  const e = env(); const c = await signIn(e, 'ann'); const t = await newToken(e, c);
  const web = await (await call(e, c, 'POST', '/api/ada/judge', { quest: 'm1', text: TOWN + ' (web)' })).json();
  assert.equal(web.verdict, 'needs_more'); assert.deepEqual(web.checks, [null, null, null], 'the web game gets the same unsettled checks');
  const first = await tool(e, t, 'submit_work', { quest_id: 'm1', what_you_made: TOWN });
  assert.match(first.text, /NOT YET/);
  assert.match(first.text, /- \[\?\] Names the town you picked\n- \[\?\] Includes a welcome sign/);
  assert.doesNotMatch(first.text, /- \[[x ]\]/, 'no item is shown as met or as missed');
  assert.match(first.text, /\[\?\] means Ada didn’t settle that item/);
  assert.match(first.text, /finish what Ada asked for themselves/);
  const vid = Number(first.text.match(/second_look_of: (\d+)/)[1]);
  assert.equal(e.DB.raw.prepare('SELECT checks FROM verdicts WHERE id = ?').get(vid).checks, '[null,null,null]');
  const second = await tool(e, t, 'submit_work', { quest_id: 'm1', what_you_made: TOWN, second_look_of: vid, second_look_note: 'Item 1: the town name is in my first sentence.' });
  assert.match(second.text, /NOT YET/); assert.doesNotMatch(second.text, /- \[[x ]\]/);
  const prompt = seen.at(-1).messages[0].content;
  const unmet = prompt.slice(prompt.indexOf('This is a second look'), prompt.indexOf('The player disagrees'));
  for (const [i, r] of ['Names the town you picked', 'Includes a welcome sign of at least two sentences', 'The sign gives the town some personality'].entries()) assert.ok(unmet.includes(`${i + 1}. ${r}`), unmet);
  // A consistent "not yet" still lists its missing item as missing.
  setClientForTests(fakeClient(more));
  const honest = await tool(e, t, 'submit_work', { quest_id: 'm1', what_you_made: TOWN + ' again' });
  assert.match(honest.text, /- \[x\] Names the town you picked\n- \[ \] Includes a welcome sign/); assert.doesNotMatch(honest.text, /\[\?\]/);
  assert.match(honest.text, /finish the missing items themselves/);
});

test('a missing, malformed, unknown, replaced or revoked token is refused', async () => {
  const e = env(); const c = await signIn(e, 'ann');
  const list = async tok => (await post(e, tok, { jsonrpc: '2.0', id: 1, method: 'tools/list' })).status;
  const none = await post(e, '', { jsonrpc: '2.0', id: 1, method: 'tools/list' });
  assert.equal(none.status, 401); assert.match(none.headers.get('www-authenticate'), /^Bearer /);
  assert.equal(await list('not-a-token'), 401);
  assert.equal(await list('bqc_' + 'A'.repeat(43)), 401);
  const old = await newToken(e, c);
  assert.match(old, /^bqc_[A-Za-z0-9_-]{43}$/);
  assert.equal(await list(old), 200);
  const fresh = await newToken(e, c);
  assert.equal(await list(old), 401, 'a new token replaces the old one');
  assert.equal(await list(fresh), 200);
  assert.equal((await call(e, c, 'DELETE', '/api/connector')).status, 200);
  assert.equal(await list(fresh), 401, 'revoked');
  assert.equal((await (await call(e, c, 'GET', '/api/connector')).json()).token, null);
  // The token is only ever read from the header: not a cookie, not the URL.
  const t = await newToken(e, c);
  assert.equal((await worker.fetch(new Request(BASE + '/mcp?token=' + t, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"jsonrpc":"2.0","id":1,"method":"tools/list"}' }), e)).status, 401);
  assert.equal((await worker.fetch(new Request(BASE + '/mcp', { method: 'POST', headers: { cookie: c, 'content-type': 'application/json' }, body: '{"jsonrpc":"2.0","id":1,"method":"tools/list"}' }), e)).status, 401, 'a session cookie is not a token');
});

test('the token is stored only as its SHA-256, made only from our page, and opens nothing but /mcp', async () => {
  const e = env(); const c = await signIn(e, 'ann'); const id = await me(e, c);
  assert.equal((await call(e, c, 'POST', '/api/connector', undefined, {})).status, 403, 'needs the page header');
  const made = await (await call(e, c, 'POST', '/api/connector')).json();
  assert.equal(made.url, BASE + '/mcp');
  const rows = e.DB.raw.prepare('SELECT * FROM connector_tokens').all();
  assert.equal(rows.length, 1); assert.equal(rows[0].user_id, id);
  assert.equal(rows[0].token_hash, await sha256(made.token));
  assert.ok(!JSON.stringify(rows).includes(made.token));
  // Nowhere else in the database either.
  for (const { name } of e.DB.raw.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all()) {
    assert.ok(!JSON.stringify(e.DB.raw.prepare(`SELECT * FROM ${name}`).all()).includes(made.token), name);
  }
  const info = await (await call(e, c, 'GET', '/api/connector')).json();
  assert.equal(info.token.createdAt, rows[0].created_at); assert.ok(!JSON.stringify(info).includes(rows[0].token_hash));
  // A connector token is not a session: the game's API refuses it.
  assert.equal((await worker.fetch(new Request(BASE + '/api/me', { headers: { authorization: 'Bearer ' + made.token } }), e)).status, 401);
  assert.equal((await worker.fetch(new Request(BASE + '/api/connector', { method: 'POST', headers: { authorization: 'Bearer ' + made.token, 'x-bq': '1' } }), e)).status, 401);
});

test('download my data says a token exists (not the token or its hash); deleting the account deletes it', async () => {
  const e = env(); const c = await signIn(e, 'ann'), bob = await signIn(e, 'bob');
  const t = await newToken(e, c), tb = await newToken(e, bob);
  const out = await (await call(e, c, 'GET', '/api/account/export')).text();
  const parsed = JSON.parse(out);
  assert.equal(parsed.connector.tokenExists, true); assert.match(parsed.connector.createdAt, /^\d{4}-/);
  assert.ok(!out.includes(t)); assert.ok(!out.includes(await sha256(t)));
  assert.equal((await call(e, c, 'POST', '/api/account/delete', { confirm: 'delete my account' })).status, 200);
  assert.equal(e.DB.raw.prepare('SELECT COUNT(*) n FROM connector_tokens').get().n, 1, 'only Bob’s is left');
  assert.equal((await post(e, t, { jsonrpc: '2.0', id: 1, method: 'tools/list' })).status, 401);
  assert.equal((await post(e, tb, { jsonrpc: '2.0', id: 1, method: 'tools/list' })).status, 200);
});

test('a request from a page on another origin is refused before anything happens', async () => {
  const seen = []; setClientForTests(fakeClient(pass, seen));
  const e = env(); const t = await newToken(e, await signIn(e, 'ann'));
  const submit = { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'submit_work', arguments: { quest_id: 'm1', what_you_made: TOWN } } };
  for (const origin of ['https://evil.example', 'http://localhost:9999', 'null']) {
    const r = await post(e, t, submit, { ...LEGACY, origin });
    assert.equal(r.status, 403, origin); assert.equal((await r.json()).error.code, -32600);
  }
  assert.equal(seen.length, 0); assert.equal(e.DB.raw.prepare('SELECT COUNT(*) n FROM verdicts').get().n, 0);
  assert.equal((await post(e, t, { jsonrpc: '2.0', id: 2, method: 'tools/list' }, { ...LEGACY, origin: BASE })).status, 200, 'our own origin is fine');
});

test('nothing secret reaches the logs: not the token, its hash, or the player’s work', async () => {
  const logged = []; const saved = {};
  for (const k of ['log', 'info', 'warn', 'error', 'debug']) { saved[k] = console[k]; console[k] = (...a) => logged.push(a.map(x => (typeof x === 'string' ? x : JSON.stringify(x))).join(' ')); }
  try {
    const e = env(); const c = await signIn(e, 'ann'); const t = await newToken(e, c);
    const work = 'SECRET-WORK my town is called Hushwater and here is its sign';
    // An upstream error whose message carries the token and the work (as a provider error might echo a request).
    setClientForTests(() => ({ messages: { create: async () => { throw new Error(`upstream said ${t} about ${work}`); } } }));
    const r = await tool(e, t, 'submit_work', { quest_id: 'm1', what_you_made: work });
    assert.equal(r.isError, true);
    // A database failure in the middle of a tool call.
    const prepare = e.DB.prepare; e.DB.prepare = sql => { if (/FROM verdicts/.test(sql)) throw new Error('db down ' + t); return prepare(sql); };
    assert.equal((await rpc(e, t, 'tools/call', { name: 'get_profile', arguments: {} })).body.error.code, -32603);
    // A database failure while the token itself is looked up, before any tool runs.
    e.DB.prepare = sql => { if (/connector_tokens/.test(sql)) throw new Error('lookup failed for ' + t); return prepare(sql); };
    assert.equal((await post(e, t, { jsonrpc: '2.0', id: 1, method: 'tools/list' })).status, 500);
    e.DB.prepare = prepare;
    await post(e, t.slice(0, -1) + 'x', { jsonrpc: '2.0', id: 1, method: 'tools/list' });
    await post(e, t, { jsonrpc: '2.0', id: 1, method: 'tools/list' }, { ...LEGACY, origin: 'https://evil.example' });
    assert.ok(logged.length >= 3, 'the failures were logged');
    const all = logged.join('\n');
    assert.ok(!all.includes(t.slice(4)), 'token'); assert.ok(!all.includes(await sha256(t)), 'hash'); assert.ok(!all.includes('SECRET-WORK'), 'work');
  } finally { Object.assign(console, saved); }
});

test('modern clients (2026-07-28): server/discover, headers checked against the body, versions offered', async () => {
  const e = env(); const t = await newToken(e, await signIn(e, 'ann'));
  const meta = { 'io.modelcontextprotocol/protocolVersion': '2026-07-28', 'io.modelcontextprotocol/clientCapabilities': {} };
  const H = (method, name) => ({ 'mcp-protocol-version': '2026-07-28', 'mcp-method': method, ...(name ? { 'mcp-name': name } : {}) });
  const d = await rpc(e, t, 'server/discover', { _meta: meta }, H('server/discover'));
  assert.equal(d.status, 200); assert.equal(d.body.result.resultType, 'complete');
  assert.deepEqual(d.body.result.supportedVersions, ['2026-07-28', '2025-11-25', '2025-06-18', '2025-03-26']);
  assert.equal(d.body.result._meta['io.modelcontextprotocol/serverInfo'].name, 'builder-quest');
  assert.equal(d.body.result.cacheScope, 'public'); assert.ok(d.body.result.ttlMs >= 0);
  const tl = (await rpc(e, t, 'tools/list', { _meta: meta }, H('tools/list'))).body.result;
  assert.equal(tl.tools.length, 5); assert.equal(tl.resultType, 'complete'); assert.equal(tl.cacheScope, 'public'); assert.ok(tl.ttlMs >= 0);
  const call = await rpc(e, t, 'tools/call', { name: 'get_quest', arguments: { quest_id: 'm1' }, _meta: meta }, H('tools/call', 'get_quest'));
  assert.equal(call.body.result.resultType, 'complete'); assert.match(call.body.result.content[0].text, /Starter prompt/);
  assert.equal((await rpc(e, t, 'tools/call', { name: 'get_quest', arguments: { quest_id: 'm1' }, _meta: meta }, H('tools/call', '=?base64?' + btoa('get_quest') + '?='))).status, 200, 'base64 names decode');
  const bad = async (params, headers, code, status = 400) => { const r = await rpc(e, t, params.m, params.p, headers); assert.equal(r.status, status); assert.equal(r.body.error.code, code); };
  await bad({ m: 'tools/call', p: { name: 'submit_work', arguments: {}, _meta: meta } }, H('tools/call', 'get_quest'), -32020);
  await bad({ m: 'tools/list', p: { _meta: meta } }, H('tools/call'), -32020);
  await bad({ m: 'tools/list', p: { _meta: { ...meta, 'io.modelcontextprotocol/protocolVersion': '2025-11-25' } } }, H('tools/list'), -32020);
  await bad({ m: 'tools/list', p: {} }, H('tools/list'), -32602);
  await bad({ m: 'tools/list', p: { _meta: meta } }, { ...H('tools/list'), 'mcp-protocol-version': '1900-01-01' }, -32022);
  await bad({ m: 'tools/list', p: { _meta: meta } }, { 'mcp-method': 'tools/list' }, -32020); // modern _meta without the version header
  await bad({ m: 'initialize', p: { _meta: meta } }, H('initialize'), -32601, 404);
});

// --- Review round 1 (PR #23): limits and checks that must hold through /mcp too ---
const journal = (e, id) => e.DB.raw.prepare("SELECT COUNT(*) n FROM docs WHERE path LIKE 'data/users/' || ? || '/%' AND value LIKE '%\"via\":\"connector\"%'").get(id).n;
const verdicts = (e, id) => e.DB.raw.prepare('SELECT COUNT(*) n FROM verdicts WHERE user_id = ?').get(id).n;
const used = (e, key) => e.DB.raw.prepare('SELECT COALESCE(SUM(n), 0) n FROM usage WHERE key = ?').get(key).n;

test('the journal entry keeps every limit a page save has; if refused, the verdict still stands and says so', async () => {
  setClientForTests(fakeClient(pass));
  const cases = [
    ['document cap', {}, (e, id) => { const ins = e.DB.raw.prepare("INSERT INTO docs (path, parent, value, seq, by) VALUES (?, ?, '{}', 1, ?)"); for (let i = 0; i < 1000; i++) ins.run(`data/users/${id}/f${i}`, `data/users/${id}`, id); }],
    ['byte quota', {}, (e, id) => e.DB.raw.prepare('INSERT INTO docs (path, parent, value, seq, by) VALUES (?, ?, ?, 1, ?)').run(`data/users/${id}/big`, `data/users/${id}`, JSON.stringify({ x: 'x'.repeat(1_999_900) }), id)],
    ['site-wide cap', { ALL_BYTES: '10' }, () => {}],
    ['daily writes', { WRITES_DAILY: '1' }, async (e, id, c) => assert.equal((await call(e, c, 'PUT', '/api/db/doc', { path: `data/users/${id}/town`, value: { kind: 'town', name: 'x' } })).status, 200)],
  ];
  for (const [name, extra, fill] of cases) {
    const e = env(extra); const c = await signIn(e, 'ann'); const id = await me(e, c); const t = await newToken(e, c);
    await fill(e, id, c);
    const r = await tool(e, t, 'submit_work', { quest_id: 'm1', what_you_made: TOWN });
    assert.equal(r.isError, false, name); assert.match(r.text, /PASSED/, name);
    assert.match(r.text, /couldn’t be saved/, name);
    assert.equal(verdicts(e, id), 1, name); assert.equal(journal(e, id), 0, name);
    // The page's own save meets the same refusal.
    assert.notEqual((await call(e, c, 'PUT', '/api/db/doc', { path: `data/users/${id}/zz`, value: { kind: 'idea', text: 'y'.repeat(500) } })).status, 200, name);
  }
});

test('the Ada deadline runs from when the request arrived: a body that comes too late writes nothing at all, on /mcp or the web', async () => {
  const { ADA_DEADLINE_MS } = await import('../src/ada.js');
  const seen = []; setClientForTests(fakeClient(more, seen));
  const e = env(); const c = await signIn(e, 'ann'); const id = await me(e, c); const t = await newToken(e, c);
  // A first reading in time, so the late requests can try to claim its second look.
  const first = Number((await tool(e, t, 'submit_work', { quest_id: 'm1', what_you_made: TOWN })).text.match(/second_look_of: (\d+)/)[1]);
  const snapshot = () => ({
    usage: e.DB.raw.prepare('SELECT day, key, n FROM usage ORDER BY day, key').all().map(r => ({ ...r })),
    verdicts: e.DB.raw.prepare('SELECT id, appealed FROM verdicts ORDER BY id').all().map(r => ({ ...r })),
    docs: e.DB.raw.prepare('SELECT path, value FROM docs ORDER BY path').all().map(r => ({ ...r })),
  });
  const before = snapshot(); const asked = seen.length;
  // Not even a write that is undone again: every statement that would change the database is recorded.
  const writes = []; const prepare = e.DB.prepare.bind(e.DB);
  e.DB.prepare = sql => { if (/^\s*(INSERT|UPDATE|DELETE|REPLACE)/i.test(sql)) writes.push(sql.trim().slice(0, 60)); return prepare(sql); };
  // The body is still arriving when the site goes into maintenance; its last bytes come after the deadline. Nothing is
  // pulled from it until the server reads it (highWaterMark 0), so the clock moves on exactly then.
  const now = Date.now;
  const slow = text => { let sent = false; return new ReadableStream({ pull(ctl) { if (sent) return ctl.close(); sent = true; const late = now() + ADA_DEADLINE_MS + 1000; Date.now = () => late; ctl.enqueue(new TextEncoder().encode(text)); } }, { highWaterMark: 0 }); };
  const look = { quest_id: 'm1', what_you_made: TOWN, second_look_of: first, second_look_note: 'Item 2 is there.' };
  for (const args of [{ quest_id: 'm1', what_you_made: TOWN }, look]) {
    const msg = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'submit_work', arguments: args } });
    let r;
    try { r = await worker.fetch(new Request(BASE + '/mcp', { method: 'POST', duplex: 'half', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + t, ...LEGACY }, body: slow(msg) }), e); }
    finally { Date.now = now; }
    const out = (await r.json()).result;
    assert.equal(out.isError, true); assert.match(out.content[0].text, /too_slow/);
  }
  for (const body of [{ quest: 'm1', text: TOWN }, { quest: 'm1', text: TOWN, link: '', appeal: { first, note: 'Item 2 is there.' } }]) {
    let r;
    try { r = await worker.fetch(new Request(BASE + '/api/ada/judge', { method: 'POST', duplex: 'half', headers: { cookie: c, 'x-bq': '1', 'content-type': 'application/json' }, body: slow(JSON.stringify(body)) }), e); }
    finally { Date.now = now; }
    assert.equal(r.status, 504);
  }
  e.DB.prepare = prepare;
  assert.deepEqual(writes, [], 'nothing is written, then given back');
  assert.equal(seen.length, asked, 'Ada isn’t asked');
  assert.deepEqual(snapshot(), before, 'no usage counted, no second look claimed, no verdict or document written');
  assert.equal(verdicts(e, id), 1);
});

// Runs `run` with the clock jumping past the deadline the moment the statement `at` picks out has finished, and
// records every write made after the jump (statement and key), so each deadline check and its refunds show.
async function jumpAfter(e, at, run) {
  const { ADA_DEADLINE_MS } = await import('../src/ada.js');
  const now = Date.now; const prepare = e.DB.prepare; const writes = []; let jumped = false;
  e.DB.prepare = sql => {
    const st = prepare(sql);
    const write = /^\s*(INSERT|UPDATE|DELETE)/i.test(sql);
    return { ...st, bind: (...a) => {
      const b = st.bind(...a);
      const wrap = f => async () => {
        if (jumped && write) writes.push(`${sql.trim().split(/\s+/).slice(0, 2).join(' ')} ${a.find(x => typeof x === 'string' && /:/.test(x)) || a[0]}`);
        const r = await b[f]();
        if (!jumped && at(sql, a)) { jumped = true; const late = now() + ADA_DEADLINE_MS + 1000; Date.now = () => late; }
        return r;
      };
      return { ...b, first: wrap('first'), run: wrap('run'), all: wrap('all') };
    } };
  };
  try { const res = await run(); return { res, writes, jumped }; } finally { Date.now = now; e.DB.prepare = prepare; }
}

test('each Ada deadline check fires at its own point and gives back exactly what was taken', async () => {
  const seen = []; setClientForTests(fakeClient(more, seen));
  const e = env(); const c = await signIn(e, 'ann');
  const judge = 'judge:dev:ann';
  const first = (await (await call(e, c, 'POST', '/api/ada/judge', { quest: 'm1', text: TOWN })).json()).id;
  const state = () => ({ judge: used(e, judge), all: used(e, 'ada:all'), appealed: e.DB.raw.prepare('SELECT appealed FROM verdicts WHERE id = ?').get(first).appealed, verdicts: e.DB.raw.prepare('SELECT COUNT(*) n FROM verdicts').get().n });
  const isTake = key => (sql, a) => /^INSERT INTO usage/.test(sql) && a[1] === key;
  const cases = [
    // After the player's count is taken: only that count is given back; the site-wide one is never taken.
    { name: 'between the two counts', at: isTake(judge), body: { quest: 'm1', text: TOWN }, writes: [`UPDATE usage ${judge}`] },
    // After both counts: both given back, and the second look is never claimed.
    { name: 'before the second-look claim', at: isTake('ada:all'), body: { quest: 'm1', text: TOWN, link: '', appeal: { first, note: 'Item 2 is there.' } }, writes: [`UPDATE usage ${judge}`, 'UPDATE usage ada:all'] },
    // After the claim: the claim is undone and both counts given back, and Ada isn't asked.
    { name: 'after the claim, before Ada is asked', at: sql => /SET appealed = 1/.test(sql), body: { quest: 'm1', text: TOWN, link: '', appeal: { first, note: 'Item 2 is there.' } }, writes: [`UPDATE verdicts ${first}`, `UPDATE usage ${judge}`, 'UPDATE usage ada:all'] },
  ];
  for (const k of cases) {
    const before = state(); const asked = seen.length;
    const { res, writes, jumped } = await jumpAfter(e, k.at, () => call(e, c, 'POST', '/api/ada/judge', k.body));
    assert.ok(jumped, k.name + ': the clock jumped');
    assert.equal(res.status, 504, k.name); assert.equal((await res.json()).code, 'too_slow', k.name);
    assert.deepEqual(writes, k.writes, k.name + ': only the refunds are written after the deadline');
    assert.deepEqual(state(), before, k.name + ': nothing counted, nothing claimed, no verdict');
    assert.equal(seen.length, asked, k.name + ': Ada isn’t asked');
  }
});

test('a connector verdict that comes back after the deadline records nothing: no verdict, no journal entry, no record', async () => {
  const { ADA_DEADLINE_MS } = await import('../src/ada.js');
  const now = Date.now;
  // The model answers, but only once the deadline has passed.
  setClientForTests(() => ({ messages: { create: async () => { const late = now() + ADA_DEADLINE_MS + 1000; Date.now = () => late; return pass(); } } }));
  const e = env(); const c = await signIn(e, 'ann'); const id = await me(e, c); const t = await newToken(e, c);
  let r; try { r = await tool(e, t, 'submit_work', { quest_id: 'm1', what_you_made: TOWN }); } finally { Date.now = now; }
  assert.equal(r.isError, true); assert.match(r.text, /too_slow/);
  assert.equal(verdicts(e, id), 0); assert.equal(journal(e, id), 0);
  assert.equal(e.DB.raw.prepare('SELECT value FROM docs WHERE path = ?').get('players/' + id), undefined);
});

test('every page write is refused once its request is past the deadline, before anything is written', async () => {
  const { WRITE_DEADLINE_MS } = await import('../src/http.js');
  const e = env(); const c = await signIn(e, 'ann'); const id = await me(e, c);
  const now = Date.now;
  const slow = text => { let sent = false; return new ReadableStream({ pull(ctl) { if (sent) return ctl.close(); sent = true; const late = now() + WRITE_DEADLINE_MS + 1000; Date.now = () => late; ctl.enqueue(new TextEncoder().encode(text)); } }, { highWaterMark: 0 }); };
  const queries = []; const prepare = e.DB.prepare.bind(e.DB), batch = e.DB.batch.bind(e.DB);
  const send = async (method, path, body) => {
    try { return await worker.fetch(new Request(BASE + path, { method, duplex: 'half', headers: { cookie: c, 'x-bq': '1', 'content-type': 'application/json', origin: BASE }, body: slow(JSON.stringify(body)) }), e); }
    finally { Date.now = now; }
  };
  // Requests whose body is still arriving when the deadline passes.
  const slowBodies = [
    ['PUT', '/api/db/doc', { path: `data/users/${id}/note`, value: { text: 'hi' } }],
    ['POST', '/api/db/acquire', { path: `data/users/${id}/note`, holder: 'tab' }],
    ['POST', '/api/account/delete', { confirm: 'delete my account' }],
  ];
  for (const [method, path, body] of slowBodies) {
    // Reads that check who is asking are fine; any write is not.
    queries.length = 0;
    e.DB.prepare = sql => { queries.push(sql); return prepare(sql); }; e.DB.batch = s => { queries.push('batch'); return batch(s); };
    let r; try { r = await send(method, path, body); } finally { e.DB.prepare = prepare; e.DB.batch = batch; }
    assert.equal(r.status, 408, path); assert.equal((await r.json()).code, 'too_slow');
    assert.deepEqual(queries.filter(q => q === 'batch' || /^\s*(INSERT|UPDATE|DELETE)/i.test(q)), [], path + ': nothing written');
  }
  // Requests with no body, held up before their write: the clock is moved on by the time they reach it.
  for (const [method, path] of [['GET', '/api/account/export'], ['POST', '/api/connector'], ['DELETE', '/api/connector']]) {
    queries.length = 0;
    e.DB.prepare = sql => { if (/FROM sessions s JOIN users|FROM sessions/.test(sql)) { const late = now() + WRITE_DEADLINE_MS + 1000; Date.now = () => late; } queries.push(sql); return prepare(sql); };
    e.DB.batch = s => { queries.push('batch'); return batch(s); };
    let r;
    try { r = await worker.fetch(new Request(BASE + path, { method, headers: { cookie: c, 'x-bq': '1', origin: BASE } }), e); }
    finally { Date.now = now; e.DB.prepare = prepare; e.DB.batch = batch; }
    assert.equal(r.status, 408, path);
    assert.deepEqual(queries.filter(q => q === 'batch' || /^\s*(INSERT|UPDATE|DELETE)/i.test(q)), [], path + ': nothing written');
  }
  assert.equal(e.DB.raw.prepare('SELECT COUNT(*) n FROM docs WHERE by = ?').get(id).n, 0);
  assert.equal(e.DB.raw.prepare('SELECT COUNT(*) n FROM users WHERE id = ?').get(id).n, 1, 'the account is still there');
});

test('Ada’s switches and shared budget hold through /mcp: ADA_OFF writes nothing, ada:all is shared, the fake judge is local only', async () => {
  const seen = []; setClientForTests(fakeClient(pass, seen));
  // Under ADA_OFF /mcp refuses every request before looking at the token, even a revoked token
  // a restore has brought back, and even a read.
  let e = env(); let c = await signIn(e, 'ann'); let id = await me(e, c); let t = await newToken(e, c);
  const revived = e.DB.raw.prepare('SELECT * FROM connector_tokens').get();
  assert.equal((await call(e, c, 'DELETE', '/api/connector')).status, 200);
  e.DB.raw.prepare('INSERT INTO connector_tokens (user_id, token_hash, created_at) VALUES (?, ?, ?)').run(revived.user_id, revived.token_hash, revived.created_at);
  e.ADA_OFF = '1';
  const lookups = []; const prepare = e.DB.prepare.bind(e.DB); e.DB.prepare = sql => { lookups.push(sql); return prepare(sql); };
  for (const [name, args] of [['submit_work', { quest_id: 'm1', what_you_made: TOWN }], ['get_profile', {}], ['list_quests', {}]]) {
    const off = await rpc(e, t, 'tools/call', { name, arguments: args });
    assert.equal(off.status, 503, name); assert.equal(off.body.error.data.code, 'off');
  }
  assert.equal((await rpc(e, t, 'tools/list')).status, 503);
  assert.deepEqual(lookups, [], 'nothing is read from the database while the connector is off');
  e.DB.prepare = prepare;
  let r;
  assert.equal(verdicts(e, id), 0); assert.equal(journal(e, id), 0); assert.equal(used(e, 'judge:dev:ann'), 0); assert.equal(seen.length, 0);
  e = env({ ADA_DAILY_CALLS: '1' }); c = await signIn(e, 'ann'); const bob = await signIn(e, 'bob'); t = await newToken(e, bob);
  assert.equal((await call(e, c, 'POST', '/api/ada/judge', { quest: 'm1', text: TOWN })).status, 200);
  r = await tool(e, t, 'submit_work', { quest_id: 'm1', what_you_made: TOWN });
  assert.equal(r.isError, true); assert.match(r.text, /busy_today/); assert.equal(used(e, 'judge:dev:bob'), 0, 'the player’s turn is given back');
  // ADA_FAKE with DEV_LOGIN passes everything without a model, but only on localhost.
  e = env({ ADA_FAKE: '1' }); c = await signIn(e, 'ann'); t = await newToken(e, c); seen.length = 0;
  await tool(e, t, 'submit_work', { quest_id: 'm1', what_you_made: TOWN });
  assert.equal(seen.length, 0); assert.equal(e.DB.raw.prepare('SELECT model FROM verdicts').get().model, 'fake');
  const far = await worker.fetch(new Request('https://quest.example.com/mcp', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + t }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'submit_work', arguments: { quest_id: 'w1', what_you_made: TOWN } } }) }), e);
  assert.equal(far.status, 200); assert.equal(seen.length, 1, 'off localhost the real judge is asked');
  assert.deepEqual(e.DB.raw.prepare('SELECT model FROM verdicts ORDER BY id').all().map(r => r.model), ['fake', 'claude-haiku-5-5']);
});

test('second look: nobody can use another player’s reading, two at once use it once, and a refused one costs no judging', async () => {
  let release; const gate = new Promise(r => { release = r; });
  const seen = []; setClientForTests(fakeClient(async () => { await gate; return more(); }, seen));
  const e = env(); const ann = await signIn(e, 'ann'), bob = await signIn(e, 'bob'); const ta = await newToken(e, ann), tb = await newToken(e, bob);
  release();
  const first = await tool(e, ta, 'submit_work', { quest_id: 'm1', what_you_made: TOWN });
  const vid = Number(first.text.match(/second_look_of: (\d+)/)[1]);
  const before = used(e, 'judge:dev:bob'), allBefore = used(e, 'ada:all');
  const stolen = await tool(e, tb, 'submit_work', { quest_id: 'm1', what_you_made: TOWN, second_look_of: vid, second_look_note: 'Item 2 is there.' });
  assert.equal(stolen.isError, true); assert.match(stolen.text, /no_first_reading/);
  assert.equal(used(e, 'judge:dev:bob'), before, 'a refused second look costs no judging');
  assert.equal(used(e, 'ada:all'), allBefore, 'nor any of the site-wide budget');
  // Ann asks twice at once: one is judged, the other is refused, and only one judging is counted for it.
  let open; const hold = new Promise(r => { open = r; }); seen.length = 0;
  setClientForTests(fakeClient(async () => { await hold; return more(); }, seen));
  const annBefore = used(e, 'judge:dev:ann'), allAnn = used(e, 'ada:all');
  // Both requests are held at the claim itself, so each has already found the reading unclaimed: only an atomic claim
  // keeps the second from going through.
  const prepare = e.DB.prepare; let waiting = 0, go; const barrier = new Promise(r => { go = r; });
  e.DB.prepare = sql => { const st = prepare(sql); if (!/SET appealed = 1/.test(sql)) return st; return { bind: (...a) => { const b = st.bind(...a); return { ...b, first: async () => { if (++waiting === 2) go(); await barrier; return b.first(); } }; } }; };
  const both = [0, 1].map(() => tool(e, ta, 'submit_work', { quest_id: 'm1', what_you_made: TOWN, second_look_of: vid, second_look_note: 'Item 2 is there.' }));
  await new Promise(r => setTimeout(r, 50)); open();
  const res = await Promise.all(both); e.DB.prepare = prepare;
  assert.equal(res.filter(r => !r.isError).length, 1, res.map(r => r.text.slice(0, 60)).join(' | '));
  assert.equal(seen.length, 1);
  assert.equal(used(e, 'judge:dev:ann'), annBefore + 1);
  assert.equal(used(e, 'ada:all'), allAnn + 1, 'the refused duplicate takes nothing from the site-wide budget');
  assert.equal(e.DB.raw.prepare('SELECT COUNT(*) n FROM verdicts WHERE appeal = 1').get().n, 1);
});

test('limits on tokens and calls: 10 new tokens a day, MCP_PER_MINUTE, Origin checked before the token', async () => {
  const e = env({ MCP_PER_MINUTE: '3' }); const c = await signIn(e, 'cap');
  let t;
  for (let i = 0; i < 10; i++) { const r = await call(e, c, 'POST', '/api/connector'); assert.equal(r.status, 200); t = (await r.json()).token; }
  assert.equal((await call(e, c, 'POST', '/api/connector')).status, 429);
  const list = () => post(e, t, { jsonrpc: '2.0', id: 1, method: 'tools/list' });
  for (let i = 0; i < 3; i++) assert.equal((await list()).status, 200);
  assert.equal((await list()).status, 429);
  for (const tok of ['', 'bqc_' + 'A'.repeat(43)]) assert.equal((await post(e, tok, { jsonrpc: '2.0', id: 1, method: 'tools/list' }, { ...LEGACY, origin: 'https://evil.example' })).status, 403, 'a foreign page learns nothing about tokens');
  // With a real token too, a foreign Origin is turned away before the token is looked up: nothing touches the database.
  const fresh = env(); const good = await newToken(fresh, await signIn(fresh, 'ann'));
  const seen = []; const prepare = fresh.DB.prepare.bind(fresh.DB); fresh.DB.prepare = sql => { seen.push(sql); return prepare(sql); };
  const r = await post(fresh, good, { jsonrpc: '2.0', id: 1, method: 'tools/list' }, { ...LEGACY, origin: 'https://evil.example' });
  fresh.DB.prepare = prepare;
  assert.equal(r.status, 403); assert.deepEqual(seen, [], 'no token lookup, no query of any kind');
});

test('tokens: 256 random bits each, and none for an account that no longer exists', async () => {
  const { createToken } = await import('../src/connector.js');
  const e = env(); const c = await signIn(e, 'ann'); const id = await me(e, c);
  // Each token is 32 bytes straight from crypto.getRandomValues, all of them used: not fewer random bits stretched.
  const draws = []; const real = crypto.getRandomValues.bind(crypto);
  crypto.getRandomValues = a => { draws.push(a.length); return real(a); };
  let one; try { one = (await createToken(e, { id })).token; } finally { crypto.getRandomValues = real; }
  assert.deepEqual(draws, [32]);
  const fixed = crypto.getRandomValues; crypto.getRandomValues = a => { a.set(Array.from({ length: a.length }, (_, i) => i)); return a; };
  let made; try { made = (await createToken(e, { id })).token; } finally { crypto.getRandomValues = fixed; }
  assert.deepEqual([...Buffer.from(made.slice(4), 'base64url')], Array.from({ length: 32 }, (_, i) => i), 'the token is exactly those 32 bytes');
  assert.notEqual(one, made);
  const toks = []; for (let i = 0; i < 40; i++) toks.push((await createToken(e, { id })).token);
  for (const k of [t => t.slice(4, 15), t => t.slice(-11), t => t.slice(15, 36)]) assert.equal(new Set(toks.map(k)).size, 40);
  for (const t of toks) assert.equal(Buffer.from(t.slice(4), 'base64url').length, 32);
  const counts = {}; for (const ch of toks.join('').replaceAll('bqc_', '')) counts[ch] = (counts[ch] || 0) + 1;
  assert.ok(Object.keys(counts).length >= 60, 'spread over the base64url alphabet');
  assert.equal(await createToken(e, { id: 'ughost' }), null);
  assert.equal(e.DB.raw.prepare("SELECT COUNT(*) n FROM connector_tokens WHERE user_id = 'ughost'").get().n, 0);
});

test('headers must agree with the body whatever version the request names', async () => {
  const e = env(); const t = await newToken(e, await signIn(e, 'ann'));
  const err = async (body, headers) => { const r = await post(e, t, body, headers); return [r.status, (await r.json()).error?.code]; };
  const list = { jsonrpc: '2.0', id: 1, method: 'tools/list' };
  const getq = { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'get_quest', arguments: { quest_id: 'm1' } } };
  assert.deepEqual(await err(list, { ...LEGACY, 'mcp-method': 'tools/call' }), [400, -32020]);
  assert.deepEqual(await err(getq, { ...LEGACY, 'mcp-method': 'tools/call', 'mcp-name': 'submit_work' }), [400, -32020]);
  assert.deepEqual(await err(getq, { ...LEGACY, 'mcp-name': '=?base64?not base64?=' }), [400, -32020]);
  assert.deepEqual(await err({ ...list, params: { _meta: { 'io.modelcontextprotocol/protocolVersion': '2026-07-28', 'io.modelcontextprotocol/clientCapabilities': {} } } }, LEGACY), [400, -32020]);
  assert.deepEqual(await err({ ...list, method: 'server/discover', params: { _meta: { 'io.modelcontextprotocol/protocolVersion': '2026-07-28', 'io.modelcontextprotocol/clientCapabilities': {} } } }, { ...LEGACY, 'mcp-method': 'server/discover' }), [400, -32020]);
  // Headers that agree are fine on a legacy request; a legacy request for a modern-only method is simply unknown.
  assert.equal((await post(e, t, getq, { ...LEGACY, 'mcp-method': 'tools/call', 'mcp-name': 'get_quest' })).status, 200);
  assert.deepEqual(await err({ ...list, method: 'server/discover' }, LEGACY), [200, -32601]);
});

test('every command the in-game setup text shows can be pasted as it is: valid bash and PowerShell, no token in it', async () => {
  // setupText lives inside the page's runtime; take it from the source as it ships.
  const src = readFileSync(fileURLToPath(new URL('../runtime/runtime.js', import.meta.url)), 'utf8');
  const from = src.indexOf('const setupText = '), to = src.indexOf(".join('\\n');", from);
  assert.ok(from > 0 && to > from, 'setupText found in runtime.js');
  const setupText = new Function('return ' + src.slice(from + 'const setupText = '.length, to) + ".join('\\n')")();
  const token = 'bqc_' + 'A'.repeat(43);
  const lines = setupText('https://quest.example.com/mcp', token).split('\n');
  // Commands are the lines indented four spaces, in the block after the line that names their shell.
  const block = head => { const i = lines.findIndex(l => l.startsWith(head)); assert.ok(i >= 0, head); const out = []; for (const l of lines.slice(i + 1)) { if (!l.startsWith('    ')) break; out.push(l.slice(4)); } return out; };
  const sh = block('In bash or zsh'), ps = block('In PowerShell');
  assert.deepEqual(sh.map(l => l.split(' ')[0]), ['read', 'claude', 'unset']);
  assert.deepEqual(ps.map(l => l.split(' ')[0]), ['$BQ_TOKEN', 'claude', 'Remove-Variable']);
  // Every four-space line is one of those commands: nothing else is displayed as if it could be run.
  assert.equal(lines.filter(l => l.startsWith('    ')).length, sh.length + ps.length);
  for (const l of [...sh, ...ps]) {
    assert.doesNotMatch(l, /bqc_/, 'the token is never in a command, so it never lands in shell history');
    // Outside quotes, nothing a shell would read as a subshell, grouping or comment text.
    assert.doesNotMatch(l.replace(/"[^"]*"|'[^']*'/g, ''), /[()]/, l);
  }
  const bash = spawnSync('bash', ['-n'], { input: sh.join('\n') + '\n', encoding: 'utf8' });
  if (!bash.error) assert.equal(bash.status, 0, bash.stderr);
  const parse = '$e = $null; [void][System.Management.Automation.Language.Parser]::ParseInput([Console]::In.ReadToEnd(), [ref]$null, [ref]$e); $e.Count';
  for (const exe of ['pwsh', 'powershell']) {
    const p = spawnSync(exe, ['-NoProfile', '-NonInteractive', '-Command', parse], { input: ps.join('\n') + '\n', encoding: 'utf8' });
    if (!p.error) { assert.equal(p.stdout.trim(), '0', p.stdout + p.stderr); break; }
  }
});
