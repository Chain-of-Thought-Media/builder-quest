// Builder Quest on our own site: the same game file as the artifact, with a runtime (public/runtime.js) that
// answers claude.use('user' | 'db' | 'downloads') from this Worker, and Ada judging on our side.
import CAPS from '../../web/capabilities.json' with { type: 'json' };
import { allowed, isCollection, isDoc } from './rules.js';
import { acquireLease, getDoc, listCollection, saveWithinLimits, versions } from './store.js';
import { currentUser, handleAuth, identity, isLocal, roleOf, sessionCookie } from './auth.js';
import { deleteAccount, exportAccount } from './account.js';
import { privacyPage } from './privacy.js';
import { handleAda } from './ada.js';
import { createToken, revokeToken, tokenInfo } from './connector.js';
import { handleMcp } from './mcp.js';
import { cookie, fail, json, logFailure, pastDeadline, readJson, take, TOO_BIG, tooSlow } from './http.js';
import { landingPage } from './landing.js';
import { emailEnabled } from './email.js';
import { refreshProgress } from './progress.js';
import { handleOwner, publicCollections, readFilter, suspendedFail, suspensionOf } from './suspend.js';

const RULES = CAPS.db.rules;
// Only the collections the game uses can be written: the rules' top-level paths, and each player's data/users/<id>.
const TOPS = new Set([...RULES.map(r => r.path.split('/')[0]), 'data']);
const SERVER_OWNED = new Set(['players']); // written only by the server, never by the page
// Where each player's public documents live (<collection>/<id>); a suspended player's are hidden there (suspend.js).
const PUBLIC = publicCollections(RULES);
// The game shows other players' words on our own origin. Escaping in the game is the real defence; this policy is
// a backstop that stops off-site loads and sending data anywhere but our own server. It doesn't stop inline
// script ('unsafe-inline' is needed by the single-file game), so it is not a defence against injected markup.
const CSP = [
  "default-src 'self'", "script-src 'self' 'unsafe-inline'", "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' data: https://fonts.gstatic.com", "img-src 'self' data: blob:", "connect-src 'self'", "frame-src 'none'",
  "object-src 'none'", "base-uri 'none'", "form-action 'self'", "frame-ancestors 'none'",
].join('; ');
const SECURITY = { 'x-frame-options': 'DENY', 'referrer-policy': 'same-origin', 'x-content-type-options': 'nosniff', 'content-security-policy': CSP };
// The landing page's sign-in forms redirect to GitHub or Google, which form-action must allow (Chrome checks redirects).
const MAINTENANCE_PAGE = '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Builder Quest: down for maintenance</title></head><body style="font-family:system-ui,sans-serif;max-width:36rem;margin:4rem auto;padding:0 1rem"><h1>Builder Quest</h1><p>Down for maintenance. Try again in a little while.</p></body></html>';
const LANDING_CSP = CSP.replace("form-action 'self'", "form-action 'self' https://github.com https://accounts.google.com");

