// A player's own account: download everything we hold about them, or delete it.
import { json } from './http.js';

/** Everything this site holds about the player, as one JSON file. */
export async function exportAccount(env, user) {
  const account = await env.DB.prepare('SELECT id, provider, name, created_at FROM users WHERE id = ?').bind(user.id).first();
  const docs = (await env.DB.prepare('SELECT path, value FROM docs WHERE by = ? ORDER BY path').bind(user.id).all()).results
    .map(d => ({ path: d.path, value: JSON.parse(d.value) }));
  const verdicts = (await env.DB.prepare('SELECT quest, verdict, checks, appeal, model, at FROM verdicts WHERE user_id = ? ORDER BY at, id').bind(user.id).all()).results
    .map(v => ({ quest: v.quest, verdict: v.verdict, checks: JSON.parse(v.checks), appeal: !!v.appeal, model: v.model, at: new Date(v.at).toISOString() }));
  const body = { exportedAt: new Date().toISOString(), account: { ...account, created_at: new Date(account.created_at).toISOString() }, documents: docs, verdicts };
  return new Response(JSON.stringify(body, null, 2), {
    headers: { 'content-type': 'application/json; charset=utf-8', 'content-disposition': 'attachment; filename="builder-quest-my-data.json"', 'cache-control': 'no-store' },
  });
}

/**
 * Delete the player: every document they wrote, their verdicts, sessions and account row, in one batch.
 * Daily usage counters are keyed by sign-in identity and expire within two days; they stay, so deleting an account
 * and signing in again can't reset the daily limits.
 */
export async function deleteAccount(env, user) {
  const { results } = await env.DB.prepare('SELECT DISTINCT parent FROM docs WHERE by = ?').bind(user.id).all();
  const db = env.DB;
  await db.batch([
    db.prepare("UPDATE meta SET v = MAX(0, v - (SELECT COALESCE(SUM(LENGTH(CAST(value AS BLOB))), 0) FROM docs WHERE by = ?1)) WHERE k = 'bytes'").bind(user.id),
    db.prepare('DELETE FROM docs WHERE by = ?').bind(user.id),
    // Each collection that lost a document gets a new revision, so everyone watching it sees the removal.
    ...results.map(r => db.prepare('INSERT INTO versions (path, seq) VALUES (?1, 1) ON CONFLICT (path) DO UPDATE SET seq = versions.seq + 1').bind(r.parent)),
    db.prepare('DELETE FROM verdicts WHERE user_id = ?').bind(user.id),
    db.prepare('DELETE FROM sessions WHERE user_id = ?').bind(user.id),
    db.prepare('DELETE FROM users WHERE id = ?').bind(user.id),
  ]);
  return json({ ok: true });
}
