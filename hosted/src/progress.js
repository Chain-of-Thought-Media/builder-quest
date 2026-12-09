// A player's public progress (XP, level, badges, secret badges) worked out by the server from Ada's own verdicts.
// In the artifact the page works this out and saves it to players/<id>, so a player could edit it. Here the server
// writes players/<id> itself and refuses the page's writes, so what other players see is what Ada actually judged.
import Rules from '../../core/rules.js';
import QUESTS from './quests.gen.js';
import { getDoc, setDoc } from './store.js';

/** Clamp a browser's getTimezoneOffset() (minutes, UTC minus local) to a real offset; anything else is UTC. */
export const tzOffset = v => (Number.isInteger(v) && v >= -840 && v <= 840 ? v : 0);

/** The players/<id> document for this player, from their verdicts and their suggestions. */
export async function progressFor(env, uid) {
  const { results } = await env.DB.prepare('SELECT quest, verdict, appeal, at, tz FROM verdicts WHERE user_id = ? ORDER BY at, id').bind(uid).all();
  // Secret badges look at the player's local hour and day. The Worker runs in UTC, so each verdict's time is
  // shifted by the offset the player's browser reported when it was judged.
  const subs = results.map(r => ({ questId: r.quest, verdict: r.verdict, tier: 'judged', appeal: !!r.appeal, at: r.at - tzOffset(r.tz) * 60_000 }));
  const sugg = await getDoc(env.DB, 'suggestions/' + uid);
  const items = sugg.exists && sugg.value && Array.isArray(sugg.value.items) ? sugg.value.items.filter(i => i && typeof i === 'object') : [];
  const d = Rules.derive(subs, QUESTS, { suggested: items.length });
  return { xp: d.xp, level: d.level, title: d.title, badges: Object.keys(d.done), secret: [...d.hidden], updatedAt: Date.now(), checked: true };
}

/** Recompute and save players/<id>. Written as the player, so it counts toward their (tiny) share of storage. */
export async function refreshProgress(env, uid) {
  await setDoc(env.DB, 'players/' + uid, await progressFor(env, uid), uid);
}
