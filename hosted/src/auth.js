// Sign-in and sessions: GitHub, Google and email links (email.js), on the same users and sessions tables.
// A session is a random token in an HttpOnly cookie; the database keeps only its SHA-256.
import { cookie, cookies, fail, pastDeadline, randomToken, sha256, tooSlow } from './http.js';
import { handleEmail } from './email.js';

/** Daily usage counts older than this are removed by the cleanup that runs on sign-in (the privacy page says so). */
export const USAGE_KEEP_DAYS = 2;
/** Counts are kept by UTC day. Removing every day before yesterday means no count is more than USAGE_KEEP_DAYS days
 *  old once this has run, while today's and yesterday's stay for the daily limits and the hourly windows. Runs on
 *  every sign-in and every email link request (email.js). */
export const pruneUsage = (env, now = Date.now()) => env.DB.prepare('DELETE FROM usage WHERE day < ?').bind(new Date(now - (USAGE_KEEP_DAYS - 1) * 864e5).toISOString().slice(0, 10));

const SESSION_DAYS = 30;
const LOCAL = new Set(['localhost', '127.0.0.1', '[::1]']);
export const isLocal = url => LOCAL.has(new URL(url).hostname);
const secure = url => !isLocal(url);
// Deployed, the session cookie uses the __Host- prefix, so no other subdomain can set or replace it.
export const sessionCookie = url => (secure(url) ? '__Host-bq_session' : 'bq_session');
const stateCookie = url => (secure(url) ? '__Host-bq_oauth' : 'bq_oauth');
const b64url = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');

/** The signed-in player for this request, or null. */
export async function currentUser(req, env) {
  const token = cookies(req)[sessionCookie(req.url)];
  if (!token || token.length > 100) return null;
  const row = await env.DB.prepare('SELECT u.id, u.name, u.provider, u.provider_id FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?')
    .bind(await sha256(token), Date.now()).first();
  return row || null;
}

/** The sign-in identity, "provider:id". Daily limits are counted against it, so a new account can't reset them. */
export const identity = user => `${user.provider}:${user.provider_id}`;

/** owner > admin > interact. OWNERS and ADMINS list "provider:id" pairs, e.g. "github:123". */
export function roleOf(user, env) {
  const key = `${user.provider}:${user.provider_id}`;
  const list = v => String(v || '').split(',').map(s => s.trim()).filter(Boolean);
  if (list(env.OWNERS).includes(key)) return 'owner';
  if (list(env.ADMINS).includes(key)) return 'admin';
  return 'interact';
}

/** The claims in a JWT's payload, unverified (see the Google callback for why that is fine there), or null. */
export function idTokenClaims(jwt) {
  const part = typeof jwt === 'string' ? jwt.split('.')[1] : null;
  if (!part) return null;
  try { return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(part.replaceAll('-', '+').replaceAll('_', '/')), c => c.charCodeAt(0)))); } catch { return null; }
}

/** A Google display name is chosen freely, so it may never start with "@": that marks a verified GitHub login. */
// Google names aren't unique either, so each carries a short tag from the account id: two players who choose the same
// name still look different ("Alex Chen #3f9a1c"; six hex characters, so matching one on purpose takes millions of accounts). Invisible and control characters go first, then NFKC (which folds
// look-alike at signs to "@"), and only then are leading "@"s removed, so nothing hidden can put one back in front.
export function googleName(claims, tag) {
  const n = String(claims.name || claims.given_name || '').normalize('NFKC')
    .replace(/[\p{C}\u115F\u1160\u3164\uFFA0]/gu, '').replace(/\s+/g, ' ').trim()
    .replace(/^[\s@]+/u, '').trim();
  // The whole label fits the 60 UTF-16 units upsertUser keeps, so the tag is never cut off.
  const chars = Array.from(n || 'Player'); let name = chars.slice(0, 40).join('');
  while (name.length + tag.length + 2 > 60) { chars.splice(Math.min(chars.length, 40) - 1, 1); name = chars.slice(0, 40).join(''); }
  return `${name} #${tag}`;
}

// A suspended player signing in keeps the name they had: a new one from the provider would reach other players' pages
// as soon as the suspension is lifted, and while it lasts the owner sees the name it was given under (suspend.js).
const NAME_UNLESS_SUSPENDED = 'CASE WHEN EXISTS (SELECT 1 FROM suspensions s WHERE s.provider = excluded.provider AND s.provider_id = excluded.provider_id) THEN users.name ELSE excluded.name END';

