export const json = (body, status = 200, headers = {}) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers } });
export const fail = (status, code, message) => json({ code, message }, status);
// Nothing a request does is written once this long has passed since it arrived: each write path checks just before
// it writes (worker.js, auth.js, ada.js). So once MAINTENANCE is on, waiting longer than this means no request
// admitted before it can still write (README, restore steps). Ada's deadline is this one.
export const WRITE_DEADLINE_MS = 60_000;
// A missing start time would make every check pass, so it is an error, not a pass.
export const pastDeadline = started => { if (!Number.isFinite(started)) throw new Error('no request start time'); return Date.now() - started > WRITE_DEADLINE_MS; };
export const tooSlow = () => fail(408, 'too_slow', 'That took too long. Try again.');
export const day = (now = Date.now()) => new Date(now).toISOString().slice(0, 10);
export const randomToken = (bytes = 32) => { const a = crypto.getRandomValues(new Uint8Array(bytes)); return btoa(String.fromCharCode(...a)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
export async function sha256(text) { const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)); return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join(''); }
// A name sent twice (another subdomain planting a second copy) counts as not sent at all.
export function cookies(req) { const out = {}, twice = new Set(); for (const part of (req.headers.get('cookie') || '').split(';')) { const i = part.indexOf('='); if (i > 0) { const k = part.slice(0, i).trim(); if (k in out) twice.add(k); out[k] = part.slice(i + 1).trim(); } } for (const k of twice) delete out[k]; return out; }
export const cookie = (name, value, maxAge, secure = true) => `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure ? '; Secure' : ''}`;

export const TOO_BIG = Symbol('too big');
/** Read a JSON body of at most `max` bytes: the value, null if it isn't JSON, or TOO_BIG. Stops reading as soon as the limit is passed. */
export async function readJson(req, max) {
  if (Number(req.headers.get('content-length') || 0) > max) return TOO_BIG;
  if (!req.body) return null;
  const reader = req.body.getReader(), parts = []; let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) { await reader.cancel(); return TOO_BIG; }
    parts.push(value);
  }
  const all = new Uint8Array(size); let at = 0;
  for (const p of parts) { all.set(p, at); at += p.byteLength; }
  try { return JSON.parse(new TextDecoder().decode(all)); } catch { return null; }
}

/** Give back one use of `key` today (a call that never reached the model, or failed). */
export async function giveBack(db, key, now = Date.now()) {
  await db.prepare('UPDATE usage SET n = n - 1 WHERE day = ? AND key = ? AND n > 0').bind(day(now), key).run();
}

/** Count one use of `key` today; false (and no count) once `limit` is reached. */
export async function take(db, key, limit, now = Date.now()) {
  if (!(limit > 0)) return false;
  const row = await db.prepare('INSERT INTO usage (day, key, n) VALUES (?1, ?2, 1) ON CONFLICT (day, key) DO UPDATE SET n = n + 1 WHERE n < ?3 RETURNING n').bind(day(now), key, limit).first();
  return !!row;
}

/** What to log about a failure: a fixed label, the error's name and HTTP status, and its stack frames (code locations).
 *  Never its message, which can carry an upstream response or a player's text. Logged at error level, so Workers
 *  Issues records it (README, Operating it). */
export function logFailure(label, e) {
  // The stack starts with "Name: message", and the message may span lines; drop it before keeping frame lines.
  const stack = e && typeof e.stack === 'string' ? e.stack : '', head = e && typeof e.message === 'string' ? String(e.name) + ': ' + e.message : null;
  const frames = (head && stack.startsWith(head) ? stack.slice(head.length) : stack).split('\n').filter(l => /^\s+at /.test(l)).slice(0, 8).join('\n');
  console.error(label, { name: (e && typeof e.name === 'string' && e.name.slice(0, 60)) || typeof e, status: e && Number.isInteger(e.status) ? e.status : undefined, frames });
}
