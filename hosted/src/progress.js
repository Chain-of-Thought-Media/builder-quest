// A player's public progress (XP, level, badges, Ada-judged passes, secret badges) worked out by the server from Ada's own verdicts.
// In the artifact the page works this out and saves it to players/<id>, so a player could edit it. Here the server
// writes players/<id> itself and refuses the page's writes, so what other players see is what Ada actually judged.
import Rules from '../../core/rules.js';
import QUESTS from './quests.gen.js';
import { getDoc, setDoc } from './store.js';

const BY_ID = new Map(QUESTS.map(q => [q.id, q]));

/** Clamp a browser's getTimezoneOffset() (minutes, UTC minus local) to a real offset; anything else is UTC. */
export const tzOffset = v => (Number.isInteger(v) && v >= -840 && v <= 840 ? v : 0);

const verdictRows = async (env, uid) => (await env.DB.prepare('SELECT id, quest, verdict, appeal, at, tz FROM verdicts WHERE user_id = ? ORDER BY at, id').bind(uid).all()).results;

/** The verdicts that count, in order, and the quests passed. A pass counts only if its quest was open when it was
 *  judged, so the order of the track is kept. The judge's lock check and public progress both use this one rule. */
function counted(rows) {
  const done = {}, kept = [];
  for (const r of rows) {
    const q = BY_ID.get(r.quest);
    if (!q || (r.verdict === 'pass' && !done[q.id] && !Rules.isOpen(q, done, QUESTS))) continue;
    if (r.verdict === 'pass') done[q.id] = true;
    kept.push(r);
  }
  return { done, kept };
}

/** The players/<id> document for this player, from their verdicts and their suggestions, and the inputs it came
 *  from (`inputs`, kept on the server only, never in the public record). */
export async function progressFor(env, uid) {
  const results = await verdictRows(env, uid);
  // Secret badges look at the player's local hour and day. The Worker runs in UTC, so each verdict's time is
  // shifted by the offset the player's browser reported when it was judged.
  const subs = counted(results).kept.map(r => ({ questId: r.quest, verdict: r.verdict, tier: 'judged', appeal: !!r.appeal, at: r.at - tzOffset(r.tz) * 60_000 }));
  const sugg = await getDoc(env.DB, 'suggestions/' + uid);
  // Only a real suggestion (a quest name, as the form requires) counts toward Questsmith.
  const items = sugg.exists && sugg.value && Array.isArray(sugg.value.items) ? sugg.value.items.filter(i => i && typeof i === 'object' && typeof i.title === 'string' && i.title.trim().length >= 3) : [];
  const d = Rules.derive(subs, QUESTS, { suggested: items.length });
  const record = { xp: d.xp, level: d.level, title: d.title, badges: Object.keys(d.done), judged: Rules.judgedPasses(subs, QUESTS), secret: [...d.hidden], updatedAt: results.reduce((m, r) => Math.max(m, r.at), 0), checked: true };
  // updatedAt is the newest verdict's time, not now, so the same inputs give the same record and an unchanged one
  // isn't rewritten (store.js): its revision moves only when something public changed.
  // Also what the newest verdict and the suggestions were, so a write can check they're still the ones in the database:
  // after a restore, an id or a revision number can come back holding something else.
  const last = results.reduce((m, r) => (!m || r.id > m.id ? r : m), null);
  return { record, inputs: { through: last ? last.id : 0, sugg: sugg.seq, throughAt: last ? last.at : 0, suggText: sugg.exists ? JSON.stringify(sugg.value) : null } };
}

/** The quests this player has passed, for checking a quest is open before Ada is asked. */
export async function passedQuests(env, uid) {
  return counted(await verdictRows(env, uid)).done;
}

/** Recompute and save players/<id>. Written as the player, so it counts toward their (tiny) share of storage.
 *  Two refreshes can run at once (two verdicts, or a verdict and a suggestion). The server notes which inputs each
 *  saved record was worked out from (progress_inputs: the newest verdict id and the suggestions revision; not public,
 *  since the revision counts private saves). Both only grow, so a record is written only over one worked out from no
 *  newer inputs, and an older record can never replace a newer one. A refresh that loses goes round again; the last
 *  refresh to start sees every input and always wins. */
export async function refreshProgress(env, uid) {
  for (let i = 0; i < 5; i++) {
    const { record, inputs } = await progressFor(env, uid);
    await setDoc(env.DB, 'players/' + uid, record, uid, inputs);
    const [last, sugg, saved] = await Promise.all([
      env.DB.prepare('SELECT MAX(id) AS id FROM verdicts WHERE user_id = ?').bind(uid).first(),
      getDoc(env.DB, 'suggestions/' + uid), savedInputs(env, uid)]);
    if (saved && saved.through === ((last && last.id) || 0) && saved.sugg === sugg.seq) return;
  }
}

/** The inputs the saved players/<id> record was worked out from, or null if none was saved. */
export const savedInputs = (env, uid) => env.DB.prepare('SELECT through, sugg FROM progress_inputs WHERE user_id = ?').bind(uid).first();
