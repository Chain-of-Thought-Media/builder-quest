// After a restore: the accounts it brought back are found and deleted again (scripts/revived-accounts.mjs).
process.env.TZ = 'UTC';
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { makeD1 } from './d1.mjs';
import worker from '../src/worker.js';
import { setClientForTests } from '../src/ada.js';
import { deletionSql, parseArgs, readIds, revivedIds } from '../scripts/revived-accounts.mjs';

const BASE = 'http://localhost:8787';
const env = () => ({ DB: makeD1(), DEV_LOGIN: '1', ASSETS: { fetch: async () => new Response('<game>') }, ANTHROPIC_API_KEY: 'test-key', ADA_MODEL: 'claude-haiku-5-5' });
async function signIn(e, as) { return (await worker.fetch(new Request(`${BASE}/auth/dev?as=${as}&name=${as}`), e)).headers.get('set-cookie').split(';')[0]; }
const call = (e, cookie, method, path, body) => worker.fetch(new Request(BASE + path, { method, headers: { cookie, 'x-bq': '1', ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined }), e);
const pass = () => ({ stop_reason: 'end_turn', model: 'claude-haiku-5-5', usage: { input_tokens: 1, output_tokens: 1 }, content: [{ type: 'text', text: JSON.stringify({ checks: [true, true, true], verdict: 'pass', feedback: 'ok', quote: '' }) }] });

// Everything held about a player, table by table.
function held(e, id) {
  const q = (sql, ...a) => e.DB.raw.prepare(sql).get(...a).n;
  return {
    users: q('SELECT COUNT(*) n FROM users WHERE id = ?', id),
    sessions: q('SELECT COUNT(*) n FROM sessions WHERE user_id = ?', id),
    tokens: q('SELECT COUNT(*) n FROM connector_tokens WHERE user_id = ?', id),
    docs: q('SELECT COUNT(*) n FROM docs WHERE by = ?', id),
    verdicts: q('SELECT COUNT(*) n FROM verdicts WHERE user_id = ?', id),
    progress: q('SELECT COUNT(*) n FROM progress_inputs WHERE user_id = ?', id),
    leases: q('SELECT COUNT(*) n FROM leases WHERE user_id = ?', id),
    versions: q("SELECT COUNT(*) n FROM versions WHERE path LIKE ?", `data/users/${id}%`),
  };
}

test('accounts a restore brings back are found from before/after id lists and deleted with Delete my account’s statements', async () => {
  setClientForTests(() => ({ messages: { create: async () => pass() } }));
  const e = env();
  const ids = {};
  for (const who of ['ann', 'bob']) {
    const c = await signIn(e, who);
    ids[who] = (await (await call(e, c, 'GET', '/api/me')).json()).id;
    assert.equal((await call(e, c, 'POST', '/api/ada/judge', { quest: 'm1', text: 'My town is Lanternfall, and its welcome sign says hello.' })).status, 200);
    assert.equal((await call(e, c, 'PUT', '/api/db/doc', { path: `data/users/${ids[who]}/note`, value: { text: 'hi' } })).status, 200);
    assert.equal((await call(e, c, 'POST', '/api/connector')).status, 200);
    e.DB.raw.prepare('INSERT INTO leases (path, holder, user_id, expires_at) VALUES (?, ?, ?, ?)').run(`data/users/${ids[who]}/note`, 'tab', ids[who], Date.now() + 60_000);
  }
  const bobBefore = held(e, ids.bob);
  for (const k of ['users', 'sessions', 'tokens', 'docs', 'verdicts', 'leases']) assert.ok(held(e, ids.ann)[k] > 0, k);
  const bytesBefore = e.DB.raw.prepare("SELECT v FROM meta WHERE k = 'bytes'").get().v;

  // Ann deleted her account after the restore point: she is in the restored database but wasn't just before it.
  const dir = mkdtempSync(join(tmpdir(), 'bq-restore-'));
  const before = join(dir, 'before.json'), after = join(dir, 'after.json');
  // Eve signed in by email and has a link waiting; her account is keyed by her address's hash.
  const eveHash = 'a'.repeat(64);
  e.DB.raw.prepare("INSERT INTO users (id, provider, provider_id, name, created_at) VALUES ('ueve', 'email', ?, 'Eve', ?)").run(eveHash, Date.now() - 1000);
  e.DB.raw.prepare('INSERT INTO email_links (token_hash, address, addr_hash, expires_at) VALUES (?, ?, ?, ?)').run('h1', 'eve@example.com', eveHash, Date.now() + 60_000);
  e.DB.raw.prepare('INSERT INTO email_links (token_hash, address, addr_hash, expires_at) VALUES (?, ?, ?, ?)').run('h2', 'other@example.com', 'b'.repeat(64), Date.now() + 60_000);
  const row = id => ({ ...e.DB.raw.prepare('SELECT id, created_at, provider, provider_id FROM users WHERE id = ?').get(id) });
  const made = id => row(id).created_at;
  const restoredAt = Date.now();
  writeFileSync(before, JSON.stringify([{ results: [{ id: ids.bob, created_at: made(ids.bob) }], success: true, meta: {} }]));
  // Cat signed up after the restore: not in the list from before it either, but made after the restore point.
  writeFileSync(after, JSON.stringify([{ results: [row(ids.ann), row(ids.bob), row('ueve'), { id: 'ucat', created_at: restoredAt + 5000, provider: 'github', provider_id: '9' }], success: true, meta: {} }]));
  const revived = revivedIds(readIds(before), readIds(after), restoredAt);
  assert.deepEqual(revived, [ids.ann, 'ueve'].sort());
  const afterRows = readIds(after);
  e.DB.raw.exec(await deletionSql(revived.map(id => afterRows.get(id))));
  assert.equal(e.DB.raw.prepare("SELECT COUNT(*) n FROM users WHERE id = 'ueve'").get().n, 0);
  assert.deepEqual(e.DB.raw.prepare('SELECT token_hash FROM email_links').all().map(x => x.token_hash), ['h2'], 'her waiting link goes, nobody else’s');

  assert.deepEqual(held(e, ids.ann), { users: 0, sessions: 0, tokens: 0, docs: 0, verdicts: 0, progress: 0, leases: 0, versions: 0 });
  assert.deepEqual(held(e, ids.bob), bobBefore, 'nobody else is touched');
  assert.ok(e.DB.raw.prepare("SELECT v FROM meta WHERE k = 'bytes'").get().v < bytesBefore, 'the site byte count gives back her documents');
  assert.equal(await deletionSql([]), '');
  // Ids are checked before they go into SQL.
  writeFileSync(after, JSON.stringify([{ results: [{ id: "x'; DROP TABLE users; --", created_at: 1 }] }]));
  assert.throws(() => readIds(after), /unexpected id/);
});

test('MAINTENANCE shuts the API, sign-in and the connector before any cookie or token is read; no query runs', async () => {
  setClientForTests(() => ({ messages: { create: async () => pass() } }));
  const e = env(); const c = await signIn(e, 'ann');
  const id = (await (await call(e, c, 'GET', '/api/me')).json()).id;
  const token = (await (await call(e, c, 'POST', '/api/connector')).json()).token;
  // Both work before maintenance.
  assert.equal((await call(e, c, 'GET', '/api/account/export')).status, 200);
  const mcp = () => worker.fetch(new Request(BASE + '/mcp', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + token, 'mcp-protocol-version': '2025-11-25' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'get_profile', arguments: {} } }) }), e);
  assert.equal((await mcp()).status, 200);

  e.MAINTENANCE = '1';
  const queries = []; const prepare = e.DB.prepare.bind(e.DB), batch = e.DB.batch.bind(e.DB);
  e.DB.prepare = sql => { queries.push(sql); return prepare(sql); };
  e.DB.batch = s => { queries.push('batch'); return batch(s); };
  const asked = [];
  e.ASSETS = { fetch: async r => { asked.push(new URL(r.url || r).pathname); return new Response('asset'); } };
  try {
    const answers = [
      await call(e, c, 'GET', '/api/account/export'),
      await call(e, c, 'PUT', '/api/db/doc', { path: `data/users/${id}/note`, value: { text: 'hi' } }),
      await call(e, c, 'POST', '/api/ada/judge', { quest: 'm1', text: 'My town is Lanternfall, and its welcome sign says hello.' }),
      await call(e, c, 'POST', '/api/account/delete'),
      await call(e, c, 'POST', '/auth/logout'),
      await worker.fetch(new Request(`${BASE}/auth/dev?as=bob&name=bob`), e),
      // Email sign-in: asking for a link, and using one (local development has email sign-in on).
      await worker.fetch(new Request(BASE + '/auth/email', { method: 'POST', headers: { origin: BASE, 'content-type': 'application/x-www-form-urlencoded' }, body: 'email=ann%40example.com' }), e),
      await worker.fetch(new Request(BASE + '/auth/email/link', { method: 'POST', headers: { origin: BASE, 'content-type': 'application/x-www-form-urlencoded' }, body: 't=' + 'A'.repeat(43) }), e),
      await worker.fetch(new Request(BASE + '/auth/email/link'), e),
      await mcp(),
    ];
    for (const r of answers) { assert.equal(r.status, 503); assert.equal((await r.json()).code, 'maintenance'); }
    const home = await worker.fetch(new Request(BASE + '/', { headers: { cookie: c } }), e);
    assert.equal(home.status, 503); assert.match(await home.text(), /Down for maintenance/);
    assert.equal((await worker.fetch(new Request(BASE + '/art/logo.png', { headers: { cookie: c } }), e)).status, 200, 'static files still load');
    assert.equal((await worker.fetch(new Request(BASE + '/privacy'), e)).status, 200);
    assert.deepEqual(asked, ['/art/logo.png'], 'the game file is not served');
  } finally { e.DB.prepare = prepare; e.DB.batch = batch; }
  assert.deepEqual(queries, [], 'nothing reads or writes the database');
  assert.equal(e.DB.raw.prepare('SELECT COUNT(*) n FROM verdicts').get().n, 0);
});

