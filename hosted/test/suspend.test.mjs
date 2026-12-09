// Owner account suspension (suspend.js): owner only, keyed by sign-in, writes refused, public records hidden from
// everyone else at read time, kept across deleting the account, and in the player's own download.
process.env.TZ = 'UTC';
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeD1 } from './d1.mjs';
import worker from '../src/worker.js';
import { setClientForTests } from '../src/ada.js';
import { publicCollections, SUSPEND_SQL } from '../src/suspend.js';
import CAPS from '../../web/capabilities.json' with { type: 'json' };

const BASE = 'http://localhost:8787';
const env = (extra = {}) => ({ DB: makeD1(), DEV_LOGIN: '1', OWNERS: 'dev:boss', ADMINS: 'dev:adm', ASSETS: { fetch: async () => new Response('<game>') }, ANTHROPIC_API_KEY: 'test-key', ADA_MODEL: 'claude-haiku-5-5', ...extra });
async function signIn(e, as) {
  const r = await worker.fetch(new Request(`${BASE}/auth/dev?as=${as}&name=${as}`), e);
  assert.equal(r.status, 302);
  return r.headers.get('set-cookie').split(';')[0];
}
const call = (e, cookie, method, path, body, headers = { 'x-bq': '1' }) => worker.fetch(new Request(BASE + path, { method, headers: { cookie, ...headers, ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined }), e);
const j = async r => (await r).json();
const me = async (e, c) => (await j(call(e, c, 'GET', '/api/me'))).id;
const suspend = (e, boss, id, reason) => call(e, boss, 'POST', '/api/owner/suspend', { id, on: true, reason });
const unsuspend = (e, boss, target) => call(e, boss, 'POST', '/api/owner/suspend', { ...target, on: false });
const passReply = () => ({ stop_reason: 'end_turn', model: 'claude-haiku-5-5', usage: { input_tokens: 1, output_tokens: 1 }, content: [{ type: 'text', text: '{"checks":[true,true,true],"verdict":"pass","feedback":"ok","quote":""}' }] });
const coachReply = () => ({ stop_reason: 'end_turn', model: 'claude-haiku-5-5', usage: {}, content: [{ type: 'text', text: '{"pitch":"p","encouragement":"e","questions":[],"first_step":"f","quests":[]}' }] });

// Ann has public records in every public collection, and a private one.
async function world(e) {
  const boss = await signIn(e, 'boss'), ann = await signIn(e, 'ann'), bob = await signIn(e, 'bob');
  const annId = await me(e, ann), bobId = await me(e, bob);
  setClientForTests(() => ({ messages: { create: async () => passReply() } }));
  assert.equal((await call(e, ann, 'POST', '/api/ada/judge', { quest: 'm1', text: 'My town is Lanternfall.' })).status, 200); // players/<ann>
  for (const c of ['square', 'cheers', 'guilds', 'members', 'asks', 'thanks']) {
    assert.equal((await call(e, ann, 'PUT', '/api/db/doc', { path: `${c}/${annId}`, value: { from: 'ann' } })).status, 200, c);
  }
  await call(e, ann, 'PUT', '/api/db/doc', { path: `data/users/${annId}/town`, value: { name: 'Lanternfall' } });
  await call(e, bob, 'PUT', '/api/db/doc', { path: 'square/' + bobId, value: { from: 'bob' } });
  return { boss, ann, bob, annId, bobId };
}
const PUBLIC = ['players', 'square', 'cheers', 'guilds', 'members', 'asks', 'thanks'];
const colIds = async (e, c, path) => (await j(call(e, c, 'GET', '/api/db/col?path=' + path))).docs.map(d => d.id);
const docExists = async (e, c, path) => (await j(call(e, c, 'GET', '/api/db/doc?path=' + path))).exists;

test('the public collections are the ones each player writes their own record in, for everyone to read', () => {
  assert.deepEqual([...publicCollections(CAPS.db.rules)].sort(), [...PUBLIC].sort());
});

test('only the owner can suspend, list or lift, from our own page; an owner cannot be suspended', async () => {
  const e = env(); const { boss, ann, annId } = await world(e); const adm = await signIn(e, 'adm');
  for (const who of [ann, adm]) {
    assert.equal((await suspend(e, who, annId)).status, 403);
    assert.equal((await call(e, who, 'GET', '/api/owner/suspensions')).status, 403);
    assert.equal((await unsuspend(e, who, { id: annId })).status, 403);
  }
  assert.equal((await call(e, boss, 'POST', '/api/owner/suspend', { id: annId, on: true }, {})).status, 403, 'needs the page header');
  assert.equal(e.DB.raw.prepare('SELECT COUNT(*) AS n FROM suspensions').get().n, 0);
  assert.equal((await suspend(e, boss, await me(e, boss))).status, 400, 'not the owner themselves');
  assert.equal((await suspend(e, boss, 'u-nobody')).status, 404);
  assert.equal((await suspend(e, boss, annId, 'spam')).status, 200);
  const list = (await j(call(e, boss, 'GET', '/api/owner/suspensions'))).suspended;
  assert.deepEqual(list.map(x => [x.key, x.id, x.name, x.reason]), [['dev:ann', annId, 'ann', 'spam']]);
});

test('a suspended player can read, download and see the notice, but every write is refused before any count or model call', async () => {
  const e = env(); const { boss, ann, annId } = await world(e);
  const seen = []; setClientForTests(() => ({ messages: { create: async p => { seen.push(p); return coachReply(); } } }));
  assert.equal((await suspend(e, boss, annId, 'spam')).status, 200);
  const used = () => e.DB.raw.prepare("SELECT COALESCE(SUM(n), 0) AS n FROM usage WHERE key LIKE '%:dev:ann'").get().n;
  const before = used();
  const writes = [
    ['PUT', '/api/db/doc', { path: 'square/' + annId, value: { from: 'ann again' } }],
    ['PUT', '/api/db/doc', { path: `data/users/${annId}/town`, value: { name: 'x' } }],
    ['POST', '/api/db/acquire', { path: 'members/' + annId, holder: 'tab' }],
    ['POST', '/api/ada/judge', { quest: 'm1', text: 'again' }],
    ['POST', '/api/ada/coach', { idea: 'an idea', open: ['m1'] }],
  ];
  for (const [m, p, b] of writes) {
    const r = await call(e, ann, m, p, b); const out = await r.json();
    assert.equal(r.status, 403, p); assert.equal(out.code, 'suspended', p); assert.match(out.message, /suspended/);
  }
  assert.equal(seen.length, 0, 'Ada was not asked'); assert.equal(used(), before, 'nothing counted');
  assert.deepEqual((await j(call(e, ann, 'GET', '/api/db/doc?path=square/' + annId))).value, { from: 'ann' }, 'the save did not happen');
  // Reads, the notice and their own records still work.
  const m = await j(call(e, ann, 'GET', '/api/me'));
  assert.equal(m.suspended.reason, 'spam'); assert.ok(m.suspended.at > 0);
  assert.equal((await j(call(e, boss, 'GET', '/api/me'))).suspended, null);
  assert.equal(await docExists(e, ann, `data/users/${annId}/town`), true);
  assert.equal((await call(e, ann, 'GET', '/api/account/export')).status, 200);
  // A local fake judge is refused too.
  const local = env({ ADA_FAKE: '1' }); const w2 = await world(local); await suspend(local, w2.boss, w2.annId);
  assert.equal((await call(local, w2.ann, 'POST', '/api/ada/judge', { quest: 'm1', text: 'x' })).status, 403);
});

test('their public records are hidden from everyone else on every read path, and still shown to them', async () => {
  const e = env(); const { boss, ann, bob, annId, bobId } = await world(e);
  // Bob's open page holds the current revision of each collection and of each of Ann's records.
  const subs = PUBLIC.flatMap(c => [{ id: 'c-' + c, kind: 'col', path: c, v: -1 }, { id: 'd-' + c, kind: 'doc', path: `${c}/${annId}`, v: -1 }]);
  const first = (await j(call(e, bob, 'POST', '/api/db/watch', { subs }))).changes;
  for (const c of PUBLIC) assert.ok(first.find(x => x.id === 'c-' + c).docs.some(d => d.id === annId), c);
  const held = subs.map(s => ({ ...s, v: first.find(x => x.id === s.id).v }));
  assert.equal((await suspend(e, boss, annId)).status, 200);
  const after = (await j(call(e, bob, 'POST', '/api/db/watch', { subs: held }))).changes;
  for (const c of PUBLIC) {
    const col = after.find(x => x.id === 'c-' + c), doc = after.find(x => x.id === 'd-' + c);
    assert.ok(col, c + ': an open page is told the collection changed');
    assert.ok(!col.docs.some(d => d.id === annId), c + ': gone from the watch');
    assert.ok(doc && doc.exists === false && doc.value === null, c + ': her record reads as absent');
    assert.ok(!(await colIds(e, bob, c)).includes(annId), c + ': gone from a collection get');
    assert.equal(await docExists(e, bob, `${c}/${annId}`), false, c + ': gone from a document get');
    assert.equal(await docExists(e, boss, `${c}/${annId}`), false, c + ': the owner sees what everyone else sees');
    // She still sees her own.
    assert.ok((await colIds(e, ann, c)).includes(annId), c + ': she still sees hers');
    assert.equal(await docExists(e, ann, `${c}/${annId}`), true, c);
  }
  const annWatch = (await j(call(e, ann, 'POST', '/api/db/watch', { subs: [{ id: 's', kind: 'col', path: 'square', v: -1 }] }))).changes[0];
  assert.ok(annWatch.docs.some(d => d.id === annId));
  assert.ok((await colIds(e, bob, 'square')).includes(bobId), 'others are untouched');
  // Lifting it brings everything back, and open pages are told.
  const held2 = subs.map(s => ({ ...s, v: after.find(x => x.id === s.id).v }));
  assert.equal((await unsuspend(e, boss, { id: annId })).status, 200);
  const back = (await j(call(e, bob, 'POST', '/api/db/watch', { subs: held2 }))).changes;
  for (const c of PUBLIC) {
    assert.ok(back.find(x => x.id === 'c-' + c).docs.some(d => d.id === annId), c + ': back in the watch');
    assert.equal(back.find(x => x.id === 'd-' + c).exists, true, c);
    assert.equal(await docExists(e, bob, `${c}/${annId}`), true, c);
  }
  assert.equal((await call(e, ann, 'PUT', '/api/db/doc', { path: 'square/' + annId, value: { from: 'ann, back' } })).status, 200, 'writes work again');
  assert.equal((await j(call(e, ann, 'GET', '/api/me'))).suspended, null);
});

test('a suspension follows the sign-in: deleting the account keeps it, and a new account comes back suspended', async () => {
  const e = env(); const { boss, ann, bob, annId } = await world(e);
  await suspend(e, boss, annId, 'spam');
  assert.equal((await call(e, ann, 'POST', '/api/account/delete', { confirm: 'delete my account' })).status, 200, 'a suspended player can delete');
  assert.equal(e.DB.raw.prepare("SELECT COUNT(*) AS n FROM suspensions WHERE provider = 'dev' AND provider_id = 'ann'").get().n, 1, 'the row stays');
  const list = (await j(call(e, boss, 'GET', '/api/owner/suspensions'))).suspended;
  assert.deepEqual(list.map(x => [x.key, x.id, x.name]), [['dev:ann', null, null]], 'listed by sign-in once the account is gone');
  const again = await signIn(e, 'ann'), newId = await me(e, again);
  assert.notEqual(newId, annId);
  assert.equal((await j(call(e, again, 'GET', '/api/me'))).suspended.reason, 'spam');
  assert.equal((await call(e, again, 'PUT', '/api/db/doc', { path: 'square/' + newId, value: { x: 1 } })).status, 403);
  // A record the new account somehow has (written before the suspension, say) is hidden from others too.
  e.DB.raw.prepare("INSERT INTO docs (path, parent, value, seq, by) VALUES (?, 'asks', '{}', 1, ?)").run('asks/' + newId, newId);
  assert.ok(!(await colIds(e, bob, 'asks')).includes(newId));
  // Lifted by the sign-in key, as the list gives it, after the old account is gone.
  assert.equal((await unsuspend(e, boss, { key: 'dev:ann' })).status, 200);
  assert.equal((await call(e, again, 'PUT', '/api/db/doc', { path: 'square/' + newId, value: { x: 1 } })).status, 200);
  assert.ok((await colIds(e, bob, 'asks')).includes(newId));
});

test('the download includes the player’s own suspension, and nobody else’s', async () => {
  const e = env(); const { boss, ann, bob, annId } = await world(e);
  assert.equal((await j(call(e, ann, 'GET', '/api/account/export'))).suspension, null);
  await suspend(e, boss, annId, 'posted spam links');
  const out = await j(call(e, ann, 'GET', '/api/account/export'));
  assert.equal(out.suspension.reason, 'posted spam links'); assert.match(out.suspension.at, /^\d{4}-\d\d-\d\dT/);
  assert.equal((await j(call(e, bob, 'GET', '/api/account/export'))).suspension, null);
});

test('the reason is short plain text, and the player lookup reads one row by key', async () => {
  const e = env(); const { boss, annId } = await world(e);
  await suspend(e, boss, annId, 'line\nbreak ' + 'x'.repeat(400));
  const r = e.DB.raw.prepare('SELECT reason FROM suspensions').get().reason;
  assert.equal(r.length, 200); assert.ok(!/\n/.test(r));
  const plan = e.DB.raw.prepare('EXPLAIN QUERY PLAN ' + SUSPEND_SQL.ofUser).all(null, null).map(x => x.detail).join(' | ');
  assert.ok(!/^SCAN /m.test(plan.split(' | ').join('\n')), plan);
  for (const q of [SUSPEND_SQL.ids, SUSPEND_SQL.list]) {
    const p = e.DB.raw.prepare('EXPLAIN QUERY PLAN ' + q).all().map(x => x.detail);
    assert.ok(!p.some(l => /^SCAN u\b/.test(l)), 'users found by index: ' + p.join(' | '));
  }
});

test('the privacy page says what a suspension keeps, and that deleting the account keeps it', async () => {
  const page = await (await worker.fetch(new Request(BASE + '/privacy'), env())).text();
  assert.match(page, /If your account is suspended/);
  assert.match(page, /Deleting your account doesn't remove it/);
  assert.match(page, /A suspension, if there is one, stays/);
});
