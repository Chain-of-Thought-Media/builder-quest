// Documents in D1. Every write bumps the document's own revision and its collection's, so a watcher can tell
// what changed by reading one small row per subscription.
import { segments } from './rules.js';
import { SUSPENDED_MESSAGE, suspendedSql, suspensionOf } from './suspend.js';
import { take } from './http.js';
import { identity } from './auth.js';

export const MAX_DOC_BYTES = 64_000;
const parentOf = path => path.split('/').slice(0, -1).join('/');

export async function getDoc(db, path) {
  const row = await db.prepare('SELECT value, seq FROM docs WHERE path = ?').bind(path).first();
  return row ? { exists: true, value: JSON.parse(row.value), seq: row.seq } : { exists: false, value: undefined, seq: 0 };
}

export const LIST_SQL = {
  all: 'SELECT path, value FROM docs WHERE parent = ?1 ORDER BY path LIMIT 2000',
  // A public collection read by `viewer`: suspended players' documents other than the viewer's own are left out before
  // the limit, so they can't push visible ones out (suspend.js). No list of ids is bound, so any number fit.
  public: "SELECT path, value FROM docs WHERE parent = ?1 AND path NOT IN (SELECT ?1 || '/' || u.id FROM suspensions s CROSS JOIN users u ON u.provider = s.provider AND u.provider_id = s.provider_id WHERE u.id != ?2) ORDER BY path LIMIT 2000",
};

/** The documents in collection `path`. With `hideSuspendedFrom` (a viewer's id), suspended players' documents other
 *  than the viewer's are left out, for collections whose documents are each a player's public record. */
export async function listCollection(db, path, hideSuspendedFrom = null) {
  const q = hideSuspendedFrom ? db.prepare(LIST_SQL.public).bind(path, hideSuspendedFrom) : db.prepare(LIST_SQL.all).bind(path);
  const { results } = await q.all();
  return results.map(r => ({ id: r.path.slice(path.length + 1), path: r.path, value: JSON.parse(r.value) }));
}

/** Write a document. With `newer` ({through, sugg}), the write happens only if the stored document was worked out
 *  from inputs no newer than these (progress_inputs, see refreshProgress); otherwise nothing changes, not even the
 *  revisions. */
export async function setDoc(db, path, value, by, newer) {
  const text = JSON.stringify(value);
  if (text === undefined || new TextEncoder().encode(text).length > MAX_DOC_BYTES) throw Object.assign(new Error('Document too large'), { code: 'too_large' });
  const parent = parentOf(path);
  if (newer) return setNewer(db, path, parent, text, by, newer);
  // Only while the writer is not suspended either (suspend.js): a save that passed the check before a suspension landed
  // writes nothing. Returns whether the document was written.
  const ok = `EXISTS (SELECT 1 FROM users WHERE id = ?3) AND NOT ${suspendedSql('?3')}`, okBy = ok.replaceAll('?3', '?4'), okP = ok.replaceAll('?3', '?2');
  const res = await db.batch([
    // Only while the writer's account exists: a save already under way when the account is deleted writes nothing.
    db.prepare("UPDATE meta SET v = v + LENGTH(CAST(?1 AS BLOB)) - COALESCE((SELECT LENGTH(CAST(value AS BLOB)) FROM docs WHERE path = ?2), 0) WHERE k = 'bytes' AND " + ok).bind(text, path, by),
    // Each document and each collection counts its own revisions, so a version number says nothing about
    // writes elsewhere (no global counter to watch for other players' activity).
    db.prepare("INSERT INTO docs (path, parent, value, seq, by) SELECT ?1, ?2, ?3, 1, ?4 WHERE " + okBy + " ON CONFLICT (path) DO UPDATE SET value = excluded.value, seq = docs.seq + 1, by = excluded.by").bind(path, parent, text, by),
    db.prepare("INSERT INTO versions (path, seq) SELECT ?1, 1 WHERE " + okP + " ON CONFLICT (path) DO UPDATE SET seq = versions.seq + 1").bind(parent, by),
  ]);
  return !!(res && res[1] && res[1].meta && res[1].meta.changes > 0);
}

