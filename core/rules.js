/* Builder Quest game rules: XP, levels, unlocks and secret badges.
 * One source of truth, shared by the web game (inlined at build time)
 * and the MCP connector (loaded with require). No DOM, no I/O. */
(function (root) {
  const LEVELS = [[0, 'Dreamer'], [100, 'Tinkerer'], [300, 'Maker'], [600, 'Builder'], [1000, 'Shipper'], [1500, 'Founder'], [2200, 'Guildmaster'], [3000, 'Legend']];
  const TIER_MULT = { 1: 1, 2: 1.5, 3: 2, 4: 3 };
  const SECRET_XP = 50;
  const DAY = 864e5;
  // Self-reporting retired on 2026-11-24 (docs/vision.md). Older bronze badges stay; a claim dated after the cutoff
  // counts for nothing (say, from a tab opened before the change). Client-side data was never proof: a hand-edited
  // store can still backdate a claim or forge a pass.
  const BRONZE_RETIRED = Date.UTC(2026, 10, 24, 8); // midnight Pacific

  /** XP for finishing a quest: judge-checked 100, self-reported 25, scaled by tier. */
  function xpFor(q, tier) {
    return Math.round((tier === 'claimed' ? 25 : 100) * TIER_MULT[q.tier]);
  }

  /** A quest is playable if it's a partner, side or tier-1 quest, or the tier below it in its track is done. */
  function isOpen(q, done, quests) {
    if (q.future) return false;
    if (q.partner || q.side || q.tier === 1) return true;
    const prev = quests.find(o => o.track === q.track && !o.partner && !o.side && o.tier === q.tier - 1);
    return !!(prev && done[prev.id]);
  }

  /** Turn a player's submissions into progress: finished quests, XP, level, secret badges.
   * extras.suggested: how many quests the player has suggested (earns Questsmith). */
  function derive(subs, quests, extras) {
    const byId = Object.assign(Object.create(null), Object.fromEntries(quests.map(q => [q.id, q])));
    const sorted = [...subs].sort((a, b) => a.at - b.at);
    const done = {}; const hidden = new Set(); const perDay = {};
    let xp = 0; let lastAt = null;
    for (const s of sorted) {
      const q = byId[s.questId];
      if (!q) continue;
      const ok = s.verdict === 'pass' || (s.tier === 'claimed' && s.at < BRONZE_RETIRED);
      if (!ok) continue;
      if (!done[q.id]) {
        done[q.id] = s;
        xp += xpFor(q, s.tier);
        const d = new Date(s.at); const day = d.toDateString();
        perDay[day] = (perDay[day] || 0) + 1;
        if (d.getHours() < 5) hidden.add('owl');
        if (perDay[day] >= 3) hidden.add('hat');
        // Second Wind is for coming back with more work; a second look at the same work doesn't count.
        if (s.tier === 'judged' && !s.appeal && sorted.some(o => o.questId === q.id && o.verdict === 'needs_more' && o.at < s.at)) hidden.add('wind');
        if (lastAt && s.at - lastAt > 7 * DAY) hidden.add('back');
      }
      lastAt = s.at;
    }
    if (extras && extras.suggested > 0) hidden.add('smith');
    xp += hidden.size * SECRET_XP;
    let li = 0;
    LEVELS.forEach((l, i) => { if (xp >= l[0]) li = i; });
    const cur = LEVELS[li][0]; const nxt = LEVELS[li + 1] ? LEVELS[li + 1][0] : cur;
    const pct = nxt === cur ? 100 : Math.round((xp - cur) / (nxt - cur) * 100);
    return { done, xp, hidden, level: li + 1, title: LEVELS[li][1], pct, next: nxt };
  }

  /** Start of the local Monday of the week containing t. Steps through noon, so a clock change (some zones skip
   * midnight, as Chile does) never moves the day, and every time in a week gets the same key. setDate keeps
   * years 0-99 as they are, where the Date(y, m, d) constructor would read them as 1900-1999. At the last
   * moment a Date can hold, noon is out of range, so that day steps from the time itself (read as Date reads it). */
  function weekStart(t) {
    const d = new Date(t); d.setHours(12, 0, 0, 0);
    if (Number.isNaN(d.getTime())) d.setTime(new Date(t).getTime());
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); d.setHours(0, 0, 0, 0);
    return d.getTime();
  }

  /** Weekly streak, Duolingo-style but forgiving: a week counts if you finished any quest in it, or shipped a
   * build the connector's proof check found on GitHub (builds with "at", core/builds.js; Conor, 2026-11-25, so
   * players can play agent-first). Builds never earn badges or XP.
   * One missed week is covered by a freeze (the freeze refills after four straight weeks).
   * The current week doesn't break the streak until it's over. */
  function weekStreak(subs, now, builds) {
    const weeks = new Set();
    for (const s of subs) if (s.verdict === 'pass' || (s.tier === 'claimed' && s.at < BRONZE_RETIRED)) weeks.add(weekStart(s.at));
    for (const b of builds || []) if (b && Number.isFinite(b.at) && b.at > 0 && b.at <= now) weeks.add(weekStart(b.at));
    // Step back by calendar week, not by 168 hours: across a daylight-saving change, local Monday midnight moves an hour.
    // Three days back lands mid-week, clear of any clock change at the week's edge.
    const prev = w => weekStart(w - 3 * 864e5);
    let w = weekStart(now);
    const thisWeek = Number.isFinite(w) && weeks.has(w);
    if (!thisWeek) w = prev(w);
    let count = 0; let freezes = 1; let run = 0; let froze = false;
    for (let guard = 0; guard < 520 && Number.isFinite(w); guard++, w = prev(w)) {
      if (weeks.has(w)) { count++; run++; if (run >= 4) { freezes = 1; run = 0; } continue; }
      if (freezes > 0 && count > 0 && [...weeks].some(x => x < w)) { freezes--; froze = true; run = 0; continue; }
      break;
    }
    return { weeks: count, thisWeek, frozeAWeek: froze };
  }

  /** The Square: builds players chose to share, newest first. Every doc is written by its own player, so
   * nothing in them is trusted. These checks keep the feed consistent; they are not proof. A share counts only
   * for a real quest that its author's own player card lists (a card its author can edit, so the Square draws a
   * neutral badge, never a judge's ring), cheers count once per player and never for your own build, a remix
   * credit must point at a share of the same quest by someone else, a timestamp can't be in the future, and
   * anything the page owner hid stays hidden. Cheers are status only; they never change XP.
   * shareDocs: [{id: authorId, items:[{id, questId, caption, link, at, remixOf?:{by, id}}]}]
   * cheerDocs: [{id: cheererId, items:["<authorId>:<shareId>"]}]
   * players:   [{id, badges:[questId]}]
   * opts:      {now: ms (default Date.now()), hidden: iterable of "<authorId>:<shareId>" the owner hid} */
  const ID = /^[A-Za-z0-9_-]{1,64}$/; // post ids: no separators, so a key "<author>:<id>" can't be forged
  const FUTURE_SLACK = 5 * 60e3; // clocks drift; a post from further ahead than this is forged
  const CHEERS_READ = 500; // the page keeps each player's last 500 cheers; a hand-made doc can't make every reader loop over more
  // Invisible characters a caption has no use for: control codes (newlines and tabs stay), the zero-width space and
  // word joiners, and the direction marks, overrides and isolates that can make a caption display as something other
  // than what it says. The zero-width joiner and non-joiner stay: emoji sequences and several scripts need them.
  const HIDDEN_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u061C\u200B\u200E\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g;
  function squareFeed(shareDocs, cheerDocs, players, quests, opts) {
    const now = opts && Number.isFinite(opts.now) ? opts.now : Date.now();
    const hidden = new Set(opts && opts.hidden ? opts.hidden : []);
    const qIds = new Set(quests.filter(q => !q.future).map(q => q.id));
    // Maps, not objects: ids come from players, and an id like "__proto__" must not reach Object.prototype.
    const earned = new Map();
    for (const p of players || []) earned.set(p.id, new Set(Array.isArray(p.badges) ? p.badges : []));
    const items = []; const byKey = new Map();
    for (const doc of shareDocs || []) {
      const seen = new Set();
      for (const s of (Array.isArray(doc.items) ? doc.items : []).slice(-50)) {
        if (!s || typeof s.id !== 'string' || !ID.test(s.id) || seen.has(s.id) || !qIds.has(s.questId)) continue;
        if (!earned.has(doc.id) || !earned.get(doc.id).has(s.questId)) continue;
        const caption = typeof s.caption === 'string' ? s.caption.replace(HIDDEN_CHARS, '').trim() : '';
        if (!caption || !Number.isFinite(s.at) || s.at > now + FUTURE_SLACK) continue;
        if (hidden.has(doc.id + ':' + s.id)) continue;
        seen.add(s.id);
        const link = typeof s.link === 'string' && /^https:\/\/[^\s<>"']+$/.test(s.link) ? s.link.slice(0, 300) : '';
        const it = { key: doc.id + ':' + s.id, by: doc.id, id: s.id, questId: s.questId, caption: caption.slice(0, 280), link, at: s.at, cheers: 0, cheeredBy: [], remixOf: null, remixes: 0 };
        if (s.remixOf && typeof s.remixOf.by === 'string' && typeof s.remixOf.id === 'string' && ID.test(s.remixOf.id)) it.remixOf = { by: s.remixOf.by, id: s.remixOf.id, key: s.remixOf.by + ':' + s.remixOf.id };
        items.push(it); byKey.set(it.key, it);
      }
    }
    // Remixes count people, not posts: fifty remixes from one player count once.
    const remixers = new Map();
    for (const it of items) {
      if (!it.remixOf) continue;
      const src = byKey.get(it.remixOf.key);
      if (!src || src.by === it.by || src.questId !== it.questId) { it.remixOf = null; continue; }
      if (!remixers.has(src.key)) remixers.set(src.key, new Set());
      remixers.get(src.key).add(it.by);
    }
    for (const [k, who] of remixers) byKey.get(k).remixes = who.size;
    for (const doc of cheerDocs || []) {
      for (const k of new Set(Array.isArray(doc.items) ? doc.items.slice(-CHEERS_READ) : [])) {
        const it = byKey.get(k);
        if (it && it.by !== doc.id) { it.cheers++; it.cheeredBy.push(doc.id); }
      }
    }
    return items.sort((a, b) => b.at - a.at);
  }

  /** How far each district of the player's town has grown, from finished quests: 0 is a building site, 4 a festival.
   * Every finished quest in a district counts (ladder, side or partner). Derived from `done`, never stored, so it
   * can't be edited on its own. TOWN_STEPS[i] is how many finished quests stage i+1 needs. */
  const TOWN_STEPS = [1, 2, 3, 5];
  const TOWN_STAGES = ['Building site', 'Open', 'Growing', 'Bustling', 'Festival'];
  function town(done, quests, trackIds) {
    const byId = Object.assign(Object.create(null), Object.fromEntries(quests.map(q => [q.id, q])));
    const out = Object.create(null);
    for (const t of trackIds) out[t] = { count: 0, stage: 0 };
    for (const id of Object.keys(done || {})) {
      const q = byId[id];
      if (q && out[q.track]) out[q.track].count++;
    }
    for (const t of trackIds) out[t].stage = TOWN_STEPS.filter(n => out[t].count >= n).length;
    return out;
  }

  const api = { LEVELS, TIER_MULT, SECRET_XP, BRONZE_RETIRED, TOWN_STEPS, TOWN_STAGES, xpFor, isOpen, derive, weekStart, weekStreak, squareFeed, town };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Rules = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
