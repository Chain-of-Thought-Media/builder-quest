// What the Worker logs when something fails: never an error's message, which can carry an upstream response, a
// player's text or a document path naming a player. Each test makes a real handler fail with a secret in the message.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeD1 } from './d1.mjs';
import worker from '../src/worker.js';
import { setClientForTests } from '../src/ada.js';

const BASE = 'http://localhost:8787';
const SECRET = 'secret player text sk-ant-123';
const env = (extra = {}) => ({ DB: makeD1(), DEV_LOGIN: '1', ASSETS: { fetch: async () => new Response('<game>') }, ANTHROPIC_API_KEY: 'test-key', ADA_MODEL: 'claude-haiku-5-5', ...extra });
const signIn = async (e, as) => (await worker.fetch(new Request(`${BASE}/auth/dev?as=${as}&name=${as}`), e)).headers.get('set-cookie').split(';')[0];
const call = (e, cookie, method, path, body) => worker.fetch(new Request(BASE + path, { method, headers: { cookie, 'x-bq': '1', ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined }), e);
const me = async (e, c) => (await (await call(e, c, 'GET', '/api/me')).json()).id;

async function logsOf(fn) {
  const logged = [], orig = console.error;
  console.error = (...a) => logged.push(a);
  try { await fn(); } finally { console.error = orig; }
  const text = JSON.stringify(logged.map(a => a.map(x => (x instanceof Error ? { message: x.message, stack: x.stack } : x))));
  return { logged, text };
}
const failWith = () => new Error('upstream said:\n    at ' + SECRET);

test('an Ada failure is logged without its message', async () => {
  const e = env(); const ann = await signIn(e, 'ann');
  setClientForTests(() => ({ messages: { create: async () => { throw Object.assign(failWith(), { status: 500 }); } } }));
  const { logged, text } = await logsOf(() => call(e, ann, 'POST', '/api/ada/judge', { quest: 'm1', text: 'my town is Ember' }));
  assert.ok(logged.length, 'the failure was logged');
  assert.doesNotMatch(text, /secret player text|sk-ant/);
});

test('a failed poll read is logged without the message or the document path', async () => {
  const e = env(); const ann = await signIn(e, 'ann'); const id = await me(e, ann);
  const prepare = e.DB.prepare.bind(e.DB);
  e.DB.prepare = sql => (/FROM docs/.test(sql) ? { bind: () => ({ first: async () => { throw failWith(); }, all: async () => { throw failWith(); } }) } : prepare(sql));
  const { logged, text } = await logsOf(() => call(e, ann, 'POST', '/api/db/watch', { subs: [{ id: 'j', kind: 'col', path: 'data/users/' + id, v: -1 }] }));
  e.DB.prepare = prepare;
  assert.ok(logged.length, 'the failure was logged');
  assert.doesNotMatch(text, /secret player text|sk-ant/); assert.ok(!text.includes(id), 'no player id in the log');
});

test('a request that fails with a 500 is logged without its message', async () => {
  const e = env({ ASSETS: { fetch: async () => { throw failWith(); } } });
  const { logged, text } = await logsOf(async () => assert.equal((await worker.fetch(new Request(BASE + '/style.css'), e)).status, 500));
  assert.ok(logged.length, 'the failure was logged');
  assert.doesNotMatch(text, /secret player text|sk-ant/);
});

// Fails only the refresh itself (it alone reads progress_inputs), so each handler's own catch is what logs it.
const failRefresh = e => { const prepare = e.DB.prepare.bind(e.DB); e.DB.prepare = sql => (/^SELECT through, sugg FROM progress_inputs/.test(sql) ? { bind: () => ({ first: async () => { throw failWith(); }, all: async () => { throw failWith(); } }) } : prepare(sql)); return () => { e.DB.prepare = prepare; }; };

test('a progress refresh failing after a verdict is logged without its message', async () => {
  const e = env({ ADA_FAKE: '1' }); const ann = await signIn(e, 'ann'); const undo = failRefresh(e);
  let r; const { logged, text } = await logsOf(async () => { r = await call(e, ann, 'POST', '/api/ada/judge', { quest: 'm1', text: 'my town is Ember' }); });
  undo();
  assert.equal(r.status, 200, 'the verdict still stands');
  assert.ok(logged.some(a => a[0] === 'progress refresh failed'), 'logged by the refresh handler');
  assert.match(text, /failWith/, 'the error logged is the injected read failure (its stack frames), not some other one');
  assert.doesNotMatch(text, /secret player text|sk-ant/);
});

test('a progress refresh failing after saving suggestions is logged without its message', async () => {
  const e = env(); const ann = await signIn(e, 'ann'); const id = await me(e, ann); const undo = failRefresh(e);
  let r; const { logged, text } = await logsOf(async () => { r = await call(e, ann, 'PUT', '/api/db/doc', { path: 'suggestions/' + id, value: { items: [] } }); });
  undo();
  assert.equal(r.status, 200, 'the save still stands');
  assert.ok(logged.some(a => a[0] === 'progress refresh failed'), 'logged by the refresh handler');
  assert.match(text, /failWith/, 'the error logged is the injected read failure (its stack frames), not some other one');
  assert.doesNotMatch(text, /secret player text|sk-ant/);
});

// Restoring relies on this: once Ada is off, nothing an older call does can write after ADA_DEADLINE_MS.
test('an Ada answer that stalls is abandoned at the deadline and records nothing', async t => {
  const { ADA_DEADLINE_MS } = await import('../src/ada.js');
  const e = env(); const ann = await signIn(e, 'ann');
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let aborted = false, asked; const calledAda = new Promise(r => { asked = r; });
  setClientForTests(() => ({ messages: { create: (p, o) => { asked(); return new Promise((_, no) => o && o.signal && o.signal.addEventListener('abort', () => { aborted = true; no(Object.assign(new Error('aborted'), { name: 'AbortError' })); })); } } }));
  const pending = logsOf(() => call(e, ann, 'POST', '/api/ada/judge', { quest: 'm1', text: 'my town is Ember' }));
  // Wait for the request to reach the model call however long the database steps before it take, then pass the deadline.
  await calledAda; t.mock.timers.tick(ADA_DEADLINE_MS); await new Promise(r => setImmediate(r));
  assert.ok(aborted, 'the call was aborted');
  await pending;
  assert.equal(e.DB.raw.prepare('SELECT COUNT(*) AS n FROM verdicts').get().n, 0);
});

test('an answer that arrives after the deadline is not recorded', async () => {
  const { ADA_DEADLINE_MS } = await import('../src/ada.js');
  const e = env(); const ann = await signIn(e, 'ann'); const now = Date.now;
  const reply = { stop_reason: 'end_turn', model: 'claude-haiku-5-5', usage: {}, content: [{ type: 'text', text: '{"checks":[true,true,true],"verdict":"pass","feedback":"ok","quote":""}' }] };
  setClientForTests(() => ({ messages: { create: async () => { const late = now() + ADA_DEADLINE_MS + 1000; Date.now = () => late; return reply; } } }));
  let r; try { r = await call(e, ann, 'POST', '/api/ada/judge', { quest: 'm1', text: 'my town is Ember' }); } finally { Date.now = now; }
  assert.equal(r.status, 504);
  assert.equal(e.DB.raw.prepare('SELECT COUNT(*) AS n FROM verdicts').get().n, 0);
});

test('a second look whose answer comes too late is given back, so the player can still use it', async () => {
  const { ADA_DEADLINE_MS } = await import('../src/ada.js');
  const e = env(); const ann = await signIn(e, 'ann'); const now = Date.now;
  const work = { quest: 'm1', text: 'Lanternfall', link: '' };
  const say = text => ({ stop_reason: 'end_turn', content: [{ type: 'text', text }], usage: {} });
  setClientForTests(() => ({ messages: { create: async () => say('{"checks":[true,false,false],"verdict":"needs_more","feedback":"f","quote":""}') } }));
  const first = await (await call(e, ann, 'POST', '/api/ada/judge', work)).json();
  setClientForTests(() => ({ messages: { create: async () => { const late = now() + ADA_DEADLINE_MS + 1000; Date.now = () => late; return say('{"checks":[true,true,true],"verdict":"pass","feedback":"f","quote":""}'); } } }));
  let r; try { r = await call(e, ann, 'POST', '/api/ada/judge', { ...work, appeal: { first: first.id, note: 'see line 2' } }); } finally { Date.now = now; }
  assert.equal(r.status, 504);
  setClientForTests(() => ({ messages: { create: async () => say('{"checks":[true,true,true],"verdict":"pass","feedback":"f","quote":""}') } }));
  assert.equal((await call(e, ann, 'POST', '/api/ada/judge', { ...work, appeal: { first: first.id, note: 'see line 2' } })).status, 200, 'the second look is still there');
});
