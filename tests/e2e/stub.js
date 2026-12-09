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
  // Opt-in access rules: set window.__RULES to the `db.rules` array from web/capabilities.json and every call the page
  // makes is checked the way the artifact-capabilities contract describes the host. This is a model of the host, not
  // the host. What it assumes: levels view < interact < admin < owner, and `self` is held by nobody; a `{self}` segment
  // matches only the viewer's own id; the longest matching rule that sets an operation decides it, so `players/{self}`
  // takes its read from `players`; an undeclared path is read by `view` and written by `interact`; `data/users/<id>/`
  // is open to that user only. The viewer is u-me at `interact`, or `owner` when window.__OWNER is set.
  // Tests that play another player write through window.__STORE and call window.__FIRE(), which skips the rules.
  const UID = 'u-me', LV = { view: 0, interact: 1, admin: 2, owner: 3, self: 4 };
  const allowed = (op, path) => {
    const rules = window.__RULES; if (!rules) return true;
    const segs = path.split('/');
    if (segs[0] === 'data' && segs[1] === 'users') return segs[2] === UID;
    let best = null;
    for (const r of rules) {
      const rs = r.path.split('/');
      if (rs.length > segs.length || !(op in r)) continue;
      if (!rs.every((x, i) => x === '{self}' ? segs[i] === UID : x === segs[i])) continue;
      if (!best || rs.length > best.len) best = { len: rs.length, need: r[op] };
    }
    const need = best ? best.need : (op === 'read' ? 'view' : 'interact');
    return (window.__OWNER ? LV.owner : LV.interact) >= LV[need];
  };
  const denied = (op, path) => Object.assign(new Error(`${op} denied: ${path}`), { code: 'permission_denied' });
  window.__ALLOWED = allowed;
  // fire(only) delivers to the subscriptions on that one path, like a snapshot that arrives on its own.
  const fire = only => setTimeout(() => { for (const s of subs) if (!only || s.path === only) s.cb(s.kind === 'col' ? colSnap(s.path) : docSnap(s.path)); }, 5);
  const docApi = path => ({
    get: async () => { if (!allowed('read', path)) throw denied('read', path); if (window.__SLOW_GET) await new Promise(r => setTimeout(r, window.__SLOW_GET)); return docSnap(path); },
    // window.__FAIL_SET = 'guilds/u-me' makes writes to that one path fail, like a dropped connection.
    // window.__SLOW_SET = ms holds a write in flight for that long before it lands.
    set: async v => { if (!allowed('write', path)) throw denied('write', path); if (window.__FAIL_SET === path) throw new Error('unavailable'); if (window.__SLOW_SET) await new Promise(r => setTimeout(r, window.__SLOW_SET)); store.set(path, clone(v)); window.__WRITES = (window.__WRITES || 0) + 1; fire(); },
    // Cooperative lease, as db.d.ts describes acquire: granted when free, lapsed or already this holder's. Another tab
    // is played by putting a lease in window.__LEASES: path -> {holder, until}.
    acquire: async ({ holder, ttlMs }) => {
      if (!allowed('write', path)) throw denied('write', path);
      if (window.__SLOW_ACQUIRE) await new Promise(r => setTimeout(r, window.__SLOW_ACQUIRE));
      if (window.__ACQUIRE_FAIL) throw Object.assign(new Error('unavailable'), { code: 'unavailable' });
      const L = window.__LEASES = window.__LEASES || new Map(), now = Date.now(), cur = L.get(path);
      if (cur && cur.until > now && cur.holder !== holder) return { acquired: false, expiresAt: new Date(cur.until).toISOString() };
      L.set(path, { holder, until: now + Math.min(Math.max(ttlMs || 30000, 1000), 600000) });
      // window.__LEASE_EXPIRES_IN = ms plays a host whose lease in force ends that soon (one that kept an earlier grant's
      // expiry on renewal, say): the grant reports it in expiresAt, as db.d.ts says, and the page must believe it.
      if (window.__LEASE_EXPIRES_IN) L.get(path).until = now + window.__LEASE_EXPIRES_IN;
      // window.__HOST_SKEW = ms plays a host whose clock runs that far from this device's (negative: the device is fast).
      return { acquired: true, holder, expiresAt: new Date(L.get(path).until + (window.__HOST_SKEW || 0)).toISOString() };
    },
    // window.__HOLD_SNAP = path withholds that doc's first snapshot until __FIRE(path); __ERR_SNAP = path errors it.
    onSnapshot: (cb, err) => { if (!allowed('read', path)) { setTimeout(() => err && err(denied('read', path)), 5); return () => {}; }
      if (window.__ERR_SNAP === path) { setTimeout(() => err && err(Object.assign(new Error('unavailable'), { code: 'unavailable' })), 5); return () => {}; }
      subs.push({ kind: 'doc', path, cb, err }); if (window.__HOLD_SNAP !== path) setTimeout(() => cb(docSnap(path)), 5); return () => {}; },
  });
  window.__FIRE = only => fire(only);
  // A live subscription failing after its first snapshot (window.__FAIL_SNAP('asks')).
  window.__FAIL_SNAP = p => { for (const s of subs) if (s.path === p && s.err) s.err(Object.assign(new Error('unavailable'), { code: 'unavailable' })); };
  window.__RELEASE = p => { for (const [path, sub, cb] of window.__HELD || []) if (path === p) { sub.cb = cb; cb(colSnap(path)); } };
  const db = {
    doc: docApi,
    collection: path => ({
      doc: id => docApi(path + '/' + id),
      get: async () => { if (!allowed('read', path)) throw denied('read', path); return colSnap(path); },
      // window.__HOLD lists collections whose snapshots wait for window.__RELEASE(path): late data, on demand.
      onSnapshot: (cb, err) => { if (!allowed('read', path)) { setTimeout(() => err && err(denied('read', path)), 5); return () => {}; }
        const sub = { kind: 'col', path, cb, err }; subs.push(sub);
        if ((window.__HOLD || []).includes(path)) { sub.cb = () => {}; (window.__HELD = window.__HELD || []).push([path, sub, cb]); }
        else setTimeout(() => cb(colSnap(path)), 5); return () => {}; },
    }),
  };
  const NAMES = Object.assign({ 'u-me': 'Test Player', 'u-ann': 'Ann Example', 'u-bob': 'Bob Example' }, window.__NAMES || {});
  const user = { id: async () => 'u-me', isOwner: async () => !!window.__OWNER, profiles: async ids => Object.fromEntries(ids.map(i => [i, { name: NAMES[i] || '' }])) };
  const verdict = { checks: Array(12).fill(true), verdict: 'pass', feedback: 'You named the town and gave the sign a voice.', quote: '' };
  const sample = Object.assign(async () => ({ text: JSON.stringify(verdict) }), { json: async () => clone(verdict) });
  const caps = { db, user, sample, downloads: null };
  window.claude = { use: async name => caps[name] ?? null };
})();
