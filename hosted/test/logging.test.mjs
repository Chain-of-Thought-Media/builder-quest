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

test('a failed progress refresh is logged without its message', async () => {
  const e = env({ ADA_FAKE: '1' }); const ann = await signIn(e, 'ann');
  const prepare = e.DB.prepare.bind(e.DB);
  e.DB.prepare = sql => (/^SELECT .*FROM verdicts/.test(sql) && !/COUNT/.test(sql) ? { bind: () => ({ all: async () => { throw failWith(); }, first: async () => { throw failWith(); } }) } : prepare(sql));
  const { logged, text } = await logsOf(() => call(e, ann, 'POST', '/api/ada/judge', { quest: 'm1', text: 'my town is Ember' }));
  e.DB.prepare = prepare;
  assert.ok(logged.length, 'the failure was logged');
  assert.doesNotMatch(text, /secret player text|sk-ant/);
});
