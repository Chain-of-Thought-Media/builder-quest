// The database rules, enforced on the server from the same declaration the artifact uses (web/capabilities.json).
// Levels: view < interact < admin < owner. `self` is a level nobody holds, not even the owner.
// For each operation the most specific matching rule that sets it applies; with none, reading needs `view` and
// writing needs `interact`. `{self}` matches only the caller's own id. `data/users/<id>/...` is private to <id>,
// whatever the rules say, the owner included.

export const RANK = { view: 1, interact: 2, admin: 3, owner: 4, self: Infinity };
const SEG = /^[A-Za-z0-9_.-]{1,128}$/;

/** Split and check a path. Returns its segments, or null for a malformed path. */
export function segments(path) {
  if (typeof path !== 'string' || path.length > 512) return null;
  const s = path.split('/');
  return s.every(x => SEG.test(x) && x !== '.' && x !== '..') ? s : null;
}

function matches(pattern, segs, uid) {
  const p = pattern.split('/');
  if (p.length > segs.length) return false;
  return p.every((x, i) => (x === '{self}' ? !!uid && segs[i] === uid : x === segs[i]));
}

/** The level an operation ('read' | 'write') on `path` needs, for caller `uid`. */
export function needed(rules, path, op, uid) {
  const segs = segments(path);
  if (!segs) return 'self';
  let best = null, len = -1;
  for (const r of rules) {
    if (r[op] == null || !matches(r.path, segs, uid)) continue;
    const n = r.path.split('/').length;
    if (n > len) { best = r[op]; len = n; }
  }
  return best ?? (op === 'read' ? 'view' : 'interact');
}

/** May a caller with `role` (a level name) and id `uid` do `op` on `path`? */
export function allowed(rules, path, op, uid, role) {
  const segs = segments(path);
  if (!segs || !uid) return false;
  if (segs[0] === 'data') {
    // Only data/users/<own id>/... exists under data/.
    return segs[1] === 'users' && segs.length >= 3 && segs[2] === uid;
  }
  const need = needed(rules, path, op, uid);
  return (RANK[role] || 0) >= (RANK[need] ?? Infinity);
}

/** Even segment counts are documents, odd ones collections. */
export const isDoc = path => { const s = segments(path); return !!s && s.length % 2 === 0; };
export const isCollection = path => { const s = segments(path); return !!s && s.length % 2 === 1; };
