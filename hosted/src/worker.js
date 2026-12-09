// Builder Quest on our own site: the same game file as the artifact, with a runtime (public/runtime.js) that
// answers claude.use('user' | 'db' | 'downloads') from this Worker, and Ada judging on our side.
import CAPS from '../../web/capabilities.json' with { type: 'json' };
import { allowed, isCollection, isDoc } from './rules.js';
import { getDoc, listCollection, setDoc, versions } from './store.js';
import { currentUser, handleAuth, isLocal, roleOf } from './auth.js';
import { handleAda } from './ada.js';
import { fail, json, take } from './http.js';
import { landingPage } from './landing.js';

const RULES = CAPS.db.rules;
// Only the collections the game uses can be written: the rules' top-level paths, and each player's data/users/<id>.
const TOPS = new Set([...RULES.map(r => r.path.split('/')[0]), 'data']);
const LIMITS = { docs: 1000, bytes: 2_000_000, allBytes: 300_000_000 };
const SECURITY = { 'x-frame-options': 'DENY', 'referrer-policy': 'same-origin', 'x-content-type-options': 'nosniff' };

function withHeaders(res) {
  const out = new Response(res.body, res);
  for (const [k, v] of Object.entries(SECURITY)) out.headers.set(k, v);
  return out;
}

/** State-changing API calls must come from our own page: a custom header forces a CORS preflight we never answer. */
const fromOurPage = req => req.headers.get('x-bq') === '1';

async function api(req, env, url, user, role) {
  const p = url.pathname;
  if (p === '/api/me') return json({ id: user.id, name: user.name, isOwner: role === 'owner' });
  if (!fromOurPage(req)) return fail(403, 'forbidden', 'Missing request header');
  if (p === '/api/profiles' && req.method === 'POST') {
    const body = await req.json().catch(() => null);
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
    const body = await req.json().catch(() => null);
    const path = body && body.path;
    if (!isDoc(path) || !body || !('value' in body) || body.value === null || typeof body.value !== 'object') return fail(400, 'bad_request', 'Expected a document path and an object');
    if (!TOPS.has(path.split('/')[0]) || !allowed(RULES, path, 'write', user.id, role)) return fail(403, 'not_granted', 'Not allowed');
    const used = await env.DB.prepare('SELECT COUNT(*) AS n, COALESCE(SUM(LENGTH(value)), 0) AS bytes FROM docs WHERE by = ?').bind(user.id).first();
    if (used.n >= LIMITS.docs || used.bytes + JSON.stringify(body.value).length > LIMITS.bytes) return fail(413, 'quota', 'You have saved as much as this site allows');
    const all = await env.DB.prepare("SELECT v FROM meta WHERE k = 'bytes'").first();
    if (all && all.v > (Number(env.ALL_BYTES) || LIMITS.allBytes)) return fail(507, 'full', 'The game is full right now. Saving is paused.');
    if (!(await take(env.DB, `writes:${user.id}`, Number(env.WRITES_DAILY) || 5000))) return fail(429, 'rate_limited', 'Too many saves today');
    try { await setDoc(env.DB, path, body.value, user.id); }
    catch (e) { if (e.code === 'too_large') return fail(413, 'too_large', 'That is too big to save'); throw e; }
    return json({ ok: true });
  }
  if (p === '/api/db/watch' && req.method === 'POST') {
    const body = await req.json().catch(() => null);
    const subs = Array.isArray(body && body.subs) ? body.subs.slice(0, 60) : [];
    const valid = subs.filter(s => s && typeof s.id === 'string' && (s.kind === 'doc' ? isDoc(s.path) : s.kind === 'col' && isCollection(s.path)));
    // Permission comes first: a subscription to something this player can't read learns nothing, not even
    // whether it exists or when it last changed. A collection needs read access to the collection itself.
    const changes = [], ok = [];
    for (const s of valid) {
      if (allowed(RULES, s.path, 'read', user.id, role)) ok.push(s);
      else if (s.v !== -2) changes.push({ id: s.id, error: 'not_granted' });
    }
    const v = await versions(env.DB, ok);
    for (const s of ok) {
      const now = v(s);
      if (s.v === now) continue;
      if (s.kind === 'doc') {
        const d = await getDoc(env.DB, s.path);
        changes.push({ id: s.id, v: now, exists: d.exists, value: d.value ?? null });
      } else {
        // A collection shows only the documents this player may read.
        const docs = (await listCollection(env.DB, s.path)).filter(d => allowed(RULES, d.path, 'read', user.id, role)).map(d => ({ id: d.id, value: d.value }));
        changes.push({ id: s.id, v: now, docs });
      }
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
      if (url.pathname.startsWith('/auth/')) { const r = await handleAuth(req, env, url); if (r) return withHeaders(r); }
      const user = await currentUser(req, env);
      if (url.pathname.startsWith('/api/')) {
        if (!user) return withHeaders(fail(401, 'signed_out', 'Sign in first'));
        return withHeaders(await api(req, env, url, user, roleOf(user, env)));
      }
      if (url.pathname === '/' || url.pathname === '/index.html') {
        if (!user) return withHeaders(new Response(landingPage(env), { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } }));
        const game = await env.ASSETS.fetch(new URL('/game.html', url));
        return withHeaders(new Response(game.body, { status: game.status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } }));
      }
      // The game file is served only through / for a signed-in player.
      if (/^\/game(\.html)?\/?$/i.test(url.pathname)) return withHeaders(fail(404, 'not_found', 'Not found'));
      return withHeaders(await env.ASSETS.fetch(req));
    } catch (e) {
      console.error('worker error', e && e.stack);
      // Local development shows the error; deployed, it stays in the logs.
      return withHeaders(fail(500, 'error', env.DEV_LOGIN === '1' && isLocal(req.url) ? String(e && e.stack) : 'Something went wrong'));
    }
  },
};
