// A player's own account: download everything we hold about them, or delete it.
import { json } from './http.js';
import { identity } from './auth.js';
import { suspensionOf } from './suspend.js';
import { tokenInfo } from './connector.js';

// Every kind of daily count kept per player (ada.js, worker.js). Looked up by exact key, so the export reads the
// usage_key index instead of the whole table.
const USAGE_KINDS = ['judge', 'coach', 'writes', 'export', 'lease', 'connector'];
// Exported so a test can check the query plans of the statements the endpoints really run.
export const SQL = {
  usage: `SELECT day, key, n FROM usage WHERE key IN (${USAGE_KINDS.map(() => '?').join(',')}) ORDER BY day, key`,
  // A range on the primary key ('0' sorts just after '/'), so only this player's rows are read.
  privateVersions: "DELETE FROM versions WHERE path = ?1 OR (path >= ?1 || '/' AND path < ?1 || '0')",
  // Email accounts: hourly link-request counts, keyed "email-addr:<address hash>:<hour>" (email.js). ';' sorts just after ':'.
  emailUsage: "SELECT day, key, n FROM usage WHERE key > 'email-addr:' || ?1 || ':' AND key < 'email-addr:' || ?1 || ';' ORDER BY day, key",
  emailLinks: 'SELECT address, expires_at FROM email_links WHERE addr_hash = ? AND expires_at > ? ORDER BY expires_at',
  deleteEmailLinks: 'DELETE FROM email_links WHERE addr_hash = ?',
};

/** Everything this site holds about the player, as one JSON file. */
export async function exportAccount(env, user) {
  const account = await env.DB.prepare('SELECT id, provider, provider_id, name, created_at FROM users WHERE id = ?').bind(user.id).first();
  const docs = (await env.DB.prepare('SELECT path, value FROM docs WHERE by = ? ORDER BY path').bind(user.id).all()).results
    .map(d => ({ path: d.path, value: JSON.parse(d.value) }));
  const verdicts = (await env.DB.prepare('SELECT quest, verdict, checks, appeal, work_hash, model, input_tokens, output_tokens, at, tz FROM verdicts WHERE user_id = ? ORDER BY at, id').bind(user.id).all()).results
    .map(v => ({ quest: v.quest, verdict: v.verdict, checks: JSON.parse(v.checks), appeal: !!v.appeal, workHash: v.work_hash, model: v.model, inputTokens: v.input_tokens, outputTokens: v.output_tokens, at: new Date(v.at).toISOString(), utcOffsetMinutes: v.tz }));
  // Leases last minutes at most; any live one is part of what we hold.
  const leases = (await env.DB.prepare('SELECT path, holder, expires_at FROM leases WHERE user_id = ? ORDER BY path').bind(user.id).all()).results
    .map(l => ({ path: l.path, holder: l.holder, expiresAt: new Date(l.expires_at).toISOString() }));
  // Daily counts are keyed by sign-in identity (see auth.js), e.g. "judge:github:123".
  const usage = (await env.DB.prepare(SQL.usage).bind(...USAGE_KINDS.map(k => k + ':' + identity(user))).all()).results;
  // That a connector token exists and when it was made; never the token or its hash.
  const token = await tokenInfo(env, user.id);
  const connector = token ? { tokenExists: true, createdAt: new Date(token.createdAt).toISOString() } : { tokenExists: false };
  // An owner's suspension of this sign-in, with the owner's note, or null. Kept by sign-in identity (suspend.js).
  const s = await suspensionOf(env, user);
  const suspension = s ? { reason: s.reason, at: new Date(s.at).toISOString() } : null;
  const body = { exportedAt: new Date().toISOString(), account: { ...account, created_at: new Date(account.created_at).toISOString() }, documents: docs, verdicts, leases, dailyCounts: usage, connector, suspension };
  if (user.provider === 'email') {
    // An email account's provider_id is the SHA-256 of the address; the address itself is only in links not yet used.
    body.dailyCounts = [...usage, ...(await env.DB.prepare(SQL.emailUsage).bind(user.provider_id).all()).results];
    body.pendingSignInLinks = (await env.DB.prepare(SQL.emailLinks).bind(user.provider_id, Date.now()).all()).results
      .map(l => ({ address: l.address, expiresAt: new Date(l.expires_at).toISOString() }));
  }
  // Not indented: the stored size is capped, and indenting deeply nested documents could multiply it.
  return new Response(JSON.stringify(body), {
    headers: { 'content-type': 'application/json; charset=utf-8', 'content-disposition': 'attachment; filename="builder-quest-my-data.json"', 'cache-control': 'no-store' },
  });
}

/**
 * Delete the player: every document they wrote, their verdicts, leases, sessions, connector token and account row, in one batch.
 * A save or a verdict already under way when the account goes can't bring it back: both write only while the account
 * exists (store.js, ada.js). Daily usage counters (and an email account's hourly link counts) are keyed by sign-in identity and pruned with old sessions; they stay, so deleting an account
 * and signing in again can't reset the daily limits. An owner's suspension (suspend.js) is keyed the same way and stays
 * too, so deleting the account doesn't lift it.
 */
export async function deleteAccount(env, user) {
  const db = env.DB;
  await db.batch([
    db.prepare("UPDATE meta SET v = MAX(0, v - (SELECT COALESCE(SUM(LENGTH(CAST(value AS BLOB))), 0) FROM docs WHERE by = ?1)) WHERE k = 'bytes'").bind(user.id),
    // Each collection that loses a document gets a new revision, so everyone watching it sees the removal. Worked out
    // inside the same batch as the delete, so a document saved a moment before is counted too.
    db.prepare('INSERT INTO versions (path, seq) SELECT DISTINCT parent, 1 FROM docs WHERE by = ?1 AND true ON CONFLICT (path) DO UPDATE SET seq = versions.seq + 1').bind(user.id),
    db.prepare('DELETE FROM docs WHERE by = ?').bind(user.id),
    // The player's private collection paths name them; nobody can watch those any more, so they go too.
    db.prepare(SQL.privateVersions).bind('data/users/' + user.id),
    db.prepare('DELETE FROM verdicts WHERE user_id = ?').bind(user.id),
    db.prepare('DELETE FROM progress_inputs WHERE user_id = ?').bind(user.id),
    db.prepare('DELETE FROM leases WHERE user_id = ?').bind(user.id),
    db.prepare('DELETE FROM sessions WHERE user_id = ?').bind(user.id),
    db.prepare('DELETE FROM connector_tokens WHERE user_id = ?').bind(user.id),
    db.prepare('DELETE FROM users WHERE id = ?').bind(user.id),
    // Sign-in links waiting to be used hold the address itself.
    ...(user.provider === 'email' ? [db.prepare(SQL.deleteEmailLinks).bind(user.provider_id)] : []),
  ]);
  return json({ ok: true });
}
