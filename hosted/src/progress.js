// A player's public progress (XP, level, badges, secret badges) worked out by the server from Ada's own verdicts.
// In the artifact the page works this out and saves it to players/<id>, so a player could edit it. Here the server
// writes players/<id> itself and refuses the page's writes, so what other players see is what Ada actually judged.
import Rules from '../../core/rules.js';
import QUESTS from './quests.gen.js';
import { getDoc, setDoc } from './store.js';

const BY_ID = new Map(QUESTS.map(q => [q.id, q]));

/** Clamp a browser's getTimezoneOffset() (minutes, UTC minus local) to a real offset; anything else is UTC. */
export const tzOffset = v => (Number.isInteger(v) && v >= -840 && v <= 840 ? v : 0);

/** The players/<id> document for this player, from their verdicts and their suggestions. */
export async function progressFor(env, uid) {
  const { results } = await env.DB.prepare('SELECT id, quest, verdict, appeal, at, tz FROM verdicts WHERE user_id = ? ORDER BY at, id').bind(uid).all();
  // Secret badges look at the player's local hour and day. The Worker runs in UTC, so each verdict's time is
  // shifted by the offset the player's browser reported when it was judged.
  // A pass counts only if its quest was open when it was judged, so the order of the track is kept.
  const done = {}, subs = [];
  for (const r of results) {
    const q = BY_ID.get(r.quest);
    if (!q || (r.verdict === 'pass' && !done[q.id] && !Rules.isOpen(q, done, QUESTS))) continue;
    if (r.verdict === 'pass') done[q.id] = true;
    subs.push({ questId: r.quest, verdict: r.verdict, tier: 'judged', appeal: !!r.appeal, at: r.at - tzOffset(r.tz) * 60_000 });
  }
  const sugg = await getDoc(env.DB, 'suggestions/' + uid);
  // Only a real suggestion (a quest name, as the form requires) counts toward Questsmith.
  const items = sugg.exists && sugg.value && Array.isArray(sugg.value.items) ? sugg.value.items.filter(i => i && typeof i === 'object' && typeof i.title === 'string' && i.title.trim().length >= 3) : [];
  const d = Rules.derive(subs, QUESTS, { suggested: items.length });
  return { xp: d.xp, level: d.level, title: d.title, badges: Object.keys(d.done), secret: [...d.hidden], updatedAt: Date.now(), checked: true, through: results.length ? results[results.length - 1].id : 0 };
}

/** The quests this player has passed, for checking a quest is open before Ada is asked. */
export async function passedQuests(env, uid) {
  const { results } = await env.DB.prepare("SELECT DISTINCT quest FROM verdicts WHERE user_id = ? AND verdict = 'pass'").bind(uid).all();
  return Object.fromEntries(results.map(r => [r.quest, true]));
}

/** Recompute and save players/<id>. Written as the player, so it counts toward their (tiny) share of storage. */
export async function refreshProgress(env, uid) {
  // Two verdicts at once can each start a refresh; the slower one could write an older record last. So after writing,
  // check whether a newer verdict arrived meanwhile and, if so, work it out again.
  for (let i = 0; i < 3; i++) {
    const p = await progressFor(env, uid);
    await setDoc(env.DB, 'players/' + uid, p, uid);
    const last = await env.DB.prepare('SELECT MAX(id) AS id FROM verdicts WHERE user_id = ?').bind(uid).first();
    if ((last && last.id || 0) === p.through) return;
  }
}