/** The account for this sign-in, created if new. keepName: a returning player keeps the name they have (email links,
 *  where the name is chosen once); otherwise the provider's current name replaces it, unless the sign-in is suspended. */
export async function upsertUser(env, provider, providerId, name, { keepName = false } = {}) {
  const id = 'u' + randomToken(12);
  const clean = String(name || '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 60) || 'Player';
  const row = await env.DB.prepare('INSERT INTO users (id, provider, provider_id, name, created_at) VALUES (?1, ?2, ?3, ?4, ?5) ON CONFLICT (provider, provider_id) DO UPDATE SET name = ' + (keepName ? 'users.name' : NAME_UNLESS_SUSPENDED) + ' RETURNING id')
    .bind(id, provider, String(providerId), clean, Date.now()).first();
  return row.id;
}

// Signing in writes the account and a session; like every write it is refused once the request's deadline has passed
// (WRITE_DEADLINE_MS), which matters here because the provider's token exchange before it can stall.
export async function signIn(env, url, started, provider, providerId, name, opts) {
  if (pastDeadline(started)) return tooSlow();
  return startSession(env, url, await upsertUser(env, provider, providerId, name, opts));
}

export async function startSession(env, url, userId) {
  // Housekeeping on sign-in: expired sessions, expired email links (and the addresses in them), and old usage counters.
  await env.DB.batch([
    env.DB.prepare('DELETE FROM sessions WHERE expires_at < ?').bind(Date.now()),
    env.DB.prepare('DELETE FROM email_links WHERE expires_at <= ?').bind(Date.now()),
    pruneUsage(env),
  ]);
  const token = randomToken();
  await env.DB.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)').bind(await sha256(token), userId, Date.now() + SESSION_DAYS * 864e5).run();
  // A fresh sign-in starts from clean local storage too, so nothing one account left behind carries over.
  return new Response(null, { status: 302, headers: { location: '/', 'clear-site-data': '"storage"', 'set-cookie': cookie(sessionCookie(url.href), token, SESSION_DAYS * 86400, secure(url)) } });
}

