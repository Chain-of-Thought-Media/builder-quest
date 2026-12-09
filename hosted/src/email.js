// Email sign-in: a single-use link sent with Cloudflare Email Service (the EMAIL send_email binding, from EMAIL_FROM).
// The account is keyed by the SHA-256 of the lowercased, trimmed address, so the users table never holds the address.
// The address itself is kept only in the pending link's row, which goes when the link is used or after it expires.
import { fail, logFailure, randomToken, sha256, take } from './http.js';
import { googleName, isLocal, startSession, upsertUser } from './auth.js';

/** Fixed limits (README, privacy page). A link works once, for LINK_MINUTES. */
export const LINK_MINUTES = 15;
export const PER_ADDRESS_HOURLY = 3;
export const PER_IP_HOURLY = 20;
const MAX_ADDRESS = 254;
const TOKEN = /^[A-Za-z0-9_-]{43}$/; // randomToken(32): 256 bits, base64url

/** Local development: DEV_LOGIN on a localhost request. The link is printed instead of sent; never anywhere else. */
const devLocal = (env, url) => env.DEV_LOGIN === '1' && isLocal(url.href);
/** The email option is offered only when it can work: the binding and a from-address, or local development. */
export const emailEnabled = (env, url) => !!(env.EMAIL && env.EMAIL_FROM) || devLocal(env, url);

