export const json = (body, status = 200, headers = {}) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers } });
export const fail = (status, code, message) => json({ code, message }, status);
export const day = (now = Date.now()) => new Date(now).toISOString().slice(0, 10);
export const randomToken = (bytes = 32) => { const a = crypto.getRandomValues(new Uint8Array(bytes)); return btoa(String.fromCharCode(...a)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
export async function sha256(text) { const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)); return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join(''); }
// A name sent twice (another subdomain planting a second copy) counts as not sent at all.
export function cookies(req) { const out = {}, twice = new Set(); for (const part of (req.headers.get('cookie') || '').split(';')) { const i = part.indexOf('='); if (i > 0) { const k = part.slice(0, i).trim(); if (k in out) twice.add(k); out[k] = part.slice(i + 1).trim(); } } for (const k of twice) delete out[k]; return out; }
export const cookie = (name, value, maxAge, secure = true) => `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure ? '; Secure' : ''}`;

/** Count one use of `key` today; false (and no count) once `limit` is reached. */
export async function take(db, key, limit, now = Date.now()) {
  if (!(limit > 0)) return false;
  const row = await db.prepare('INSERT INTO usage (day, key, n) VALUES (?1, ?2, 1) ON CONFLICT (day, key) DO UPDATE SET n = n + 1 WHERE n < ?3 RETURNING n').bind(day(now), key, limit).first();
  return !!row;
}