test('the revived list is shown for checking against the incident, and --exclude keeps accounts the bad write deleted', () => {
  const dir = mkdtempSync(join(tmpdir(), 'bq-restore-'));
  const before = join(dir, 'before.json'), after = join(dir, 'after.json');
  const at = '2026-12-24T09:30:00Z', t0 = Date.parse(at);
  writeFileSync(before, JSON.stringify([{ results: [{ id: 'ukeep', created_at: t0 - 9e6 }], success: true }]));
  // uleft deleted their account after the restore point; uwiped was deleted by the bad write itself.
  writeFileSync(after, JSON.stringify([{ results: [{ id: 'ukeep', created_at: t0 - 9e6 }, { id: 'uleft', created_at: t0 - 5e6 }, { id: 'uwiped', created_at: t0 - 1e6 }], success: true }]));
  const script = fileURLToPath(new URL('../scripts/revived-accounts.mjs', import.meta.url));
  const run = (...extra) => spawnSync(process.execPath, [script, at, before, after, ...extra], { encoding: 'utf8' });

  let r = run();
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stderr, /^2 account\(s\) came back/);
  assert.match(r.stderr, new RegExp(`uleft  made ${new Date(t0 - 5e6).toISOString()}`));
  assert.match(r.stderr, /uwiped  made/); assert.match(r.stderr, /Check these against the incident/);
  assert.match(r.stdout, /'uleft'/); assert.match(r.stdout, /'uwiped'/); assert.doesNotMatch(r.stdout, /'ukeep'/);

  r = run('--exclude', 'uwiped');
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stderr, /^1 account\(s\) came back/); assert.match(r.stderr, /Excluded: uwiped/);
  assert.match(r.stdout, /'uleft'/); assert.doesNotMatch(r.stdout, /uwiped/);

  r = run('--exclude', 'uwiped,uleft');
  assert.equal(r.stdout, ''); assert.match(r.stderr, /^0 account\(s\)/);

  assert.notEqual(run('--exclude', "x'--").status, 0, 'excluded ids are checked too');
  assert.notEqual(run('--exclude').status, 0);
  assert.deepEqual(parseArgs([at, before, after, '--exclude', 'a, b', '--exclude', 'c']).exclude, new Set(['a', 'b', 'c']));
});
