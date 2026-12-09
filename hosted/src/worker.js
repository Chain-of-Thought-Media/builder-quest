// Builder Quest on our own site: the same game file as the artifact, with a runtime (public/runtime.js) that
// answers claude.use('user' | 'db' | 'downloads') from this Worker, and Ada judging on our side.
import CAPS from '../../web/capabilities.json' with { type: 'json' };
import { allowed, isCollection, isDoc } from './rules.js';
import { getDoc, listCollection, setDoc, versions } from './store.js';
import { currentUser, handleAuth, roleOf } from './auth.js';
import { handleAda } from './ada.js';
import { fail, json, take } from './http.js';
import { landingPage } from './landing.js';

const RULES = CAPS.db.rules;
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
    if (!allowed(RULES, path, 'write', user.id, role)) return fail(403, 'not_granted', 'Not allowed');
    if (!(await take(env.DB, `writes:${user.id}`, Number(env.WRITES_DAILY) || 5000))) return fail(429, 'rate_limited', 'Too many saves today');
    try { await setDoc(env.DB, path, body.value, user.id); }
    catch (e) { if (e.code === 'too_large') return fail(413, 'too_large', 'That is too big to save'); throw e; }
    return json({ ok: true });
  }
  if (p === '/api/db/watch' && req.method === 'POST') {
    const body = await req.json().catch(() => null);
    const subs = Array.isArray(body && body.subs) ? body.subs.slice(0, 60) : [];
    const ok = subs.filter(s => s && typeof s.id === 'string' && (s.kind === 'doc' ? isDoc(s.path) : s.kind === 'col' && isCollection(s.path)));
    const v = await versions(env.DB, ok);
    const changes = [];
    for (const s of ok) {
      const now = v(s);
      if (s.v === now) continue;
      if (s.kind === 'doc') {
        if (!allowed(RULES, s.path, 'read', user.id, role)) { changes.push({ id: s.id, error: 'not_granted' }); continue; }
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
      return withHeaders(await env.ASSETS.fetch(req));
    } catch (e) {
      console.error('worker error', e && e.stack);
      return withHeaders(fail(500, 'error', 'Something went wrong'));
    }
  },
};
