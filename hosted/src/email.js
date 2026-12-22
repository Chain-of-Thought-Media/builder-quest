// Email sign-in: a single-use link sent with Cloudflare Email Service (the EMAIL send_email binding, from EMAIL_FROM).
// The account is keyed by the SHA-256 of the normalized (lowercased) address, so the users table never holds it.
// The address itself is kept only in the pending link's row, which goes when the link is used or after it expires.
import { day, fail, giveBack, logFailure, pastDeadline, randomToken, sha256, take, tooSlow } from './http.js';
import { googleName, isLocal, pruneUsage, startSession, upsertUser } from './auth.js';

/** Fixed limits (README, privacy page). A link works once, for LINK_MINUTES. */
export const LINK_MINUTES = 15;
// Requests counted over the current and the previous clock hour together, so no 60 minutes, across an hour boundary
// or not, ever see more than this.
export const PER_ADDRESS_HOURLY = 3;
export const PER_IP_HOURLY = 20;
/** Links sent by the whole site in a day, unless EMAIL_DAILY_SENDS says otherwise, so many clients can't mass-mail. */
export const DAILY_SENDS = 500;
const MAX_ADDRESS = 254;
const TOKEN = /^[A-Za-z0-9_-]{43}$/; // randomToken(32): 256 bits, base64url

/** Local development: DEV_LOGIN on a localhost request. The link is printed instead of sent; never anywhere else. */
const devLocal = (env, url) => env.DEV_LOGIN === '1' && isLocal(url.href);
export const verifiedOnly = env => env.EMAIL_VERIFIED_ONLY === '1';
// Keep tester addresses out of public config. Empty or malformed lists never allow a real send.
const testerIds = env => (env.EMAIL_TESTER_IDS || '').split(',').map(s => s.trim().toLowerCase()).filter(s => /^[a-f0-9]{64}$/.test(s));
const invited = (env, url, id) => !verifiedOnly(env) || devLocal(env, url) || testerIds(env).includes(id);
/** The email option is offered only when it can work: the binding and a from-address, or local development. */
export const emailEnabled = (env, url) => devLocal(env, url) || !!(env.EMAIL && env.EMAIL_FROM && (!verifiedOnly(env) || testerIds(env).length));
const dailySends = env => (env.EMAIL_DAILY_SENDS == null || env.EMAIL_DAILY_SENDS === '' ? DAILY_SENDS : Number(env.EMAIL_DAILY_SENDS) || 0);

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
// The address used for everything: the account id, the pending row and the recipient. It is lowercased whole, and the
// link is SENT to that lowercased spelling, so the mailbox that receives the link is always the mailbox the account
// id names. (Lowercasing only the id but mailing the typed spelling would let "Smith@" on a case-sensitive server
// sign in to "smith@"'s account.) Almost every mail server ignores case; on one that doesn't, a mixed-case mailbox
// can't use email sign-in, which is the safe way to fail.
export const normalAddress = address => address.trim().toLowerCase();
/** The account's provider id: SHA-256 of the normalized address. */
export const addressId = address => sha256(normalAddress(address));
/** The key the per-mailbox count is kept under. Prefixed, so it is never the account's id: for a plain address the
 *  mailbox spelling is the address itself, and an unprefixed hash would equal addressId and tie the count to the account. */
export const mailboxId = address => sha256('box:' + mailboxKey(address));
/** One mailbox however it is spelled, for rate limits only: no +tag on any domain, and no dots for Gmail. */
export function mailboxKey(address) {
  let [local, domain] = normalAddress(address).split('@');
  local = local.replace(/(.)\+.*$/, '$1');
  if (domain === 'googlemail.com') domain = 'gmail.com';
  if (domain === 'gmail.com') local = local.replaceAll('.', '');
  return `${local}@${domain}`;
}
const hour = at => new Date(at).toISOString().slice(0, 13);
const randomTag = () => [...crypto.getRandomValues(new Uint8Array(3))].map(b => b.toString(16).padStart(2, '0')).join('');

// Check and count in ONE statement, so two requests can't both read "one left" and both take it. The sum covers the
// previous, current and next clock hour: the previous so no 60 minutes see more than the cap across a boundary, and
// the next because a request that read the clock just before the hour turned can run its statement after one that
// read it just after; without it, the earlier one wouldn't see the later one's count.
export const WINDOW_SQL = `INSERT INTO usage (day, key, n)
  SELECT ?1, ?2, 1 WHERE (SELECT COALESCE(SUM(n), 0) FROM usage WHERE (day = ?3 AND key = ?4) OR (day = ?1 AND key = ?2) OR (day = ?5 AND key = ?6)) < ?7
  ON CONFLICT (day, key) DO UPDATE SET n = n + 1
    WHERE (SELECT COALESCE(SUM(n), 0) FROM usage WHERE (day = ?3 AND key = ?4) OR (day = ?1 AND key = ?2) OR (day = ?5 AND key = ?6)) < ?7
  RETURNING n`;
