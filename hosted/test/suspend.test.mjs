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

test('a suspended player’s name is withheld from everyone else, and the page’s name lookups read it as unknown', async () => {
  const e = env(); const { boss, ann, bob, annId, bobId } = await world(e);
  const names = async c => await j(call(e, c, 'POST', '/api/profiles', { ids: [annId, bobId] }));
  assert.equal((await names(bob))[annId].name, 'ann');
  await suspend(e, boss, annId);
  assert.deepEqual(await names(bob), { [annId]: { name: '' }, [bobId]: { name: 'bob' } }, 'like an id nobody has');
  assert.equal((await names(boss))[annId].name, '', 'the owner too (the Beta list carries its own names)');
  assert.equal((await names(ann))[annId].name, 'ann', 'she still gets her own');
  await unsuspend(e, boss, { id: annId });
  assert.equal((await names(bob))[annId].name, 'ann');
});

test('a hidden record reads exactly like one never written (version 0), and watchers see it go and come back', async () => {
  const e = env(); const { boss, bob, annId } = await world(e);
  const never = await j(call(e, bob, 'GET', '/api/db/doc?path=square/u-never'));
  const sub = { id: 'd', kind: 'doc', path: 'square/' + annId, v: -1 };
  const v1 = (await j(call(e, bob, 'POST', '/api/db/watch', { subs: [sub] }))).changes[0].v;
  assert.ok(v1 > 0);
  await suspend(e, boss, annId);
  assert.deepEqual(await j(call(e, bob, 'GET', '/api/db/doc?path=square/' + annId)), never);
  const gone = (await j(call(e, bob, 'POST', '/api/db/watch', { subs: [{ ...sub, v: v1 }] }))).changes[0];
  assert.deepEqual(gone, { id: 'd', v: 0, exists: false, value: null }, 'the change comes through, at version 0');
  assert.equal((await j(call(e, bob, 'POST', '/api/db/watch', { subs: [{ ...sub, v: 0 }] }))).changes.length, 0, 'and isn’t sent again every poll');
  await unsuspend(e, boss, { id: annId });
  const back = (await j(call(e, bob, 'POST', '/api/db/watch', { subs: [{ ...sub, v: 0 }] }))).changes[0];
  assert.ok(back.v > 0 && back.exists === true, 'the real version comes back, so the watcher sees it return');
});

test('hidden records are left out before a collection read’s row limit, so they can’t push visible ones out', async () => {
  const e = env(); const { boss, bob, bobId } = await world(e);
  const ins = e.DB.raw.prepare("INSERT INTO users (id, provider, provider_id, name, created_at) VALUES (?, 'dev', ?, 'x', 0)");
  const sus = e.DB.raw.prepare("INSERT INTO suspensions (provider, provider_id, reason, at) VALUES ('dev', ?, '', 0)");
  const doc = e.DB.raw.prepare("INSERT INTO docs (path, parent, value, seq, by) VALUES (?, 'square', '{}', 1, ?)");
  e.DB.raw.exec('BEGIN');
  for (let i = 0; i < 2100; i++) { const id = 'a' + String(i).padStart(5, '0'); ins.run(id, id); sus.run(id); doc.run('square/' + id, id); }
  e.DB.raw.exec('COMMIT');
  assert.ok('a' < bobId[0], 'the hidden ids sort first');
  const ids = await colIds(e, boss, 'square');
  assert.ok(ids.includes(bobId), 'Bob’s post is still read');
  assert.ok(!ids.some(id => id.startsWith('a0')));
  const w = (await j(call(e, boss, 'POST', '/api/db/watch', { subs: [{ id: 'c', kind: 'col', path: 'square', v: -1 }] }))).changes[0];
  assert.ok(w.docs.some(d => d.id === bobId));
  void bob;
});

