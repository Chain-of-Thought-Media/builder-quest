// The Worker runs in UTC; so do these tests, since secret badges read the local hour.
process.env.TZ = 'UTC';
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

test('watch returns a change once, then again after a new write', async () => {
  const e = env({ OWNERS: 'dev:boss' }); const ann = await signIn(e, 'ann'), bob = await signIn(e, 'bob'), boss = await signIn(e, 'boss');
  const annId = await me(e, ann), bobId = await me(e, bob);
  await call(e, ann, 'PUT', '/api/db/doc', { path: 'square/' + annId, value: { xp: 1 } });
  await call(e, bob, 'PUT', '/api/db/doc', { path: 'beta/' + bobId, value: { days: [] } });
  const sub = { id: 'p', kind: 'col', path: 'square', v: -1 };
  const w1 = (await (await call(e, bob, 'POST', '/api/db/watch', { subs: [sub] })).json()).changes[0];
  assert.deepEqual(w1.docs.map(d => d.id), [annId]);
  assert.equal((await (await call(e, bob, 'POST', '/api/db/watch', { subs: [{ ...sub, v: w1.v }] })).json()).changes.length, 0);
  await call(e, ann, 'PUT', '/api/db/doc', { path: 'square/' + annId, value: { xp: 2 } });
  const w3 = (await (await call(e, bob, 'POST', '/api/db/watch', { subs: [{ ...sub, v: w1.v }] })).json()).changes[0];
  assert.deepEqual(w3.docs[0].value, { xp: 2 });
  // The owner can list the beta collection; a player can't.
  const beta = { id: 'b', kind: 'col', path: 'beta', v: -1 };
  assert.deepEqual((await (await call(e, boss, 'POST', '/api/db/watch', { subs: [beta] })).json()).changes[0].docs.map(d => d.id), [bobId]);
  assert.equal((await (await call(e, ann, 'POST', '/api/db/watch', { subs: [beta] })).json()).changes[0].error, 'not_granted');
});

