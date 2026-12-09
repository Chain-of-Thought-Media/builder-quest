// After a database restore: print the SQL that deletes, again, every account the restore brought back.
//
//   node scripts/revived-accounts.mjs "$RESTORE_AT" users-before.json users-after.json > revived.sql
//
// Each file is the output of `wrangler d1 execute builder-quest --remote --json --command "SELECT id, created_at FROM
// users"`, taken just before and just after the restore (README, restore steps). An account in the restored database
// that was not there just before was deleted after the restore point, so it is deleted again with exactly the
// statements Delete my account runs (deleteAccount in src/account.js), recorded here rather than copied. Accounts made
// after the restore point (new sign-ups since the restore) aren't in the restored copy and are left alone.
import { readFileSync } from 'node:fs';
import { deleteAccount } from '../src/account.js';

const ID = /^[A-Za-z0-9_-]{1,64}$/;
// wrangler prints [{ results: [...], success, meta }]; a bare array of rows is taken too.
function ids(file) {
  const out = JSON.parse(readFileSync(file, 'utf8'));
  const rows = Array.isArray(out) && out.length && Array.isArray(out[0]?.results) ? out.flatMap(r => r.results) : out;
  if (!Array.isArray(rows)) throw new Error(`${file}: not wrangler --json output`);
  return new Map(rows.map(r => {
    if (!ID.test(r?.id)) throw new Error(`${file}: unexpected id ${JSON.stringify(r?.id)}`);
    if (!Number.isFinite(r.created_at)) throw new Error(`${file}: no created_at for ${r.id}`);
    return [r.id, r.created_at];
  }));
}

const literal = v => typeof v === 'number' ? String(v) : `'${String(v).replaceAll("'", "''")}'`;
function inline(sql, args) {
  let next = 0;
  return sql.replace(/\?(\d*)/g, (_, n) => literal(args[n ? Number(n) - 1 : next++]));
}

/** The SQL deleteAccount runs for these ids, as text. */
export async function deletionSql(revived) {
  const lines = [];
  const db = {
    prepare: sql => ({ bind: (...args) => ({ sql, args }) }),
    batch: async stmts => { for (const s of stmts) lines.push(inline(s.sql, s.args).replace(/\s+/g, ' ').trim() + ';'); },
  };
  for (const id of revived) await deleteAccount({ DB: db }, { id });
  return lines.join('\n') + (lines.length ? '\n' : '');
}

/** Accounts in the restored copy (made by the restore point) that weren't there just before the restore. */
export function revivedIds(before, after, restoredAt) {
  return [...after].filter(([id, made]) => made <= restoredAt && !before.has(id)).map(([id]) => id).sort();
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replaceAll('\\', '/').split('/').pop())) {
  const [at, beforeFile, afterFile] = process.argv.slice(2);
  const restoredAt = Date.parse(at);
  if (!Number.isFinite(restoredAt) || !beforeFile || !afterFile) { console.error('usage: node scripts/revived-accounts.mjs RESTORE_AT users-before.json users-after.json'); process.exit(2); }
  const revived = revivedIds(ids(beforeFile), ids(afterFile), restoredAt);
  console.error(`${revived.length} account(s) came back with the restore${revived.length ? ': ' + revived.join(', ') : ''}`);
  process.stdout.write(await deletionSql(revived));
}

export { ids as readIds };
