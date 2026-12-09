// After a database restore: print the SQL that puts the suspensions back as they were just before it.
// Usage (README, restore steps):
//   node scripts/restore-suspensions.mjs suspensions-before.json > suspensions.sql
// suspensions-before.json is wrangler's --json output of `SELECT * FROM suspensions`, taken just before the restore.
// A restore rolls the suspensions table back with everything else: a suspension made after the restore point would be
// lost, and one lifted after it would come back. So the table is emptied and refilled from the list, which also covers
// a suspended sign-in whose account was deleted after the restore point (suspensions are keyed by sign-in, not by
// account). Every field is checked before it goes into SQL.
import { readFileSync } from 'node:fs';

const PROVIDER = /^[a-z]{1,20}$/;
const PROVIDER_ID = /^[A-Za-z0-9_.@:-]{1,128}$/;
const REASON_MAX = 200;

/** The rows in wrangler's --json output ([{ results: [...] }]), or a bare array of rows, each checked. */
export function readSuspensions(file) {
  const out = JSON.parse(readFileSync(file, 'utf8'));
  const rows = Array.isArray(out) && out.length && Array.isArray(out[0]?.results) ? out.flatMap(r => r.results) : out;
  if (!Array.isArray(rows)) throw new Error(`${file}: not wrangler --json output`);
  return rows.map((r, i) => {
    const where = `${file}: row ${i + 1}`;
    if (!r || typeof r !== 'object') throw new Error(`${where}: not a row`);
    if (!PROVIDER.test(r.provider)) throw new Error(`${where}: unexpected provider ${JSON.stringify(r.provider)}`);
    if (!PROVIDER_ID.test(r.provider_id)) throw new Error(`${where}: unexpected provider_id ${JSON.stringify(r.provider_id)}`);
    if (typeof r.reason !== 'string' || r.reason.length > REASON_MAX || /[\u0000-\u001f\u007f]/.test(r.reason)) throw new Error(`${where}: unexpected reason`);
    if (!Number.isSafeInteger(r.at) || r.at < 0) throw new Error(`${where}: unexpected at ${JSON.stringify(r.at)}`);
    return { provider: r.provider, provider_id: r.provider_id, reason: r.reason, at: r.at };
  });
}

const text = v => `'${v.replaceAll("'", "''")}'`;

/** The statements: empty the table, then one insert per saved row. */
export function suspensionSql(rows) {
  return ['DELETE FROM suspensions;', ...rows.map(r => `INSERT OR IGNORE INTO suspensions (provider, provider_id, reason, at) VALUES (${text(r.provider)}, ${text(r.provider_id)}, ${text(r.reason)}, ${r.at});`)].join('\n') + '\n';
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replaceAll('\\', '/').split('/').pop())) {
  const [file, ...rest] = process.argv.slice(2);
  if (!file || rest.length) { console.error('usage: node scripts/restore-suspensions.mjs suspensions-before.json'); process.exit(2); }
  let rows;
  try { rows = readSuspensions(file); } catch (e) { console.error(e.message); process.exit(2); }
  process.stdout.write(suspensionSql(rows));
  console.error(`${rows.length} suspension(s): the table will match the live one just before the restore.`);
}