test('bad paths and oversized documents are refused', async () => {
  const e = env(); const ann = await signIn(e, 'ann'); const id = await me(e, ann);
  assert.equal((await call(e, ann, 'PUT', '/api/db/doc', { path: 'players', value: {} })).status, 400);
  assert.equal((await call(e, ann, 'PUT', '/api/db/doc', { path: 'square/../x', value: {} })).status, 400);
  assert.equal((await call(e, ann, 'PUT', '/api/db/doc', { path: 'square/' + id, value: { big: 'x'.repeat(200000) } })).status, 413);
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
  // Running out of the daily budget logs an error object, so Workers Issues can alert (README, Operating it).
  const logged = [], orig = console.error; console.error = (...a) => logged.push(a);
  let g; try { g = await j(bob); } finally { console.error = orig; }
  assert.equal(g.status, 429); assert.equal((await g.json()).code, 'busy_today');
  assert.ok(logged.some(a => a[0] === 'ada budget used up'), 'budget exhaustion is logged at error level');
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

const reply = text => () => ({ stop_reason: 'end_turn', content: [{ type: 'text', text }], usage: {} });

test('a second look keeps what our first reading met, and only follows that reading, once', async () => {
  const e = env(); const ann = await signIn(e, 'ann'), bob = await signIn(e, 'bob');
  const work = { quest: 'm1', text: 'Lanternfall', link: '' };
  setClientForTests(fakeClient(reply('{"checks":[true,false,false],"verdict":"needs_more","feedback":"f","quote":""}'), []));
  const firstReading = await (await call(e, ann, 'POST', '/api/ada/judge', work)).json();
  assert.equal(firstReading.verdict, 'needs_more');
  assert.ok(Number.isInteger(firstReading.id));
  // The model now marks item 1 unmet and 2-3 met; item 1 stays met from the first reading.
  setClientForTests(fakeClient(reply('{"checks":[false,true,true],"verdict":"needs_more","feedback":"f","quote":""}'), []));
  assert.equal((await call(e, ann, 'POST', '/api/ada/judge', { ...work, appeal: { first: firstReading.id + 99, note: 'wrong id' } })).status, 409);
  const v = await (await call(e, ann, 'POST', '/api/ada/judge', { ...work, appeal: { first: firstReading.id, checks: [false, false, false], note: 'see line 2' } })).json();
  assert.deepEqual(v.checks, [true, true, true]);
  assert.equal(v.verdict, 'pass');
  assert.equal((await call(e, ann, 'POST', '/api/ada/judge', { ...work, appeal: { first: firstReading.id, note: 'again' } })).status, 409);
  assert.equal((await call(e, bob, 'POST', '/api/ada/judge', { ...work, appeal: { first: firstReading.id, note: 'not mine' } })).status, 409);
});

test('an appeal with no first reading, or for different work, is refused before any model call', async () => {
  const seen = []; setClientForTests(fakeClient(passReply, seen));
  const e = env(); const ann = await signIn(e, 'ann');
  const forged = await call(e, ann, 'POST', '/api/ada/judge', { quest: 'm1', text: 'x', appeal: { checks: [true, true, true], note: '' } });
  assert.equal(forged.status, 409);
  assert.equal(seen.length, 0);
  assert.equal(e.DB.raw.prepare('SELECT COUNT(*) n FROM verdicts').get().n, 0);
});

test('coach answers are parsed and clipped on the server', async () => {
  setClientForTests(fakeClient(reply(JSON.stringify({ pitch: 'p'.repeat(5000), answer: 'smuggled', encouragement: 'e', questions: ['a', 'b', 'c', 'd'], first_step: 's', quests: ['m1', 'made-up'] })), []));
  const e = env(); const ann = await signIn(e, 'ann');
  const c = await (await call(e, ann, 'POST', '/api/ada/coach', { idea: 'x', open: ['m1'] })).json();
  assert.equal(c.answer, undefined);
  assert.equal(c.pitch.length, 300);
  assert.deepEqual(c.quests, ['m1']);
  assert.equal(c.questions.length, 3);
});

test('watch says nothing about what a player cannot read, whatever version they send', async () => {
  const e = env(); const ann = await signIn(e, 'ann'), bob = await signIn(e, 'bob');
  const bobId = await me(e, bob);
  await call(e, bob, 'PUT', '/api/db/doc', { path: `data/users/${bobId}/town`, value: { name: 'secret' } });
  await call(e, bob, 'PUT', '/api/db/doc', { path: `beta/${bobId}`, value: { d: 1 } });
  for (const v of [-1, 0, 1, 2, 3]) {
    const subs = [{ id: 'c', kind: 'col', path: `data/users/${bobId}`, v }, { id: 'd', kind: 'doc', path: `data/users/${bobId}/town`, v }, { id: 'n', kind: 'doc', path: `data/users/${bobId}/none`, v }, { id: 'b', kind: 'col', path: 'beta', v }];
    const w = await (await call(e, ann, 'POST', '/api/db/watch', { subs })).json();
    assert.deepEqual(w.changes, subs.map(s => ({ id: s.id, error: 'not_granted' })), `v=${v}`);
  }
});

test('writes go only to collections the game uses, within a per-player quota', async () => {
  const e = env(); const ann = await signIn(e, 'ann'); const id = await me(e, ann);
  assert.equal((await call(e, ann, 'PUT', '/api/db/doc', { path: 'junk/1', value: { a: 1 } })).status, 403);
  const big = { s: 'x'.repeat(60000) };
  let last;
  for (let i = 0; i < 40; i++) { last = await call(e, ann, 'PUT', '/api/db/doc', { path: `data/users/${id}/f${i}`, value: big }); if (last.status !== 200) break; }
  assert.equal(last.status, 413);
  assert.equal((await last.json()).code, 'quota');
});

test('sign-out only from our own page', async () => {
  const e = env(); const ann = await signIn(e, 'ann');
  const cross = await worker.fetch(new Request(BASE + '/auth/logout', { method: 'POST', headers: { cookie: ann, origin: 'https://evil.example' } }), e);
  assert.equal(cross.status, 403);
  assert.equal((await call(e, ann, 'GET', '/api/me')).status, 200);
  const own = await worker.fetch(new Request(BASE + '/auth/logout', { method: 'POST', headers: { cookie: ann, origin: BASE } }), e);
  assert.equal(own.status, 303);
  assert.equal((await call(e, ann, 'GET', '/api/me')).status, 401);
});

test('deployed, the session cookie is __Host- prefixed, Secure and HttpOnly', async () => {
  const e = env({ GITHUB_CLIENT_ID: 'cid' });
  const start = await worker.fetch(new Request('https://quest.example.com/auth/github', { method: 'POST', headers: { origin: 'https://quest.example.com' } }), e);
  const set = start.headers.get('set-cookie');
  assert.match(set, /^__Host-bq_oauth=/); assert.match(set, /; Secure/); assert.match(set, /HttpOnly/); assert.match(set, /Path=\//);
  const { sessionCookie } = await import('../src/auth.js');
  assert.equal(sessionCookie('https://quest.example.com/'), '__Host-bq_session');
  assert.equal(sessionCookie('http://localhost:8787/'), 'bq_session');
});

test('coach gets only real, open quest ids', async () => {
  const seen = []; setClientForTests(fakeClient(() => ({ stop_reason: 'end_turn', content: [{ type: 'text', text: '{"pitch":"p","encouragement":"e","questions":[],"first_step":"s","quests":["m1"]}' }], usage: {} }), seen));
  const e = env(); const ann = await signIn(e, 'ann');
  const r = await call(e, ann, 'POST', '/api/ada/coach', { idea: 'a bakery app', open: ['m1', 'made-up'] });
  assert.equal(r.status, 200);
  assert.match(seen[0].messages[0].content, /m1: Name Your Town/);
  assert.doesNotMatch(seen[0].messages[0].content, /made-up/);
});

test('a session cookie sent twice counts as no session', async () => {
  const e = env(); const ann = await signIn(e, 'ann'), bob = await signIn(e, 'bob');
  assert.equal((await call(e, `${ann}; ${bob}`, 'GET', '/api/me')).status, 401);
});

test('the game file is not served directly, only through / when signed in', async () => {
  const e = env();
  for (const p of ['/game.html', '/game', '/GAME.HTML', '/game/', '/game%2Ehtml', '//game.html', '/.%2fgame.html', '/%2e/game.html', '/x/../game.html', '/game%252Ehtml', '/.%5cgame.html']) assert.equal((await worker.fetch(new Request(BASE + p), e)).status, 404, p);
});

test('the global storage cap pauses saving for everyone', async () => {
  const e = env({ ALL_BYTES: '300' }); const ann = await signIn(e, 'ann'); const id = await me(e, ann);
  assert.equal((await call(e, ann, 'PUT', '/api/db/doc', { path: 'square/' + id, value: { s: 'x'.repeat(200) } })).status, 200);
  const r = await call(e, ann, 'PUT', '/api/db/doc', { path: 'square/' + id, value: { s: 'y'.repeat(400) } });
  assert.equal(r.status, 507);
  assert.ok(e.DB.raw.prepare("SELECT v FROM meta WHERE k = 'bytes'").get().v > 200);
});

test('GitHub sign-in: PKCE and state are checked, and players are shown by their unique login', async () => {
  const e = env({ GITHUB_CLIENT_ID: 'cid', GITHUB_CLIENT_SECRET: 'sec' });
  assert.equal((await worker.fetch(new Request(BASE + '/auth/github'), e)).status, 403);
  assert.equal((await worker.fetch(new Request(BASE + '/auth/github', { method: 'POST', headers: { origin: 'https://evil.example' } }), e)).status, 403);
  const start = await worker.fetch(new Request(BASE + '/auth/github', { method: 'POST', headers: { origin: BASE } }), e);
  const loc = new URL(start.headers.get('location'));
  assert.equal(loc.searchParams.get('code_challenge_method'), 'S256');
  const state = loc.searchParams.get('state'), jar = start.headers.get('set-cookie').split(';')[0];
  const verifier = jar.split('=')[1].split('.')[1];
  const realFetch = globalThis.fetch, sent = [];
  globalThis.fetch = async (u, init) => {
    sent.push({ u: String(u), body: init && init.body });
    if (String(u).includes('access_token')) return new Response(JSON.stringify({ access_token: 't' }));
    return new Response(JSON.stringify({ id: 42, login: 'ann-real', name: 'Bob Example' }));
  };
  try {
    assert.equal((await worker.fetch(new Request(`${BASE}/auth/github/callback?state=wrong&code=c`, { headers: { cookie: jar } }), e)).status, 400);
    const ok = await worker.fetch(new Request(`${BASE}/auth/github/callback?state=${state}&code=c`, { headers: { cookie: jar } }), e);
    assert.equal(ok.status, 302);
    assert.equal(JSON.parse(sent[0].body).code_verifier, verifier);
    const c = ok.headers.get('set-cookie').split(';')[0];
    assert.equal((await (await call(e, c, 'GET', '/api/me')).json()).name, '@ann-real');
  } finally { globalThis.fetch = realFetch; }
});

test('re-saving your own document never hits the quota, and sizes count bytes', async () => {
  const e = env(); const ann = await signIn(e, 'ann'); const id = await me(e, ann);
  const big = { s: 'x'.repeat(60000) };
  let n = 0;
  for (; n < 40; n++) if ((await call(e, ann, 'PUT', '/api/db/doc', { path: `data/users/${id}/f${n}`, value: big })).status !== 200) break;
  assert.ok(n > 10 && n < 40, String(n));
  assert.equal((await call(e, ann, 'PUT', '/api/db/doc', { path: `data/users/${id}/f0`, value: big })).status, 200);
  const e2 = env(); const bob = await signIn(e2, 'bob'); const bid = await me(e2, bob);
  const wide = { s: '中'.repeat(20000) }; // 60 KB in UTF-8, 20,000 characters
  let m = 0;
  for (; m < 60; m++) if ((await call(e2, bob, 'PUT', '/api/db/doc', { path: `data/users/${bid}/g${m}`, value: wide })).status !== 200) break;
  assert.ok(m < 40, `byte-sized quota stops wide text too, got ${m}`);
});

test('watch reads each path once and is rate limited per minute', async () => {
  // The limit counts per clock minute, so hold the clock still: a run that crossed a minute boundary used to fail.
  const realNow = Date.now; Date.now = () => Date.UTC(2026, 11, 9, 12, 0, 30);
  try {
  const e = env({ WATCH_PER_MINUTE: '3' }); const ann = await signIn(e, 'ann');
  const subs = Array.from({ length: 10 }, (_, i) => ({ id: 's' + i, kind: 'col', path: 'players', v: -1 }));
  const w = await (await call(e, ann, 'POST', '/api/db/watch', { subs })).json();
  assert.equal(w.changes.length, 10);
  assert.equal(w.changes.filter(c => c.docs).length, 1, 'the snapshot is sent once');
  assert.equal(w.changes.filter(c => c.same === 's0').length, 9, 'the other nine point at the first');
  await call(e, ann, 'POST', '/api/db/watch', { subs: [] });
  await call(e, ann, 'POST', '/api/db/watch', { subs: [] });
  assert.equal((await call(e, ann, 'POST', '/api/db/watch', { subs: [] })).status, 429);
  } finally { Date.now = realNow; }
});

test('a call the API turned away (529 overloaded) gives the turn back; a global refusal does too', async () => {
  const e = env({ ADA_PLAYER_JUDGE_DAILY: '1', ADA_DAILY_CALLS: '1' }); const ann = await signIn(e, 'ann'), bob = await signIn(e, 'bob');
  const { default: Anthropic } = await import('@anthropic-ai/sdk');
  setClientForTests(() => ({ messages: { create: async () => { throw new Anthropic.APIError(529, { error: {} }, 'overloaded', new Headers()); } } }));
  assert.equal((await call(e, ann, 'POST', '/api/ada/judge', { quest: 'm1', text: 'x' })).status, 503);
  setClientForTests(fakeClient(passReply, []));
  assert.equal((await call(e, ann, 'POST', '/api/ada/judge', { quest: 'm1', text: 'x' })).status, 200);
  const b = await call(e, bob, 'POST', '/api/ada/judge', { quest: 'm1', text: 'x' });
  assert.equal((await b.json()).code, 'busy_today');
  assert.equal(e.DB.raw.prepare("SELECT n FROM usage WHERE key LIKE 'judge:%' AND n > 0").all().length, 1);
});

test('every response carries the content security policy', async () => {
  const e = env();
  const csp = (await worker.fetch(new Request(BASE + '/'), e)).headers.get('content-security-policy');
  assert.match(csp, /connect-src 'self'/);
  assert.match(csp, /frame-ancestors 'none'/);
  assert.match(csp, /form-action 'self' https:\/\/github.com/, 'the landing page lets sign-in redirect to GitHub');
  const ann = await signIn(e, 'ann');
  const game = (await worker.fetch(new Request(BASE + '/', { headers: { cookie: ann } }), e)).headers.get('content-security-policy');
  assert.match(game, /form-action 'self';/);
});

test('version numbers are per document and per collection, so they reveal nothing about other writes', async () => {
  const e = env(); const ann = await signIn(e, 'ann'), bob = await signIn(e, 'bob');
  const annId = await me(e, ann), bobId = await me(e, bob);
  const mine = `data/users/${annId}/town`;
  await call(e, ann, 'PUT', '/api/db/doc', { path: mine, value: { a: 1 } });
  const v1 = (await (await call(e, ann, 'GET', '/api/db/doc?path=' + mine)).json()).v;
  for (let i = 0; i < 5; i++) await call(e, bob, 'PUT', '/api/db/doc', { path: `data/users/${bobId}/town`, value: { i } });
  await call(e, ann, 'PUT', '/api/db/doc', { path: mine, value: { a: 2 } });
  assert.equal((await (await call(e, ann, 'GET', '/api/db/doc?path=' + mine)).json()).v, v1 + 1);
});

test('oversized request bodies are refused before parsing', async () => {
  const e = env(); const ann = await signIn(e, 'ann'); const id = await me(e, ann);
  const r = await call(e, ann, 'PUT', '/api/db/doc', { path: 'square/' + id, value: { s: 'x'.repeat(80000) } });
  assert.equal(r.status, 413);
  const j = await call(e, ann, 'POST', '/api/ada/judge', { quest: 'm1', text: 'x'.repeat(70000) });
  assert.equal(j.status, 413);
});

test('over the site-wide cap, a save that shrinks a document still goes through', async () => {
  const e = env({ ALL_BYTES: '300' }); const ann = await signIn(e, 'ann'); const id = await me(e, ann);
  assert.equal((await call(e, ann, 'PUT', '/api/db/doc', { path: 'square/' + id, value: { s: 'x'.repeat(200) } })).status, 200);
  assert.equal((await call(e, ann, 'PUT', '/api/db/doc', { path: 'square/' + id, value: { s: 'small' } })).status, 200);
  assert.equal((await call(e, ann, 'PUT', '/api/db/doc', { path: 'square/' + id, value: { s: 'x'.repeat(400) } })).status, 507);
});

test('a timeout or lost connection may have been billed, so the turn stays used', async () => {
  const e = env({ ADA_PLAYER_JUDGE_DAILY: '1' }); const ann = await signIn(e, 'ann');
  setClientForTests(() => ({ messages: { create: async () => { throw new Error('connection reset'); } } }));
  assert.equal((await call(e, ann, 'POST', '/api/ada/judge', { quest: 'm1', text: 'x' })).status, 502);
  setClientForTests(fakeClient(passReply, []));
  assert.equal((await (await call(e, ann, 'POST', '/api/ada/judge', { quest: 'm1', text: 'x' })).json()).code, 'limit');
});

test('signing in and out clears the browser storage', async () => {
  const e = env();
  const r = await worker.fetch(new Request(BASE + '/auth/dev?as=ann'), e);
  assert.equal(r.headers.get('clear-site-data'), '"storage"');
  const c = r.headers.get('set-cookie').split(';')[0];
  const out = await worker.fetch(new Request(BASE + '/auth/logout', { method: 'POST', headers: { cookie: c, origin: BASE } }), e);
  assert.equal(out.headers.get('clear-site-data'), '"storage"');
});

test('a 500 from the API may have been billed, so the turn stays used', async () => {
  const e = env({ ADA_PLAYER_JUDGE_DAILY: '1' }); const ann = await signIn(e, 'ann');
  const { default: Anthropic } = await import('@anthropic-ai/sdk');
  setClientForTests(() => ({ messages: { create: async () => { throw new Anthropic.InternalServerError(500, { error: {} }, 'down', new Headers()); } } }));
  assert.equal((await call(e, ann, 'POST', '/api/ada/judge', { quest: 'm1', text: 'x' })).status, 502);
  setClientForTests(fakeClient(passReply, []));
  assert.equal((await (await call(e, ann, 'POST', '/api/ada/judge', { quest: 'm1', text: 'x' })).json()).code, 'limit');
});

test('the session expiry prune uses an index', () => {
  const e = env();
  const plan = e.DB.raw.prepare('EXPLAIN QUERY PLAN DELETE FROM sessions WHERE expires_at < ?').all(1).map(r => r.detail).join(' ');
  assert.match(plan, /sessions_expiry/);
});

test('players/<id> is the server’s: the page can’t write it, and a pass puts the badge there', async () => {
  const e = env(); const ann = await signIn(e, 'ann'); const id = await me(e, ann);
  const forged = await call(e, ann, 'PUT', '/api/db/doc', { path: 'players/' + id, value: { xp: 99999, badges: ['m1', 'm2'] } });
  assert.equal(forged.status, 403); assert.equal((await forged.json()).code, 'server_owned');
  setClientForTests(fakeClient(passReply, []));
  assert.equal((await call(e, ann, 'POST', '/api/ada/judge', { quest: 'm1', text: 'my town is Ember', tz: 0 })).status, 200);
  const p = JSON.parse(e.DB.raw.prepare('SELECT value FROM docs WHERE path = ?').get('players/' + id).value);
  assert.deepEqual(p.badges, ['m1']); assert.ok(p.xp > 0); assert.equal(p.checked, true);
});

test('helped by on hosted: the server record lists Ada-judged passes, so a credit saved after a pass counts', async () => {
  const Rules = (await import('../../core/rules.js')).default;
  const QUESTS = (await import('../src/quests.gen.js')).default;
  const e = env(); const ann = await signIn(e, 'ann'); const id = await me(e, ann);
  const bob = await signIn(e, 'bob'); const bobId = await me(e, bob);
  setClientForTests(fakeClient(passReply, []));
  assert.equal((await call(e, ann, 'POST', '/api/ada/judge', { quest: 'm1', text: 'my town is Ember', tz: 0 })).status, 200);
  const rec = JSON.parse(e.DB.raw.prepare('SELECT value FROM docs WHERE path = ?').get('players/' + id).value);
  assert.deepEqual(rec.judged, ['m1']);
  // The page writes only its own thanks doc; the server's players/<id> backs it.
  const now = Date.now(), item = Rules.helpItem(null, 'm1', [bobId], now);
  assert.equal((await call(e, ann, 'PUT', '/api/db/doc', { path: 'thanks/' + id, value: { items: [item] } })).status, 200);
  const thanks = JSON.parse(e.DB.raw.prepare('SELECT value FROM docs WHERE path = ?').get('thanks/' + id).value);
  const r = Rules.helpCredits([{ id, ...thanks }], [{ id, ...rec }], QUESTS, { now, known: [id, bobId] });
  assert.deepEqual(r.credits.get(id + ':m1'), [bobId]);
  assert.equal(r.helpers.get(bobId).count, 1);
});

test('server progress: needs_more earns nothing; local hour comes from the reported offset; suggestions count', async () => {
  const { progressFor } = await import('../src/progress.js');
  const e = env(); const ann = await signIn(e, 'ann'); const id = await me(e, ann);
  const add = (quest, verdict, at, tz) => e.DB.raw.prepare("INSERT INTO verdicts (user_id, quest, verdict, checks, appeal, work_hash, model, input_tokens, output_tokens, at, tz) VALUES (?, ?, ?, '[]', 0, 'h', 'm', 0, 0, ?, ?)").run(id, quest, verdict, at, tz);
  // 10:00 UTC is 03:00 for a browser 7 hours behind UTC (getTimezoneOffset() = 420): a Night Owl pass.
  add('m1', 'needs_more', Date.UTC(2026, 11, 1, 9), 420);
  let p = (await progressFor(e, id)).record;
  assert.deepEqual(p.badges, []); assert.equal(p.xp, 0);
  add('m1', 'pass', Date.UTC(2026, 11, 1, 10), 420);
  p = (await progressFor(e, id)).record;
  assert.deepEqual(p.badges, ['m1']); assert.ok(p.secret.includes('owl'), p.secret.join());
  // The same pass reported from UTC is at 10:00, so no owl. A nonsense offset counts as UTC.
  e.DB.raw.exec("UPDATE verdicts SET tz = 99999");
  assert.ok(!(await progressFor(e, id)).record.secret.includes('owl'));
  await call(e, ann, 'PUT', '/api/db/doc', { path: 'suggestions/' + id, value: { items: [{ title: 'A quest about maps' }] } });
  const saved = JSON.parse(e.DB.raw.prepare('SELECT value FROM docs WHERE path = ?').get('players/' + id).value);
  assert.ok(saved.secret.includes('smith'), 'suggesting a quest refreshes the public record');
});

test('a turn given back goes to the day it was taken from, not today', async () => {
  const { take, giveBack } = await import('../src/http.js');
  const e = env(); const d1 = Date.UTC(2026, 11, 1, 23, 59), d2 = Date.UTC(2026, 11, 2, 0, 1);
  assert.equal(await take(e.DB, 'k', 1, d1), true);
  assert.equal(await take(e.DB, 'k', 1, d2), true);
  await giveBack(e.DB, 'k', d1); // the call taken just before midnight failed after midnight
  assert.equal(await take(e.DB, 'k', 1, d2), false, 'today’s turn is still used');
  assert.equal(await take(e.DB, 'k', 1, d1), true, 'yesterday’s turn came back');
});

test('a 400 from the API stays counted, so it can’t be used to call without limit', async () => {
  const e = env({ ADA_PLAYER_JUDGE_DAILY: '1' }); const ann = await signIn(e, 'ann');
  const { default: Anthropic } = await import('@anthropic-ai/sdk');
  setClientForTests(() => ({ messages: { create: async () => { throw new Anthropic.BadRequestError(400, { error: {} }, 'bad', new Headers()); } } }));
  assert.equal((await call(e, ann, 'POST', '/api/ada/judge', { quest: 'm1', text: 'x\uD800' })).status, 502);
  assert.equal((await (await call(e, ann, 'POST', '/api/ada/judge', { quest: 'm1', text: 'x' })).json()).code, 'limit');
});

test('a page loaded for one player is turned away once another signs in on the same browser', async () => {
  const e = env(); const ann = await signIn(e, 'ann'), bob = await signIn(e, 'bob'); const annId = await me(e, ann);
  // Bob's cookie, but a page that was loaded for Ann.
  const r = await call(e, bob, 'POST', '/api/db/watch', { subs: [{ id: 'j', kind: 'col', path: 'data/users/' + annId, v: -1 }] }, { 'x-bq': '1', 'x-bq-uid': annId });
  assert.equal(r.status, 409); assert.equal((await r.json()).code, 'account_changed');
  assert.equal((await call(e, ann, 'POST', '/api/db/watch', { subs: [] }, { 'x-bq': '1', 'x-bq-uid': annId })).status, 200);
});
test('download my data: my documents and verdicts, nobody else’s', async () => {
  const e = env(); const ann = await signIn(e, 'ann'), bob = await signIn(e, 'bob'); const annId = await me(e, ann), bobId = await me(e, bob);
  await call(e, ann, 'PUT', '/api/db/doc', { path: 'square/' + annId, value: { text: 'ann post' } });
  await call(e, bob, 'PUT', '/api/db/doc', { path: 'square/' + bobId, value: { text: 'bob post' } });
  setClientForTests(fakeClient(passReply, []));
  await call(e, ann, 'POST', '/api/ada/judge', { quest: 'm1', text: 'my town', tz: 480 });
  assert.equal((await call(e, ann, 'GET', '/api/account/export', undefined, {})).status, 403, 'needs the page header');
  const r = await call(e, ann, 'GET', '/api/account/export');
  assert.match(r.headers.get('content-disposition'), /attachment/);
  const out = await r.json();
  assert.equal(out.account.id, annId);
  // Their public progress record (written by the server from their verdicts) is theirs too.
  assert.deepEqual(out.documents.map(d => d.path), ['players/' + annId, 'square/' + annId]);
  assert.equal(out.verdicts.length, 1); assert.equal(out.verdicts[0].quest, 'm1');
  assert.equal(out.verdicts[0].utcOffsetMinutes, 480, 'the saved clock offset that dates badges is theirs too');
  assert.equal(out.account.provider_id, 'ann'); assert.ok(out.verdicts[0].workHash); assert.ok(out.dailyCounts.some(c => c.key === 'judge:dev:ann'));
  assert.ok(!JSON.stringify(out).includes('bob post'));
});

test('delete my account: needs the typed confirmation, removes everything of mine, leaves others alone', async () => {
  const e = env({ ADA_PLAYER_JUDGE_DAILY: '1' }); const ann = await signIn(e, 'ann'), bob = await signIn(e, 'bob'); const annId = await me(e, ann), bobId = await me(e, bob);
  await call(e, ann, 'PUT', '/api/db/doc', { path: 'square/' + annId, value: { text: 'x'.repeat(500) } });
  assert.equal((await call(e, ann, 'PUT', '/api/db/doc', { path: 'data/users/' + annId + '/idea1', value: { kind: 'idea' } })).status, 200);
  await call(e, bob, 'PUT', '/api/db/doc', { path: 'square/' + bobId, value: { text: 'bob' } });
  setClientForTests(fakeClient(passReply, []));
  await call(e, ann, 'POST', '/api/ada/judge', { quest: 'm1', text: 'my town' });
  assert.equal((await (await call(e, ann, 'POST', '/api/db/acquire', { path: 'members/' + annId, holder: 'tab', ttlMs: 60000 })).json()).acquired, true);
  const watch = { id: 'w', kind: 'col', path: 'square', v: -1 };
  const before = (await (await call(e, bob, 'POST', '/api/db/watch', { subs: [watch] })).json()).changes[0];
  const bytes = () => e.DB.raw.prepare("SELECT v FROM meta WHERE k = 'bytes'").get().v;
  const b0 = bytes();
  assert.equal((await call(e, ann, 'POST', '/api/account/delete', { confirm: 'yes' })).status, 400);
  assert.equal((await call(e, ann, 'POST', '/api/account/delete', { confirm: 'delete my account' }, {})).status, 403, 'needs the page header');
  const del = await call(e, ann, 'POST', '/api/account/delete', { confirm: 'delete my account' });
  assert.equal(del.status, 200);
  assert.match(del.headers.get('set-cookie'), /Max-Age=0/);
  assert.equal(del.headers.get('clear-site-data'), '"storage"');
  assert.equal((await call(e, ann, 'GET', '/api/me')).status, 401, 'signed out');
  for (const t of ['users WHERE id = ?', 'docs WHERE by = ?', 'verdicts WHERE user_id = ?', 'sessions WHERE user_id = ?', 'leases WHERE user_id = ?']) {
    assert.equal(e.DB.raw.prepare('SELECT COUNT(*) AS n FROM ' + t).get(annId).n, 0, t);
  }
  assert.ok(bytes() < b0 - 400, 'the storage count drops');
  assert.equal(e.DB.raw.prepare("SELECT COUNT(*) AS n FROM versions WHERE path LIKE 'data/users/' || ? || '%'").get(annId).n, 0, 'private paths are gone');
  const after = (await (await call(e, bob, 'POST', '/api/db/watch', { subs: [{ ...watch, v: before.v }] })).json()).changes[0];
  assert.deepEqual(after.docs.map(d => d.id), [bobId], 'watchers see the removal; Bob’s post stays');
  // Signing in again starts a new account, but not a new daily allowance.
  const again = await signIn(e, 'ann');
  assert.notEqual(await me(e, again), annId);
  assert.equal((await (await call(e, again, 'POST', '/api/ada/judge', { quest: 'm1', text: 'x' })).json()).code, 'limit');
});

test('the privacy page is public, and the landing page links to it', async () => {
  const e = env({ DEV_LOGIN: '0' });
  const r = await worker.fetch(new Request(BASE + '/privacy'), e);
  const page = await r.text(); const { USAGE_KEEP_DAYS } = await import('../src/auth.js');
  assert.equal(r.status, 200); assert.match(page, /Delete my account/);
  // What it says about daily counts is what the cleanup does.
  assert.ok(page.includes(`so once it has run no count is more than ${USAGE_KEEP_DAYS} days old`)); assert.doesNotMatch(page, /cleared out after a few days/);
  // ...and the cleanup does what the page says: on sign-in, the day before yesterday goes, yesterday stays.
  const day = n => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
  for (const [d, k] of [[day(USAGE_KEEP_DAYS), 'old'], [day(USAGE_KEEP_DAYS - 1), 'edge']]) e.DB.raw.prepare('INSERT INTO usage (day, key, n) VALUES (?, ?, 1)').run(d, k);
  e.DEV_LOGIN = '1'; await signIn(e, 'ann');
  assert.deepEqual(e.DB.raw.prepare("SELECT key FROM usage WHERE key IN ('old', 'edge')").all().map(r => r.key), ['edge']);
  assert.match(await (await worker.fetch(new Request(BASE + '/'), e)).text(), /href="\/privacy"/);
});

test('a save or a verdict that finishes after the account is deleted leaves nothing behind', async () => {
  const { setDoc } = await import('../src/store.js');
  const e = env(); const ann = await signIn(e, 'ann'); const id = await me(e, ann);
  // Ada is still thinking when the player deletes the account.
  let release, asked; const gate = new Promise(r => { release = r; }), atAda = new Promise(r => { asked = r; });
  setClientForTests(() => ({ messages: { create: async () => { asked(); await gate; return passReply(); } } }));
  const judging = call(e, ann, 'POST', '/api/ada/judge', { quest: 'm1', text: 'my town is Ember' });
  await atAda; // the judge is past its checks and waiting on Ada
  assert.equal((await call(e, ann, 'POST', '/api/account/delete', { confirm: 'delete my account' })).status, 200);
  release(); assert.equal((await judging).status, 401, 'the late verdict is not kept');
  // A save that was already past its checks: nothing stored, and nothing counted toward the site's storage.
  const bytes = () => e.DB.raw.prepare("SELECT v FROM meta WHERE k = 'bytes'").get().v;
  const before = bytes();
  await setDoc(e.DB, 'data/users/' + id + '/towns/t1', { name: 'late' }, id);
  assert.equal(bytes(), before, 'no storage counted for a save that wrote nothing');
  for (const [table, col] of [['verdicts', 'user_id'], ['docs', 'by']]) assert.equal(e.DB.raw.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE ${col} = ?`).get(id).n, 0, table);
  assert.equal(e.DB.raw.prepare("SELECT COUNT(*) AS n FROM versions WHERE path LIKE 'data/users/%'").get().n, 0);
});

test('export and delete read only this player’s rows', async () => {
  const e = env(); const ann = await signIn(e, 'ann');
  // Record every statement the two endpoints actually run, then ask SQLite how it would run each one.
  const seen = [], prepare = e.DB.prepare.bind(e.DB);
  e.DB.prepare = sql => { seen.push(sql); return prepare(sql); };
  assert.equal((await call(e, ann, 'GET', '/api/account/export')).status, 200);
  assert.equal((await call(e, ann, 'POST', '/api/account/delete', { confirm: 'delete my account' })).status, 200);
  e.DB.prepare = prepare;
  const { LEASE_SQL } = await import('../src/store.js');
  const touching = [...seen.filter(q => /\b(usage|versions|leases)\b/.test(q)), LEASE_SQL.sweep];
  assert.ok(touching.some(q => /FROM usage/.test(q)) && touching.some(q => /DELETE FROM versions/.test(q)) && touching.some(q => /DELETE FROM leases/.test(q)) && touching.some(q => /FROM leases WHERE user_id/.test(q)), 'every statement was seen');
  for (const q of touching) {
    // Placeholders become NULL for planning; the plan doesn't depend on the values.
    const numbered = (q.match(/\?\d+/g) || []).map(t => +t.slice(1)), bare = (q.match(/\?(?!\d)/g) || []).length;
    const detail = e.DB.raw.prepare('EXPLAIN QUERY PLAN ' + q).all(...Array(Math.max(bare, ...numbered, 0)).fill(null)).map(r => r.detail).join(' | ');
    // Any full scan fails, whatever the table is called in the statement (an alias would read "SCAN v").
    assert.ok(!detail.split(' | ').some(l => /^SCAN /.test(l)), q + ' -> ' + detail);
  }
});

test('a quest further along a track waits for the one before it, on the judge and in the public record', async () => {
  const { progressFor } = await import('../src/progress.js');
  const e = env(); const ann = await signIn(e, 'ann'); const id = await me(e, ann);
  const seen = []; setClientForTests(fakeClient(passReply, seen));
  const locked = await call(e, ann, 'POST', '/api/ada/judge', { quest: 'm2', text: 'jar' });
  assert.equal(locked.status, 409); assert.equal((await locked.json()).code, 'locked'); assert.equal(seen.length, 0, 'Ada was not asked');
  // A pass recorded out of order (say, before this check existed) still doesn't count.
  const add = (quest, at) => e.DB.raw.prepare("INSERT INTO verdicts (user_id, quest, verdict, checks, appeal, work_hash, model, input_tokens, output_tokens, at, tz) VALUES (?, ?, 'pass', '[]', 0, 'h', 'm', 0, 0, ?, 0)").run(id, quest, at);
  add('m2', 1000); add('m1', 2000);
  assert.deepEqual((await progressFor(e, id)).record.badges, ['m1']);
  // ...and so it doesn't open the quest after it on the judge either.
  const next = await call(e, ann, 'POST', '/api/ada/judge', { quest: 'm3', text: 'jar' });
  assert.equal(next.status, 409); assert.equal(seen.length, 0, 'Ada was not asked about m3');
  add('m2', 3000);
  assert.deepEqual((await progressFor(e, id)).record.badges.sort(), ['m1', 'm2']);
});

test('an empty suggestion doesn’t earn Questsmith', async () => {
  const { progressFor } = await import('../src/progress.js');
  const e = env(); const ann = await signIn(e, 'ann'); const id = await me(e, ann);
  await call(e, ann, 'PUT', '/api/db/doc', { path: 'suggestions/' + id, value: { items: [{}] } });
  assert.ok(!(await progressFor(e, id)).record.secret.includes('smith'));
});

// Sets what is in the database right now: the player's newest verdict id and their suggestions revision.
// The inputs a refresh reading inputsNow(e, uid, through, sugg) would carry.
const ins = (through, sugg, at = 0, text = '{}') => ({ through, sugg, throughAt: through ? at : 0, suggText: sugg ? text : null });
function inputsNow(e, uid, through, sugg, at = 0, text = '{}') {
  e.DB.raw.prepare('DELETE FROM verdicts WHERE user_id = ?').run(uid);
  if (through) e.DB.raw.prepare("INSERT INTO verdicts (id, user_id, quest, verdict, checks, appeal, work_hash, model, input_tokens, output_tokens, at) VALUES (?, ?, 'm1', 'pass', '[]', 0, 'h', 'm', 0, 0, ?)").run(through, uid, at);
  e.DB.raw.prepare('DELETE FROM docs WHERE path = ?').run('suggestions/' + uid);
  if (sugg) e.DB.raw.prepare("INSERT INTO docs (path, parent, value, seq, by) VALUES (?, 'suggestions', ?, ?, ?)").run('suggestions/' + uid, text, sugg, uid);
}

test('an older progress record never replaces a newer one', async () => {
  const { setDoc, getDoc } = await import('../src/store.js');
  const e = env(); const u1 = await me(e, await signIn(e, 'ann')); const path = 'players/' + u1;
  const v = async () => (await getDoc(e.DB, path)).value.n;
  inputsNow(e, u1, 9, 2);
  await setDoc(e.DB, path, { n: 'new' }, u1, ins(9, 2));
  const seq = (await getDoc(e.DB, path)).seq;
  // A slow refresh that read an older verdict list, or an older suggestions revision, finishes last.
  await setDoc(e.DB, path, { n: 'old verdicts' }, u1, ins(8, 2));
  await setDoc(e.DB, path, { n: 'old suggestions' }, u1, ins(9, 1));
  assert.equal(await v(), 'new'); assert.equal((await getDoc(e.DB, path)).seq, seq, 'not even the revision moved');
  inputsNow(e, u1, 9, 3);
  await setDoc(e.DB, path, { n: 'newer' }, u1, ins(9, 3));
  assert.equal(await v(), 'newer');
});

test('after a restore rolls verdicts back, a refresh that read the old ones writes nothing', async () => {
  const { setDoc, getDoc } = await import('../src/store.js');
  const e = env(); const u1 = await me(e, await signIn(e, 'ann')); const path = 'players/' + u1;
  inputsNow(e, u1, 3, 1);
  await setDoc(e.DB, path, { badges: [] }, u1, ins(3, 1));
  // The refresh read verdict 4 (a pass) before the restore; the restore puts back the database without it.
  inputsNow(e, u1, 3, 1);
  await setDoc(e.DB, path, { badges: ['m1'] }, u1, ins(4, 1));
  assert.deepEqual((await getDoc(e.DB, path)).value.badges, [], 'the rolled-back badge did not come back');
  assert.equal(e.DB.raw.prepare('SELECT through FROM progress_inputs WHERE user_id = ?').get(u1).through, 3);
});

test('after a restore, an id or a revision that comes back holding something else does not pass for the old one', async () => {
  const { setDoc, getDoc } = await import('../src/store.js');
  const e = env(); const u1 = await me(e, await signIn(e, 'ann')); const path = 'players/' + u1;
  inputsNow(e, u1, 3, 1, 100);
  await setDoc(e.DB, path, { badges: [] }, u1, ins(3, 1, 100));
  // A refresh read verdict 4 (a pass at time 200) and suggestions revision 2 holding a real suggestion. The restore
  // rolls both back; then a new verdict gets id 4 again (time 300) and a new save makes revision 2 hold nothing.
  inputsNow(e, u1, 4, 2, 300, '{"items":[]}');
  await setDoc(e.DB, path, { badges: ['m1'] }, u1, ins(4, 2, 200, '{"items":[]}'));
  assert.deepEqual((await getDoc(e.DB, path)).value.badges, [], 'a reused verdict id is not the verdict it read');
  await setDoc(e.DB, path, { badges: ['questsmith'] }, u1, ins(4, 2, 300, '{"items":[{"title":"Real one"}]}'));
  assert.deepEqual((await getDoc(e.DB, path)).value.badges, [], 'a reused suggestions revision is not the suggestions it read');
  await setDoc(e.DB, path, { badges: ['fresh'] }, u1, ins(4, 2, 300, '{"items":[]}'));
  assert.deepEqual((await getDoc(e.DB, path)).value.badges, ['fresh'], 'inputs that match are written');
});

const jwt = claims => ['e30', Buffer.from(JSON.stringify(claims)).toString('base64url'), 'sig'].join('.');
async function googleStart(e) {
  const start = await worker.fetch(new Request(BASE + '/auth/google', { method: 'POST', headers: { origin: BASE } }), e);
  assert.equal(start.status, 303);
  const loc = new URL(start.headers.get('location')), jar = start.headers.get('set-cookie').split(';')[0];
  return { loc, jar, state: loc.searchParams.get('state'), nonce: loc.searchParams.get('nonce'), verifier: jar.split('=')[1].split('.')[1] };
}
async function googleCallback(e, s, claims, sent = []) {
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (u, init) => { sent.push({ u: String(u), body: String(init && init.body) }); return new Response(JSON.stringify({ id_token: jwt(claims), access_token: 't' })); };
  try { return await worker.fetch(new Request(`${BASE}/auth/google/callback?state=${s.state}&code=c`, { headers: { cookie: s.jar } }), e); }
  finally { globalThis.fetch = realFetch; }
}

test('Google sign-in: started only by our own form, with PKCE, a nonce and no email scope', async () => {
  const e = env({ GOOGLE_CLIENT_ID: 'gid', GOOGLE_CLIENT_SECRET: 'gsec' });
  assert.equal((await worker.fetch(new Request(BASE + '/auth/google'), e)).status, 403);
  assert.equal((await worker.fetch(new Request(BASE + '/auth/google', { method: 'POST', headers: { origin: 'https://evil.example' } }), e)).status, 403);
  assert.equal((await worker.fetch(new Request(BASE + '/auth/google', { method: 'POST', headers: { origin: BASE } }), env())).status, 503);
  const s = await googleStart(e);
  assert.equal(s.loc.origin, 'https://accounts.google.com');
  assert.equal(s.loc.searchParams.get('scope'), 'openid profile');
  assert.equal(s.loc.searchParams.get('code_challenge_method'), 'S256');
  assert.ok(s.nonce && s.nonce.length > 10);
});

test('Google sign-in: a good ID token signs in, keyed by sub, and the name can never pass for a GitHub login', async () => {
  const e = env({ GOOGLE_CLIENT_ID: 'gid', GOOGLE_CLIENT_SECRET: 'gsec' });
  const s = await googleStart(e), sent = [];
  const ok = await googleCallback(e, s, { iss: 'https://accounts.google.com', aud: 'gid', sub: '1234', exp: Date.now() / 1000 + 600, nonce: s.nonce, name: '@ann-real' }, sent);
  assert.equal(ok.status, 302);
  assert.equal(new URLSearchParams(sent[0].body).get('code_verifier'), s.verifier);
  const c = ok.headers.get('set-cookie').split(';')[0];
  const meRes = await (await call(e, c, 'GET', '/api/me')).json();
  assert.match(meRes.name, /^ann-real #[0-9a-f]{6}$/);
  assert.equal(e.DB.raw.prepare("SELECT provider, provider_id FROM users WHERE provider = 'google'").get().provider_id, '1234');
  // Signing in again is the same player.
  const s2 = await googleStart(e);
  const again = await googleCallback(e, s2, { iss: 'accounts.google.com', aud: 'gid', sub: '1234', exp: Date.now() / 1000 + 600, nonce: s2.nonce, name: 'Ann' });
  assert.equal(await me(e, again.headers.get('set-cookie').split(';')[0]), meRes.id);
});

test('Google sign-in refuses a token for another app, from another issuer, expired, or with the wrong nonce', async () => {
  const e = env({ GOOGLE_CLIENT_ID: 'gid', GOOGLE_CLIENT_SECRET: 'gsec' });
  const good = n => ({ iss: 'https://accounts.google.com', aud: 'gid', sub: '1', exp: Date.now() / 1000 + 600, nonce: n });
  for (const bad of [n => ({ ...good(n), aud: 'other' }), n => ({ ...good(n), iss: 'https://evil.example' }), n => ({ ...good(n), exp: Date.now() / 1000 - 5 }), n => ({ ...good(n), nonce: 'x' }), n => ({ ...good(n), sub: '' })]) {
    const s = await googleStart(e);
    assert.equal((await googleCallback(e, s, bad(s.nonce))).status, 400);
  }
  const s = await googleStart(e);
  const wrongState = await worker.fetch(new Request(`${BASE}/auth/google/callback?state=nope&code=c`, { headers: { cookie: s.jar } }), e);
  assert.equal(wrongState.status, 400);
  assert.equal(e.DB.raw.prepare('SELECT COUNT(*) AS n FROM users').get().n, 0);
});

test('the landing page offers each configured sign-in, and its policy lets both redirect', async () => {
  const e = env({ GITHUB_CLIENT_ID: 'cid', GOOGLE_CLIENT_ID: 'gid', DEV_LOGIN: '0' });
  const r = await worker.fetch(new Request(BASE + '/'), e);
  const html = await r.text();
  assert.match(html, /action="\/auth\/github"/); assert.match(html, /action="\/auth\/google"/);
  assert.match(r.headers.get('content-security-policy'), /form-action 'self' https:\/\/github.com https:\/\/accounts.google.com;/);
});

test('Google names: hidden characters can’t put an @ in front, and same names stay tellable apart', async () => {
  const { googleName } = await import('../src/auth.js');
  for (const raw of ['@conor', '​@conor', '‮@conor', 'ㅤ @conor', '＠conor', '﹫conor', ' @@conor']) {
    assert.equal(googleName({ name: raw }, 'abcd'), 'conor #abcd', JSON.stringify(raw));
  }
  assert.equal(googleName({ name: '​' }, '0000'), 'Player #0000');
  const long = googleName({ name: '𠀀'.repeat(40) }, 'abcdef');
  assert.ok(long.length <= 60 && long.endsWith(' #abcdef'), long.length + ' ' + long.slice(-10));
  const e = env({ GOOGLE_CLIENT_ID: 'gid', GOOGLE_CLIENT_SECRET: 'gsec' });
  const names = [];
  for (const sub of ['1', '2']) {
    const s = await googleStart(e);
    const r = await googleCallback(e, s, { iss: 'https://accounts.google.com', aud: 'gid', sub, exp: Date.now() / 1000 + 600, nonce: s.nonce, name: 'Alex Chen' });
    names.push((await (await call(e, r.headers.get('set-cookie').split(';')[0], 'GET', '/api/me')).json()).name);
  }
  assert.notEqual(names[0], names[1]);
});

test('a failure is logged without its message, which can carry upstream or player text', async () => {
  const { logFailure } = await import('../src/http.js');
  const logged = [], orig = console.error; console.error = (...a) => logged.push(a);
  try { logFailure('ada error', Object.assign(new Error('upstream said:\n    at secret player text sk-ant-123'), { status: 500 })); } finally { console.error = orig; }
  const text = JSON.stringify(logged);
  assert.doesNotMatch(text, /secret player text|sk-ant/); assert.match(text, /"status":500/); assert.match(text, /"name":"Error"/);
});

test('progress inputs: the newest verdict by id, kept off the public record; a refresh never writes over newer inputs', async () => {
  const { progressFor, refreshProgress, savedInputs } = await import('../src/progress.js');
  const e = env(); const ann = await signIn(e, 'ann'); const id = await me(e, ann);
  const add = (quest, at) => e.DB.raw.prepare("INSERT INTO verdicts (user_id, quest, verdict, checks, appeal, work_hash, model, input_tokens, output_tokens, at, tz) VALUES (?, ?, 'pass', '[]', 0, 'h', 'm', 0, 0, ?, 0)").run(id, quest, at).lastInsertRowid;
  add('m1', 2000); const second = add('m1', 1000); // judged on a slow clock: the newer row sorts first by time
  assert.equal((await progressFor(e, id)).inputs.through, Number(second));
  await refreshProgress(e, id);
  const pub = JSON.parse(e.DB.raw.prepare('SELECT value FROM docs WHERE path = ?').get('players/' + id).value);
  assert.equal(pub.through, undefined); assert.equal(pub.sugg, undefined, 'how often a player saved suggestions stays private');
  assert.deepEqual({ ...(await savedInputs(e, id)) }, { through: Number(second), sugg: 0 });
  // A record already saved from newer inputs (another refresh got there first) is left alone.
  e.DB.raw.prepare('UPDATE progress_inputs SET through = 999 WHERE user_id = ?').run(id);
  e.DB.raw.prepare("UPDATE docs SET value = '{\"mark\":1}' WHERE path = ?").run('players/' + id);
  await refreshProgress(e, id);
  assert.equal(e.DB.raw.prepare('SELECT value FROM docs WHERE path = ?').get('players/' + id).value, '{"mark":1}');
});

test('a suggestion save that changes nothing public leaves the public record’s revision alone', async () => {
  const e = env(); const ann = await signIn(e, 'ann'); const id = await me(e, ann);
  const seq = () => e.DB.raw.prepare('SELECT seq FROM docs WHERE path = ?').get('players/' + id)?.seq;
  const put = items => call(e, ann, 'PUT', '/api/db/doc', { path: 'suggestions/' + id, value: { items } });
  await put([{ title: 'A quest about maps' }]);
  const first = seq(); assert.ok(first, 'the record was written once');
  await put([{ title: 'A quest about maps, edited' }]); await put([{ title: 'A quest about maps, again' }]);
  assert.equal(seq(), first, 'other players can’t count private saves');
  await put([]); // Questsmith goes, which is public
  assert.equal(seq(), first + 1);
});

test('a progress refresh that finishes after the account is deleted leaves nothing behind', async () => {
  const { setDoc } = await import('../src/store.js');
  const e = env(); const ann = await signIn(e, 'ann'); const id = await me(e, ann);
  await setDoc(e.DB, 'players/' + id, { xp: 0 }, id, { through: 0, sugg: 0 }); // a record from before
  assert.equal(e.DB.raw.prepare('SELECT COUNT(*) AS n FROM progress_inputs WHERE user_id = ?').get(id).n, 1);
  assert.equal((await call(e, ann, 'POST', '/api/account/delete', { confirm: 'delete my account' })).status, 200);
  await setDoc(e.DB, 'players/' + id, { xp: 1 }, id, ins(0, 0)); // one finishing after, which read what a deleted account has: nothing
  assert.equal(e.DB.raw.prepare('SELECT COUNT(*) AS n FROM docs WHERE path = ?').get('players/' + id).n, 0);
  assert.equal(e.DB.raw.prepare('SELECT COUNT(*) AS n FROM progress_inputs WHERE user_id = ?').get(id).n, 0);
});

test('a collection read once shows only what its watch would: unreadable collections refused, unreadable documents left out', async () => {
  const e = env(); const ann = await signIn(e, 'ann'), bob = await signIn(e, 'bob');
  const annId = await me(e, ann), bobId = await me(e, bob);
  await call(e, ann, 'PUT', '/api/db/doc', { path: 'square/' + annId, value: { text: 'hi' } });
  await call(e, bob, 'PUT', '/api/db/doc', { path: 'square/' + bobId, value: { text: 'yo' } });
  await call(e, bob, 'PUT', '/api/db/doc', { path: `data/users/${bobId}/town`, value: { name: 'secret' } });
  await call(e, bob, 'PUT', '/api/db/doc', { path: 'beta/' + bobId, value: { d: 1 } });
  // A row in the collection that no player may read (its path fails the rules), as a document a rule hides would be.
  e.DB.raw.prepare("INSERT INTO docs (path, parent, value, seq, by) VALUES ('square/not a path', 'square', '{\"text\":\"hidden\"}', 1, ?)").run(bobId);
  const col = async (c, path) => call(e, c, 'GET', '/api/db/col?path=' + encodeURIComponent(path));
  const got = await (await col(ann, 'square')).json();
  assert.deepEqual(got.docs.map(d => d.id).sort(), [annId, bobId].sort(), 'the unreadable row is left out');
  const watched = (await (await call(e, ann, 'POST', '/api/db/watch', { subs: [{ id: 'q', kind: 'col', path: 'square', v: -1 }] })).json()).changes[0];
  assert.deepEqual(got.docs, watched.docs, 'get and watch answer alike');
  for (const path of [`data/users/${bobId}`, 'beta', 'suggestions']) {
    const r = await col(ann, path); assert.equal(r.status, 403, path);
    assert.doesNotMatch(await r.text(), /secret|"d"/, path);
  }
  assert.deepEqual((await (await col(bob, `data/users/${bobId}`)).json()).docs, [{ id: 'town', value: { name: 'secret' } }], 'your own private collection');
  assert.equal((await col(ann, 'square/' + annId)).status, 400, 'a document path is not a collection');
  assert.equal((await col(ann, '../x')).status, 400);
  assert.equal((await call(e, ann, 'GET', '/api/db/col?path=square', undefined, {})).status, 403, 'needs the page header');
});

test('acquire: granted when free, refused to another holder while live, granted after it runs out, renewed by its holder', async () => {
  const e = env(); const ann = await signIn(e, 'ann'); const annId = await me(e, ann);
  const path = 'members/' + annId;
  const take = async (holder, ttlMs, c = ann, p = path) => { const r = await call(e, c, 'POST', '/api/db/acquire', { path: p, holder, ...(ttlMs === undefined ? {} : { ttlMs }) }); return { status: r.status, ...(await r.json()) }; };
  const t0 = Date.now();
  const a = await take('tab-a', 15000);
  assert.equal(a.status, 200); assert.equal(a.acquired, true); assert.equal(a.holder, 'tab-a');
  const until = Date.parse(a.expiresAt); assert.ok(until >= t0 + 15000 && until <= Date.now() + 15000, a.expiresAt);
  const b = await take('tab-b', 15000);
  assert.deepEqual(b, { status: 200, acquired: false, expiresAt: a.expiresAt }, 'busy is an answer, and never says who holds it');
  const again = await take('tab-a', 20000);
  assert.equal(again.acquired, true); assert.ok(Date.parse(again.expiresAt) > until, 'a renewal runs from now');
  // The lease runs out. Nothing has swept it, so the lease statement itself must see that it ended.
  e.DB.raw.prepare('UPDATE leases SET expires_at = ? WHERE path = ?').run(Date.now() - 1, path);
  assert.equal(e.DB.raw.prepare('SELECT COUNT(*) AS n FROM leases WHERE path = ?').get(path).n, 1);
  const c = await take('tab-b', 15000);
  assert.equal(c.acquired, true); assert.equal(c.holder, 'tab-b');
  assert.equal((await take('tab-a', 15000)).acquired, false, 'and now tab-a waits');
  // ttlMs as the host takes it: absent means 30 s; anything else is clamped to 1 s .. 10 min.
  const ttl = async (t, p) => { e.DB.raw.exec('DELETE FROM leases'); const s = Date.now(), r = await take('x', t, ann, p); return [Date.parse(r.expiresAt) - s, Date.now() - s]; };
  for (const [t, want] of [[undefined, 30000], [0, 30000], [1, 1000], [-5, 1000], [10_000_000, 600000]]) {
    const [got, slack] = await ttl(t, path); assert.ok(got >= want && got <= want + slack + 5, `ttlMs ${t}: ${got}`);
  }
  for (const bad of [{ holder: '' }, { holder: 'x'.repeat(201) }, { holder: 7 }, {}, { holder: 'h', ttlMs: '9' }]) {
    const r = await call(e, ann, 'POST', '/api/db/acquire', { path, ...bad }); assert.equal(r.status, 400, JSON.stringify(bad));
    assert.equal((await r.json()).code, 'invalid_argument');
  }
});

test('acquire needs write permission on the path, and is only for collections the game uses', async () => {
  const e = env({ OWNERS: 'dev:boss' }); const ann = await signIn(e, 'ann'), bob = await signIn(e, 'bob'), boss = await signIn(e, 'boss');
  const annId = await me(e, ann), bobId = await me(e, bob);
  const take = (c, path) => call(e, c, 'POST', '/api/db/acquire', { path, holder: 'h', ttlMs: 5000 });
  for (const [path, status] of [['members/' + bobId, 403], ['guilds/' + bobId, 403], ['hidden/guilds', 403], [`data/users/${bobId}/town`, 403], ['junk/1', 403], ['players/' + annId, 403], ['members', 400], ['members/../x', 400]]) {
    assert.equal((await take(ann, path)).status, status, path);
  }
  assert.equal(e.DB.raw.prepare('SELECT COUNT(*) AS n FROM leases').get().n, 0, 'no refused acquire left a lease');
  assert.equal((await take(ann, 'members/' + annId)).status, 200);
  assert.equal((await take(ann, `data/users/${annId}/town`)).status, 200);
  assert.equal((await take(boss, 'hidden/guilds')).status, 200, 'the owner leases what the owner writes');
  assert.equal((await call(e, ann, 'POST', '/api/db/acquire', { path: 'guilds/' + annId, holder: 'h' }, {})).status, 403, 'needs the page header');
});

test('leases: tied to the player as well as the holder, swept once run out, and none taken after the account is gone', async () => {
  const { acquireLease } = await import('../src/store.js');
  const e = env(); const ann = await signIn(e, 'ann'), bob = await signIn(e, 'bob'); const annId = await me(e, ann), bobId = await me(e, bob);
  const now = Date.now();
  assert.equal((await acquireLease(e.DB, 'hidden/guilds', 'same-tab-id', annId, 10000, now)).acquired, true);
  assert.equal((await acquireLease(e.DB, 'hidden/guilds', 'same-tab-id', bobId, 10000, now)).acquired, false, 'another player can’t renew by naming the holder');
  // Run out leases elsewhere go when the next lease is taken.
  e.DB.raw.prepare('INSERT INTO leases (path, holder, user_id, expires_at) VALUES (?, ?, ?, ?), (?, ?, ?, ?)').run('members/old', 'h', bobId, now - 1, 'members/live', 'h', bobId, now + 60000);
  await acquireLease(e.DB, 'members/' + bobId, 'h', bobId, 10000, now);
  assert.deepEqual(e.DB.raw.prepare('SELECT path FROM leases').all().map(r => r.path).sort(), ['hidden/guilds', 'members/' + bobId, 'members/live'].sort());
  assert.equal((await call(e, ann, 'POST', '/api/account/delete', { confirm: 'delete my account' })).status, 200);
  assert.equal(e.DB.raw.prepare('SELECT COUNT(*) AS n FROM leases WHERE user_id = ?').get(annId).n, 0);
  assert.equal((await acquireLease(e.DB, 'members/' + annId, 'h', annId, 10000)).acquired, false, 'an acquire racing the deletion');
  assert.equal(e.DB.raw.prepare('SELECT COUNT(*) AS n FROM leases WHERE user_id = ?').get(annId).n, 0);
});

test('download my data includes live leases', async () => {
  const e = env(); const ann = await signIn(e, 'ann'); const annId = await me(e, ann);
  await call(e, ann, 'POST', '/api/db/acquire', { path: 'members/' + annId, holder: 'tab-a' });
  const out = await (await call(e, ann, 'GET', '/api/account/export')).json();
  assert.deepEqual(out.leases.map(l => [l.path, l.holder]), [['members/' + annId, 'tab-a']]);
});

test('locks have a daily cap per sign-in, which deleting the account does not reset', async () => {
  const e = env({ LEASES_DAILY: '2' }); let ann = await signIn(e, 'ann'); let id = await me(e, ann);
  const lock = async (c, uid) => (await call(e, c, 'POST', '/api/db/acquire', { path: 'members/' + uid, holder: 'tab' + Math.random() })).status;
  assert.equal(await lock(ann, id), 200); assert.equal(await lock(ann, id), 200);
  assert.equal(await lock(ann, id), 429, 'the third today is refused');
  const out = await (await call(e, ann, 'GET', '/api/account/export')).json();
  assert.ok(out.dailyCounts.some(r => /^lease:/.test(r.key) && r.n === 2), 'lock counts are in the download');
  assert.equal((await call(e, ann, 'POST', '/api/account/delete', { confirm: 'delete my account' })).status, 200);
  ann = await signIn(e, 'ann'); id = await me(e, ann);
  assert.equal(await lock(ann, id), 429, 'a new account on the same sign-in is still capped');
});

test('without a configured provider visitors can browse quests, with no dead sign-in actions', async () => {
  const e = env({ DEV_LOGIN: '0' });
  const page = await (await worker.fetch(new Request(BASE + '/'), e)).text();
  assert.match(page, /Sign-in opens soon/);
  assert.match(page, /Browse quests/);
  assert.doesNotMatch(page, /\/auth\//);
  const remote = await (await worker.fetch(new Request('https://quest.example.com/'), env())).text();
  assert.doesNotMatch(remote, /\/auth\/dev/);
});

test('privacy explains browser-only work and clearing it', async () => {
  const page = await (await worker.fetch(new Request(BASE + '/privacy'), env())).text();
  assert.match(page, /Unsent quest drafts/);
  assert.match(page, /bookmark/);
  assert.match(page, /clear local site data/);
});
