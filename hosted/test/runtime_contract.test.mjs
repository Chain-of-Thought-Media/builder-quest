// The same game page runs on the artifact host and on our own site, where runtime/runtime.js stands in for the
// host's db. The browser tests run the page against tests/e2e/stub.js, so a method the page calls that the stub has
// and our runtime lacks would pass every browser test and fail only on the hosted site. These tests close that gap:
// every db method the page calls, and every one the stub offers, must exist in our runtime, and work end to end.
process.env.TZ = 'UTC';
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { makeD1 } from './d1.mjs';
import worker from '../src/worker.js';

const ROOT = new URL('../../', import.meta.url);
const read = p => readFileSync(new URL(p, ROOT), 'utf-8');
const BASE = 'http://localhost:8787';

/** Run a script in a bare window with just enough of the browser for it to load. Returns that window. */
function load(file, extra = {}) {
  const win = {
    console, setTimeout, clearTimeout, URL, Blob, JSON,
    document: { visibilityState: 'hidden', addEventListener() {}, createElement: () => ({ append() {}, remove() {}, click() {} }), body: { append() {}, appendChild() {} } },
    location: { assign() {}, reload() {} },
    addEventListener() {},
    fetch: async () => { throw new Error('no network in this test'); },
    ...extra,
  };
  win.window = win;
  vm.createContext(win);
  vm.runInContext(read(file), win, { filename: file });
  return win;
}

const fns = o => Object.keys(o).filter(k => typeof o[k] === 'function').sort();
/** Every method on each kind of db object: the db itself, a document, a collection. */
function surface(db) {
  return { db: fns(db), doc: fns(db.doc('a/b')), col: fns(db.collection('a')), colDoc: fns(db.collection('a').doc('b')) };
}