// Polling is limited per isolate in memory, so a poll costs no database write. Best effort: each isolate counts alone.
// Keys are per kind of call ('watch:<id>', 'lease:<id>'), so one kind can't use up another's allowance.
const polls = new Map();
function pollAllowed(key, limit) {
  const minute = Math.floor(Date.now() / 60000), k = key + ':' + minute;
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

/** Why this player may not write the document at `path` (a response to send), or null if they may. Saving and
 *  taking a lease ask the same question, so a lease can't be held anywhere a save couldn't go. */
function cannotWrite(path, user, role) {
  if (!isDoc(path)) return fail(400, 'bad_path', 'Not a document path');
  if (!TOPS.has(path.split('/')[0]) || !allowed(RULES, path, 'write', user.id, role)) return fail(403, 'not_granted', 'Not allowed');
  // players/<id> is worked out by the server from Ada's verdicts (progress.js), so the page can't write it.
  if (SERVER_OWNED.has(path.split('/')[0])) return fail(403, 'server_owned', 'The server keeps this record');
  return null;
}

/** The documents in collection `path` this player may read: the collection's watch and its get both answer with
 *  this, so the two can never disagree about what a player sees. The caller has checked the collection itself.
 *  A suspended player's public documents are left out for everyone but them (suspend.js), here on the server, so a
 *  takedown doesn't depend on the page. */
const readableDocs = async (env, path, user, role) =>
  (await listCollection(env.DB, path, PUBLIC.has(path) ? user.id : null)).filter(d => allowed(RULES, d.path, 'read', user.id, role)).map(d => ({ id: d.id, value: d.value }));

// Leases, as the artifact host's db.d.ts describes acquire: an absent or zero ttlMs means 30 s, and any other is
// clamped to 1 s .. 10 min. A holder is the page's own tab id; it has no meaning to us, so it is only kept short.
const LEASE = { defaultMs: 30_000, minMs: 1_000, maxMs: 600_000, holderMax: 200 };
const leaseMs = t => (typeof t === 'number' && Number.isFinite(t) && t !== 0 ? Math.min(LEASE.maxMs, Math.max(LEASE.minMs, t)) : LEASE.defaultMs);

async function api(req, env, url, user, role, started) {
  const p = url.pathname;
  // Every write below checks the request's deadline just before it writes (http.js, WRITE_DEADLINE_MS).
  const late = () => pastDeadline(started);
  // A page loaded for one player must not act for another who signed in since, in another tab.
  const claimed = req.headers.get('x-bq-uid');
  if (claimed && claimed !== user.id) return fail(409, 'account_changed', 'Someone else signed in on this browser. Reloading.');
  // suspended: the player's own suspension ({reason, at}) or null, so the page can tell them plainly.
  if (p === '/api/me') return json({ id: user.id, name: user.name, isOwner: role === 'owner', suspended: await suspensionOf(env, user) });
  if (!fromOurPage(req)) return fail(403, 'forbidden', 'Missing request header');
  if (p.startsWith('/api/owner/')) {
    if (role !== 'owner') return fail(403, 'not_granted', 'Only the owner can do that');
    return handleOwner(req, env, url, user, { publicCols: PUBLIC, roleOf, late, tooSlow });
  }
  // A suspended player may read, download their data, revoke a connector token and delete their account; every write
  // is refused here, before any count is taken or Ada is asked. /mcp refuses their token too (mcp.js).
  const writes = (p === '/api/db/doc' && req.method === 'PUT') || (p === '/api/db/acquire' && req.method === 'POST') || p.startsWith('/api/ada/')
    || (p === '/api/connector' && req.method === 'POST');
  if (writes && (await suspensionOf(env, user))) return suspendedFail();
  const filter = readFilter(env, PUBLIC, user.id);
  if (p === '/api/account/export' && req.method === 'GET') {
    if (late()) return tooSlow();
    if (!(await take(env.DB, `export:${identity(user)}`, 20))) return fail(429, 'rate_limited', 'That’s enough downloads for today.');
    return exportAccount(env, user);
  }
  if (p === '/api/account/delete' && req.method === 'POST') {
    const body = await readJson(req, 1_000);
    // The page asks the player to type this, so a stray click can't delete an account.
    if (!body || body.confirm !== 'delete my account') return fail(400, 'confirm', 'Type "delete my account" to confirm');
    if (late()) return tooSlow();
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
      if (late()) return tooSlow();
      if (!(await take(env.DB, `connector:${identity(user)}`, 10))) return fail(429, 'rate_limited', 'That’s enough new tokens for today.');
      const made = await createToken(env, user);
      // Not made: a suspension landed after the gate above (connector.js), or the account was deleted.
      if (!made) return (await suspensionOf(env, user)) ? suspendedFail() : fail(401, 'signed_out', 'Your account was deleted.');
      return json({ token: made.token, createdAt: made.createdAt, url: mcpUrl });
    }
    if (req.method === 'DELETE') { if (late()) return tooSlow(); await revokeToken(env, user); return json({ ok: true }); }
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
    // A suspended player's name is withheld from everyone else, as their records are: they read like an unknown id.
    for (const id of ids) out[id] = out[id] && !(await filter.hiddenId(id)) ? out[id] : { name: '' };
    return json(out);
  }
  if (p === '/api/db/doc' && req.method === 'GET') {
    const path = url.searchParams.get('path');
    if (!isDoc(path)) return fail(400, 'bad_path', 'Not a document path');
    if (!allowed(RULES, path, 'read', user.id, role)) return fail(403, 'not_granted', 'Not allowed');
    const d = await getDoc(env.DB, path);
    // Hidden reads exactly like a document that was never written (v 0), so the answer doesn't give a suspension away.
    if (await filter.hidden(path)) return json({ exists: false, value: null, v: 0 });
    return json({ exists: d.exists, value: d.value ?? null, v: d.seq });
  }
  if (p === '/api/db/doc' && req.method === 'PUT') {
    const body = await readJson(req, 70_000);
    if (body === TOO_BIG) return fail(413, 'too_large', 'That is too big to save');
    const path = body && body.path;
    if (!isDoc(path) || !body || !('value' in body) || body.value === null || typeof body.value !== 'object') return fail(400, 'bad_request', 'Expected a document path and an object');
    const no = cannotWrite(path, user, role); if (no) return no;
    if (late()) return tooSlow();
    // The same limits as the connector's journal entries (store.js).
    const refused = await saveWithinLimits(env, user, path, body.value);
    if (refused) return fail(refused.status, refused.code, refused.message);
    // Suggesting a quest earns a secret badge, so the public record is worked out again.
    if (path === 'suggestions/' + user.id) { try { await refreshProgress(env, user.id); } catch (e) { logFailure('progress refresh failed', e); } }
    return json({ ok: true });
  }
  if (p === '/api/db/watch' && req.method === 'POST') {
    const body = await readJson(req, 16_000);
    if (!pollAllowed('watch:' + user.id, Number(env.WATCH_PER_MINUTE) || 40)) return fail(429, 'rate_limited', 'Slow down');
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
      // A hidden document's version is 0, as if it had never been written; the real one comes back once it isn't.
      const hide = s.kind === 'doc' && (await filter.hidden(s.path));
      const now = hide ? 0 : v(s);
      if (s.v === now) continue;
      const key = s.kind + ':' + s.path;
      // A second subscription to the same path points at the first answer instead of repeating it.
      if (read.has(key)) { changes.push({ id: s.id, same: read.get(key).id }); continue; }
      try {
      if (s.kind === 'doc') {
        const d = hide ? null : await getDoc(env.DB, s.path);
        changes.push(hide ? { id: s.id, v: 0, exists: false, value: null } : { id: s.id, v: now, exists: d.exists, value: d.value ?? null });
        read.set(key, changes[changes.length - 1]);
      } else {
        // A collection shows only the documents this player may read.
        const docs = await readableDocs(env, s.path, user, role);
        changes.push({ id: s.id, v: now, docs });
        read.set(key, changes[changes.length - 1]);
      }
      } catch (e) { logFailure('watch read failed', e); changes.push({ id: s.id, error: 'unavailable' }); }
    }
    return json({ changes });
  }
  if (p === '/api/db/col' && req.method === 'GET') {
    // A collection read once: the same permission as its watch (read access to the collection itself), and the
    // same documents, so a get can't show what a subscription wouldn't.
    const path = url.searchParams.get('path');
    if (!isCollection(path)) return fail(400, 'bad_path', 'Not a collection path');
    if (!allowed(RULES, path, 'read', user.id, role)) return fail(403, 'not_granted', 'Not allowed');
    if (!pollAllowed('col:' + user.id, Number(env.COLLECTION_GETS_PER_MINUTE) || 30)) return fail(429, 'rate_limited', 'Slow down');
    return json({ docs: await readableDocs(env, path, user, role) });
  }
  if (p === '/api/db/acquire' && req.method === 'POST') {
    const body = await readJson(req, 2_000);
    if (body === TOO_BIG) return fail(413, 'too_large', 'That is too big');
    const path = body && body.path, holder = body && body.holder;
    if (typeof holder !== 'string' || !holder || holder.length > LEASE.holderMax) return fail(400, 'invalid_argument', 'A lease needs a holder (a short string)');
    if (body.ttlMs !== undefined && typeof body.ttlMs !== 'number') return fail(400, 'invalid_argument', 'ttlMs is a number');
    // A lease is a write: only where this player could save. It coordinates the page's own tabs; it guards nothing.
    const no = cannotWrite(path, user, role); if (no) return no;
    // A page waiting its turn asks every 400 ms for up to 18 s (index.html, withLease), so this allows a whole wait.
    if (!pollAllowed('lease:' + user.id, Number(env.LEASES_PER_MINUTE) || 150)) return fail(429, 'resource_exhausted', 'Slow down');
    // A daily cap in the database too, keyed by sign-in, so it holds across isolates and across deleting the account.
    if (late()) return tooSlow();
    if (!(await take(env.DB, 'lease:' + identity(user), Number(env.LEASES_DAILY) || 2000))) return fail(429, 'resource_exhausted', 'That’s enough for today. Come back tomorrow.');
    const r = await acquireLease(env.DB, path, holder, user.id, leaseMs(body.ttlMs));
    // Not granted because a suspension landed after the check above, rather than because the lease is busy.
    if (!r.acquired && (await suspensionOf(env, user))) return suspendedFail();
    // Busy is an answer, not an error (200), as on the artifact host: when the lease ends, never who holds it.
    return json(r.acquired ? { acquired: true, holder, expiresAt: new Date(r.expiresAt).toISOString() }
      : { acquired: false, ...(r.expiresAt ? { expiresAt: new Date(r.expiresAt).toISOString() } : {}) });
  }
  if (p.startsWith('/api/ada/')) return handleAda(req, env, url, user, started);
  return fail(404, 'not_found', 'Not found');
}

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    const started = Date.now(); // every write's deadline counts from here (WRITE_DEADLINE_MS)
    try {
      if (url.pathname === '/privacy') return withHeaders(new Response(privacyPage(), { headers: { 'content-type': 'text/html; charset=utf-8' } }));
      // MAINTENANCE (a database restore, README) shuts every way in that reads or writes the database: the API,
      // signing in and out, and the connector. It answers before any cookie or token is read, so no query runs and no
      // request admitted now can write after the restore. Only the privacy page, a short note and static files remain.
      const down = env.MAINTENANCE === '1';
      if (down) {
        if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/auth/') || url.pathname === '/mcp') {
          const r = withHeaders(fail(503, 'maintenance', 'Builder Quest is down for maintenance. Try again in a little while.'));
          r.headers.set('retry-after', '600'); return r;
        }
        if (url.pathname === '/' || url.pathname === '/index.html') {
          const r = withHeaders(new Response(MAINTENANCE_PAGE, { status: 503, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'retry-after': '600' } }));
          r.headers.set('content-security-policy', LANDING_CSP); return r;
        }
      }
      if (url.pathname.startsWith('/auth/')) { const r = await handleAuth(req, env, url, ctx, started); if (r) return withHeaders(r); }
      // The hosted connector signs in with a bearer token only; it is handled before cookies are ever read.
      if (url.pathname === '/mcp') return withHeaders(await handleMcp(req, env, url));
      // Public illustrations and type need no session or database read.
      if (['/town.webp', '/castle.svg', '/account.css', '/fonts/inter.woff2', '/fonts/pixelify-sans.woff2'].includes(url.pathname)) {
        return withHeaders(await env.ASSETS.fetch(req));
      }
      const user = down ? null : await currentUser(req, env);
      if (url.pathname.startsWith('/api/')) {
        if (!user) return withHeaders(fail(401, 'signed_out', 'Sign in first'));
        return withHeaders(await api(req, env, url, user, roleOf(user, env), started));
      }
      if (url.pathname === '/' || url.pathname === '/index.html') {
        if (!user) { const r = withHeaders(new Response(landingPage(env, { email: emailEnabled(env, url), dev: env.DEV_LOGIN === '1' && isLocal(url.href) }), { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } })); r.headers.set('content-security-policy', LANDING_CSP); return r; }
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
      logFailure('worker error', e);
      // Local development shows the error; deployed, it stays in the logs.
      return withHeaders(fail(500, 'error', env.DEV_LOGIN === '1' && isLocal(req.url) ? String(e && e.stack) : 'Something went wrong'));
    }
  },
};