/** Count one use of `base` against `cap` over the previous, current and next clock hour together; false once reached. */
async function takeWindow(db, base, cap) {
  if (!(cap > 0)) return false;
  const now = Date.now(), before = now - 3_600_000, after = now + 3_600_000;
  const at = t => [day(t), `${base}:${hour(t)}`];
  return !!(await db.prepare(WINDOW_SQL).bind(...at(now), ...at(before), ...at(after), cap).first());
}
/** The client for the per-client limit: the address itself for IPv4, its /64 for IPv6 (one home or phone network). */
export function clientKey(ip) {
  if (!ip || !ip.includes(':')) return ip || 'none';
  const [left, right = null] = ip.toLowerCase().split('::');
  const l = left ? left.split(':') : [], r = right === null ? [] : right ? right.split(':') : [];
  const all = right === null ? l : [...l, ...Array(Math.max(0, 8 - l.length - r.length)).fill('0'), ...r];
  return all.slice(0, 4).map(h => (h.replace(/^0+(?=.)/, '') || '0')).join(':') + '::/64';
}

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
// No referrer override here: the Worker's same-origin policy (worker.js) keeps the Origin header on the Sign in post,
// which the origin check needs. "no-referrer" would make the browser send "Origin: null".
function page(title, body, status = 200) {
  return new Response(`<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} · Builder Quest</title>
<link rel="icon" href="/castle.svg">
<link rel="stylesheet" href="/account.css"></head>
<body class="message"><main><img src="/castle.svg" alt="" width="40" height="40"><h1>${esc(title)}</h1>
${body}
<p><a href="/">Back to Builder Quest</a></p>
</main></body></html>`, { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
}

// One answer for every well-formed address, whether or not it has an account, has hit its limit, or the send
// failed: none of that can be learned from here. The work behind it runs after the answer (see requestLink).
const SENT = env => page('Check your email', `<p>${verifiedOnly(env)
  ? 'Only addresses verified for this playtest can receive a link. If you have one, check that inbox.'
  : 'If the address can receive a link, look for an email from Builder Quest.'}</p>
<p>Open the link and select Sign in within ${LINK_MINUTES} minutes. Each link works once.</p>
<p>Nothing there? Check spam and the spelling of your address before requesting another link.</p>`);
const GONE = () => page('This link has expired', `<p>Sign-in links work once, within ${LINK_MINUTES} minutes. Ask for a new one from the front page.</p>`, 410);

/** Everything that depends on the address: its limits, the pending row and the send. Never throws. */
async function deliver(env, url, address, started) {
  let tokenHash = null, charged = false, now = Date.now();
  try {
    // Like every write, none once the request's deadline has passed (WRITE_DEADLINE_MS): this runs after the answer.
    if (pastDeadline(started)) return;
    const id = await addressId(address);
    if (!invited(env, url, id)) return;
    const box = await mailboxId(address);
    // The exact address, and the mailbox however it is spelled.
    if (!(await takeWindow(env.DB, `email-addr:${id}`, PER_ADDRESS_HOURLY))) return;
    if (!(await takeWindow(env.DB, `email-box:${box}`, PER_ADDRESS_HOURLY))) return;
    // The site's daily allowance is taken here and given back below if the send fails, so only sends that go out count.
    if (!(await take(env.DB, 'email-sends', dailySends(env), now))) return;
    charged = true;
    const token = randomToken(32);
    tokenHash = await sha256(token);
    await env.DB.prepare('INSERT INTO email_links (token_hash, address, addr_hash, expires_at, used) VALUES (?, ?, ?, ?, 0)').bind(tokenHash, normalAddress(address), id, now + LINK_MINUTES * 60_000).run();
    // The token is in the fragment, which browsers never send: it can't reach request logs, even when a mail scanner
    // opens the link first. The page moves it into the form (showLink).
    const link = `${url.origin}/auth/email/link#t=${token}`;
    if (devLocal(env, url)) { console.log('Email sign-in link (local development only, not sent):', link); return; }
    await env.EMAIL.send({
      to: normalAddress(address), from: { email: env.EMAIL_FROM, name: 'Builder Quest' }, subject: 'Your Builder Quest sign-in link',
      text: `Sign in to Builder Quest:\n\n${link}\n\nThe link works once, within ${LINK_MINUTES} minutes. If you didn't ask for it, you can ignore this email.\n`,
      html: `<p>Sign in to Builder Quest:</p><p><a href="${esc(link)}">Sign in</a></p><p>The link works once, within ${LINK_MINUTES} minutes. If you didn't ask for it, you can ignore this email.</p>`,
    });
  } catch (e) {
    // The service's error code ("E_SENDER_DOMAIN_NOT_AVAILABLE") says what to fix; anything else in it isn't logged.
    logFailure('email send' + (e && /^E_[A-Z0-9_]{1,60}$/.test(e.code) ? ' ' + e.code : ''), e);
    // Cleanup runs even past the deadline: it only undoes this request's own count and link, so on a restored database
    // it changes nothing that matters, and skipping it would leave a send that never went out counted against the site.
    if (charged) { try { await giveBack(env.DB, 'email-sends', now); } catch (e2) { logFailure('email refund', e2); } }
    if (tokenHash) { try { await env.DB.prepare('DELETE FROM email_links WHERE token_hash = ?').bind(tokenHash).run(); } catch (e2) { logFailure('email cleanup', e2); } }
  }
}

async function requestLink(req, env, url, ctx, started) {
  if (req.method !== 'POST' || req.headers.get('origin') !== url.origin) return fail(403, 'forbidden', 'Start sign-in from the game page');
  if (pastDeadline(started)) return tooSlow();
  // First, whatever happens next: expired links go, and the addresses in them, and old counts (the privacy page's promise).
  await env.DB.batch([env.DB.prepare('DELETE FROM email_links WHERE expires_at <= ?').bind(Date.now()), pruneUsage(env)]);
  const form = await readForm(req, 2_000);
  const address = cleanAddress(form && form.get('email'));
  if (!address) return page('That address doesn’t look right', '<p>Check the email address and try again.</p>', 400);
  if (pastDeadline(started)) return tooSlow();
  // These two are about the requester and the whole site, never the address, so saying so reveals nothing about it.
  const now = Date.now(), ip = await sha256('ip:' + clientKey(req.headers.get('cf-connecting-ip')));
  if (!(await takeWindow(env.DB, `email-ip:${ip}`, PER_IP_HOURLY))) return page('Too many requests', '<p>Too many sign-in links from here this hour. Try again later.</p>', 429);
  const sent = await env.DB.prepare("SELECT n FROM usage WHERE day = ? AND key = 'email-sends'").bind(day(now)).first();
  if ((sent ? sent.n : 0) >= dailySends(env)) return page('Email sign-in is resting', '<p>We have sent as many sign-in emails as we can today. Try again after midnight UTC.</p>', 503);
  // The answer doesn't wait for the address's limits, the database write or the send, so its timing can't tell
  // whether a link went out. Without a ctx (tests), the work is awaited instead.
  const work = deliver(env, url, address, started);
  if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(work); else await work;
  return SENT(env);
}

// Opening the link only shows a button, and the server never sees the token here (it is in the fragment): mail
// scanners fetch links, and a fetch must not use the link up. The script below puts the token into the form.
const LINK_SCRIPT = `const f=document.getElementById('f'),m=/^#t=([A-Za-z0-9_-]{43})$/.exec(location.hash);
if(m){f.t.value=m[1];history.replaceState(null,'',location.pathname);}else{f.hidden=true;document.getElementById('bad').hidden=false;}`;
function showLink() {
  return page('Sign in to Builder Quest', `<form id="f" method="post" action="/auth/email/link"><input type="hidden" name="t" value="">
<label for="name">New players only · Public name (optional)</label><p id="name-help">New players can pick a nickname or leave this blank for Player. We add a short random tag. Returning players keep their current name.</p><input aria-describedby="name-help" id="name" name="name" maxlength="40" autocomplete="nickname">
<button class="btn" type="submit">Sign in</button></form>
<p id="bad" hidden>This link is incomplete. Open it straight from the email, or ask for a new one from the front page.</p>
<script>${LINK_SCRIPT}</script>`);
}

async function useLink(req, env, url, started) {
  if (req.headers.get('origin') !== url.origin) return fail(403, 'forbidden', 'Sign in from the link’s page');
  const form = await readForm(req, 2_000);
  const t = (form && form.get('t')) || '';
  if (!TOKEN.test(t)) return GONE();
  // The request's one deadline check (WRITE_DEADLINE_MS), before its first write. Once an eligible link is claimed below the
  // sign-in is finished, so a link is never used up without a session to show for it.
  if (pastDeadline(started)) return tooSlow();
  const hash = await sha256(t);
  // Atomic: of two uses of one link, only one finds it unused.
  const row = await env.DB.prepare('UPDATE email_links SET used = 1 WHERE token_hash = ? AND used = 0 AND expires_at > ? RETURNING addr_hash').bind(hash, Date.now()).first();
  if (!row) return GONE();
  await env.DB.prepare('DELETE FROM email_links WHERE token_hash = ?').bind(hash).run();
  // A tester may have lost their invitation after receiving this link.
  if (!invited(env, url, row.addr_hash)) return GONE();
  // The name is chosen on the first sign-in only (upsertUser keeps it after that), cleaned like a Google name. Its tag
  // is random and kept with the name, so nobody who guesses an address can work out which profile is theirs.
  const name = googleName({ name: (form.get('name') || '').trim() || 'Player' }, randomTag());
  return startSession(env, url, await upsertUser(env, 'email', row.addr_hash, name, { keepName: true }));
}

export async function handleEmail(req, env, url, ctx, started = Date.now()) {
  // Off (no binding or no from-address, outside local development): links already sent stop working too.
  if (!emailEnabled(env, url)) return fail(503, 'off', 'Email sign-in is not set up');
  if (url.pathname === '/auth/email') return requestLink(req, env, url, ctx, started);
  if (req.method === 'GET') return showLink();
  if (req.method === 'POST') return useLink(req, env, url, started);
  return fail(405, 'method', 'Not allowed');
}
