// After a restore: the accounts it brought back are found and deleted again (scripts/revived-accounts.mjs).
process.env.TZ = 'UTC';
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { makeD1 } from './d1.mjs';
import worker from '../src/worker.js';
import { setClientForTests } from '../src/ada.js';
import { deletionSql, readIds, revivedIds } from '../scripts/revived-accounts.mjs';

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
  const made = id => e.DB.raw.prepare('SELECT created_at FROM users WHERE id = ?').get(id).created_at;
  const restoredAt = Date.now();
  writeFileSync(before, JSON.stringify([{ results: [{ id: ids.bob, created_at: made(ids.bob) }], success: true, meta: {} }]));
  // Cat signed up after the restore: not in the list from before it either, but made after the restore point.
  writeFileSync(after, JSON.stringify([{ results: [{ id: ids.ann, created_at: made(ids.ann) }, { id: ids.bob, created_at: made(ids.bob) }, { id: 'ucat', created_at: restoredAt + 5000 }], success: true, meta: {} }]));
  const revived = revivedIds(readIds(before), readIds(after), restoredAt);
  assert.deepEqual(revived, [ids.ann]);
  e.DB.raw.exec(await deletionSql(revived));

  assert.deepEqual(held(e, ids.ann), { users: 0, sessions: 0, tokens: 0, docs: 0, verdicts: 0, progress: 0, leases: 0, versions: 0 });
  assert.deepEqual(held(e, ids.bob), bobBefore, 'nobody else is touched');
  assert.ok(e.DB.raw.prepare("SELECT v FROM meta WHERE k = 'bytes'").get().v < bytesBefore, 'the site byte count gives back her documents');
  assert.equal(await deletionSql([]), '');
  // Ids are checked before they go into SQL.
  writeFileSync(after, JSON.stringify([{ results: [{ id: "x'; DROP TABLE users; --", created_at: 1 }] }]));
  assert.throws(() => readIds(after), /unexpected id/);
});
