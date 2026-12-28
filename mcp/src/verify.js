// Proof check for the build log and for submit_work's proof links. A link passes only if this check finds it on
// GitHub, made by the GitHub account the connector is signed in as: a merged pull request it opened, a commit it
// authored, or a release it published. Pages and other links can't pass, because a link that loads doesn't show
// who made it. A logged build that passes counts toward the weekly streak; a passing proof link supports a
// submission. Nothing here awards a badge or XP; badges still come only from Ada.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, existsSync, renameSync } from 'node:fs';
import { dirname } from 'node:path';

const API = 'https://api.github.com';

/** A GitHub token from GITHUB_TOKEN, GH_TOKEN or a signed-in gh CLI. Empty if none. */
export function findToken(env = process.env) {
  if (env.GITHUB_TOKEN) return env.GITHUB_TOKEN;
  if (env.GH_TOKEN) return env.GH_TOKEN;
  try { return execFileSync('gh', ['auth', 'token'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 5000 }).trim(); }
  catch { return ''; }
}

/** What to fetch for a build's link, or null when the link can't be checked. */
export function target(link) {
  let u; try { u = new URL(link); } catch { return null; }
  if (u.hostname !== 'github.com') return null;
  const [owner, repo, kind, ...rest] = u.pathname.split('/').filter(Boolean);
  const ok = s => /^[A-Za-z0-9._-]+$/.test(s || '');
  if (!ok(owner) || !ok(repo)) return null;
  const base = `/repos/${owner}/${repo}`;
  if (kind === 'pull' && /^\d+$/.test(rest[0] || '')) return { kind: 'pr', path: `${base}/pulls/${rest[0]}` };
  if (kind === 'commit' && /^[0-9a-f]{7,40}$/i.test(rest[0] || '')) return { kind: 'commit', path: `${base}/commits/${rest[0]}` };
  if (kind === 'releases' && rest[0] === 'tag' && rest[1]) {
    let tag; try { tag = decodeURIComponent(rest.slice(1).join('/')); } catch { return null; } // a broken %-escape fails this link, not the whole log
    return { kind: 'release', path: `${base}/releases/tags/${encodeURIComponent(tag)}` };
  }
  return null;
}

/** The form of a proof link that gets checked, so what the player is shown is exactly what GitHub was asked about:
 * no query or fragment, and a pull request or commit link cut back to the pull request or commit itself. A quote or
 * "&" in a release tag is percent-encoded, so Ada's prompt can't read part of the link as a tag. Throws,
 * with a message an agent can act on, for anything the check can't read. */
export function proofLink(link) {
  let u; try { u = new URL(String(link || '').trim()); } catch { u = null; }
  const t = u && u.protocol === 'https:' && !u.port ? target(u.href) : null;
  if (!t) throw new Error(`Proof links need to be a GitHub pull request, commit or release (https://github.com/owner/repo/pull/1), not "${String(link).slice(0, 120)}". Put other links in link.`);
  const parts = u.pathname.split('/').filter(Boolean);
  return `https://github.com/${(t.kind === 'release' ? parts : parts.slice(0, 4)).join('/').replace(/'/g, '%27').replace(/&/g, '%26')}`;
}

/** Check a submission's proof links (as proofLink returns them). Returns [{link, ok, at?, by?, why}], in order.
 * The caller supplies only links: whether one passed is decided here, from GitHub's answer. opts as checkBuilds. */
export async function checkProof(links, { check = checkBuilds, ...opts } = {}) {
  if (!links.length) return [];
  const res = await check(links.map(link => ({ link })), opts);
  return links.map(link => {
    const r = res.get(link) || { ok: false, why: 'not checked' };
    return r.ok ? { link, ok: true, at: r.at, by: r.by, why: r.why } : { link, ok: false, why: r.why };
  });
}

/** Check builds against GitHub. Returns a Map link -> {ok, at?, why}. at is when GitHub says it happened (ms).
 * opts: {token, fetch, cacheFile}. Passing checks are cached in cacheFile with the account that passed them, and a
 * cached pass is reused only when the same account is signed in, so switching accounts can't inherit them. */
const FAIL_KEEP = 30 * 864e5; // a cached failure no call has asked about for 30 days is dropped

