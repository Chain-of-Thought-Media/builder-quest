// Owner account suspension. When to suspend is the owner's call; this is only the mechanism.
// A suspension is keyed by sign-in identity (provider, provider_id), like the daily counts, so deleting the account and
// signing in again comes back suspended. A suspended player can still sign in, read, download their data and delete
// their account; every write is refused (suspendedFail), and their public documents (<collection>/<their id> in every
// collection everyone can read) are hidden from everyone else when read, here on the server.
// Every way in that acts as a player must ask suspensionOf before writing: worker.js does for the page's API. The hosted
// connector (/mcp, with its per-player token) must refuse a suspended player's token too, with suspendedFail or its
// JSON-RPC equivalent, as soon as the token resolves to a player.
import { fail, json, readJson } from './http.js';
import { allowed, segments } from './rules.js';

/** The collections everyone signed in can read whose documents are each one player's own (<collection>/{self}):
 *  players, square, cheers, guilds, members, asks, thanks. Worked out from the rules, so a new one is covered too. */
export const publicCollections = rules => new Set(rules
  .filter(r => /^[^/]+\/\{self\}$/.test(r.path))
  .map(r => r.path.split('/')[0])
  .filter(top => allowed(rules, top + '/x', 'read', 'reader', 'view')));

export const SUSPEND_SQL = {
  // ofUser reads one row by the primary key. ids and list read the whole (small) suspensions table, and find each
  // account through the users table's unique (provider, provider_id) index (CROSS JOIN keeps SQLite from scanning
  // users instead, which it otherwise picks).
  ofUser: 'SELECT s.reason, s.at FROM suspensions s WHERE s.provider = ?1 AND s.provider_id = ?2',
  ids: 'SELECT u.id FROM suspensions s CROSS JOIN users u ON u.provider = s.provider AND u.provider_id = s.provider_id',
  list: 'SELECT s.provider, s.provider_id, s.reason, s.at, u.id, u.name FROM suspensions s LEFT JOIN users u ON u.provider = s.provider AND u.provider_id = s.provider_id ORDER BY s.at DESC',
  put: 'INSERT INTO suspensions (provider, provider_id, reason, at) VALUES (?1, ?2, ?3, ?4) ON CONFLICT (provider, provider_id) DO UPDATE SET reason = excluded.reason, at = excluded.at',
  remove: 'DELETE FROM suspensions WHERE provider = ?1 AND provider_id = ?2',
};

/** A SQL condition, true while the account with id `uidExpr` is suspended. Writes add `AND NOT` this to the guard they
 *  already have (the account still exists), so a save, lease or verdict whose request passed the suspension check
 *  before the suspension landed writes nothing. Through users' primary key and suspensions' primary key. */
export const suspendedSql = uidExpr => `EXISTS (SELECT 1 FROM users su JOIN suspensions ss ON ss.provider = su.provider AND ss.provider_id = su.provider_id WHERE su.id = ${uidExpr})`;

/** This player's suspension, {reason, at}, or null. */
export async function suspensionOf(env, user) {
  const row = await env.DB.prepare(SUSPEND_SQL.ofUser).bind(user.provider, String(user.provider_id)).first();
  return row ? { reason: row.reason, at: row.at } : null;
}

export const SUSPENDED_MESSAGE = 'Your account is suspended, so you can’t save, post or ask Ada. You can still look around, download your data or delete your account.';
/** What every write by a suspended player gets. */
export const suspendedFail = () => fail(403, 'suspended', SUSPENDED_MESSAGE);

/** Read filtering. `hidden(path)` says whether a document is a suspended player's public one that `viewerId` must not
 *  see; `hiddenId(id)` whether a player is one whose name others must not get. The suspended ids are looked up once per
 *  request, and only when something public is actually asked about. Collection reads filter in SQL instead
 *  (store.js listCollection), so hidden rows can't take up the read's row limit. */
export function readFilter(env, publicCols, viewerId) {
  let ids = null;
  const load = async () => (ids = ids || new Set((await env.DB.prepare(SUSPEND_SQL.ids).all()).results.map(r => r.id)));
  const theirs = path => { const s = segments(path); return s && s.length === 2 && publicCols.has(s[0]) && s[1] !== viewerId ? s[1] : null; };
  return {
    async hidden(path) {
      const who = theirs(path); if (!who) return false;
      return (await load()).has(who);
    },
    async hiddenId(id) { return id !== viewerId && (await load()).has(id); },
  };
}

/** Owner endpoints, under /api/owner/. The caller has checked the role and the page header. */
export async function handleOwner(req, env, url, owner, { publicCols, roleOf, late, tooSlow }) {
  const p = url.pathname;
  if (p === '/api/owner/suspensions' && req.method === 'GET') {
    const { results } = await env.DB.prepare(SUSPEND_SQL.list).all();
    // key names the sign-in, so a suspension can be lifted after the account itself was deleted.
    return json({ suspended: results.map(r => ({ key: `${r.provider}:${r.provider_id}`, id: r.id || null, name: r.name || null, reason: r.reason, at: new Date(r.at).toISOString() })) });
  }
  if (p === '/api/owner/suspend' && req.method === 'POST') {
    const body = await readJson(req, 4_000);
    if (!body || typeof body !== 'object' || typeof body.on !== 'boolean') return fail(400, 'bad_request', 'Say which player, and on or off');
    let provider, providerId, uid = null;
    if (typeof body.id === 'string' && body.id.length <= 40) {
      const u = await env.DB.prepare('SELECT id, provider, provider_id FROM users WHERE id = ?').bind(body.id).first();
      if (!u) return fail(404, 'no_player', 'No such player');
      if (u.id === owner.id || roleOf(u, env) === 'owner') return fail(400, 'owner', 'An owner can’t be suspended');
      ({ provider, provider_id: providerId } = u); uid = u.id;
    } else if (!body.on && typeof body.key === 'string' && body.key.length <= 200 && body.key.includes(':')) {
      // Lifting a suspension whose account is gone: by its sign-in key, as the list gives it.
      const i = body.key.indexOf(':'); provider = body.key.slice(0, i); providerId = body.key.slice(i + 1);
      const u = await env.DB.prepare('SELECT id FROM users WHERE provider = ? AND provider_id = ?').bind(provider, providerId).first();
      uid = u ? u.id : null;
    } else return fail(400, 'bad_request', 'Say which player');
    const reason = body.reason == null ? '' : String(body.reason).replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 200);
    const db = env.DB;
    // Like every write, only within the request's deadline (http.js WRITE_DEADLINE_MS, README restore steps).
    if (late()) return tooSlow();
    // Each of the player's public documents and its collection gets a new revision in the same batch, so every open
    // page watching them reads them again: hidden now, or back once lifted.
    const paths = uid ? [...publicCols].map(c => c + '/' + uid) : [];
    const marks = paths.map(() => '?').join(',');
    await db.batch([
      body.on ? db.prepare(SUSPEND_SQL.put).bind(provider, providerId, reason, Date.now()) : db.prepare(SUSPEND_SQL.remove).bind(provider, providerId),
      ...(paths.length ? [
        db.prepare(`INSERT INTO versions (path, seq) SELECT parent, 1 FROM docs WHERE path IN (${marks}) AND true ON CONFLICT (path) DO UPDATE SET seq = versions.seq + 1`).bind(...paths),
        db.prepare(`UPDATE docs SET seq = seq + 1 WHERE path IN (${marks})`).bind(...paths),
      ] : []),
    ]);
    return json({ ok: true });
  }
  return fail(404, 'not_found', 'Not found');
}
