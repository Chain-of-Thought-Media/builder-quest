// Documents in D1. Every write bumps the document's own revision and its collection's, so a watcher can tell
// what changed by reading one small row per subscription.
import { segments } from './rules.js';

export const MAX_DOC_BYTES = 64_000;
const parentOf = path => path.split('/').slice(0, -1).join('/');

export async function getDoc(db, path) {
  const row = await db.prepare('SELECT value, seq FROM docs WHERE path = ?').bind(path).first();
  return row ? { exists: true, value: JSON.parse(row.value), seq: row.seq } : { exists: false, value: undefined, seq: 0 };
}

export async function listCollection(db, path) {
  const { results } = await db.prepare('SELECT path, value FROM docs WHERE parent = ? ORDER BY path LIMIT 2000').bind(path).all();
  return results.map(r => ({ id: r.path.slice(path.length + 1), path: r.path, value: JSON.parse(r.value) }));
}

/** Write a document. With `newer` ({through, sugg}), the write happens only if the stored document was worked out
 *  from inputs no newer than these (see refreshProgress); otherwise nothing changes, not even the revisions. */
export async function setDoc(db, path, value, by, newer) {
  const text = JSON.stringify(value);
  if (text === undefined || new TextEncoder().encode(text).length > MAX_DOC_BYTES) throw Object.assign(new Error('Document too large'), { code: 'too_large' });
  const parent = parentOf(path);
  if (newer) return setNewer(db, path, parent, text, by, newer);
  await db.batch([
    db.prepare("UPDATE meta SET v = v + LENGTH(CAST(?1 AS BLOB)) - COALESCE((SELECT LENGTH(CAST(value AS BLOB)) FROM docs WHERE path = ?2), 0) WHERE k = 'bytes'").bind(text, path),
    // Each document and each collection counts its own revisions, so a version number says nothing about
    // writes elsewhere (no global counter to watch for other players' activity).
    db.prepare("INSERT INTO docs (path, parent, value, seq, by) VALUES (?1, ?2, ?3, 1, ?4) ON CONFLICT (path) DO UPDATE SET value = excluded.value, seq = docs.seq + 1, by = excluded.by").bind(path, parent, text, by),
    db.prepare("INSERT INTO versions (path, seq) VALUES (?1, 1) ON CONFLICT (path) DO UPDATE SET seq = versions.seq + 1").bind(parent),
  ]);
}

// The conditional write: every statement first checks that the stored document is absent or was worked out from
// inputs no newer than ours (one transaction, so all three see the same answer).
const OLDER = "NOT EXISTS (SELECT 1 FROM docs WHERE path = ?1 AND NOT (COALESCE(json_extract(value, '$.through'), 0) <= ?2 AND COALESCE(json_extract(value, '$.sugg'), 0) <= ?3))";
async function setNewer(db, path, parent, text, by, { through, sugg }) {
  await db.batch([
    db.prepare("UPDATE meta SET v = v + LENGTH(CAST(?4 AS BLOB)) - COALESCE((SELECT LENGTH(CAST(value AS BLOB)) FROM docs WHERE path = ?1), 0) WHERE k = 'bytes' AND " + OLDER).bind(path, through, sugg, text),
    db.prepare("INSERT INTO versions (path, seq) SELECT ?4, 1 WHERE " + OLDER + " ON CONFLICT (path) DO UPDATE SET seq = versions.seq + 1").bind(path, through, sugg, parent),
    db.prepare("INSERT INTO docs (path, parent, value, seq, by) SELECT ?1, ?4, ?5, 1, ?6 WHERE " + OLDER + " ON CONFLICT (path) DO UPDATE SET value = excluded.value, seq = docs.seq + 1, by = excluded.by").bind(path, through, sugg, parent, text, by),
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