// The conditional write: every statement first checks that the saved record was worked out from inputs no newer than
// ours, or that none was saved (one transaction, so all four see the same answer). The inputs row is written last.
// Also only while the account exists, so a refresh racing an account deletion leaves nothing behind.
// And only while those inputs are still the current ones: a refresh that read verdicts or suggestions which have since
// gone (a database restore rolled them back) writes nothing, so a rolled-back badge can't come back.
const OLDER = "EXISTS (SELECT 1 FROM users WHERE id = ?1) AND NOT EXISTS (SELECT 1 FROM progress_inputs WHERE user_id = ?1 AND NOT (through <= ?2 AND sugg <= ?3))"
  + " AND (SELECT COALESCE(MAX(id), 0) FROM verdicts WHERE user_id = ?1) = ?2 AND COALESCE((SELECT at FROM verdicts WHERE id = ?2), 0) = ?7"
  + " AND COALESCE((SELECT seq FROM docs WHERE path = 'suggestions/' || ?1), 0) = ?3 AND (SELECT value FROM docs WHERE path = 'suggestions/' || ?1) IS ?8";
// A record identical to the stored one isn't written again, so its revision (which anyone can watch) doesn't reveal a
// private save such as a suggestion; only the inputs row moves.
const CHANGED = ' AND NOT EXISTS (SELECT 1 FROM docs WHERE path = ?5 AND value = ?4)';
async function setNewer(db, path, parent, text, by, { through, sugg, throughAt = 0, suggText = null }) {
  // Every statement binds all eight values, so each ?N means the same thing in all four.
  const all = [by, through, sugg, text, path, parent, throughAt, suggText];
  await db.batch([
    db.prepare("UPDATE meta SET v = v + LENGTH(CAST(?4 AS BLOB)) - COALESCE((SELECT LENGTH(CAST(value AS BLOB)) FROM docs WHERE path = ?5), 0) WHERE k = 'bytes' AND " + OLDER + CHANGED).bind(...all),
    db.prepare("INSERT INTO versions (path, seq) SELECT ?6, 1 WHERE " + OLDER + CHANGED + " ON CONFLICT (path) DO UPDATE SET seq = versions.seq + 1").bind(...all),
    db.prepare("INSERT INTO docs (path, parent, value, seq, by) SELECT ?5, ?6, ?4, 1, ?1 WHERE " + OLDER + CHANGED + " ON CONFLICT (path) DO UPDATE SET value = excluded.value, seq = docs.seq + 1, by = excluded.by").bind(...all),
    db.prepare("INSERT INTO progress_inputs (user_id, through, sugg) SELECT ?1, ?2, ?3 WHERE " + OLDER + " ON CONFLICT (user_id) DO UPDATE SET through = excluded.through, sugg = excluded.sugg").bind(...all),
  ]);
}

/** Current versions for a set of paths: a collection's latest write, or a document's own. Missing = 0. */
export async function versions(db, subs) {
  const cols = subs.filter(s => s.kind === 'col').map(s => s.path), docs = subs.filter(s => s.kind === 'doc').map(s => s.path);
  const out = new Map();
  if (cols.length) {
    const { results } = await db.prepare(`SELECT path, seq FROM versions WHERE path IN (${cols.map(() => '?').join(',')})`).bind(...cols).all();
    for (const r of results) out.set('col:' + r.path, r.seq);
  }
  if (docs.length) {
    const { results } = await db.prepare(`SELECT path, seq FROM docs WHERE path IN (${docs.map(() => '?').join(',')})`).bind(...docs).all();
    for (const r of results) out.set('doc:' + r.path, r.seq);
  }
  return s => out.get(s.kind + ':' + s.path) || 0;
}

export const validPath = p => !!segments(p);

/** What a player may keep: 1,000 documents and 2 MB of their own, and the whole site 300 MB (ALL_BYTES). */
export const LIMITS = { docs: 1000, bytes: 2_000_000, allBytes: 300_000_000 };