export async function handleAuth(req, env, url, ctx, started = Date.now()) {
  const p = url.pathname;
  if (p === '/auth/logout' && req.method === 'POST') {
    if (req.headers.get('origin') !== url.origin) return fail(403, 'forbidden', 'Sign out from the game page');
    const token = cookies(req)[sessionCookie(req.url)];
    if (pastDeadline(started)) return tooSlow();
    if (token) await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await sha256(token)).run();
    // Clear-Site-Data wipes the game's local storage, so the next person on this browser starts clean.
    return new Response(null, { status: 303, headers: { location: '/', 'clear-site-data': '"storage"', 'set-cookie': cookie(sessionCookie(req.url), '', 0, secure(url)) } });
  }
  // Local development only: sign in as anyone. Refused unless DEV_LOGIN is set AND the request is to localhost.
  if (p === '/auth/dev') {
    if (env.DEV_LOGIN !== '1' || !isLocal(req.url)) return fail(404, 'not_found', 'Not found');
    const as = (url.searchParams.get('as') || '').replace(/[^a-z0-9-]/gi, '').slice(0, 40);
    if (!as) return fail(400, 'bad_request', 'Say who to sign in as');
    return signIn(env, url, started, 'dev', as, url.searchParams.get('name') || as);
  }
  if (p === '/auth/email' || p === '/auth/email/link') return handleEmail(req, env, url, ctx, started);
  if (p === '/auth/github') {
    // Started only by our own sign-in button, so another site can't sign a browser in behind the player's back.
    if (req.method !== 'POST' || req.headers.get('origin') !== url.origin) return fail(403, 'forbidden', 'Start sign-in from the game page');
    if (!env.GITHUB_CLIENT_ID) return fail(503, 'not_configured', 'GitHub sign-in is not set up yet');
    // State and a PKCE verifier live in one short-lived cookie; the challenge goes to GitHub.
    const state = randomToken(16), verifier = randomToken(32);
    const challenge = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
    const go = new URL('https://github.com/login/oauth/authorize');
    go.searchParams.set('client_id', env.GITHUB_CLIENT_ID);
    go.searchParams.set('redirect_uri', new URL('/auth/github/callback', url).toString());
    go.searchParams.set('state', state);
    go.searchParams.set('allow_signup', 'true');
    go.searchParams.set('code_challenge', challenge);
    go.searchParams.set('code_challenge_method', 'S256');
    return new Response(null, { status: 303, headers: { location: go.toString(), 'set-cookie': cookie(stateCookie(url.href), `${state}.${verifier}`, 600, secure(url)) } });
  }
  if (p === '/auth/google') {
    if (req.method !== 'POST' || req.headers.get('origin') !== url.origin) return fail(403, 'forbidden', 'Start sign-in from the game page');
    if (!env.GOOGLE_CLIENT_ID) return fail(503, 'not_configured', 'Google sign-in is not set up yet');
    const state = randomToken(16), verifier = randomToken(32), nonce = randomToken(16);
    const challenge = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
    const go = new URL('https://accounts.google.com/o/oauth2/v2/auth');
    go.searchParams.set('client_id', env.GOOGLE_CLIENT_ID);
    go.searchParams.set('redirect_uri', new URL('/auth/google/callback', url).toString());
    go.searchParams.set('response_type', 'code');
    go.searchParams.set('scope', 'openid profile'); // no email: we don't need it, so we never hold it
    go.searchParams.set('state', state);
    go.searchParams.set('nonce', nonce);
    go.searchParams.set('prompt', 'select_account');
    go.searchParams.set('code_challenge', challenge);
    go.searchParams.set('code_challenge_method', 'S256');
    return new Response(null, { status: 303, headers: { location: go.toString(), 'set-cookie': cookie(stateCookie(url.href), `${state}.${verifier}.${nonce}`, 600, secure(url)) } });
  }
  if (p === '/auth/google/callback') {
    const state = url.searchParams.get('state'), code = url.searchParams.get('code');
    const [want, verifier, nonce] = String(cookies(req)[stateCookie(url.href)] || '').split('.');
    if (!state || !code || !want || !verifier || !nonce || state !== want) return fail(400, 'bad_state', 'Sign-in expired. Try again.');
    const body = new URLSearchParams({ client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET || '', code, code_verifier: verifier, grant_type: 'authorization_code', redirect_uri: new URL('/auth/google/callback', url).toString() });
    const tok = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' }, body })
      .then(r => r.ok ? r.json() : null).catch(() => null);
    // The ID token came straight from Google's token endpoint over TLS, in exchange for our secret, so OpenID Connect
    // lets us read it without checking its signature. We still check who it is for, who issued it and the nonce.
    const claims = idTokenClaims(tok && tok.id_token);
    if (!claims || !['https://accounts.google.com', 'accounts.google.com'].includes(claims.iss) || claims.aud !== env.GOOGLE_CLIENT_ID
      || !(claims.exp * 1000 > Date.now()) || claims.nonce !== nonce || typeof claims.sub !== 'string' || !claims.sub) {
      return fail(400, 'google_refused', 'Google did not sign you in. Try again.');
    }
    const res = await signIn(env, url, started, 'google', claims.sub, googleName(claims, (await sha256('google:' + claims.sub)).slice(0, 6)));
    res.headers.append('set-cookie', cookie(stateCookie(url.href), '', 0, secure(url)));
    return res;
  }
  if (p === '/auth/github/callback') {
    const state = url.searchParams.get('state'), code = url.searchParams.get('code');
    const [want, verifier] = String(cookies(req)[stateCookie(url.href)] || '').split('.');
    if (!state || !code || !want || !verifier || state !== want) return fail(400, 'bad_state', 'Sign-in expired. Try again.');
    const tok = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST', headers: { accept: 'application/json', 'content-type': 'application/json' },
      body: JSON.stringify({ client_id: env.GITHUB_CLIENT_ID, client_secret: env.GITHUB_CLIENT_SECRET, code, code_verifier: verifier, redirect_uri: new URL('/auth/github/callback', url).toString() }),
    }).then(r => r.json()).catch(() => null);
    if (!tok || !tok.access_token) return fail(400, 'github_refused', 'GitHub did not sign you in. Try again.');
    const gh = await fetch('https://api.github.com/user', { headers: { authorization: `Bearer ${tok.access_token}`, accept: 'application/vnd.github+json', 'user-agent': 'builder-quest' } }).then(r => r.ok ? r.json() : null).catch(() => null);
    if (!gh || !Number.isInteger(gh.id)) return fail(400, 'github_refused', 'GitHub did not sign you in. Try again.');
    // Shown by GitHub login, which is unique and verified; display names are neither, so nobody can pass as someone else.
    const res = await signIn(env, url, started, 'github', gh.id, '@' + gh.login);
    res.headers.append('set-cookie', cookie(stateCookie(url.href), '', 0, secure(url)));
    return res;
  }
  return null;
}
