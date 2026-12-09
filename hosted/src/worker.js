// Builder Quest on our own site: the same game file as the artifact, with a runtime (public/runtime.js) that
// answers claude.use('user' | 'db' | 'downloads') from this Worker, and Ada judging on our side.
import CAPS from '../../web/capabilities.json' with { type: 'json' };
import { allowed, isCollection, isDoc } from './rules.js';
import { getDoc, listCollection, setDoc, versions } from './store.js';
import { currentUser, handleAuth, identity, isLocal, roleOf, sessionCookie } from './auth.js';
import { deleteAccount, exportAccount } from './account.js';
import { privacyPage } from './privacy.js';
import { handleAda } from './ada.js';
import { createToken, revokeToken, tokenInfo } from './connector.js';
import { handleMcp } from './mcp.js';
import { cookie, fail, json, readJson, take, TOO_BIG } from './http.js';
import { landingPage } from './landing.js';
import { refreshProgress } from './progress.js';

const RULES = CAPS.db.rules;
// Only the collections the game uses can be written: the rules' top-level paths, and each player's data/users/<id>.
const TOPS = new Set([...RULES.map(r => r.path.split('/')[0]), 'data']);
const SERVER_OWNED = new Set(['players']); // written only by the server, never by the page
const LIMITS = { docs: 1000, bytes: 2_000_000, allBytes: 300_000_000 };
// The game shows other players' words on our own origin. Escaping in the game is the real defence; this policy is
// a backstop that stops off-site loads and sending data anywhere but our own server. It doesn't stop inline
// script ('unsafe-inline' is needed by the single-file game), so it is not a defence against injected markup.
const CSP = [
  "default-src 'self'", "script-src 'self' 'unsafe-inline'", "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  'font-src https://fonts.gstatic.com', "img-src 'self' data: blob:", "connect-src 'self'", "frame-src 'none'",
  "object-src 'none'", "base-uri 'none'", "form-action 'self'", "frame-ancestors 'none'",
].join('; ');
const SECURITY = { 'x-frame-options': 'DENY', 'referrer-policy': 'same-origin', 'x-content-type-options': 'nosniff', 'content-security-policy': CSP };
// The landing page's sign-in forms redirect to GitHub or Google, which form-action must allow (Chrome checks redirects).
const LANDING_CSP = CSP.replace("form-action 'self'", "form-action 'self' https://github.com https://accounts.google.com");

// Polling is limited per isolate in memory, so a poll costs no database write. Best effort: each isolate counts alone.
const polls = new Map();
function pollAllowed(uid, limit) {
  const minute = Math.floor(Date.now() / 60000), k = uid + ':' + minute;
  if (polls.size > 5000) polls.clear();
  const n = (polls.get(k) || 0) + 1; polls.set(k, n);
  return n <= limit;
}

function withHeaders(res) {
  const out = new Response(res.body, res);
  for (const [k, v] of Object.entries(SECURITY)) out.headers.set(k, v);
  return out;
}

/** State-changing API calls must come from our own page: a custom header forces a CORS preflight we never answer. */
const fromOurPage = req => req.headers.get('x-bq') === '1';