/** Save a document as `user`, inside every limit a player's own saves have: their document and byte quota, the
 *  site-wide byte cap, and their daily write allowance (WRITES_DAILY). The page's saves (PUT /api/db/doc) and the
 *  connector's journal entries (mcp.js) both come through here, so neither is a way round the other's limits.
 *  Permission to write `path` is the caller's to check first. Returns null when saved, or {status, code, message}. */
export async function saveWithinLimits(env, user, path, value) {
  // Sizes in bytes. Replacing a document you wrote frees its old size first, so re-saving never hits the quota.
  const used = await env.DB.prepare('SELECT COUNT(*) AS n, COALESCE(SUM(LENGTH(CAST(value AS BLOB))), 0) AS bytes FROM docs WHERE by = ?').bind(user.id).first();
  const old = await env.DB.prepare('SELECT by, LENGTH(CAST(value AS BLOB)) AS bytes FROM docs WHERE path = ?').bind(path).first();
  const mine = !!old && old.by === user.id;
  const size = new TextEncoder().encode(JSON.stringify(value)).length;
  if (used.n + (mine ? 0 : 1) > LIMITS.docs || used.bytes - (mine ? old.bytes : 0) + size > LIMITS.bytes) return { status: 413, code: 'quota', message: 'You have saved as much as this site allows' };
  const all = await env.DB.prepare("SELECT v FROM meta WHERE k = 'bytes'").first();
  const grow = size - (old ? old.bytes : 0);
  if (grow > 0 && all && all.v + grow > (Number(env.ALL_BYTES) || LIMITS.allBytes)) return { status: 507, code: 'full', message: 'The game is full right now. Saving is paused.' };
  if (!(await take(env.DB, `writes:${identity(user)}`, Number(env.WRITES_DAILY) || 5000))) return { status: 429, code: 'rate_limited', message: 'Too many saves today' };
  let written;
  try { written = await setDoc(env.DB, path, value, user.id); }
  catch (e) { if (e.code === 'too_large') return { status: 413, code: 'too_large', message: 'That is too big to save' }; throw e; }
  // Nothing written: a suspension (or the account's deletion) landed after the caller's check (suspend.js).
  if (!written && (await suspensionOf(env, user))) return { status: 403, code: 'suspended', message: SUSPENDED_MESSAGE };
  return null;
}

// A lease on a document path: set-if-not-busy, the artifact host's acquire. Granted when the path has no lease,
// when its lease has run out, or when this same player and holder hold it (a renewal, which runs from now).
// One statement decides, so two tabs asking at once can't both be granted. Only while the account exists, so an
// acquire racing an account deletion, or a suspension, leaves nothing behind.
export const LEASE_SQL = {
  take: `INSERT INTO leases (path, holder, user_id, expires_at) SELECT ?1, ?2, ?3, ?4 WHERE EXISTS (SELECT 1 FROM users WHERE id = ?3) AND NOT ${suspendedSql('?3')}
    ON CONFLICT (path) DO UPDATE SET holder = excluded.holder, user_id = excluded.user_id, expires_at = excluded.expires_at
    WHERE leases.expires_at <= ?5 OR (leases.holder = excluded.holder AND leases.user_id = excluded.user_id)
    RETURNING expires_at`,
  // Run out leases on other paths are swept as leases are taken; the path being asked for is left to the statement
  // above, which decides it.
  sweep: 'DELETE FROM leases WHERE expires_at <= ?1 AND path != ?2',
};

/** Ask for the lease on `path`. Returns {acquired, expiresAt} with expiresAt in ms (the lease now in force, when
 *  there is one). */
export async function acquireLease(db, path, holder, uid, ttlMs, now = Date.now()) {
  const got = await db.prepare(LEASE_SQL.take).bind(path, holder, uid, now + ttlMs, now).first();
  if (got) { await db.prepare(LEASE_SQL.sweep).bind(now, path).run(); return { acquired: true, expiresAt: got.expires_at }; }
  const cur = await db.prepare('SELECT expires_at FROM leases WHERE path = ? AND expires_at > ?').bind(path, now).first();
  return { acquired: false, expiresAt: cur ? cur.expires_at : null };
}
