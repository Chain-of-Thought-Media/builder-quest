// A small in-memory stand-in for the artifact runtime (db, user, sample, downloads), for local end-to-end tests only.
(() => {
  const store = new Map(); // path -> data
  const subs = []; // {kind:'col'|'doc', path, cb}
  const clone = v => JSON.parse(JSON.stringify(v));
  const seed = window.__SEED || {};
  for (const [k, v] of Object.entries(seed)) store.set(k, clone(v));
  window.__STORE = store;
  const colSnap = path => ({ docs: [...store.entries()].filter(([k]) => k.startsWith(path + '/') && !k.slice(path.length + 1).includes('/')).map(([k, v]) => ({ id: k.slice(path.length + 1), data: () => clone(v) })) });
  // A snapshot is taken when it's read, like the real db: a later write doesn't change a snapshot already in hand.
  const docSnap = path => { const has = store.has(path), v = has ? clone(store.get(path)) : undefined; return { exists: has, data: () => clone(v) }; };
  const fire = () => setTimeout(() => { for (const s of subs) s.cb(s.kind === 'col' ? colSnap(s.path) : docSnap(s.path)); }, 5);
  const docApi = path => ({
    get: async () => docSnap(path),
    set: async v => { store.set(path, clone(v)); window.__WRITES = (window.__WRITES || 0) + 1; fire(); },
    onSnapshot: (cb) => { subs.push({ kind: 'doc', path, cb }); setTimeout(() => cb(docSnap(path)), 5); return () => {}; },
  });
  const db = {
    doc: docApi,
    collection: path => ({
      doc: id => docApi(path + '/' + id),
      onSnapshot: (cb) => { subs.push({ kind: 'col', path, cb }); setTimeout(() => cb(colSnap(path)), 5); return () => {}; },
    }),
  };
  const NAMES = { 'u-me': 'Test Player', 'u-ann': 'Ann Example', 'u-bob': 'Bob Example' };
  const user = { id: async () => 'u-me', isOwner: async () => !!window.__OWNER, profiles: async ids => Object.fromEntries(ids.map(i => [i, { name: NAMES[i] || '' }])) };
  const verdict = { checks: Array(12).fill(true), verdict: 'pass', feedback: 'You named the town and gave the sign a voice.', quote: '' };
  const sample = Object.assign(async () => ({ text: JSON.stringify(verdict) }), { json: async () => clone(verdict) });
  const caps = { db, user, sample, downloads: null };
  window.claude = { use: async name => caps[name] ?? null };
})();