test('signing in while suspended keeps the name; once lifted, the provider’s name applies again', async () => {
  const e = env(); const { boss, annId } = await world(e);
  await suspend(e, boss, annId);
  const r = await worker.fetch(new Request(`${BASE}/auth/dev?as=ann&name=Renamed`), e);
  assert.equal(r.status, 302, 'sign-in still works');
  const name = () => e.DB.raw.prepare('SELECT name FROM users WHERE id = ?').get(annId).name;
  assert.equal(name(), 'ann');
  await unsuspend(e, boss, { id: annId });
  await worker.fetch(new Request(`${BASE}/auth/dev?as=ann&name=Renamed`), e);
  assert.equal(name(), 'Renamed');
});

// A suspension that lands after a request passed the check, just before its write.
function landBefore(e, match, annId) {
  const prepare = e.DB.prepare.bind(e.DB), batch = e.DB.batch.bind(e.DB); let done = false;
  const land = () => { if (!done) { done = true; e.DB.raw.prepare("INSERT INTO suspensions (provider, provider_id, reason, at) SELECT provider, provider_id, 'late', 1 FROM users WHERE id = ?").run(annId); } };
  if (match === 'batch') e.DB.batch = async list => { land(); return batch(list); };
  else e.DB.prepare = sql => { if (match(sql)) land(); return prepare(sql); };
  return () => done;
}

test('in flight: a save that passed the check before a suspension landed writes nothing, and says suspended', async () => {
  const e = env(); const { ann, annId } = await world(e);
  const bytes = () => e.DB.raw.prepare("SELECT v FROM meta WHERE k = 'bytes'").get().v, b0 = bytes();
  const landed = landBefore(e, 'batch', annId);
  const r = await call(e, ann, 'PUT', '/api/db/doc', { path: 'square/' + annId, value: { from: 'late' } });
  assert.ok(landed());
  assert.equal(r.status, 403); assert.equal((await r.json()).code, 'suspended');
  assert.equal(e.DB.raw.prepare('SELECT value FROM docs WHERE path = ?').get('square/' + annId).value, '{"from":"ann"}');
  assert.equal(bytes(), b0, 'nothing counted');
});

test('in flight: a lease that passed the check before a suspension landed is not taken', async () => {
  const { LEASE_SQL } = await import('../src/store.js');
  const e = env(); const { ann, annId } = await world(e);
  const landed = landBefore(e, sql => sql === LEASE_SQL.take, annId);
  const r = await call(e, ann, 'POST', '/api/db/acquire', { path: 'members/' + annId, holder: 'tab' });
  assert.ok(landed());
  assert.equal(r.status, 403); assert.equal((await r.json()).code, 'suspended');
  assert.equal(e.DB.raw.prepare('SELECT COUNT(*) AS n FROM leases').get().n, 0);
});

test('in flight: a verdict that passed the check before a suspension landed is not recorded', async () => {
  const e = env(); const { ann, annId } = await world(e);
  const before = e.DB.raw.prepare('SELECT COUNT(*) AS n FROM verdicts').get().n;
  const landed = landBefore(e, sql => sql.startsWith('INSERT INTO verdicts'), annId);
  const r = await call(e, ann, 'POST', '/api/ada/judge', { quest: 'm1', text: 'My town is Lanternfall again.' });
  assert.ok(landed());
  assert.equal(r.status, 403); assert.equal((await r.json()).code, 'suspended');
  assert.equal(e.DB.raw.prepare('SELECT COUNT(*) AS n FROM verdicts').get().n, before);
});

test('a second owner can’t be suspended either', async () => {
  const e = env({ OWNERS: 'dev:boss,dev:boss2' }); const { boss } = await world(e);
  const other = await signIn(e, 'boss2'), id = await me(e, other);
  const r = await suspend(e, boss, id);
  assert.equal(r.status, 400); assert.equal((await r.json()).code, 'owner');
  assert.equal(e.DB.raw.prepare('SELECT COUNT(*) AS n FROM suspensions').get().n, 0);
});

test('the filtered collection read and the guarded writes find rows by index', async () => {
  const { LIST_SQL, LEASE_SQL } = await import('../src/store.js');
  const e = env();
  for (const q of [LIST_SQL.public, LEASE_SQL.take]) {
    const n = Math.max(...(q.match(/\?\d+/g) || []).map(t => +t.slice(1)));
    const p = e.DB.raw.prepare('EXPLAIN QUERY PLAN ' + q).all(...Array(n).fill(null)).map(x => x.detail);
    assert.ok(!p.some(l => /^SCAN (docs|users|u|su|leases)\b/.test(l)), q + ' -> ' + p.join(' | '));
  }
});