export async function checkBuilds(builds, { token = '', fetch: f = globalThis.fetch, cacheFile = '' } = {}) {
  const out = new Map();
  const cache = readCache(cacheFile);
  const todo = [];
  for (const b of builds) {
    const t = target(b.link);
    if (!t) { out.set(b.link, { ok: false, why: b.kind === 'page' ? "pages can't be checked yet" : 'only GitHub pull requests, commits and releases can be checked' }); continue; }
    todo.push([b, t]);
  }
  if (!todo.length) return out;
  if (!token) { for (const [b] of todo) out.set(b.link, { ok: false, why: 'no GitHub sign-in to check it with' }); return out; }
  const get = async path => {
    const r = await f(API + path, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'User-Agent': 'builder-quest-connector' } });
    if (r.status === 404) return { missing: true };
    if (!r.ok) throw new Error(`GitHub answered ${r.status}`);
    return r.json();
  };
  let me;
  try { me = (await get('/user')).login; } catch (e) { me = ''; }
  if (!me) { for (const [b] of todo) out.set(b.link, { ok: false, why: "couldn't sign in to GitHub" }); return out; }
  const mine = u => !!u && typeof u.login === 'string' && u.login.toLowerCase() === me.toLowerCase();
  const left = [];
  for (const [b, t] of todo) {
    const hit = cache[b.link];
    if (hit && hit.ok && typeof hit.by === 'string' && hit.by.toLowerCase() === me.toLowerCase()) out.set(b.link, hit);
    else left.push([b, t]);
  }
  // Only 100 are checked per run. Check the least recently tried first, so the next run reaches the rest
  // instead of re-checking the same 100. A failure is cached with when it was tried (and never reused); so is a
  // failed try of another account's pass, which stays cached for that account.
  const tried = b => { const c = cache[b.link]; return c && Number.isFinite(c.tried) ? c.tried : 0; };
  left.sort((x, y) => tried(x[0]) - tried(y[0]));
  const now = Date.now();
  for (const [b, t] of left.slice(0, 100)) {
    let res;
    try {
      const d = await get(t.path);
      if (d.missing) res = { ok: false, why: "GitHub can't find it (or this sign-in can't see it)" };
      else if (t.kind === 'pr') res = !d.merged_at ? { ok: false, why: 'not merged yet' } : !mine(d.user) ? { ok: false, why: `opened by ${d.user?.login || 'someone else'}, not ${me}` } : { ok: true, at: Date.parse(d.merged_at), why: `merged, opened by ${me}` };
      else if (t.kind === 'commit') res = !mine(d.author) ? { ok: false, why: `authored by ${d.author?.login || 'someone else'}, not ${me}` } : { ok: true, at: Date.parse(d.commit?.committer?.date || d.commit?.author?.date), why: `authored by ${me}` };
      else if (d.draft || !d.published_at) res = { ok: false, why: 'not published yet' };
      else res = !mine(d.author) ? { ok: false, why: `published by ${d.author?.login || 'someone else'}, not ${me}` } : { ok: true, at: Date.parse(d.published_at), why: `published by ${me}` };
      if (res.ok && !Number.isFinite(res.at)) res = { ok: false, why: 'GitHub gave no date for it' };
    } catch (e) { res = { ok: false, why: e.message }; }
    if (res.ok) res.by = me;
    out.set(b.link, res);
    // A failure never replaces a pass (it may be another account's, or GitHub was briefly down).
    if (res.ok) cache[b.link] = res;
    else if (cache[b.link] && cache[b.link].ok) cache[b.link] = { ...cache[b.link], tried: now };
    else cache[b.link] = { ok: false, tried: now };
  }
  // Failures only order the next run. A call can see part of the logs (build_log's "since"), so a failure goes
  // only when it is a month old and this call didn't ask about it. One still being asked about keeps its time,
  // or runs a month apart would keep re-checking the first batches and never reach the rest.
  const asked = new Set(todo.map(([b]) => b.link));
  for (const k of Object.keys(cache)) { const c = cache[k]; if (!c || typeof c !== 'object' || (!c.ok && !asked.has(k) && !(c.tried > now - FAIL_KEEP))) delete cache[k]; }
  for (const [b] of left.slice(100)) out.set(b.link, { ok: false, why: 'more than 100 to check at once; run again' });
  writeCache(cacheFile, cache);
  return out;
}

function readCache(file) {
  if (!file || !existsSync(file)) return Object.create(null);
  try { return Object.assign(Object.create(null), JSON.parse(readFileSync(file, 'utf8'))); } catch { return Object.create(null); }
}
function writeCache(file, cache) {
  if (!file) return;
  try { mkdirSync(dirname(file), { recursive: true }); writeFileSync(file + '.tmp', JSON.stringify(cache, null, 2)); renameSync(file + '.tmp', file); } catch {}
}