async function api(req, env, url, user, role) {
  const p = url.pathname;
  // A page loaded for one player must not act for another who signed in since, in another tab.
  const claimed = req.headers.get('x-bq-uid');
  if (claimed && claimed !== user.id) return fail(409, 'account_changed', 'Someone else signed in on this browser. Reloading.');
  if (p === '/api/me') return json({ id: user.id, name: user.name, isOwner: role === 'owner' });
  if (!fromOurPage(req)) return fail(403, 'forbidden', 'Missing request header');
  if (p === '/api/account/export' && req.method === 'GET') {
    if (!(await take(env.DB, `export:${identity(user)}`, 20))) return fail(429, 'rate_limited', 'That’s enough downloads for today.');
    return exportAccount(env, user);
  }
  if (p === '/api/account/delete' && req.method === 'POST') {
    const body = await readJson(req, 1_000);
    // The page asks the player to type this, so a stray click can't delete an account.
    if (!body || body.confirm !== 'delete my account') return fail(400, 'confirm', 'Type "delete my account" to confirm');
    const res = await deleteAccount(env, user);
    res.headers.append('set-cookie', cookie(sessionCookie(req.url), '', 0, !isLocal(req.url)));
    res.headers.set('clear-site-data', '"storage"');
    return res;
  }
  // The hosted connector's token (connector.js): its status, a new one (shown once), or revoking it.
  if (p === '/api/connector') {
    const mcpUrl = url.origin + '/mcp';
    if (req.method === 'GET') return json({ token: await tokenInfo(env, user.id), url: mcpUrl });
    if (req.method === 'POST') {
      if (!(await take(env.DB, `connector:${identity(user)}`, 10))) return fail(429, 'rate_limited', 'That’s enough new tokens for today.');
      const made = await createToken(env, user);
      if (!made) return fail(401, 'signed_out', 'Your account was deleted.');
      return json({ token: made.token, createdAt: made.createdAt, url: mcpUrl });
    }
    if (req.method === 'DELETE') { await revokeToken(env, user); return json({ ok: true }); }
  }
  if (p === '/api/profiles' && req.method === 'POST') {
    const body = await readJson(req, 64_000);
    const ids = Array.isArray(body && body.ids) ? [...new Set(body.ids.filter(x => typeof x === 'string' && x.length <= 40))].slice(0, 500) : [];
    const out = {};
    for (let i = 0; i < ids.length; i += 90) {
      const part = ids.slice(i, i + 90);
      const { results } = await env.DB.prepare(`SELECT id, name FROM users WHERE id IN (${part.map(() => '?').join(',')})`).bind(...part).all();
      for (const r of results) out[r.id] = { name: r.name };
    }
    for (const id of ids) out[id] = out[id] || { name: '' };
    return json(out);
  }
  if (p === '/api/db/doc' && req.method === 'GET') {
    const path = url.searchParams.get('path');
    if (!isDoc(path)) return fail(400, 'bad_path', 'Not a document path');
    if (!allowed(RULES, path, 'read', user.id, role)) return fail(403, 'not_granted', 'Not allowed');
    const d = await getDoc(env.DB, path);
    return json({ exists: d.exists, value: d.value ?? null, v: d.seq });
  }
  if (p === '/api/db/doc' && req.method === 'PUT') {
    const body = await readJson(req, 70_000);
    if (body === TOO_BIG) return fail(413, 'too_large', 'That is too big to save');
    const path = body && body.path;
    if (!isDoc(path) || !body || !('value' in body) || body.value === null || typeof body.value !== 'object') return fail(400, 'bad_request', 'Expected a document path and an object');
    if (!TOPS.has(path.split('/')[0]) || !allowed(RULES, path, 'write', user.id, role)) return fail(403, 'not_granted', 'Not allowed');
    // players/<id> is worked out by the server from Ada's verdicts (progress.js), so the page can't write it.
    if (SERVER_OWNED.has(path.split('/')[0])) return fail(403, 'server_owned', 'The server keeps this record');
    // Sizes in bytes. Replacing a document you wrote frees its old size first, so re-saving never hits the quota.
    const used = await env.DB.prepare('SELECT COUNT(*) AS n, COALESCE(SUM(LENGTH(CAST(value AS BLOB))), 0) AS bytes FROM docs WHERE by = ?').bind(user.id).first();
    const old = await env.DB.prepare('SELECT by, LENGTH(CAST(value AS BLOB)) AS bytes FROM docs WHERE path = ?').bind(path).first();
    const mine = !!old && old.by === user.id;
    const size = new TextEncoder().encode(JSON.stringify(body.value)).length;
    if (used.n + (mine ? 0 : 1) > LIMITS.docs || used.bytes - (mine ? old.bytes : 0) + size > LIMITS.bytes) return fail(413, 'quota', 'You have saved as much as this site allows');
    const all = await env.DB.prepare("SELECT v FROM meta WHERE k = 'bytes'").first();
    const grow = size - (old ? old.bytes : 0);
    if (grow > 0 && all && all.v + grow > (Number(env.ALL_BYTES) || LIMITS.allBytes)) return fail(507, 'full', 'The game is full right now. Saving is paused.');
    if (!(await take(env.DB, `writes:${identity(user)}`, Number(env.WRITES_DAILY) || 5000))) return fail(429, 'rate_limited', 'Too many saves today');
    try { await setDoc(env.DB, path, body.value, user.id); }
    catch (e) { if (e.code === 'too_large') return fail(413, 'too_large', 'That is too big to save'); throw e; }
    // Suggesting a quest earns a secret badge, so the public record is worked out again.
    if (path === 'suggestions/' + user.id) { try { await refreshProgress(env, user.id); } catch (e) { console.error('progress', e && e.message); } }
    return json({ ok: true });
  }
  if (p === '/api/db/watch' && req.method === 'POST') {
    const body = await readJson(req, 16_000);
    if (!pollAllowed(user.id, Number(env.WATCH_PER_MINUTE) || 40)) return fail(429, 'rate_limited', 'Slow down');
    const subs = Array.isArray(body && body.subs) ? body.subs.slice(0, 30) : [];
    const valid = subs.filter(s => s && typeof s.id === 'string' && (s.kind === 'doc' ? isDoc(s.path) : s.kind === 'col' && isCollection(s.path)));
    // Each path is read at most once per poll, however many subscriptions name it; every one of them gets the answer.
    const read = new Map();
    // Permission comes first: a subscription to something this player can't read learns nothing, not even
    // whether it exists or when it last changed. A collection needs read access to the collection itself.
    const changes = [], ok = [];
    for (const s of valid) {
      if (allowed(RULES, s.path, 'read', user.id, role)) ok.push(s);
      else changes.push({ id: s.id, error: 'not_granted' });
    }
    const v = await versions(env.DB, ok);
    for (const s of ok) {
      const now = v(s);
      if (s.v === now) continue;
      const key = s.kind + ':' + s.path;
      // A second subscription to the same path points at the first answer instead of repeating it.
      if (read.has(key)) { changes.push({ id: s.id, same: read.get(key).id }); continue; }
      try {
      if (s.kind === 'doc') {
        const d = await getDoc(env.DB, s.path);
        changes.push({ id: s.id, v: now, exists: d.exists, value: d.value ?? null });
        read.set(key, changes[changes.length - 1]);
      } else {
        // A collection shows only the documents this player may read.
        const docs = (await listCollection(env.DB, s.path)).filter(d => allowed(RULES, d.path, 'read', user.id, role)).map(d => ({ id: d.id, value: d.value }));
        changes.push({ id: s.id, v: now, docs });
        read.set(key, changes[changes.length - 1]);
      }
      } catch (e) { console.error('watch', s.path, e && e.message); changes.push({ id: s.id, error: 'unavailable' }); }
    }
    return json({ changes });
  }
  if (p.startsWith('/api/ada/')) return handleAda(req, env, url, user);
  return fail(404, 'not_found', 'Not found');
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    try {
      if (url.pathname === '/privacy') return withHeaders(new Response(privacyPage(), { headers: { 'content-type': 'text/html; charset=utf-8' } }));
      if (url.pathname.startsWith('/auth/')) { const r = await handleAuth(req, env, url); if (r) return withHeaders(r); }
      // The hosted connector signs in with a bearer token only; it is handled before cookies are ever read.
      if (url.pathname === '/mcp') return withHeaders(await handleMcp(req, env, url));
      const user = await currentUser(req, env);
      if (url.pathname.startsWith('/api/')) {
        if (!user) return withHeaders(fail(401, 'signed_out', 'Sign in first'));
        return withHeaders(await api(req, env, url, user, roleOf(user, env)));
      }
      if (url.pathname === '/' || url.pathname === '/index.html') {
        if (!user) { const r = withHeaders(new Response(landingPage(env), { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } })); r.headers.set('content-security-policy', LANDING_CSP); return r; }
        const game = await env.ASSETS.fetch(new URL('/game.html', url));
        return withHeaders(new Response(game.body, { status: game.status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } }));
      }
      // The game file is served only through / for a signed-in player.
      // Decoded (twice, for double encoding) and resolved the way a URL would be, so no spelling reaches it.
      let decoded = url.pathname;
      for (let i = 0; i < 2; i++) { try { decoded = decodeURIComponent(decoded); } catch { break; } }
      const resolved = new URL(decoded.replaceAll('\\', '/').replace(/^\/+/, '/'), 'http://x').pathname;
      if (/^\/+game(\.html)?\/?$/i.test(resolved)) return withHeaders(fail(404, 'not_found', 'Not found'));
      return withHeaders(await env.ASSETS.fetch(req));
    } catch (e) {
      console.error('worker error', e && e.stack);
      // Local development shows the error; deployed, it stays in the logs.
      return withHeaders(fail(500, 'error', env.DEV_LOGIN === '1' && isLocal(req.url) ? String(e && e.stack) : 'Something went wrong'));
    }
  },
};
