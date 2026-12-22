/* Builder Quest game rules: XP, levels, unlocks and secret badges.
 * One source of truth, shared by the web game (inlined at build time)
 * and the MCP connector (loaded with require). No DOM, no I/O. */
(function (root) {
  const LEVELS = [[0, 'Dreamer'], [100, 'Tinkerer'], [300, 'Maker'], [600, 'Builder'], [1000, 'Shipper'], [1500, 'Founder'], [2200, 'Guildmaster'], [3000, 'Legend']];
  const TIER_MULT = { 1: 1, 2: 1.5, 3: 2, 4: 3 };
  const SECRET_XP = 50;
  const SECRET_IDS = ['owl', 'hat', 'wind', 'back', 'smith']; // the secret badges derive() can award
  const DAY = 864e5;
  // Self-reporting retired on 2026-11-24 (docs/vision.md). Older bronze badges stay; a claim dated after the cutoff
  // counts for nothing (say, from a tab opened before the change). Client-side data was never proof: a hand-edited
  // store can still backdate a claim or forge a pass.
  const BRONZE_RETIRED = Date.UTC(2026, 10, 24, 8); // midnight Pacific

  /** XP for finishing a quest: judge-checked 100, self-reported 25, scaled by tier. */
  function xpFor(q, tier) {
    return Math.round((tier === 'claimed' ? 25 : 100) * TIER_MULT[q.tier]);
  }

  function previousQuest(q, quests) {
    return quests.find(o => o.track === q.track && !o.partner && !o.side && o.tier === q.tier - 1);
  }

  /** A quest is playable if it's a partner, side or tier-1 quest, or the tier below it in its track is done. */
  function isOpen(q, done, quests) {
    if (q.future) return false;
    if (q.partner || q.side || q.tier === 1) return true;
    const prev = previousQuest(q, quests);
    return !!(prev && done[prev.id]);
  }

  /** Track order, taken from the order the quests come in (first appearance), so callers needn't pass a list. */
  function trackOrder(quests) { return [...new Set(quests.map(q => q.track))]; }
  const ladder = q => !q.partner && !q.side;

  /** The quest to recommend next: every district's tier-1 quest first, in track order, then every tier 2, then tier 3
   * (and so on), then side quests, then featured ones. Only open, unfinished, non-future quests. Order and presentation
   * only: it unlocks nothing. Returns the quest, or null when there's nothing left to play. */
  function nextQuest(done, quests, trackIds) {
    const tracks = trackIds || trackOrder(quests);
    const rank = q => (ladder(q) ? 0 : q.side ? 1 : 2);
    const tIdx = q => { const i = tracks.indexOf(q.track); return i < 0 ? tracks.length : i; };
    const order = new Map(quests.map((q, i) => [q.id, i]));
    const open = quests.filter(q => !q.future && !(done && done[q.id]) && isOpen(q, done || {}, quests));
    open.sort((a, b) => rank(a) - rank(b) || (rank(a) === 0 ? a.tier - b.tier || tIdx(a) - tIdx(b) : 0) || order.get(a.id) - order.get(b.id));
    return open[0] || null;
  }

  /** The campaign in acts, derived from finished quests: act N is "clear every district's tier-N quest". Only ladder
   * quests that exist and aren't future count, so a sealed tier never blocks an act. Returns {act, done, total} for
   * the first act not yet cleared, or null once every act is. Stores nothing and grants nothing. */
  function act(done, quests) {
    const tiers = [...new Set(quests.filter(q => ladder(q) && !q.future).map(q => q.tier))].sort((a, b) => a - b);
    for (const tier of tiers) {
      const qs = quests.filter(q => ladder(q) && !q.future && q.tier === tier);
      const n = qs.filter(q => done && done[q.id]).length;
      if (n < qs.length) return { act: tier, done: n, total: qs.length };
    }
    return null;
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

  /** The battle map: the same finished quests as town(), read as a campaign. Each district is a front, and each of its
   * ladder quests is guarded by a foe (an obstacle to making things, never a player or a featured partner; the foes
   * themselves are named in core/foes.js and drawn in web/src/foes.js). A foe's shields are its quest's checklist. Derived from submissions and
   * never stored, so it grants nothing: no XP, no badge, no unlock comes from here.
   * Foe states: 'fallen' (the quest is done), 'facing' (playable now), 'waiting' (the one before it still stands) and
   * 'sealed' (a future quest, proven by a connected account in a later season, so it never blocks a victory).
   * checks: the latest not-yet reading of a standing foe, one true/false/null per shield, or null when there isn't one
   * (older and connector submissions saved a verdict without its checks). Each attempt is judged afresh, so these are
   * Ada's last reading, not damage that carries over. */
  function campaign(subs, quests, trackIds) {
    const { done } = derive(subs, quests);
    const tries = Object.create(null), last = Object.create(null);
    for (const s of [...subs].sort((a, b) => a.at - b.at)) {
      if (s.verdict !== 'needs_more') continue;
      tries[s.questId] = (tries[s.questId] || 0) + 1; last[s.questId] = s;
    }
    const foe = q => {
      const state = done[q.id] ? 'fallen' : q.future ? 'sealed' : isOpen(q, done, quests) ? 'facing' : 'waiting';
      const read = state === 'facing' && last[q.id] && last[q.id].checks;
      const checks = Array.isArray(read) && read.length === q.rubric.length ? read.map(c => c === true ? true : c === false ? false : null) : null;
      return { id: q.id, state, shields: (q.rubric || []).length, tries: tries[q.id] || 0, checks };
    };
    const fronts = Object.create(null);
    let fallen = 0, total = 0;
    for (const t of trackIds) {
      const foes = quests.filter(q => q.track === t && !q.partner && !q.side).sort((a, b) => a.tier - b.tier).map(foe);
      const playable = foes.filter(f => f.state !== 'sealed');
      const down = playable.filter(f => f.state === 'fallen').length;
      fronts[t] = { foes, fallen: down, total: playable.length, facing: (foes.find(f => f.state === 'facing') || {}).id || null, won: playable.length > 0 && down === playable.length };
      fallen += down; total += playable.length;
    }
    // Side and featured quests are camps: supplies along the way, never foes.
    const camps = quests.filter(q => (q.side || q.partner) && !q.future && trackIds.includes(q.track)).map(q => ({ id: q.id, track: q.track, done: !!done[q.id] }));
    return { fronts, camps, fallen, total, won: total > 0 && fallen === total };
  }

  /** Guilds: groups of players who play together (docs/vision.md, "Guilds"). Hosted guilds are defined here; any
   * signed-in player can found one guild of their own (stored at guilds/<founderId>) and join up to GUILD_MAX.
   * Every field here is written by a player, and the host only checks who writes, not what (README, "What the game can
   * and can't vouch for"). So nothing a player writes about themselves sets a guild's place: the board ranks by how many
   * players are in a guild (each membership is that player's own doc), then by founder id, which the host assigns.
   * XP, badges and levels are shown from members' own records, never used to rank: each member's recorded XP, capped at
   * what their recorded badges (at the judged rate) and secret badges could be worth, so an honest player shows the
   * same XP and level as on their profile and a written number can't exceed its own badge list. Founding
   * time (`at`) only keys the guild's id: an earlier `at` claims nothing. Hosted names are reserved; player guilds can
   * share a name and each shows its founder.
   * guildDocs:  [{id: founderId, name, line, at}]
   * memberDocs: [{id: playerId, items:[guildId]}]
   * players:    [{id, xp, badges:[questId], secret:[secretId]}]
   * opts:       {now, hidden: iterable of founder ids whose guilds the owner hid, hosted: override HOSTED_GUILDS (tests)}
   * A player guild's id is "<founderId>.<founded at, base 36>-<encoded name>" (guildId); hosted ids start with "@".
   * The name is part of the id because the founder writes `at`: after disbanding they could write an old `at` back,
   * and without the name the old guild's members would count toward whatever they founded with it. */
  const HOSTED_GUILDS = [
    { id: '@chain-of-thought', name: 'Chain of Thought', initials: 'CT', line: 'Listeners of the Chain of Thought podcast, building what the show talks about.', link: 'https://chainofthought.show/' },
  ];
  const GUILD_MAX = 5; // guilds one player can be in at once
  const GUILD_NAME = [2, 40], GUILD_LINE = 140;
  const fold = t => t.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
  // A guild name is written in one alphabet. Mixing two (Latin with Cyrillic, Greek with Cyrillic, Latin with
  // Cherokee...) is refused, because lookalike letters ("Сhain of Thоught", "ᏟHAIN OF THOUGHT") would otherwise pass for
  // a reserved or taken name. Chinese, Japanese and Korean characters count as one alphabet, so "東京ビルダーズ" is fine.
  // A name written wholly in another alphabet is allowed (see issue #15 for that gap).
  // Checked after NFKC, because compatibility letters such as ℂ count as Common until normalized to Latin.
  // Each letter belongs to every alphabet its Unicode script extensions list (the Ukrainian apostrophe ʼ to Latin and
  // Cyrillic, Japanese ー to Hiragana and Katakana), and a name is in one alphabet when a single alphabet holds all its
  // letters. Letters of no particular script (Common or Inherited, with no extensions) don't count.
  const SCRIPTS = ('Adlam Ahom Anatolian_Hieroglyphs Arabic Armenian Avestan Balinese Bamum Bassa_Vah Batak Bengali Bhaiksuki ' +
    'Bopomofo Brahmi Buginese Buhid Canadian_Aboriginal Carian Caucasian_Albanian Chakma Cham Cherokee Chorasmian Coptic ' +
    'Cuneiform Cypriot Cypro_Minoan Cyrillic Deseret Devanagari Dives_Akuru Dogra Duployan Egyptian_Hieroglyphs Elbasan ' +
    'Elymaic Ethiopic Garay Georgian Glagolitic Gothic Grantha Greek Gujarati Gunjala_Gondi Gurmukhi Gurung_Khema Han ' +
    'Hangul Hanifi_Rohingya Hanunoo Hatran Hebrew Hiragana Imperial_Aramaic Inscriptional_Pahlavi Inscriptional_Parthian ' +
    'Javanese Kaithi Kannada Katakana Kawi Kayah_Li Kharoshthi Khitan_Small_Script Khmer Khojki Khudawadi Kirat_Rai Lao ' +
    'Latin Lepcha Limbu Linear_A Linear_B Lisu Lycian Lydian Mahajani Makasar Malayalam Mandaic Manichaean Marchen ' +
    'Masaram_Gondi Medefaidrin Meetei_Mayek Mende_Kikakui Meroitic_Cursive Meroitic_Hieroglyphs Miao Modi Mongolian Mro ' +
    'Multani Myanmar Nabataean Nag_Mundari Nandinagari New_Tai_Lue Newa Nko Nushu Nyiakeng_Puachue_Hmong Ogham Ol_Chiki ' +
    'Ol_Onal Old_Hungarian Old_Italic Old_North_Arabian Old_Permic Old_Persian Old_Sogdian Old_South_Arabian Old_Turkic ' +
    'Old_Uyghur Oriya Osage Osmanya Pahawh_Hmong Palmyrene Pau_Cin_Hau Phags_Pa Phoenician Psalter_Pahlavi Rejang Runic ' +
    'Samaritan Saurashtra Sharada Shavian Siddham SignWriting Sinhala Sogdian Sora_Sompeng Soyombo Sundanese Sunuwar ' +
    'Syloti_Nagri Syriac Tagalog Tagbanwa Tai_Le Tai_Tham Tai_Viet Takri Tamil Tangsa Tangut Telugu Thaana Thai Tibetan ' +
    'Tifinagh Tirhuta Todhri Toto Tulu_Tigalari Ugaritic Vai Vithkuqi Wancho Warang_Citi Yezidi Yi Zanabazar_Square').split(' ')
    .map(n => { try { return [n, new RegExp(`\\p{scx=${n}}`, 'u')]; } catch { return null; } }).filter(Boolean); // names this engine doesn't know are skipped
  // Chinese, Japanese and Korean are written together, so their scripts count as one alphabet.
  const CJK = new Set(['Han', 'Hiragana', 'Katakana', 'Hangul', 'Bopomofo']);
  const alphabetsOf = c => new Set(SCRIPTS.filter(([, re]) => re.test(c)).map(([n]) => (CJK.has(n) ? 'CJK' : n)));
  const mixedCache = new Map();
  const mixedScript = raw => {
    const key = String(raw);
    if (mixedCache.has(key)) return mixedCache.get(key);
    let common = null;
    for (const c of new Set(key.normalize('NFKC').match(/\p{L}/gu) || [])) {
      const own = alphabetsOf(c);
      if (!own.size) {
        if (/[\p{sc=Common}\p{sc=Inherited}]/u.test(c)) continue; // no particular alphabet
        own.add('unlisted'); // a script newer than the list above: its own alphabet, so mixing it with Latin is refused
      }
      common = common ? new Set([...common].filter(a => own.has(a))) : own;
      if (!common.size) break;
    }
    const mixed = !!common && common.size === 0;
    if (mixedCache.size > 5000) mixedCache.clear();
    mixedCache.set(key, mixed);
    return mixed;
  };
  // Cut by code points, never inside a surrogate pair, and drop lone surrogates a hand-written doc may hold: a broken
  // string would make encodeURIComponent (guildId) throw and take the whole board down for everyone.
  function cleanText(v, max) { return typeof v === 'string' ? Array.from(v.replace(HIDDEN_CHARS, '').replace(/\p{Cs}/gu, '').replace(/\s+/g, ' ').trim()).slice(0, max).join('').trim() : ''; }
  function guildBoard(guildDocs, memberDocs, players, quests, opts) {
    const now = opts && Number.isFinite(opts.now) ? opts.now : Date.now();
    const hidden = new Set(opts && opts.hidden ? opts.hidden : []);
    const hosted = opts && opts.hosted ? opts.hosted : HOSTED_GUILDS;
    const qById = new Map(quests.filter(q => !q.future).map(q => [q.id, q]));
    const guilds = new Map(); const reserved = new Set();
    for (const h of hosted) { guilds.set(h.id, { id: h.id, name: h.name, initials: h.initials || '', line: h.line, link: h.link || '', hosted: true, founder: null, at: 0, members: [] }); reserved.add(fold(h.name)); }
    const owned = new Map(); // founderId -> their listed guild's id
    for (const d of guildDocs || []) {
      if (!d || typeof d.id !== 'string' || d.id.startsWith('@') || !Number.isFinite(d.at) || d.at > now + FUTURE_SLACK) continue;
      const name = cleanText(d.name, GUILD_NAME[1]);
      if (name.length < GUILD_NAME[0] || !fold(name) || mixedScript(name) || reserved.has(fold(name))) continue;
      // The key carries the founding time and name, so a guild disbanded and founded again starts with no members.
      const id = guildId(d.id, d.at, name, d.line);
      guilds.set(id, { id, name, initials: '', line: cleanText(d.line, GUILD_LINE), link: '', hosted: false, founder: d.id, at: d.at, members: [] });
      owned.set(d.id, id);
    }
    // A founder is always a member of their own guild, and it takes one of their GUILD_MAX places first.
    const joined = new Map(); // playerId -> Set(guildId)
    for (const [pid, g] of owned) joined.set(pid, new Set([g]));
    for (const m of memberDocs || []) {
      if (!m || typeof m.id !== 'string') continue;
      const mine = joined.get(m.id) || new Set();
      for (const g of (Array.isArray(m.items) ? m.items : [])) { if (mine.size >= GUILD_MAX) break; if (typeof g === 'string' && guilds.has(g)) mine.add(g); }
      joined.set(m.id, mine);
    }
    const xpOf = new Map(), badgesOf = new Map();
    for (const p of players || []) {
      const ids = new Set(Array.isArray(p.badges) ? p.badges.filter(id => qById.has(id)) : []);
      const secrets = new Set(Array.isArray(p.secret) ? p.secret.filter(id => SECRET_IDS.includes(id)) : []);
      badgesOf.set(p.id, ids.size + secrets.size);
      const most = [...ids].reduce((n, id) => n + xpFor(qById.get(id), 'judged'), 0) + secrets.size * SECRET_XP;
      xpOf.set(p.id, Math.min(Number.isFinite(p.xp) ? Math.max(0, Math.floor(p.xp)) : 0, most));
    }
    for (const [pid, set] of joined) for (const g of set) guilds.get(g).members.push(pid);
    // Hidden guilds leave the board only now, after the cap, so hiding one never lets another membership through.
    // Hidden by founder, not by id: the id carries `at`, which the founder could change to slip out of a hide.
    const out = [...guilds.values()].filter(g => !(g.founder && hidden.has(g.founder))).map(g => ({ ...g,
      xp: g.members.reduce((n, id) => n + (xpOf.get(id) || 0), 0),
      badges: g.members.reduce((n, id) => n + (badgesOf.get(id) || 0), 0),
      members: g.members.sort((a, b) => (xpOf.get(b) || 0) - (xpOf.get(a) || 0)),
      // Each member's level from the same recomputed XP, so a card never shows a self-written level.
      levels: g.members.map(id => LEVELS.filter(l => (xpOf.get(id) || 0) >= l[0]).length) }));
    // Rank by membership, then founder id: never by XP, badges or `at`, which players write about themselves.
    return out.sort((a, b) => (b.hosted - a.hosted) || (b.members.length - a.members.length) || ((a.founder || a.id) < (b.founder || b.id) ? -1 : (a.founder || a.id) > (b.founder || b.id) ? 1 : 0));
  }
  /** A player guild's id: founder, founding time, and the exact cleaned name and line (see guildBoard). Nothing is folded,
   * normalised or lowercased, so any rename ("Therapist" to "The rapist", "x2" to "x²") is a different guild; only
   * spacing is tidied. It is URI-encoded with dots and hyphens escaped, so the last dot always ends the founder id
   * and the hyphens between the parts can't be moved ("AB-CD" + "EF" is never "AB" + "CD-EF"). */
  function guildId(founder, at, name, line) {
    const enc = t => encodeURIComponent(t).replace(/\./g, '%2E').replace(/-/g, '%2D');
    // The line is part of it too: a founder who rewrites what the guild is for doesn't keep members who joined the old one.
    return founder + '.' + Math.floor(at).toString(36) + '-' + enc(cleanText(name, GUILD_NAME[1])) + '-' + enc(cleanText(line, GUILD_LINE));
  }
  /** A short stable tag for a player id (FNV-1a, six base-36 characters), shown beside display names so two
   * players who share a name, or their same-named guilds, can be told apart. */
  function founderTag(id) {
    let h = 0x811c9dc5;
    for (const ch of String(id)) { h ^= ch.codePointAt(0); h = Math.imul(h, 0x01000193) >>> 0; }
    return h.toString(36).padStart(7, '0').slice(-6);
  }
  /** Tags for a set of player ids that are unique within that set: the short tag, or the whole id for any player
   * whose short tag clashes with another's (ids are unique, so the result always is). */
  function founderTags(ids) {
    const uniq = [...new Set(ids.map(String))], count = {};
    for (const id of uniq) { const t = founderTag(id); count[t] = (count[t] || 0) + 1; }
    return Object.fromEntries(uniq.map(id => { const t = founderTag(id); return [id, count[t] > 1 ? id : t]; }));
  }
  /** What a player guild id was made from ({founder, at, name, line}), or null for a hosted or malformed id. Used
   * to show a stored membership whose guild has since changed, as it was when the player joined. */
  function guildIdParts(id) {
    const founder = guildFounder(id); if (!founder) return null;
    const parts = id.slice(founder.length + 1).split('-');
    if (parts.length !== 3 || !/^[0-9a-z]+$/.test(parts[0])) return null;
    try { return { founder, at: parseInt(parts[0], 36), name: decodeURIComponent(parts[1]), line: decodeURIComponent(parts[2]) }; }
    catch { return null; }
  }
  /** The founder of a player guild id ("<founderId>.<at base 36>"), or null for a hosted or malformed id. */
  function guildFounder(id) {
    if (typeof id !== 'string' || id.startsWith('@')) return null;
    const dot = id.lastIndexOf('.');
    return dot > 0 && dot < id.length - 1 ? id.slice(0, dot) : null;
  }
  /** How many guilds a player can join, given whether they have a listed guild of their own (it takes a place). */
  function guildJoinRoom(ownsListedGuild) { return GUILD_MAX - (ownsListedGuild ? 1 : 0); }
  /** Whether a name can found a new guild: long enough, and not taken (hosted names included). */
  function guildNameFree(name, board) {
    const n = cleanText(name, GUILD_NAME[1]);
    return n.length >= GUILD_NAME[0] && !!fold(n) && !mixedScript(n) && !board.some(g => fold(g.name) === fold(n));
  }

  /** "Looking for": what help a player wants with what they're building, written by them for everyone on the page.
   * One doc per player at asks/<id>: {kinds:[key], note, link, at}. Up to ASK_MAX kinds from ASK_KINDS, a note of up to
   * ASK_NOTE characters and an optional https link. An ask fades after ASK_DAYS unless the player saves it again, so the
   * board shows who is asking now. Returns null for anything empty, stale, future-dated or malformed. */
  const ASK_KINDS = { testers: 'Beta testers', feedback: 'Feedback', collaborators: 'Collaborators', cofounder: 'A co-founder', design: 'Design help', customers: 'First customers', mentor: 'A mentor' };
  const ASK_MAX = 3, ASK_NOTE = 140, ASK_DAYS = 60;
  /** The cleaned fields of an ask doc, whether or not it has faded: what the player's own form starts from, so a
   * faded ask can be saved again as it was. Always returns an object; kinds may be empty. */
  function askDraft(doc) {
    const kinds = [];
    for (const k of doc && Array.isArray(doc.kinds) ? doc.kinds : []) {
      if (typeof k === 'string' && Object.prototype.hasOwnProperty.call(ASK_KINDS, k) && !kinds.includes(k)) kinds.push(k);
      if (kinds.length >= ASK_MAX) break;
    }
    const link = doc && typeof doc.link === 'string' && /^https:\/\/[^\s<>"']+$/.test(doc.link) ? doc.link.slice(0, 300) : '';
    return { kinds, note: cleanText(doc && doc.note, ASK_NOTE), link };
  }
  function askOf(doc, opts) {
    const now = opts && Number.isFinite(opts.now) ? opts.now : Date.now();
    if (!doc || !Number.isFinite(doc.at) || doc.at > now + FUTURE_SLACK || now - doc.at > ASK_DAYS * DAY) return null;
    const { kinds, note, link } = askDraft(doc);
    if (!kinds.length) return null;
    return { kinds, labels: kinds.map(k => ASK_KINDS[k]), note, link, at: doc.at };
  }

  /** "Helped by": after Ada passes a quest, the player can credit up to HELP_MAX players who helped. The credit lives
   * in the thanker's own doc (thanks/<thankerId>: {items:[{questId, to:[helperId], at}]}), and counts only if the
   * thanker has that quest's badge, never on the helper's word. Both the credit and that badge are the thanker's own
   * records, which they can edit by hand (README, "What the game can and can't vouch for"), so this is pacing for
   * honest clients, not proof.
   * Helping is measured in people: a helper's count is how many different players credited them, and at most
   * HELP_WEEK_CAP new ones count in any week, so two players can't farm each other. "at" is the thanker's own
   * claim too: a credit dated before HELP_SINCE (the feature's launch) counts for nothing, so backdating can spread
   * credits only over the weeks since launch. Credits earn helper badges (HELPER_BADGES), never XP.
   * Each helper's credit dates from when that helper was first credited: since[helperId], never later than "at"
   * (docs from before "since" existed use "at"). A since that fails the checks on "at" drops that helper's credit.
   * helpItem builds an item that way.
   * opts: {now, known: iterable of player ids a helper must be one of (when given),
   *        hidden: iterable of thanker ids the page owner hid; their credits count for nothing}
   * Returns {credits: Map "<thankerId>:<questId>" -> [helperId], helpers: Map helperId -> {count, badges:[name]}} */
  const HELP_MAX = 2, HELP_WEEK_CAP = 3, HELP_READ = 200;
  const HELP_SINCE = Date.UTC(2026, 11, 3, 8); // midnight Pacific, 2026-12-03: no credit is older than the feature
  const HELPER_BADGES = [[1, 'Helping Hand'], [3, 'Good Neighbor'], [10, 'Pillar']];
  const HELPER_ID = /^[^\s:]{1,128}$/;
  /** The UTC Monday that starts t's week: public totals must come out the same in every viewer's time zone. */
  function utcWeek(t) { const d = new Date(t); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); }
  function helpCredits(thankDocs, players, quests, opts) {
    const now = opts && Number.isFinite(opts.now) ? opts.now : Date.now();
    const known = opts && opts.known ? new Set(opts.known) : null;
    const hidden = new Set(opts && opts.hidden ? opts.hidden : []);
    const okAt = t => Number.isFinite(t) && t >= HELP_SINCE && t <= now + FUTURE_SLACK;
    const qIds = new Set(quests.filter(q => !q.future).map(q => q.id));
    const earned = new Map();
    // Only passes Ada checked back a credit: `judged` lists them. `badges` also holds legacy self-reported (bronze) ones.
    for (const p of players || []) earned.set(p.id, new Set(Array.isArray(p.judged) ? p.judged : []));
    const credits = new Map(); const events = [];
    for (const doc of thankDocs || []) {
      if (!doc || typeof doc.id !== 'string' || hidden.has(doc.id)) continue;
      const seenQ = new Set();
      for (const it of (Array.isArray(doc.items) ? doc.items : []).slice(-HELP_READ)) {
        if (!it || !qIds.has(it.questId) || seenQ.has(it.questId)) continue;
        if (!earned.has(doc.id) || !earned.get(doc.id).has(it.questId)) continue;
        if (!okAt(it.at)) continue;
        const to = [], when = [];
        const since = it.since && typeof it.since === 'object' ? it.since : {};
        for (const h of (Array.isArray(it.to) ? it.to : []).slice(0, HELP_MAX * 4)) { // bounded even when every entry is junk
          if (typeof h !== 'string' || !HELPER_ID.test(h) || h === doc.id || to.includes(h) || (known && !known.has(h))) continue;
          // A helper's own time must pass the same checks as "at", or that helper's credit is dropped; one later than
          // "at" counts as "at", so a helper can't be moved into a later, emptier week.
          let t = it.at;
          if (Object.prototype.hasOwnProperty.call(since, h)) { if (!okAt(since[h])) continue; t = Math.min(since[h], it.at); }
          to.push(h); when.push(t); if (to.length >= HELP_MAX) break;
        }
        if (!to.length) continue;
        seenQ.add(it.questId);
        credits.set(doc.id + ':' + it.questId, to);
        to.forEach((h, i) => events.push({ helper: h, by: doc.id, at: when[i] }));
      }
    }
    events.sort((a, b) => a.at - b.at);
    const helpers = new Map(); const perWeek = new Map();
    for (const e of events) {
      if (!helpers.has(e.helper)) helpers.set(e.helper, { by: new Set(), count: 0, badges: [] });
      const h = helpers.get(e.helper);
      if (h.by.has(e.by)) continue; // the same person crediting you twice counts once
      const wk = e.helper + '|' + utcWeek(e.at); // one week for every viewer, whatever their time zone
      if ((perWeek.get(wk) || 0) >= HELP_WEEK_CAP) continue;
      perWeek.set(wk, (perWeek.get(wk) || 0) + 1);
      h.by.add(e.by);
    }
    for (const h of helpers.values()) { h.count = h.by.size; h.badges = HELPER_BADGES.filter(b => h.count >= b[0]).map(b => b[1]); delete h.by; }
    return { credits, helpers };
  }

  /** The credit item a thanker stores for questId naming `to`, now. A helper already named in that quest's stored credit
   * (prev: its item, or null) keeps the time they were first credited, so adding a second helper never moves the
   * first one's credit into another week; a newly named helper is credited from now. */
  function helpItem(prev, questId, to, now) {
    const old = prev && typeof prev === 'object' && Array.isArray(prev.to) ? prev : null;
    const was = old && old.since && typeof old.since === 'object' ? old.since : {};
    const since = Object.fromEntries(to.map(h => {
      if (!old || !old.to.includes(h)) return [h, now];
      const t = Object.prototype.hasOwnProperty.call(was, h) ? was[h] : old.at;
      return [h, Number.isFinite(t) && t >= HELP_SINCE && t <= now ? t : now];
    }));
    return { questId, to: [...to], at: now, since };
  }

  /** Quest ids the player passed with Ada's check, for the public `judged` list that backs helped-by credits. */
  function judgedPasses(subs, quests) {
    const ids = new Set(quests.map(q => q.id));
    return [...new Set((subs || []).filter(s => s && s.verdict === 'pass' && s.tier !== 'claimed' && ids.has(s.questId)).map(s => s.questId))];
  }

  // Wardrobe rewards are derived from checked passes, never from saved cosmetics.
  // Each slot lists the quest IDs required for that selection. Empty means starter.
  const starters = [[], []];
  const wardrobeNeeds = {
    member: [[], ['m1'], ['w1'], ['f1'], ['s1'], ['x1']],
    outfit: [...starters, ['m2'], ['w2'], ['f2'], ['s2'], ['x2'], ['m1','w1','f1','s1','x1'], ['sq-map'], ['sq-almanac'],
      ['sq-name'], ['sq-postcard'], ['sq-taste'], ['sq-auction'], ['sq-capsule'], ['sq-whittle']],
    hat: [[], ['s1'], ['m3'], ['w3'], ['f3'], ['x3'], ['sq-garden'], ['sq-recipe'], ['sq-thanks'], ['sq-gift'],
      ['p-suno'], ['p-substack'], ['p-elevenlabs'], ['sq-premortem'], ['sq-welcome'], ['sq-faq'], ['sq-demo']],
  };
  function wardrobe(subs, quests) {
    const passed = new Set(judgedPasses(subs, quests.filter(q=>!q.future)));
    return Object.fromEntries(Object.entries(wardrobeNeeds).map(([slot, options]) =>
      [slot, options.map(ids => ids.filter(id => !passed.has(id))) ]));
  }

  // Décor is a view of checked quests. A room save can hide an item, never grant it.
  function roomDecor(subs, quests) {
    const passed = new Set(judgedPasses(subs, quests.filter(q=>!q.future)));
    const needs = {jar:['m2'], plant:['sq-garden'], theatre:['x1'], book:['w1'],
      sailboat:['f1'], map:['sq-map'], almanac:['sq-almanac'], cloak:wardrobeNeeds.outfit[7]};
    return Object.fromEntries(Object.entries(needs).map(([item, ids]) =>
      [item, ids.filter(id=>!passed.has(id))]));
  }

  // An itinerary is a projection of existing gates. Only the requirements
  // themselves need checked passes. Older badges still open the next tier.
  function wardrobePath(subs, quests, field, index) {
    if (!Object.hasOwn(wardrobeNeeds, field) || !Number.isInteger(index)) return null;
    const required = wardrobeNeeds[field][index];
    if (!required?.length) return null;
    const {done} = derive(subs, quests);
    const pending = wardrobe(subs, quests)[field][index];
    const steps = new Map();
    function visit(q) {
      if (!q || q.future || steps.has(q.id)) return;
      if (!q.partner && !q.side && q.tier > 1) visit(previousQuest(q, quests));
      const complete = required.includes(q.id) ? !pending.includes(q.id) : !!done[q.id];
      steps.set(q.id, {id:q.id, complete, available:!complete && isOpen(q, done, quests)});
    }
    for (const id of required) visit(quests.find(q=>q.id===id));
    return {steps:[...steps.values()], earned:pending.length===0};
  }

  const api = { wardrobePath, roomDecor, wardrobe, LEVELS, TIER_MULT, SECRET_XP, BRONZE_RETIRED, TOWN_STEPS, TOWN_STAGES, xpFor, isOpen, nextQuest, act, derive, weekStart, weekStreak, squareFeed, town, campaign, HOSTED_GUILDS, GUILD_MAX, GUILD_NAME, GUILD_LINE, guildBoard, guildNameFree, guildNameMixes: mixedScript, guildJoinRoom, guildFounder, guildId, guildIdParts, founderTag, founderTags, ASK_KINDS, ASK_MAX, ASK_NOTE, ASK_DAYS, askOf, askDraft, HELP_MAX, HELP_WEEK_CAP, HELP_SINCE, HELPER_BADGES, helpCredits, helpItem, utcWeek, judgedPasses };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Rules = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