test('the hosted connector: a suspended player’s token is refused before any tool runs, reads included', async () => {
  const e = env(); const { boss, ann, annId } = await world(e);
  const token = (await j(call(e, ann, 'POST', '/api/connector'))).token;
  assert.match(token, /^bqc_/);
  const seen = []; setClientForTests(() => ({ messages: { create: async p => { seen.push(p); return passReply(); } } }));
  const rpc = (method, params) => worker.fetch(new Request(BASE + '/mcp', { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', 'mcp-protocol-version': '2025-11-25', authorization: 'Bearer ' + token }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, ...(params ? { params } : {}) }) }), e);
  assert.equal((await rpc('tools/list')).status, 200, 'works before the suspension');
  await suspend(e, boss, annId);
  const count = sql => e.DB.raw.prepare(sql).get(annId).n;
  const before = { verdicts: count('SELECT COUNT(*) AS n FROM verdicts WHERE user_id = ?'), journal: count("SELECT COUNT(*) AS n FROM docs WHERE parent = 'data/users/' || ?"), usage: e.DB.raw.prepare("SELECT COALESCE(SUM(n), 0) AS n FROM usage WHERE key LIKE '%:dev:ann'").get().n };
  for (const [method, params] of [['tools/list'], ['tools/call', { name: 'get_profile', arguments: {} }], ['tools/call', { name: 'submit_work', arguments: { quest_id: 'm1', what_you_made: 'My town is Lanternfall, and its sign says hello.' } }]]) {
    const r = await rpc(method, params); const body = await r.json();
    assert.equal(r.status, 403, method); assert.equal(body.error.data.code, 'suspended', method); assert.match(body.error.message, /suspended/);
  }
  assert.equal(seen.length, 0, 'Ada was not asked');
  assert.deepEqual({ verdicts: count('SELECT COUNT(*) AS n FROM verdicts WHERE user_id = ?'), journal: count("SELECT COUNT(*) AS n FROM docs WHERE parent = 'data/users/' || ?"), usage: e.DB.raw.prepare("SELECT COALESCE(SUM(n), 0) AS n FROM usage WHERE key LIKE '%:dev:ann'").get().n }, before, 'no verdict, journal entry or count');
  // In the web game: no new token while suspended, but revoking the old one is allowed.
  const tokensCounted = () => e.DB.raw.prepare("SELECT COALESCE(SUM(n), 0) AS n FROM usage WHERE key = 'connector:dev:ann'").get().n, t0 = tokensCounted();
  const made = await call(e, ann, 'POST', '/api/connector');
  assert.equal(made.status, 403); assert.equal((await made.json()).code, 'suspended');
  assert.equal(tokensCounted(), t0, 'refused before the daily token count is taken');
  assert.equal(e.DB.raw.prepare('SELECT COUNT(*) AS n FROM connector_tokens WHERE user_id = ?').get(annId).n, 1, 'the old token is untouched');
  assert.equal((await call(e, ann, 'DELETE', '/api/connector')).status, 200);
  assert.equal(e.DB.raw.prepare('SELECT COUNT(*) AS n FROM connector_tokens WHERE user_id = ?').get(annId).n, 0, 'revoked');
});

// A body that arrives in one piece only when the server reads it; `onRead` runs at that moment.
const slowBody = (text, onRead) => { let sent = false; return new ReadableStream({ pull(ctl) { if (sent) return ctl.close(); sent = true; onRead(); ctl.enqueue(new TextEncoder().encode(text)); } }, { highWaterMark: 0 }); };
const slowCall = (e, cookie, path, body, onRead) => worker.fetch(new Request(BASE + path, { method: 'POST', duplex: 'half', headers: { cookie, 'x-bq': '1', 'content-type': 'application/json' }, body: slowBody(JSON.stringify(body), onRead) }), e);

test('suspending and lifting are writes like any other: refused once the request’s deadline has passed', async () => {
  const { WRITE_DEADLINE_MS } = await import('../src/http.js');
  const e = env(); const { boss, annId } = await world(e);
  const versions = () => e.DB.raw.prepare('SELECT path, seq FROM versions ORDER BY path').all().map(r => ({ ...r }));
  const v0 = versions(), now = Date.now;
  for (const body of [{ id: annId, on: true, reason: 'late' }, { id: annId, on: false }]) {
    let r;
    try { r = await slowCall(e, boss, '/api/owner/suspend', body, () => { const t = now() + WRITE_DEADLINE_MS + 1000; Date.now = () => t; }); }
    finally { Date.now = now; }
    assert.equal(r.status, 408); assert.equal((await r.json()).code, 'too_slow');
    assert.equal(e.DB.raw.prepare('SELECT COUNT(*) AS n FROM suspensions').get().n, 0);
    assert.deepEqual(versions(), v0, 'no revision moved');
  }
});

test('a new connector token isn’t made when a suspension lands between the check and the write', async () => {
  const e = env(); const { ann, annId } = await world(e);
  assert.equal((await call(e, ann, 'POST', '/api/connector')).status, 200);
  const hash = () => e.DB.raw.prepare('SELECT token_hash FROM connector_tokens WHERE user_id = ?').get(annId).token_hash, h0 = hash();
  const landed = landBefore(e, sql => sql.startsWith('INSERT INTO connector_tokens'), annId);
  const r = await call(e, ann, 'POST', '/api/connector');
  assert.ok(landed());
  assert.equal(r.status, 403); assert.equal((await r.json()).code, 'suspended');
  assert.equal(hash(), h0, 'the old token is neither replaced nor rotated');
});

test('Ada: a request whose body finishes arriving after a suspension takes no allowance and isn’t sent to Ada', async () => {
  const e = env(); const { ann, annId } = await world(e);
  const seen = []; setClientForTests(() => ({ messages: { create: async p => { seen.push(p); return passReply(); } } }));
  const used = () => e.DB.raw.prepare("SELECT COALESCE(SUM(n), 0) AS n FROM usage WHERE key LIKE '%:dev:ann' OR key = 'ada:all'").get().n, u0 = used();
  const land = () => e.DB.raw.prepare("INSERT OR IGNORE INTO suspensions (provider, provider_id, reason, at) SELECT provider, provider_id, 'late', 1 FROM users WHERE id = ?").run(annId);
  for (const [path, body] of [['/api/ada/judge', { quest: 'm1', text: 'My town is Lanternfall, again.' }], ['/api/ada/coach', { idea: 'an idea', open: ['m1'] }]]) {
    const r = await slowCall(e, ann, path, body, land);
    assert.equal(r.status, 403, path); assert.equal((await r.json()).code, 'suspended', path);
  }
  assert.equal(seen.length, 0, 'Ada was not asked'); assert.equal(used(), u0, 'nothing counted');
});

test('connector: once the deadline passes after the verdict is recorded, the journal entry is skipped', async () => {
  const { WRITE_DEADLINE_MS } = await import('../src/http.js');
  const e = env(); const { ann, annId } = await world(e);
  const token = (await j(call(e, ann, 'POST', '/api/connector'))).token;
  setClientForTests(() => ({ messages: { create: async () => passReply() } }));
  const verdicts = () => e.DB.raw.prepare('SELECT COUNT(*) AS n FROM verdicts WHERE user_id = ?').get(annId).n, v0 = verdicts();
  const journal = () => e.DB.raw.prepare("SELECT COUNT(*) AS n FROM docs WHERE parent = 'data/users/' || ?").get(annId).n, j0 = journal();
  // The clock jumps past the deadline as soon as the verdict row is written.
  const prepare = e.DB.prepare.bind(e.DB), now = Date.now;
  e.DB.prepare = sql => { const s = prepare(sql); if (!sql.startsWith('INSERT INTO verdicts')) return s; return { bind: (...a) => { const b = s.bind(...a); return { first: async () => { const r = await b.first(); const t = now() + WRITE_DEADLINE_MS + 1000; Date.now = () => t; return r; } }; } }; };
  let r;
  try {
    r = await worker.fetch(new Request(BASE + '/mcp', { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', 'mcp-protocol-version': '2025-11-25', authorization: 'Bearer ' + token }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'submit_work', arguments: { quest_id: 'm1', what_you_made: 'My town is Lanternfall, and its sign says hello again.' } } }) }), e);
  } finally { Date.now = now; e.DB.prepare = prepare; }
  const out = (await r.json()).result;
  assert.equal(verdicts(), v0 + 1, 'the verdict is recorded');
  assert.equal(journal(), j0, 'no journal entry after the deadline');
  assert.match(out.content[0].text, /no time left to save its entry/);
});

test('after a restore, the saved suspensions are put back exactly, by checked SQL', async () => {
  const { readSuspensions, suspensionSql } = await import('../scripts/restore-suspensions.mjs');
  const { mkdtempSync, writeFileSync } = await import('node:fs'); const { tmpdir } = await import('node:os'); const { join } = await import('node:path');
  const { spawnSync } = await import('node:child_process'); const { fileURLToPath } = await import('node:url');
  const e = env(); const { boss, ann, annId, bobId } = await world(e);
  // Just before the restore: Ann suspended (with a quote in the reason), and Cat, whose account was then deleted.
  await suspend(e, boss, annId, "it's spam");
  const cat = await signIn(e, 'cat'); await suspend(e, boss, await me(e, cat), 'x');
  assert.equal((await call(e, cat, 'POST', '/api/account/delete', { confirm: 'delete my account' })).status, 200);
  const dir = mkdtempSync(join(tmpdir(), 'bq-susp-')), file = join(dir, 'suspensions-before.json');
  const saved = e.DB.raw.prepare('SELECT * FROM suspensions ORDER BY provider_id').all().map(r => ({ ...r }));
  writeFileSync(file, JSON.stringify([{ results: saved, success: true, meta: {} }]));
  // The restore rolls the table back: neither of those, and Bob's suspension, lifted after the restore point, is back.
  e.DB.raw.exec('DELETE FROM suspensions');
  e.DB.raw.prepare("INSERT INTO suspensions (provider, provider_id, reason, at) VALUES ('dev', 'bob', 'old', 1)").run();
  e.DB.raw.exec(suspensionSql(readSuspensions(file)));
  assert.deepEqual(e.DB.raw.prepare('SELECT * FROM suspensions ORDER BY provider_id').all().map(r => ({ ...r })), saved);
  assert.equal((await call(e, ann, 'PUT', '/api/db/doc', { path: 'square/' + annId, value: { x: 1 } })).status, 403);
  void bobId;
  // Anything unexpected stops it before any SQL is written.
  for (const bad of [{ provider_id: "x'); DROP TABLE users; --" }, { provider: 'Dev' }, { reason: 'a\nb' }, { reason: 'x'.repeat(201) }, { at: 1.5 }, { at: '1' }]) {
    writeFileSync(file, JSON.stringify([{ results: [{ ...saved[0], ...bad }] }]));
    assert.throws(() => readSuspensions(file), JSON.stringify(bad));
  }
  // The command line: SQL on stdout, a count on stderr; a bad file exits 2 with nothing on stdout.
  const script = fileURLToPath(new URL('../scripts/restore-suspensions.mjs', import.meta.url));
  writeFileSync(file, JSON.stringify([{ results: saved }]));
  let r = spawnSync(process.execPath, [script, file], { encoding: 'utf8' });
  assert.equal(r.status, 0); assert.match(r.stdout, /^DELETE FROM suspensions;\nINSERT OR IGNORE INTO suspensions/); assert.match(r.stdout, /'it''s spam'/); assert.match(r.stderr, /^2 suspension\(s\)/);
  writeFileSync(file, JSON.stringify([{ results: [{ ...saved[0], provider: 'Dev' }] }]));
  r = spawnSync(process.execPath, [script, file], { encoding: 'utf8' });
  assert.equal(r.status, 2); assert.equal(r.stdout, '');
});