// Plain ASCII addresses only. Quoted local parts, comments and display-name forms ("x <a@b.co>") are refused, so
// one mailbox can't be spelled many ways to get around the per-address limit.
const LOCAL_PART = /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+$/;
const DOMAIN = /^[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/;
/** A usable address, trimmed, or null: at most 254 characters, one @ with something on each side, a dot in the
 *  domain, and no spaces or control characters anywhere. */
export function cleanAddress(raw) {
  if (typeof raw !== 'string') return null;
  const a = raw.trim();
  if (!a || a.length > MAX_ADDRESS || /[\s\p{C}]/u.test(a)) return null;
  const parts = a.split('@');
  if (parts.length !== 2 || !LOCAL_PART.test(parts[0]) || !DOMAIN.test(parts[1])) return null;
  return a;
}
/** The account's provider id: SHA-256 of the lowercased, trimmed address. */
export const addressId = address => sha256(address.trim().toLowerCase());
const hour = (now = Date.now()) => new Date(now).toISOString().slice(0, 13);
const tagOf = async id => (await sha256('email:' + id)).slice(0, 6);

/** A form body of at most `max` bytes, as URLSearchParams, or null if it is bigger. */
async function readForm(req, max) {
  if (Number(req.headers.get('content-length') || 0) > max) return null;
  if (!req.body) return new URLSearchParams();
  const reader = req.body.getReader(), parts = []; let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) { await reader.cancel(); return null; }
    parts.push(value);
  }
  return new URLSearchParams(new TextDecoder().decode(await new Blob(parts).arrayBuffer()));
}

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function page(title, body, status = 200) {
  return new Response(`<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="no-referrer"><title>${esc(title)} · Builder Quest</title>
<style>
:root{color-scheme:light dark;--bg:#f6efe0;--ink:#2b2118;--muted:#6b5a48;--accent:#b4532a}
@media (prefers-color-scheme:dark){:root{--bg:#171a24;--ink:#efe6d6;--muted:#b3a58f;--accent:#e0875c}}
body{margin:0;background:var(--bg);color:var(--ink);font:17px/1.55 system-ui,sans-serif;display:grid;place-items:center;min-height:100vh}
main{max-width:34rem;padding:2rem}h1{font-size:1.8rem;margin:0 0 .4rem}p{color:var(--muted)}a{color:var(--accent)}
label{display:block;margin:.6rem 0 .2rem}input{font:inherit;padding:.6rem .7rem;border-radius:8px;border:2px solid var(--muted);background:transparent;color:var(--ink);width:100%;box-sizing:border-box}
.btn{display:inline-block;border:0;cursor:pointer;font:inherit;margin:.8rem 0;padding:.7rem 1.1rem;border-radius:10px;background:var(--accent);color:#fff;font-weight:600}
</style></head>
<body><main><h1>${esc(title)}</h1>
${body}
<p><a href="/">Back to Builder Quest</a></p>
</main></body></html>`, { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
}

// One answer for every well-formed address, whether or not it has an account, has hit its hourly limit, or the send
// failed: none of that can be learned from here.
const SENT = () => page('Check your email', `<p>If that address can get email, a sign-in link is on its way. It works once, within ${LINK_MINUTES} minutes.</p><p>Nothing there? Check spam, or ask for a new link in a few minutes.</p>`);
const GONE = () => page('This link has expired', `<p>Sign-in links work once, within ${LINK_MINUTES} minutes. Ask for a new one from the front page.</p>`, 410);

async function requestLink(req, env, url) {
  if (req.method !== 'POST' || req.headers.get('origin') !== url.origin) return fail(403, 'forbidden', 'Start sign-in from the game page');
  const form = await readForm(req, 2_000);
  const address = cleanAddress(form && form.get('email'));
  if (!address) return page('That address doesn’t look right', '<p>Check the email address and try again.</p>', 400);
  // Per client first: this limit is about the requester, so saying so reveals nothing about the address.
  const ip = await sha256('ip:' + (req.headers.get('cf-connecting-ip') || 'none'));
  if (!(await take(env.DB, `email-ip:${ip}:${hour()}`, PER_IP_HOURLY))) return page('Too many requests', '<p>Too many sign-in links from here this hour. Try again later.</p>', 429);
  const id = await addressId(address);
  if (!(await take(env.DB, `email-addr:${id}:${hour()}`, PER_ADDRESS_HOURLY))) return SENT();
  const token = randomToken(32), now = Date.now();
  await env.DB.batch([
    env.DB.prepare('DELETE FROM email_links WHERE expires_at <= ?').bind(now),
    env.DB.prepare('INSERT INTO email_links (token_hash, address, addr_hash, expires_at, used) VALUES (?, ?, ?, ?, 0)').bind(await sha256(token), address, id, now + LINK_MINUTES * 60_000),
  ]);
  const link = `${url.origin}/auth/email/link?t=${token}`;
  if (devLocal(env, url)) { console.log('Email sign-in link (local development only, not sent):', link); return SENT(); }
  try {
    await env.EMAIL.send({
      to: address, from: { email: env.EMAIL_FROM, name: 'Builder Quest' }, subject: 'Your Builder Quest sign-in link',
      text: `Sign in to Builder Quest:\n\n${link}\n\nThe link works once, within ${LINK_MINUTES} minutes. If you didn't ask for it, you can ignore this email.\n`,
      html: `<p>Sign in to Builder Quest:</p><p><a href="${esc(link)}">Sign in</a></p><p>The link works once, within ${LINK_MINUTES} minutes. If you didn't ask for it, you can ignore this email.</p>`,
    });
  } catch (e) {
    // The service's error code ("E_SENDER_DOMAIN_NOT_AVAILABLE") says what to fix; anything else in it isn't logged.
    logFailure('email send' + (e && /^E_[A-Z0-9_]{1,60}$/.test(e.code) ? ' ' + e.code : ''), e);
    await env.DB.prepare('DELETE FROM email_links WHERE token_hash = ?').bind(await sha256(token)).run();
  }
  return SENT();
}

// Opening the link only shows a button: mail scanners fetch links, and a fetch must not use the link up.
async function showLink(env, url) {
  const t = url.searchParams.get('t') || '';
  if (!TOKEN.test(t)) return GONE();
  const row = await env.DB.prepare('SELECT address, addr_hash FROM email_links WHERE token_hash = ? AND used = 0 AND expires_at > ?').bind(await sha256(t), Date.now()).first();
  if (!row) return GONE();
  const known = await env.DB.prepare("SELECT 1 AS x FROM users WHERE provider = 'email' AND provider_id = ?").bind(row.addr_hash).first();
  const nameField = known ? '' : `<label for="name">The name other players see (a short tag is added after it)</label><input id="name" name="name" maxlength="40" value="${esc(row.address.split('@')[0])}">`;
  return page('Sign in to Builder Quest', `<form method="post" action="/auth/email/link"><input type="hidden" name="t" value="${t}">${nameField}<button class="btn" type="submit">Sign in</button></form>`);
}

async function useLink(req, env, url) {
  if (req.headers.get('origin') !== url.origin) return fail(403, 'forbidden', 'Sign in from the link’s page');
  const form = await readForm(req, 2_000);
  const t = (form && form.get('t')) || '';
  if (!TOKEN.test(t)) return GONE();
  const hash = await sha256(t);
  // Atomic: of two uses of one link, only one finds it unused.
  const row = await env.DB.prepare('UPDATE email_links SET used = 1 WHERE token_hash = ? AND used = 0 AND expires_at > ? RETURNING address, addr_hash').bind(hash, Date.now()).first();
  if (!row) return GONE();
  await env.DB.prepare('DELETE FROM email_links WHERE token_hash = ?').bind(hash).run();
  // The name is chosen on the first sign-in only (upsertUser keeps it after that), cleaned and tagged like a Google name.
  const name = googleName({ name: (form.get('name') || '').trim() || row.address.split('@')[0] }, await tagOf(row.addr_hash));
  return startSession(env, url, await upsertUser(env, 'email', row.addr_hash, name, { keepName: true }));
}

export async function handleEmail(req, env, url) {
  // Off (no binding or no from-address, outside local development): links already sent stop working too.
  if (!emailEnabled(env, url)) return fail(503, 'off', 'Email sign-in is not set up');
  if (url.pathname === '/auth/email') return requestLink(req, env, url);
  if (req.method === 'GET') return showLink(env, url);
  if (req.method === 'POST') return useLink(req, env, url);
  return fail(405, 'method', 'Not allowed');
}