// The page's calls on the db, walked from the source: every chain that starts at S.db, through any name a ref is
// kept under (const ref = S.db.doc(path); ref.acquire(...)), ending in the method it calls on a document or collection.
function pageCalls(src) {
  const calls = new Set(), aliases = new Map();
  const close = i => { let depth = 0; for (; i < src.length; i++) { if (src[i] === '(') depth++; else if (src[i] === ')' && --depth === 0) return i; } throw new Error('unbalanced'); };
  // Follows .name(...) links from position i with the object kind `kind`; records the last call's kind and method.
  const walk = (i, kind) => {
    const re = /^\s*\.\s*([A-Za-z_$][\w$]*)\s*\(/;
    let m, last = null;
    while ((m = re.exec(src.slice(i, i + 200)))) {
      const name = m[1], open = i + m[0].length - 1, end = close(open);
      last = { kind, name };
      if (kind === 'db' && name === 'doc') kind = 'doc';
      else if (kind === 'db' && name === 'collection') kind = 'col';
      else if (kind === 'col' && name === 'doc') kind = 'doc';
      else { kind = 'result'; }
      i = end + 1;
      if (kind === 'result') break;
    }
    return { last, kind, i };
  };
  for (const m of src.matchAll(/\bS\.db\b/g)) {
    const { last, kind, i } = walk(m.index + m[0].length, 'db');
    if (last && kind === 'result') calls.add(last.kind + '.' + last.name);
    // A ref kept under a name: `const ref = S.db.doc(path)` with nothing called on it yet.
    const before = src.slice(Math.max(0, m.index - 60), m.index).match(/(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*$/);
    if (before && (kind === 'doc' || kind === 'col') && /^\s*[;,\n)]/.test(src.slice(i, i + 5))) aliases.set(before[1], kind);
  }
  for (const [name, kind] of aliases) {
    for (const m of src.matchAll(new RegExp(`\\b${name.replace(/\$/g, '\\$')}(?=\\s*\\.)`, 'g'))) {
      const { last } = walk(m.index + name.length, kind);
      if (last) calls.add(last.kind + '.' + last.name);
    }
  }
  return { calls: [...calls].sort(), aliases: [...aliases.keys()] };
}

const stubDb = () => load('tests/e2e/stub.js').claude.use('db');
const hostedDb = () => load('hosted/runtime/runtime.js').claude.use('db');

test('the page walk finds the calls it must (so an empty walk can’t pass)', () => {
  const { calls, aliases } = pageCalls(read('web/src/index.html'));
  for (const c of ['col.get', 'col.onSnapshot', 'doc.get', 'doc.set', 'doc.onSnapshot', 'doc.acquire']) assert.ok(calls.includes(c), `${c} in ${calls}`);
  assert.ok(aliases.includes('ref'), 'withLease keeps its ref as `ref`');
});

test('every db method the page calls exists in the hosted runtime and in the test stub', async () => {
  const { calls } = pageCalls(read('web/src/index.html'));
  const hosted = surface(await hostedDb()), stub = surface(await stubDb());
  const has = (s, c) => { const [kind, name] = c.split('.'); return (s[kind] || []).includes(name); };
  assert.deepEqual(calls.filter(c => !has(hosted, c)), [], 'missing from hosted/runtime/runtime.js');
  assert.deepEqual(calls.filter(c => !has(stub, c)), [], 'missing from tests/e2e/stub.js');
});

test('everything the test stub’s db offers, the hosted runtime offers too', async () => {
  const hosted = surface(await hostedDb()), stub = surface(await stubDb());
  for (const kind of Object.keys(stub)) {
    assert.deepEqual(stub[kind].filter(n => !hosted[kind].includes(n)), [], `${kind}: in the stub, not in hosted/runtime/runtime.js`);
  }
});

// The runtime against the real Worker in this process: the paths, bodies and answers line up, not just the names.
async function hostedAs(e, as) {
  const r = await worker.fetch(new Request(`${BASE}/auth/dev?as=${as}&name=${as}`), e);
  const cookie = r.headers.get('set-cookie').split(';')[0];
  const fetch = (url, init = {}) => worker.fetch(new Request(BASE + url, { ...init, headers: { ...init.headers, cookie } }), e);
  const win = load('hosted/runtime/runtime.js', { fetch });
  return { db: await win.claude.use('db'), id: await (await win.claude.use('user')).id() };
}

test('hosted runtime, end to end: collection get and acquire', async () => {
  const e = { DB: makeD1(), DEV_LOGIN: '1', ASSETS: { fetch: async () => new Response('') } };
  const ann = await hostedAs(e, 'ann'), bob = await hostedAs(e, 'bob');
  await ann.db.doc('guilds/' + ann.id).set({ name: 'Lantern', at: 1 });
  await bob.db.collection('data/users/' + bob.id).doc('town').set({ name: 'secret' });
  const g = await bob.db.collection('guilds').get();
  assert.equal(g.size, 1); assert.equal(g.empty, false);
  assert.equal(g.docs[0].id, ann.id); assert.deepEqual(g.docs[0].data(), { name: 'Lantern', at: 1 }); assert.equal(g.docs[0].exists, true);
  assert.equal((await ann.db.collection('square').get()).empty, true);
  assert.equal((await bob.db.collection('data/users/' + bob.id).get()).docs[0].data().name, 'secret');
  await assert.rejects(ann.db.collection('data/users/' + bob.id).get(), e2 => e2.code === 'not_granted');

  const got = await ann.db.doc('members/' + ann.id).acquire({ holder: 'tab-a', ttlMs: 15000 });
  assert.equal(got.acquired, true); assert.equal(got.holder, 'tab-a'); assert.ok(Date.parse(got.expiresAt) > Date.now());
  const busy = await ann.db.doc('members/' + ann.id).acquire({ holder: 'tab-b', ttlMs: 15000 });
  assert.equal(busy.acquired, false); assert.equal(busy.holder, undefined); assert.equal(busy.expiresAt, got.expiresAt);
  assert.equal((await ann.db.doc('members/' + ann.id).acquire({ holder: 'tab-a', ttlMs: 15000 })).acquired, true, 'the holder renews');
  await assert.rejects(bob.db.doc('members/' + ann.id).acquire({ holder: 'tab-x', ttlMs: 15000 }), e2 => e2.code === 'not_granted');
});
