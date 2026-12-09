// The hosted connector's token: how a player's AI assistant reaches /mcp (mcp.js) as that player.
// The player makes one in the web game ("Connect your AI assistant"). It is shown once; we keep only its SHA-256,
// with the player's id and when it was made. One per player: making a new one replaces the old, so the old one stops
// working at once. Deleting the account deletes it (account.js).
import { randomToken, sha256 } from './http.js';
import { suspendedSql } from './suspend.js';

// 32 random bytes (256 bits) in base64url, after a prefix that says what it is, so a leaked one is easy to recognise.
const PREFIX = 'bqc_';
const SHAPE = /^bqc_[A-Za-z0-9_-]{43}$/;

/** Make a new token for this player, replacing any older one. Returns the token itself: the only time it exists in
 *  the clear on our side. Written only while the account exists and isn't suspended, like everything else a player owns. */
export async function createToken(env, user) {
  const token = PREFIX + randomToken(32), createdAt = Date.now();
  const row = await env.DB.prepare(`INSERT INTO connector_tokens (user_id, token_hash, created_at) SELECT ?1, ?2, ?3 WHERE EXISTS (SELECT 1 FROM users WHERE id = ?1) AND NOT ${suspendedSql('?1')} ON CONFLICT (user_id) DO UPDATE SET token_hash = excluded.token_hash, created_at = excluded.created_at RETURNING user_id`)
    .bind(user.id, await sha256(token), createdAt).first();
  return row ? { token, createdAt } : null;
}

export const revokeToken = (env, user) => env.DB.prepare('DELETE FROM connector_tokens WHERE user_id = ?').bind(user.id).run();

/** When this player's token was made, or null if they have none. Never the hash. */
export async function tokenInfo(env, uid) {
  const row = await env.DB.prepare('SELECT created_at FROM connector_tokens WHERE user_id = ?').bind(uid).first();
  return row ? { createdAt: row.created_at } : null;
}

/** The player whose token this request carries (`Authorization: Bearer <token>`), or null. Only the header counts:
 *  never a cookie, and never the URL, which ends up in logs. */
export async function tokenUser(req, env) {
  const h = req.headers.get('authorization') || '';
  if (h.length > 200) return null;
  const m = /^Bearer +(\S+)$/i.exec(h);
  if (!m || !SHAPE.test(m[1])) return null;
  return (await env.DB.prepare('SELECT u.id, u.name, u.provider, u.provider_id FROM connector_tokens t JOIN users u ON u.id = t.user_id WHERE t.token_hash = ?')
    .bind(await sha256(m[1])).first()) || null;
}
