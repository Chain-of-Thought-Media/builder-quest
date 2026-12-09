// After a database restore: print the SQL that deletes, again, every account the restore brought back.
//
//   node scripts/revived-accounts.mjs "$RESTORE_AT" users-before.json users-after.json [--exclude id,id...] > revived.sql
//
// Each file is the output of `wrangler d1 execute builder-quest --remote --json --command "SELECT id, created_at,
// provider, provider_id FROM users"`, taken just before and just after the restore (README, restore steps). An account
// in the restored database that was not there just before was deleted after the restore point, so it is deleted again with exactly the
// statements Delete my account runs (deleteAccount in src/account.js), recorded here rather than copied. Accounts made
// after the restore point (new sign-ups since the restore) aren't in the restored copy and are left alone.
//
// The list also holds any account the bad write itself deleted: it was missing from the list before the restore too.
// So the candidates are printed (to stderr, with when each was made) for the operator to check against the incident;
// --exclude keeps the ones the incident deleted, which the restore was meant to bring back.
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
    return [r.id, r];
  }));
}

const literal = v => typeof v === 'number' ? String(v) : `'${String(v).replaceAll("'", "''")}'`;
function inline(sql, args) {
  let next = 0;
  return sql.replace(/\?(\d*)/g, (_, n) => literal(args[n ? Number(n) - 1 : next++]));
}

/** The SQL deleteAccount runs for these accounts, as text. Each is an id, or a users row ({id, provider, provider_id}):
 *  deleteAccount needs the provider to remove an email account's pending sign-in links. */
export async function deletionSql(revived) {
  const lines = [];
  const db = {
    prepare: sql => ({ bind: (...args) => ({ sql, args }) }),
    batch: async stmts => { for (const s of stmts) lines.push(inline(s.sql, s.args).replace(/\s+/g, ' ').trim() + ';'); },
  };
  for (const r of revived) {
    const user = typeof r === 'string' ? { id: r } : r;
    for (const k of ['provider', 'provider_id']) if (user[k] != null && !ID.test(user[k])) throw new Error(`unexpected ${k} for ${user.id}`);
    await deleteAccount({ DB: db }, { id: user.id, provider: user.provider, provider_id: user.provider_id });
  }
  return lines.join('\n') + (lines.length ? '\n' : '');
}

/** Accounts in the restored copy (made by the restore point) that weren't there just before the restore, less any
 *  the operator excludes. */
export function revivedIds(before, after, restoredAt, exclude = new Set()) {
  return [...after].filter(([id, r]) => r.created_at <= restoredAt && !before.has(id) && !exclude.has(id)).map(([id]) => id).sort();
}

/** Reads `RESTORE_AT before.json after.json [--exclude a,b] [--exclude c]`. */
export function parseArgs(argv) {
  const pos = [], exclude = new Set();
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--exclude') {
      const v = argv[++i];
      if (v == null) throw new Error('--exclude needs a comma-separated list of ids');
      for (const id of v.split(',').map(x => x.trim()).filter(Boolean)) { if (!ID.test(id)) throw new Error(`--exclude: unexpected id ${JSON.stringify(id)}`); exclude.add(id); }
    } else pos.push(argv[i]);
  }
  const [at, before, after] = pos;
  const restoredAt = Date.parse(at);
  if (!Number.isFinite(restoredAt) || !before || !after || pos.length !== 3) throw new Error('usage: node scripts/revived-accounts.mjs RESTORE_AT users-before.json users-after.json [--exclude id,id...]');
  return { restoredAt, before, after, exclude };
}

/** What the operator reads before applying: each account to be deleted, when it was made, and how many. */
export function report(revived, after, exclude) {
  const lines = revived.map(id => `  ${id}  made ${new Date(after.get(id).created_at).toISOString()}`);
  return [
    `${revived.length} account(s) came back with the restore and will be deleted again${revived.length ? ':' : '.'}`,
    ...lines,
    ...(exclude.size ? [`Excluded: ${[...exclude].sort().join(', ')}`] : []),
    ...(revived.length ? ['Check these against the incident before applying: if the bad write deleted any of these accounts, run again with --exclude <ids> so the restore keeps them.'] : []),
  ].join('\n') + '\n';
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replaceAll('\\', '/').split('/').pop())) {
  let args;
  try { args = parseArgs(process.argv.slice(2)); } catch (e) { console.error(e.message); process.exit(2); }
  const after = ids(args.after);
  const revived = revivedIds(ids(args.before), after, args.restoredAt, args.exclude);
  process.stderr.write(report(revived, after, args.exclude));
  process.stdout.write(await deletionSql(revived.map(id => after.get(id))));
}

export { ids as readIds };
