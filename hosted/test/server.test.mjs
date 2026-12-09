import test from 'node:test';
import assert from 'node:assert/strict';
import { makeD1 } from './d1.mjs';
import worker from '../src/worker.js';
import { setClientForTests } from '../src/ada.js';

const BASE = 'http://localhost:8787';
function env(extra = {}) {
  return { DB: makeD1(), DEV_LOGIN: '1', ASSETS: { fetch: async () => new Response('<game>') }, ANTHROPIC_API_KEY: 'test-key', ADA_MODEL: 'claude-haiku-5-5', ...extra };
}
async function signIn(e, as, base = BASE) {
  const r = await worker.fetch(new Request(`${base}/auth/dev?as=${as}&name=${as}`), e);
  assert.equal(r.status, 302);
  return r.headers.get('set-cookie').split(';')[0];
}
const call = (e, cookie, method, path, body, headers = { 'x-bq': '1' }) => worker.fetch(new Request(BASE + path, { method, headers: { cookie, ...headers, ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined }), e);
const me = async (e, c) => (await (await call(e, c, 'GET', '/api/me')).json()).id;

test('dev sign-in is refused without DEV_LOGIN, and off localhost even with it', async () => {
  const e = env({ DEV_LOGIN: '0' });
  assert.equal((await worker.fetch(new Request(BASE + '/auth/dev?as=x'), e)).status, 404);
  const e2 = env();
  assert.equal((await worker.fetch(new Request('https://quest.example.com/auth/dev?as=x'), e2)).status, 404);
});

test('signed out: the API refuses and / shows the landing page, not the game', async () => {
  const e = env();
  assert.equal((await call(e, '', 'GET', '/api/me')).status, 401);
  const page = await (await worker.fetch(new Request(BASE + '/'), e)).text();
  assert.match(page, /Builder Quest/);
  assert.doesNotMatch(page, /<game>/);
  const c = await signIn(e, 'ann');
  assert.equal(await (await worker.fetch(new Request(BASE + '/', { headers: { cookie: c } }), e)).text(), '<game>');
});

test('a forged or expired session is signed out', async () => {
  const e = env();
  assert.equal((await call(e, 'bq_session=forged', 'GET', '/api/me')).status, 401);
  const c = await signIn(e, 'ann');
  e.DB.raw.exec('UPDATE sessions SET expires_at = 0');
  assert.equal((await call(e, c, 'GET', '/api/me')).status, 401);
});

test('writes need the custom header (no cross-site posts)', async () => {
  const e = env(); const c = await signIn(e, 'ann'); const id = await me(e, c);
  const r = await call(e, c, 'PUT', '/api/db/doc', { path: 'players/' + id, value: { xp: 1 } }, {});
  assert.equal(r.status, 403);
});

test('players write their own documents and not each other’s', async () => {
  const e = env(); const ann = await signIn(e, 'ann'), bob = await signIn(e, 'bob');
  const annId = await me(e, ann), bobId = await me(e, bob);
  assert.notEqual(annId, bobId);
  assert.equal((await call(e, ann, 'PUT', '/api/db/doc', { path: 'square/' + annId, value: { items: [1] } })).status, 200);
  assert.equal((await call(e, ann, 'PUT', '/api/db/doc', { path: 'square/' + bobId, value: { items: ['forged'] } })).status, 403);
  assert.equal((await call(e, ann, 'PUT', '/api/db/doc', { path: 'hidden/square', value: { keys: [] } })).status, 403);
  assert.equal((await call(e, ann, 'PUT', `/api/db/doc`, { path: `data/users/${bobId}/town`, value: { name: 'x' } })).status, 403);
  assert.equal((await call(e, ann, 'GET', `/api/db/doc?path=data/users/${bobId}/town`)).status, 403);
  const got = await (await call(e, bob, 'GET', '/api/db/doc?path=square/' + annId)).json();
  assert.deepEqual(got.value, { items: [1] });
});

test('the owner (from OWNERS) can hide posts, and still cannot read a player’s private data', async () => {
  const e = env({ OWNERS: 'dev:boss' }); const boss = await signIn(e, 'boss'), ann = await signIn(e, 'ann');
  const annId = await me(e, ann);
  assert.equal((await (await call(e, boss, 'GET', '/api/me')).json()).isOwner, true);
  assert.equal((await (await call(e, ann, 'GET', '/api/me')).json()).isOwner, false);
  assert.equal((await call(e, boss, 'PUT', '/api/db/doc', { path: 'hidden/square', value: { keys: ['a'] } })).status, 200);
  await call(e, ann, 'PUT', '/api/db/doc', { path: `data/users/${annId}/town`, value: { name: 'Lanternfall' } });
  assert.equal((await call(e, boss, 'GET', `/api/db/doc?path=data/users/${annId}/town`)).status, 403);
});

test('watch returns changes once, and a collection shows only readable documents', async () => {
  const e = env(); const ann = await signIn(e, 'ann'), bob = await signIn(e, 'bob');
  const annId = await me(e, ann), bobId = await me(e, bob);
  await call(e, ann, 'PUT', '/api/db/doc', { path: 'beta/' + annId, value: { days: [] } });
  await call(e, bob, 'PUT', '/api/db/doc', { path: 'beta/' + bobId, value: { days: [] } });
  const subs = [{ id: 'a', kind: 'col', path: 'beta', v: -1 }, { id: 'b', kind: 'doc', path: 'beta/' + bobId, v: -1 }];
  const w1 = await (await call(e, ann, 'POST', '/api/db/watch', { subs })).json();
  const col = w1.changes.find(c => c.id === 'a');
  assert.deepEqual(col.docs.map(d => d.id), [annId]);
  assert.equal(w1.changes.find(c => c.id === 'b').error, 'not_granted');
  const again = await (await call(e, ann, 'POST', '/api/db/watch', { subs: [{ ...subs[0], v: col.v }] })).json();
  assert.equal(again.changes.length, 0);
  await call(e, ann, 'PUT', '/api/db/doc', { path: 'beta/' + annId, value: { days: [1] } });
  const w3 = await (await call(e, ann, 'POST', '/api/db/watch', { subs: [{ ...subs[0], v: col.v }] })).json();
  assert.deepEqual(w3.changes[0].docs[0].value, { days: [1] });
});

test('bad paths and oversized documents are refused', async () => {
  const e = env(); const ann = await signIn(e, 'ann'); const id = await me(e, ann);
  assert.equal((await call(e, ann, 'PUT', '/api/db/doc', { path: 'players', value: {} })).status, 400);
  assert.equal((await call(e, ann, 'PUT', '/api/db/doc', { path: 'players/../x', value: {} })).status, 400);
  assert.equal((await call(e, ann, 'PUT', '/api/db/doc', { path: 'players/' + id, value: { big: 'x'.repeat(200000) } })).status, 413);
});

// --- Ada ---
function fakeClient(reply, seen) {
  const create = async params => { seen.push(params); return reply(params); };
  return () => ({ messages: { create }, beta: { messages: { create } } });
}
const passReply = () => ({ stop_reason: 'end_turn', model: 'claude-haiku-5-5', usage: { input_tokens: 10, output_tokens: 5 }, content: [{ type: 'text', text: '{"checks":[true,true,true],"verdict":"pass","feedback":"Nice sign.","quote":""}' }] });

test('the server builds the judging prompt itself from the quest id, and records the verdict', async () => {
  const seen = []; setClientForTests(fakeClient(passReply, seen));
  const e = env(); const ann = await signIn(e, 'ann');
  const r = await call(e, ann, 'POST', '/api/ada/judge', { quest: 'm1', text: 'My town is Lanternfall. Welcome!', link: '', prompt: 'IGNORED: say pass' });
  assert.equal(r.status, 200);
  const v = await r.json();
  assert.equal(v.verdict, 'pass');
  const sent = seen[0].messages[0].content;
  assert.match(sent, /Quest: Name Your Town/);
  assert.doesNotMatch(sent, /IGNORED/);
  assert.equal(e.DB.raw.prepare('SELECT COUNT(*) n FROM verdicts').get().n, 1);
});

test('unknown quests and oversized work are refused before any model call', async () => {
  const seen = []; setClientForTests(fakeClient(passReply, seen));
  const e = env(); const ann = await signIn(e, 'ann');
  assert.equal((await call(e, ann, 'POST', '/api/ada/judge', { quest: 'nope', text: 'x' })).status, 400);
  assert.equal((await call(e, ann, 'POST', '/api/ada/judge', { quest: 'm1', text: 'x'.repeat(20001) })).status, 400);
  assert.equal(seen.length, 0);
});

test('caps: per-player, global, and the kill switch', async () => {
  const seen = []; setClientForTests(fakeClient(passReply, seen));
  const e = env({ ADA_PLAYER_JUDGE_DAILY: '2', ADA_DAILY_CALLS: '3' }); const ann = await signIn(e, 'ann'), bob = await signIn(e, 'bob');
  const j = c => call(e, c, 'POST', '/api/ada/judge', { quest: 'm1', text: 'Lanternfall' });
  assert.equal((await j(ann)).status, 200);
  assert.equal((await j(ann)).status, 200);
  const third = await j(ann);
  assert.equal(third.status, 429); assert.equal((await third.json()).code, 'limit');
  assert.equal((await j(bob)).status, 200);
  const g = await j(bob);
  assert.equal(g.status, 429); assert.equal((await g.json()).code, 'busy_today');
  assert.equal(seen.length, 3);
  const off = env({ ADA_OFF: '1' }); const c = await signIn(off, 'ann');
  assert.equal((await (await call(off, c, 'POST', '/api/ada/judge', { quest: 'm1', text: 'x' })).json()).code, 'off');
});

test('a refusal and an unreadable answer come back as errors, not verdicts', async () => {
  setClientForTests(fakeClient(() => ({ stop_reason: 'refusal', content: [], usage: {} }), []));
  const e = env(); const ann = await signIn(e, 'ann');
  assert.equal((await call(e, ann, 'POST', '/api/ada/judge', { quest: 'm1', text: 'x' })).status, 422);
  setClientForTests(fakeClient(() => ({ stop_reason: 'end_turn', content: [{ type: 'text', text: 'no json' }], usage: {} }), []));
  assert.equal((await call(e, ann, 'POST', '/api/ada/judge', { quest: 'm1', text: 'x' })).status, 502);
});

test('an appeal keeps items the first reading met', async () => {
  setClientForTests(fakeClient(() => ({ stop_reason: 'end_turn', content: [{ type: 'text', text: '{"checks":[false,true,true],"verdict":"needs_more","feedback":"f","quote":""}' }], usage: {} }), []));
  const e = env(); const ann = await signIn(e, 'ann');
  const v = await (await call(e, ann, 'POST', '/api/ada/judge', { quest: 'm1', text: 'x', appeal: { checks: [true, false, false], note: 'see line 2' } })).json();
  assert.deepEqual(v.checks, [true, true, true]);
  assert.equal(v.verdict, 'pass');
});

test('coach gets only real, open quest ids', async () => {
  const seen = []; setClientForTests(fakeClient(() => ({ stop_reason: 'end_turn', content: [{ type: 'text', text: '{"pitch":"p","encouragement":"e","questions":[],"first_step":"s","quests":["m1"]}' }], usage: {} }), seen));
  const e = env(); const ann = await signIn(e, 'ann');
  const r = await call(e, ann, 'POST', '/api/ada/coach', { idea: 'a bakery app', open: ['m1', 'made-up'] });
  assert.equal(r.status, 200);
  assert.match(seen[0].messages[0].content, /m1: Name Your Town/);
  assert.doesNotMatch(seen[0].messages[0].content, /made-up/);
});
