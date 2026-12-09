import test from 'node:test';
import assert from 'node:assert/strict';
import { makeD1 } from './d1.mjs';
import worker from '../src/worker.js';

const BASE = 'http://localhost:8787';
const env = () => ({ DB: makeD1(), DEV_LOGIN: '1', OWNERS: 'dev:boss', ASSETS: { fetch: async () => new Response('<game>') } });
const signIn = async (e, as) => (await worker.fetch(new Request(`${BASE}/auth/dev?as=${as}&name=${as}`), e)).headers.get('set-cookie').split(';')[0];
const call = (e, c, method, path, body) => worker.fetch(new Request(BASE + path, { method, headers: { cookie: c, 'x-bq': '1', 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }), e);
const me = async (e, c) => (await (await call(e, c, 'GET', '/api/me')).json()).id;

test('guild documents follow the published rules on our own server', async () => {
  const e = env(); const ann = await signIn(e, 'ann'), bob = await signIn(e, 'bob'), boss = await signIn(e, 'boss');
  const a = await me(e, ann), b = await me(e, bob);
  assert.equal((await call(e, ann, 'PUT', '/api/db/doc', { path: 'guilds/' + a, value: { name: 'Night Shippers', line: '', at: 1 } })).status, 200);
  assert.equal((await call(e, ann, 'PUT', '/api/db/doc', { path: 'members/' + a, value: { items: [a] } })).status, 200);
  assert.equal((await call(e, bob, 'PUT', '/api/db/doc', { path: 'guilds/' + a, value: { name: 'mine now' } })).status, 403, 'not someone else’s guild');
  assert.equal((await call(e, bob, 'PUT', '/api/db/doc', { path: 'members/' + a, value: { items: [] } })).status, 403);
  // A well-formed document, so only ownership can be why it's refused.
  assert.equal((await call(e, boss, 'PUT', '/api/db/doc', { path: 'guilds/' + a, value: { name: 'Taken Over', line: '', at: 2 } })).status, 403, 'not even the owner');
  assert.equal((await call(e, boss, 'PUT', '/api/db/doc', { path: 'members/' + a, value: { items: [] } })).status, 403, 'the owner can’t clear a player’s memberships');
  assert.equal((await call(e, bob, 'PUT', '/api/db/doc', { path: 'hidden/guilds', value: { ids: [a] } })).status, 403, 'only the owner hides');
  assert.equal((await call(e, boss, 'PUT', '/api/db/doc', { path: 'hidden/guilds', value: { ids: [a] } })).status, 200);
  const w = await (await call(e, bob, 'POST', '/api/db/watch', { subs: [{ id: 'g', kind: 'col', path: 'guilds', v: -1 }] })).json();
  assert.deepEqual(w.changes[0].docs.map(d => d.id), [a], 'everyone can read the guild board');
});
