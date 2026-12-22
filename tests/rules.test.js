// Game rules shared by the web game and the connector.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const Rules = require('../core/rules.js');

const Q = [
  { id: 'm1', track: 'maker', tier: 1 }, { id: 'm2', track: 'maker', tier: 2 }, { id: 'm3', track: 'maker', tier: 3 },
  { id: 'm4', track: 'maker', tier: 4, future: 'later' }, { id: 'p', track: 'maker', tier: 1, partner: 'X' },
];
const at = (y, mo, d, h = 12) => new Date(y, mo - 1, d, h).getTime();
const pass = (questId, t) => ({ questId, tier: 'judged', verdict: 'pass', at: t });

test('xp: judged 100, claimed 25, scaled by tier', () => {
  assert.equal(Rules.xpFor(Q[0], 'judged'), 100);
  assert.equal(Rules.xpFor(Q[1], 'judged'), 150);
  assert.equal(Rules.xpFor(Q[2], 'claimed'), 50);
});

test('unlocks: tier 1 and partners open; next tier opens after the one below; future never opens', () => {
  assert.equal(Rules.isOpen(Q[0], {}, Q), true);
  assert.equal(Rules.isOpen(Q[4], {}, Q), true);
  assert.equal(Rules.isOpen(Q[1], {}, Q), false);
  assert.equal(Rules.isOpen(Q[1], { m1: {} }, Q), true);
  assert.equal(Rules.isOpen(Q[3], { m1: {}, m2: {}, m3: {} }, Q), false);
});

test('a failed attempt earns nothing; passing later earns Second Wind', () => {
  const d0 = Rules.derive([{ questId: 'm1', tier: 'judged', verdict: 'needs_more', at: at(2026, 11, 21) }], Q);
  assert.equal(d0.xp, 0);
  const d = Rules.derive([{ questId: 'm1', tier: 'judged', verdict: 'needs_more', at: at(2026, 11, 21) }, pass('m1', at(2026, 11, 21, 13))], Q);
  assert.ok(d.hidden.has('wind'));
  assert.equal(d.xp, 100 + Rules.SECRET_XP);
});

test('repeat passes of one quest count once', () => {
  assert.equal(Rules.derive([pass('m1', at(2026, 11, 21)), pass('m1', at(2026, 11, 22))], Q).xp, 100);
});

test('secret badges: Night Owl, Hat Trick, Comeback', () => {
  assert.ok(Rules.derive([pass('m1', at(2026, 11, 21, 2))], Q).hidden.has('owl'));
  const hat = Rules.derive([pass('m1', at(2026, 11, 21, 9)), pass('m2', at(2026, 11, 21, 10)), pass('p', at(2026, 11, 21, 11))], Q);
  assert.ok(hat.hidden.has('hat'));
  const back = Rules.derive([pass('m1', at(2026, 11, 1)), pass('m2', at(2026, 11, 20))], Q);
  assert.ok(back.hidden.has('back'));
});

test('levels: thresholds and progress to the next one', () => {
  const d = Rules.derive([pass('m1', at(2026, 11, 21, 9)), pass('m2', at(2026, 11, 22, 9))], Q);
  assert.equal(d.xp, 250);
  assert.equal(d.level, 2);
  assert.equal(d.title, 'Tinkerer');
  assert.equal(d.pct, 75);
});

test('weekly streak counts consecutive weeks and forgives one gap', () => {
  const now = at(2026, 11, 25); // a Wednesday
  assert.deepEqual(Rules.weekStreak([], now), { weeks: 0, thisWeek: false, frozeAWeek: false });
  // last week and the week before, nothing yet this week: streak alive at 2
  const two = [pass('m1', at(2026, 11, 18)), pass('m2', at(2026, 11, 11))];
  assert.equal(Rules.weekStreak(two, now).weeks, 2);
  assert.equal(Rules.weekStreak(two, now).thisWeek, false);
  // this week, a missed week, then two more: the freeze covers the gap
  const gap = [pass('m1', at(2026, 11, 24)), pass('m2', at(2026, 11, 10)), pass('m3', at(2026, 11, 3))];
  const g = Rules.weekStreak(gap, now);
  assert.equal(g.weeks, 3);
  assert.equal(g.frozeAWeek, true);
  // two missed weeks in a row break it
  const broken = [pass('m1', at(2026, 11, 24)), pass('m2', at(2026, 11, 3))];
  assert.equal(Rules.weekStreak(broken, now).weeks, 1);
});

test('weekly streak counts weeks across daylight-saving changes', () => {
  const tz = process.env.TZ;
  const startZone = new Intl.DateTimeFormat().resolvedOptions().timeZone;
  const local = (y, m, d) => new Date(y, m, d, 12).getTime(); // noon, local time
  const offset = (y, m, d) => new Date(y, m, d, 12).getTimezoneOffset();
  try {
    for (const [zone, weeks] of [
      ['America/Los_Angeles', [[2027, 2, 9], [2027, 2, 16]]], // spring forward, March 14
      ['America/Los_Angeles', [[2026, 9, 27], [2026, 10, 3], [2026, 10, 10]]], // fall back, November 1
      ['Europe/Berlin', [[2027, 2, 24], [2027, 2, 31]]], // spring forward, March 28
      ['America/Santiago', [[2026, 8, 1], [2026, 8, 8]]], // spring forward at midnight: Sunday September 6 starts at 01:00
      ['America/Toronto', [[1919, 2, 25], [1919, 3, 1]]], // spring forward at midnight on a Monday, March 31, 1919
    ]) {
      process.env.TZ = zone;
      assert.equal(new Intl.DateTimeFormat().resolvedOptions().timeZone, zone, 'TZ took effect');
      // A precondition on the data: the weeks must straddle one of the zone's clock changes, or the case tests nothing.
      assert.notEqual(offset(...weeks[0]), offset(...weeks[weeks.length - 1]), `${zone}: these weeks don't cross a clock change`);
      const subs = weeks.map((d, i) => pass('m' + i, local(...d)));
      const st = Rules.weekStreak(subs, local(...weeks[weeks.length - 1]));
      assert.equal(st.weeks, weeks.length, `${zone} ${weeks.map(d => d.join('-')).join(', ')}`);
      assert.equal(st.frozeAWeek, false);
      // Last week still counts while this week has nothing yet.
      const early = Rules.weekStreak(subs.slice(0, -1), local(...weeks[weeks.length - 1]));
      assert.equal(early.weeks, weeks.length - 1, `${zone}: before this week's pass`);
      assert.equal(early.frozeAWeek, false);
    }
    // Years 0-99 stay themselves (the Date(y, m, d) constructor would read 50 as 1950).
    process.env.TZ = 'UTC';
    const y50 = d => { const x = new Date(Date.UTC(2000, 0, d, 12)); x.setUTCFullYear(50); return x.getTime(); };
    const old = Rules.weekStreak([pass('m0', y50(4)), pass('m1', y50(11))], y50(11));
    assert.deepEqual([old.weeks, old.frozeAWeek], [2, false], 'year 50');
    // The last moment a Date can hold: noon of that day is out of range, and one pass is still one week.
    const noon = new Date(8.64e15); noon.setHours(12);
    assert.ok(Number.isNaN(noon.getTime()), 'precondition: noon on the last day is out of range in this zone');
    const last = Rules.weekStreak([pass('m0', 8.64e15)], 8.64e15);
    assert.deepEqual([last.weeks, last.thisWeek], [1, true], 'last representable time');
    const iso = '+275760-09-13T00:00:00.000Z';
    assert.equal(Rules.weekStreak([pass('m0', iso)], iso).weeks, 1, 'the same moment as a date string');
    // A string of digits is not a time to Date, and the fallback reads it the same way.
    assert.equal(Rules.weekStreak([pass('m0', '1796212800000')], 1796212800000).weeks, 0, 'digits are not a time');
    const broken = Rules.weekStreak([pass('m0', NaN)], NaN);
    assert.deepEqual([broken.weeks, broken.thisWeek], [0, false], 'a broken time counts no weeks');
  } finally {
    // Node on Windows keeps the last zone when TZ is deleted, so put the starting zone back before deleting it.
    process.env.TZ = startZone;
    if (tz === undefined) delete process.env.TZ; else process.env.TZ = tz;
    assert.equal(new Intl.DateTimeFormat().resolvedOptions().timeZone, startZone, 'the starting zone is back');
  }
});

test('suggesting a quest earns Questsmith', () => {
  assert.equal(Rules.derive([], Q).hidden.has('smith'), false);
  const d = Rules.derive([], Q, { suggested: 1 });
  assert.ok(d.hidden.has('smith'));
  assert.equal(d.xp, Rules.SECRET_XP);
});

test('a second look that passes does not earn Second Wind; coming back with more work does', () => {
  const quests = [{ id: 'm1', track: 'maker', tier: 1 }];
  const more = { questId: 'm1', tier: 'judged', verdict: 'needs_more', at: at(2026, 11, 2) };
  const appealPass = { questId: 'm1', tier: 'judged', verdict: 'pass', appeal: true, at: at(2026, 11, 2, 13) };
  const d1 = Rules.derive([more, appealPass], quests);
  assert.ok(d1.done.m1);
  assert.ok(!d1.hidden.has('wind'));
  const appealMore = { ...appealPass, verdict: 'needs_more' };
  const resubmit = { questId: 'm1', tier: 'judged', verdict: 'pass', at: at(2026, 11, 3) };
  assert.ok(Rules.derive([more, appealMore, resubmit], quests).hidden.has('wind'));
});

test('square: only real, earned shares show, newest first, with https links only', () => {
  const players = [{ id: 'a', badges: ['m1', 'm2'] }, { id: 'b', badges: ['m1'] }];
  const shares = [
    { id: 'a', items: [
      { id: 's1', questId: 'm1', caption: 'My town is Marrowmere', link: 'https://x.test/t', at: 10 },
      { id: 's2', questId: 'm2', caption: 'Idea jar', link: 'javascript:alert(1)', at: 30 },
      { id: 's3', questId: 'm3', caption: 'Not earned', at: 40 },
      { id: 's4', questId: 'nope', caption: 'Not a quest', at: 50 },
      { id: 's5', questId: 'm1', caption: '   ', at: 60 },
      { id: 's1', questId: 'm1', caption: 'duplicate id', at: 70 },
    ] },
    { id: 'b', items: [{ id: 't1', questId: 'm1', caption: 'Hi', at: 20 }] },
    { id: 'ghost', items: [{ id: 'g', questId: 'm1', caption: 'No player card', at: 99 }] },
  ];
  const f = Rules.squareFeed(shares, [], players, Q);
  assert.deepEqual(f.map(i => i.key), ['a:s2', 'b:t1', 'a:s1']);
  assert.equal(f[0].link, '');
  assert.equal(f[2].link, 'https://x.test/t');
});

test('square: cheers count once per player, never your own, and give no XP', () => {
  const players = [{ id: 'a', badges: ['m1'] }, { id: 'b', badges: [] }, { id: 'c', badges: [] }];
  const shares = [{ id: 'a', items: [{ id: 's1', questId: 'm1', caption: 'x', at: 1 }] }];
  const cheers = [{ id: 'a', items: ['a:s1'] }, { id: 'b', items: ['a:s1', 'a:s1'] }, { id: 'c', items: ['a:s1', 'a:missing'] }];
  const [it] = Rules.squareFeed(shares, cheers, players, Q);
  assert.equal(it.cheers, 2);
  assert.deepEqual(it.cheeredBy.sort(), ['b', 'c']);
  assert.equal('xp' in it, false);
});

test('square: captions lose invisible and direction-override characters; one made only of them is dropped', () => {
  const players = [{ id: 'a', badges: ['m1'] }];
  const shares = [{ id: 'a', items: [
    { id: 's1', questId: 'm1', caption: 'My \u202Etxt.exe\u202C app\u200B is live\nand\tready\u0007', at: 2 },
    { id: 's2', questId: 'm1', caption: '\u200B\u2066\uFEFF \u202E\u061C', at: 1 },
    { id: 's3', questId: 'm1', caption: 'Sale\u061Cgnp.exe for the family \u{1F468}\u200D\u{1F469}\u200D\u{1F467} and \u0645\u06CC\u200C\u062E\u0648\u0627\u0647\u0645', at: 0 },
  ] }];
  const f = Rules.squareFeed(shares, [], players, Q);
  assert.deepEqual(f.map(i => i.caption), ['My txt.exe app is live\nand\tready', 'Salegnp.exe for the family \u{1F468}\u200D\u{1F469}\u200D\u{1F467} and \u0645\u06CC\u200C\u062E\u0648\u0627\u0647\u0645']);
});

test('square: only a player\'s last 500 cheers are read', () => {
  const players = [{ id: 'a', badges: ['m1'] }, { id: 'b', badges: [] }];
  const shares = [{ id: 'a', items: [{ id: 'old', questId: 'm1', caption: 'x', at: 1 }, { id: 'new', questId: 'm1', caption: 'y', at: 2 }] }];
  const junk = Array.from({ length: 600 }, (_, i) => 'z:' + i);
  const cheers = [{ id: 'b', items: ['a:old', ...junk, 'a:new'] }];
  const f = Object.fromEntries(Rules.squareFeed(shares, cheers, players, Q).map(i => [i.id, i.cheers]));
  assert.deepEqual(f, { old: 0, new: 1 });
});

test('square: future timestamps are dropped, hidden posts stay hidden, remix credit needs the same quest', () => {
  const players = [{ id: 'a', badges: ['m1', 'm2'] }, { id: 'b', badges: ['m1', 'm2'] }];
  const now = 1_000_000_000_000;
  const shares = [
    { id: 'a', items: [{ id: 'pin', questId: 'm1', caption: 'pinned forever?', at: 9e15 }, { id: 'soon', questId: 'm1', caption: 'clock drift', at: now + 60e3 }, { id: 'bad', questId: 'm1', caption: 'hidden by owner', at: now - 1 }, { id: 's1', questId: 'm1', caption: 'original', at: now - 10 }] },
    { id: 'b', items: [{ id: 'x', questId: 'm2', caption: 'not the same quest', at: now - 5, remixOf: { by: 'a', id: 's1' } }] },
  ];
  const f = Rules.squareFeed(shares, [], players, Q, { now, hidden: ['a:bad'] });
  assert.deepEqual(f.map(i => i.key), ['a:soon', 'b:x', 'a:s1']);
  assert.equal(f[1].remixOf, null);
  assert.equal(f[2].remixes, 0);
});

test('square: remix credit flows to a real share by someone else', () => {
  const players = [{ id: 'a', badges: ['m1'] }, { id: 'b', badges: ['m1'] }];
  const shares = [
    { id: 'a', items: [{ id: 's1', questId: 'm1', caption: 'original', at: 1 }, { id: 's2', questId: 'm1', caption: 'self remix', at: 2, remixOf: { by: 'a', id: 's1' } }] },
    { id: 'b', items: [{ id: 't1', questId: 'm1', caption: 'remix', at: 3, remixOf: { by: 'a', id: 's1' } }, { id: 't2', questId: 'm1', caption: 'dangling', at: 4, remixOf: { by: 'a', id: 'zzz' } }] },
  ];
  const f = Object.fromEntries(Rules.squareFeed(shares, [], players, Q).map(i => [i.key, i]));
  assert.equal(f['a:s1'].remixes, 1);
  assert.equal(f['b:t1'].remixOf.key, 'a:s1');
  assert.equal(f['a:s2'].remixOf, null);
  assert.equal(f['b:t2'].remixOf, null);
});

test('square: remix counts are people, not posts', () => {
  const players = [{ id: 'a', badges: ['m1'] }, { id: 'b', badges: ['m1'] }, { id: 'c', badges: ['m1'] }];
  const many = Array.from({ length: 5 }, (_, i) => ({ id: 'r' + i, questId: 'm1', caption: 'again', at: 10 + i, remixOf: { by: 'a', id: 's1' } }));
  const shares = [{ id: 'a', items: [{ id: 's1', questId: 'm1', caption: 'original', at: 1 }] }, { id: 'b', items: many }, { id: 'c', items: [{ id: 'z', questId: 'm1', caption: 'mine', at: 30, remixOf: { by: 'a', id: 's1' } }] }];
  const f = Object.fromEntries(Rules.squareFeed(shares, [], players, Q).map(i => [i.key, i]));
  assert.equal(f['a:s1'].remixes, 2);
});

test('square: hostile ids like __proto__ neither crash the feed nor count', () => {
  const players = [{ id: 'a', badges: ['m1'] }];
  const shares = [{ id: '__proto__', items: [{ id: 'x', questId: 'm1', caption: 'x', at: 1 }] }, { id: 'a', items: [{ id: '__proto__', questId: 'm1', caption: 'ok', at: 2 }] }];
  const f = Rules.squareFeed(shares, [{ id: 'constructor', items: ['a:__proto__', 'toString'] }], players, Q);
  assert.deepEqual(f.map(i => [i.key, i.cheers]), [['a:__proto__', 1]]);
});

test('square: post ids with separators or odd characters are dropped, and so is credit to them', () => {
  const players = [{ id: 'a', badges: ['m1'] }, { id: 'b', badges: ['m1'] }];
  const shares = [
    { id: 'a', items: [{ id: 'x|m1|m9', questId: 'm1', caption: 'pipe', at: 1 }, { id: 'ok-1', questId: 'm1', caption: 'fine', at: 2 }, { id: 'y'.repeat(65), questId: 'm1', caption: 'long', at: 3 }] },
    { id: 'b', items: [{ id: 't1', questId: 'm1', caption: 'remix', at: 4, remixOf: { by: 'a', id: 'x|m1|m9' } }] },
  ];
  const f = Rules.squareFeed(shares, [], players, Q);
  assert.deepEqual(f.map(i => i.key), ['b:t1', 'a:ok-1']);
  assert.equal(f[0].remixOf, null);
});

test('bronze is retired: claims after 2026-11-24 earn nothing, older ones stay', () => {
  const claim = t => ({ questId: 'm1', tier: 'claimed', verdict: 'claimed', at: t });
  assert.equal(Rules.derive([claim(Rules.BRONZE_RETIRED - 1)], Q).xp, 25);
  assert.equal(Rules.derive([claim(Rules.BRONZE_RETIRED)], Q).xp, 0);
  assert.deepEqual(Object.keys(Rules.derive([claim(Date.UTC(2027, 0, 1))], Q).done), []);
});

test('retired bronze keeps no streak alive, and a hostile quest id is not a quest', () => {
  const now = Date.UTC(2027, 0, 6);
  assert.equal(Rules.weekStreak([{ questId: 'm1', tier: 'claimed', verdict: 'claimed', at: Date.UTC(2027, 0, 5) }], now).weeks, 0);
  assert.equal(Rules.derive([{ questId: 'constructor', tier: 'judged', verdict: 'pass', at: 1 }], Q).xp, 0);
});

test('checked builds keep the weekly streak; unchecked or future ones do not, and none earn XP', () => {
  const now = Date.UTC(2027, 0, 20, 12);
  const wk = 7 * 864e5;
  const builds = [{ at: now - wk }, { at: now - 2 * wk }, { title: 'unchecked, no at' }, { at: now + wk }];
  const st = Rules.weekStreak([], now, builds);
  assert.equal(st.weeks, 2); assert.equal(st.thisWeek, false);
  assert.equal(Rules.weekStreak([], now, [{ at: now }]).thisWeek, true);
  assert.equal(Rules.derive([], [], {}).xp, 0);
  assert.equal(Rules.weekStreak([], now).weeks, 0);
});

test('town: each district grows with its finished quests, of any kind', () => {
  const T = ['maker', 'writer'];
  const QT = [...Q, { id: 's1', track: 'maker', side: true }, { id: 'w1', track: 'writer', tier: 1 }];
  assert.deepEqual({ ...Rules.town({}, QT, T) }, { maker: { count: 0, stage: 0 }, writer: { count: 0, stage: 0 } });
  const t = Rules.town({ m1: {}, m2: {}, p: {}, s1: {}, w1: {} }, QT, T);
  assert.equal(t.maker.count, 4); assert.equal(t.maker.stage, 3);
  assert.equal(t.writer.stage, 1);
  assert.equal(Rules.town({ m1: {}, m2: {}, m3: {}, p: {}, s1: {} }, QT, T).maker.stage, 4);
});

test('town: unknown quests, other tracks and prototype keys add nothing', () => {
  const t = Rules.town({ nope: {}, constructor: {}, __proto__: {}, m1: {} }, Q, ['maker']);
  assert.equal(t.maker.count, 1);
  assert.equal(Rules.town({ m1: {} }, Q, ['writer']).writer.count, 0);
  assert.equal(Rules.TOWN_STAGES.length, Rules.TOWN_STEPS.length + 1);
});

// ---------- guilds ----------
const HOSTED = [{ id: '@cot', name: 'Chain of Thought', line: 'The show.' }];
const G = (id, name, t, extra = {}) => ({ id, name, line: 'We build.', at: t, ...extra });
const NOW = at(2026, 12, 3);
const gid = d => Rules.guildId(d.id, d.at, d.name, d.line);
const who = b => b.map(g => g.founder || g.id);

test('guilds: hosted guild always listed first, even with no members', () => {
  const b = Rules.guildBoard([G('u-a', 'Night Shippers', at(2026, 12, 1))], [{ id: 'u-a', items: [] }], [{ id: 'u-a', badges: ['m1', 'm2'] }], Q, { now: NOW, hosted: HOSTED });
  assert.deepEqual(who(b), ['@cot', 'u-a']);
  assert.equal(b[0].hosted, true);
  assert.deepEqual(b[0].members, []);
});

test('guilds: a self-written xp number is capped at what the badges can be worth', () => {
  const players = [{ id: 'u-a', xp: 999999, badges: ['m1', 'm2', 'm1', 'nope', 'm4'] }, { id: 'u-b', xp: 100, badges: ['m1'] }];
  const b = Rules.guildBoard([], [{ id: 'u-a', items: ['@cot'] }, { id: 'u-b', items: ['@cot'] }], players, Q, { now: NOW, hosted: HOSTED });
  // m1 100 + m2 150 for u-a (duplicate, unknown and future quest ids ignored), m1 100 for u-b.
  assert.equal(b[0].xp, 350);
  assert.equal(b[0].badges, 3);
  assert.deepEqual(b[0].members, ['u-a', 'u-b']);
  assert.deepEqual(b[0].levels, [2, 2]); // 250 and 100 XP: Tinkerer starts at 100
});

test('guilds: a founder is a member of their own guild without joining it', () => {
  const b = Rules.guildBoard([G('u-a', 'Night Shippers', at(2026, 12, 1))], [], [{ id: 'u-a', xp: 100, badges: ['m1'] }], Q, { now: NOW, hosted: HOSTED });
  assert.deepEqual(b.find(g => g.founder === 'u-a').members, ['u-a']);
  assert.equal(b.find(g => g.founder === 'u-a').xp, 100);
});

test('guilds: hosted names are reserved; player guilds that share a name are all listed', () => {
  const docs = [G('u-b', 'night  SHIPPERS!', at(2026, 12, 2)), G('u-a', 'Night Shippers', at(2026, 12, 1)), G('u-c', 'chain of thought', at(2026, 11, 30)), G('u-d', 'Chain​of Thought', at(2026, 11, 29))];
  const b = Rules.guildBoard(docs, [], [], Q, { now: NOW, hosted: HOSTED });
  assert.deepEqual(who(b).sort(), ['@cot', 'u-a', 'u-b']);
  assert.equal(Rules.guildNameFree('Night shippers', b), false);
  assert.equal(Rules.guildNameFree('CHAIN OF THOUGHT', b), false);
  assert.equal(Rules.guildNameFree('Dawn Patrol', b), true);
  assert.equal(Rules.guildNameFree(' x ', b), false);
});

test('guilds: forged, hidden, future-dated and @-prefixed docs are dropped; text is cleaned and capped', () => {
  const docs = [G('@cot', 'Takeover', at(2026, 12, 1)), G('u-f', 'From the future', NOW + 864e5), G('u-h', 'Hidden one', at(2026, 12, 1)),
    G('u-x', 'x', at(2026, 12, 1)), { id: 'u-n', name: 42, at: at(2026, 12, 1) }, G('u-ok', 'Ok‮name\n\nhere', at(2026, 12, 1), { line: 'y'.repeat(500) })];
  const b = Rules.guildBoard(docs, [], [], Q, { now: NOW, hosted: HOSTED, hidden: ['u-h'] });
  assert.deepEqual(who(b), ['@cot', 'u-ok']);
  assert.equal(b[0].name, 'Chain of Thought');
  assert.equal(b[1].name, 'Okname here');
  assert.equal(b[1].line.length, Rules.GUILD_LINE);
});

test('guilds: membership ignores unknown guilds and stops at the cap', () => {
  const docs = ['a', 'b', 'c', 'd', 'e', 'f'].map((k, i) => G('u-' + k, 'Guild ' + k, at(2026, 12, 1, i)));
  const items = ['@cot', 'nope', 'u-a', ...docs.map(gid)];
  items.splice(3, 0, gid(docs[0])); // a duplicate counts once
  const b = Rules.guildBoard(docs, [{ id: 'u-me', items }], [], Q, { now: NOW, hosted: HOSTED });
  const mine = b.filter(g => g.members.includes('u-me')).map(g => g.founder || g.id).sort();
  assert.equal(mine.length, Rules.GUILD_MAX);
  assert.deepEqual(mine, ['@cot', 'u-a', 'u-b', 'u-c', 'u-d']);
});

test('guilds: player guilds rank by members, then founder id, never by XP', () => {
  const docs = [G('u-a', 'Alpha', at(2026, 12, 1)), G('u-b', 'Beta', at(2026, 12, 2)), G('u-c', 'Gamma', at(2026, 12, 2, 13))];
  const players = [{ id: 'u-a', badges: [] }, { id: 'u-b', badges: ['m1'] }, { id: 'u-c', badges: [] }, { id: 'u-d', badges: [] }];
  const b = Rules.guildBoard(docs, [{ id: 'u-d', items: [gid(docs[2])] }], players, Q, { now: NOW, hosted: HOSTED });
  assert.deepEqual(who(b), ['@cot', 'u-c', 'u-a', 'u-b']);
});

test('guilds: the default hosted guild is Chain of Thought', () => {
  assert.deepEqual(Rules.HOSTED_GUILDS.map(g => g.name), ['Chain of Thought']);
  assert.ok(Rules.HOSTED_GUILDS.every(g => g.id.startsWith('@')));
});

test('guilds: a guild disbanded and founded again starts with no members', () => {
  const old = G('u-a', 'Night Shippers', at(2026, 12, 1)), again = G('u-a', 'Night Shippers', at(2026, 12, 2));
  const b = Rules.guildBoard([again], [{ id: 'u-b', items: [gid(old)] }], [], Q, { now: NOW, hosted: HOSTED });
  assert.deepEqual(b.find(g => g.founder === 'u-a').members, ['u-a']);
});

// ---------- looking for ----------
test('asks: known kinds only, deduplicated, capped at three, in the order given', () => {
  const a = Rules.askOf({ kinds: ['feedback', 'nope', 'feedback', '__proto__', 'testers', 'cofounder', 'design'], note: 'Try my app', at: NOW - 864e5 }, { now: NOW });
  assert.deepEqual(a.kinds, ['feedback', 'testers', 'cofounder']);
  assert.deepEqual(a.labels, ['Feedback', 'Beta testers', 'A co-founder']);
  assert.equal(a.note, 'Try my app');
});

test('asks: empty, stale, future-dated and malformed docs show nothing', () => {
  assert.equal(Rules.askOf(null, { now: NOW }), null);
  assert.equal(Rules.askOf({ kinds: [], at: NOW }, { now: NOW }), null);
  assert.equal(Rules.askOf({ kinds: ['nope'], at: NOW }, { now: NOW }), null);
  assert.equal(Rules.askOf({ kinds: ['testers'] }, { now: NOW }), null);
  assert.equal(Rules.askOf({ kinds: ['testers'], at: NOW + 864e5 }, { now: NOW }), null);
  assert.equal(Rules.askOf({ kinds: ['testers'], at: NOW - (Rules.ASK_DAYS + 1) * 864e5 }, { now: NOW }), null);
  assert.ok(Rules.askOf({ kinds: ['testers'], at: NOW - (Rules.ASK_DAYS - 1) * 864e5 }, { now: NOW }));
});

test('asks: note is cleaned and capped; only https links survive', () => {
  const a = Rules.askOf({ kinds: ['testers'], note: 'Hi‮ there\n\n' + 'x'.repeat(300), link: 'javascript:alert(1)', at: NOW }, { now: NOW });
  assert.equal(a.note.length, Rules.ASK_NOTE);
  assert.ok(a.note.startsWith('Hi there x'));
  assert.equal(a.link, '');
  assert.equal(Rules.askOf({ kinds: ['testers'], link: 'https://example.com/beta', at: NOW }, { now: NOW }).link, 'https://example.com/beta');
});

// ---------- helped by ----------
const T = (questId, to, t) => ({ questId, to, at: t });
const HNOW = at(2027, 1, 31); // credits must post-date Rules.HELP_SINCE (2026-12-03), so these tests run later
const PL = [{ id: 'u-a', judged: ['m1', 'm2'] }, { id: 'u-b', judged: ['m1'] }, { id: 'u-c', judged: ['m1'] }, { id: 'u-d', judged: ['m1'] }, { id: 'u-e', judged: ['m1'] }, { id: 'u-h', judged: [] }];

test('help: a credit counts only on a quest the thanker has passed', () => {
  const r = Rules.helpCredits([{ id: 'u-a', items: [T('m1', ['u-h'], at(2026, 12, 10)), T('m3', ['u-h'], at(2026, 12, 10)), T('nope', ['u-h'], at(2026, 12, 10))] }], PL, Q, { now: HNOW });
  assert.deepEqual([...r.credits.keys()], ['u-a:m1']);
  assert.equal(r.helpers.get('u-h').count, 1);
  assert.deepEqual(r.helpers.get('u-h').badges, ['Helping Hand']);
});

test('help: no self-credit, no duplicates, at most two helpers, first credit per quest wins', () => {
  const r = Rules.helpCredits([{ id: 'u-a', items: [T('m1', ['u-a', 'u-h', 'u-h', 'u-b', 'u-c'], at(2026, 12, 10)), T('m1', ['u-d'], at(2026, 12, 11))] }], PL, Q, { now: HNOW });
  assert.deepEqual(r.credits.get('u-a:m1'), ['u-h', 'u-b']);
  assert.equal(r.helpers.has('u-a'), false);
  assert.equal(r.helpers.has('u-d'), false);
});

test('help: helping is counted in people, so one friend crediting you twice counts once', () => {
  const r = Rules.helpCredits([{ id: 'u-a', items: [T('m1', ['u-h'], at(2026, 12, 5)), T('m2', ['u-h'], at(2026, 12, 20))] }], PL, Q, { now: HNOW });
  assert.equal(r.credits.size, 2);
  assert.equal(r.helpers.get('u-h').count, 1);
});

test('help: at most three new people count in one week; the rest count in a later week', () => {
  const docs = ['u-a', 'u-b', 'u-c', 'u-d'].map((id, i) => ({ id, items: [T('m1', ['u-h'], at(2026, 12, 8, 10 + i))] }));
  const one = Rules.helpCredits(docs, PL, Q, { now: HNOW });
  assert.equal(one.helpers.get('u-h').count, Rules.HELP_WEEK_CAP);
  docs.push({ id: 'u-e', items: [T('m1', ['u-h'], at(2026, 12, 16))] });
  const two = Rules.helpCredits(docs, PL, Q, { now: HNOW });
  assert.equal(two.helpers.get('u-h').count, 4);
  assert.deepEqual(two.helpers.get('u-h').badges, ['Helping Hand', 'Good Neighbor']);
});

test('help: future-dated, malformed and unknown helpers are dropped', () => {
  const r = Rules.helpCredits([{ id: 'u-a', items: [T('m1', ['u-h'], HNOW + 864e5), T('m2', ['bad:id', 'u-zz', 42], at(2026, 12, 10))] }], PL, Q, { now: HNOW, known: PL.map(p => p.id) });
  assert.equal(r.credits.size, 0);
  assert.equal(r.helpers.size, 0);
});

test('help: a repeat credit from the same person never uses up a weekly slot', () => {
  const docs = [{ id: 'u-a', items: [T('m1', ['u-h'], at(2026, 12, 8, 9)), T('m2', ['u-h'], at(2026, 12, 8, 10))] },
    { id: 'u-b', items: [T('m1', ['u-h'], at(2026, 12, 8, 11))] }, { id: 'u-c', items: [T('m1', ['u-h'], at(2026, 12, 8, 12))] }];
  assert.equal(Rules.helpCredits(docs, PL, Q, { now: HNOW }).helpers.get('u-h').count, 3);
});

test('help: a credit dated before the feature launched counts for nothing, so backdating cannot skip the weekly cap', () => {
  // ten accounts each date their credit to a different past week: one per week, under the cap
  const players = [...PL, ...Array.from({ length: 10 }, (_, i) => ({ id: 'x-' + i, judged: ['m1'] }))];
  const back = Array.from({ length: 10 }, (_, i) => ({ id: 'x-' + i, items: [T('m1', ['u-h'], Rules.HELP_SINCE - (i + 1) * 7 * 864e5)] }));
  const r = Rules.helpCredits(back, players, Q, { now: HNOW });
  assert.equal(r.credits.size, 0);
  assert.equal(r.helpers.size, 0);
  assert.equal(Rules.helpCredits([{ id: 'u-a', items: [T('m1', ['u-h'], Rules.HELP_SINCE - 1)] }], PL, Q, { now: HNOW }).helpers.size, 0);
  // must-still-fire: from launch on, a credit counts, and the cap holds within one week
  assert.equal(Rules.helpCredits([{ id: 'u-a', items: [T('m1', ['u-h'], Rules.HELP_SINCE)] }], PL, Q, { now: HNOW }).helpers.get('u-h').count, 1);
  const sameWeek = Array.from({ length: 10 }, (_, i) => ({ id: 'x-' + i, items: [T('m1', ['u-h'], at(2026, 12, 8, 9 + i))] }));
  assert.equal(Rules.helpCredits(sameWeek, players, Q, { now: HNOW }).helpers.get('u-h').count, Rules.HELP_WEEK_CAP);
});

test('help: adding a second helper keeps the first one’s credit in the week it was given', () => {
  // u-a credited u-h on Dec 8; the next week u-b, u-c and u-d fill u-h's three new-people slots.
  const first = Rules.helpItem(null, 'm1', ['u-h'], at(2026, 12, 8));
  const others = ['u-b', 'u-c', 'u-d'].map((id, i) => ({ id, items: [T('m1', ['u-h'], at(2026, 12, 15, 9 + i))] }));
  assert.equal(Rules.helpCredits([{ id: 'u-a', items: [first] }, ...others], PL, Q, { now: HNOW }).helpers.get('u-h').count, 4);
  // On Dec 16 u-a adds u-e. u-h keeps Dec 8; only u-e is credited from now.
  const next = Rules.helpItem(first, 'm1', ['u-h', 'u-e'], at(2026, 12, 16));
  assert.equal(next.at, at(2026, 12, 16));
  assert.deepEqual(next.since, { 'u-h': at(2026, 12, 8), 'u-e': at(2026, 12, 16) });
  const r = Rules.helpCredits([{ id: 'u-a', items: [next] }, ...others], PL, Q, { now: HNOW });
  assert.equal(r.helpers.get('u-h').count, 4, 'u-h still counts four people, not three');
  assert.equal(r.helpers.get('u-e').count, 1);
  // A doc from before "since" existed: the old helper keeps its "at".
  const legacy = Rules.helpItem(T('m1', ['u-h'], at(2026, 12, 8)), 'm1', ['u-e', 'u-h'], at(2026, 12, 16));
  assert.deepEqual(legacy.since, { 'u-e': at(2026, 12, 16), 'u-h': at(2026, 12, 8) });
  // Dropped and named again later: credited from then.
  const dropped = Rules.helpItem(next, 'm1', ['u-e'], at(2026, 12, 17));
  assert.deepEqual(Rules.helpItem(dropped, 'm1', ['u-e', 'u-h'], at(2026, 12, 18)).since, { 'u-e': at(2026, 12, 16), 'u-h': at(2026, 12, 18) });
});

test('help: a per-helper time gets the same checks as "at", and is never later than "at"', () => {
  // Before launch or in the future: that helper's credit is dropped; the other helper still counts.
  const it = { questId: 'm1', to: ['u-h', 'u-b', 'u-c'], at: at(2026, 12, 10), since: { 'u-h': Rules.HELP_SINCE - 1, 'u-b': HNOW + 864e5 } };
  const r = Rules.helpCredits([{ id: 'u-a', items: [it] }], PL, Q, { now: HNOW });
  assert.equal(r.helpers.has('u-h'), false, 'pre-launch since dropped');
  assert.equal(r.helpers.has('u-b'), false, 'future since dropped');
  assert.deepEqual(r.credits.get('u-a:m1'), ['u-c']);
  // Backdating "since" to before launch can't spread four same-week credits over four weeks to dodge the cap.
  const back = ['u-a', 'u-b', 'u-c', 'u-d'].map((id, i) => ({ id, items: [{ questId: 'm1', to: ['u-h'], at: at(2026, 12, 8, 9 + i), since: { 'u-h': Rules.HELP_SINCE - (i + 1) * 7 * 864e5 } }] }));
  assert.equal(Rules.helpCredits(back, PL, Q, { now: HNOW }).helpers.has('u-h'), false);
  // Forward-dating "since" past "at" can't move a credit out of a full week into an empty one.
  const full = ['u-b', 'u-c', 'u-d'].map((id, i) => ({ id, items: [T('m1', ['u-h'], at(2026, 12, 8, 9 + i))] }));
  const fwd = { id: 'u-a', items: [{ questId: 'm1', to: ['u-h'], at: at(2026, 12, 9), since: { 'u-h': at(2026, 12, 16) } }] };
  assert.equal(Rules.helpCredits([...full, fwd], PL, Q, { now: HNOW }).helpers.get('u-h').count, Rules.HELP_WEEK_CAP);
  // An earlier since inside the bounds is kept: it can put the credit in an earlier week.
  const earlier = { id: 'u-a', items: [{ questId: 'm1', to: ['u-h'], at: at(2026, 12, 9), since: { 'u-h': at(2026, 12, 4) } }] };
  assert.equal(Rules.helpCredits([...full, earlier], PL, Q, { now: HNOW }).helpers.get('u-h').count, 4);
  // A "since" that names someone not in "to" credits no one extra.
  const extra = { questId: 'm1', to: ['u-h'], at: at(2026, 12, 10), since: { 'u-c': at(2026, 12, 10) } };
  assert.equal(Rules.helpCredits([{ id: 'u-a', items: [extra] }], PL, Q, { now: HNOW }).helpers.has('u-c'), false);
});

test('help: credits from a player the owner hid count for nothing', () => {
  const docs = [{ id: 'u-a', items: [T('m1', ['u-h'], at(2026, 12, 10))] }, { id: 'u-b', items: [T('m1', ['u-h', 'u-c'], at(2026, 12, 10))] }];
  const all = Rules.helpCredits(docs, PL, Q, { now: HNOW });
  assert.equal(all.helpers.get('u-h').count, 2);
  const r = Rules.helpCredits(docs, PL, Q, { now: HNOW, hidden: ['u-b'] });
  assert.equal(r.helpers.get('u-h').count, 1);
  assert.equal(r.helpers.has('u-c'), false);
  assert.deepEqual([...r.credits.keys()], ['u-a:m1']);
});

// ---------- guilds: attacks from review ----------
test('guilds: badges a member wrote for every quest do not lift a guild above one with more members', () => {
  const docs = [G('u-a', 'Alpha', at(2026, 12, 1)), G('u-b', 'Beta', at(2026, 12, 2))];
  const every = Q.map(q => q.id);
  const players = [{ id: 'u-a', badges: every }, { id: 'u-b', badges: [] }, { id: 'u-c', badges: [] }];
  const b = Rules.guildBoard(docs, [{ id: 'u-c', items: [gid(docs[1])] }], players, Q, { now: NOW, hosted: HOSTED });
  assert.deepEqual(who(b), ['@cot', 'u-b', 'u-a']);
});

test('guilds: an earlier `at` on the same name never takes another guild off the board', () => {
  const orig = G('u-a', 'Night Shippers', at(2026, 12, 1)), attack = G('u-z', 'night shippers', at(2020, 1, 1));
  const b = Rules.guildBoard([orig, attack], [{ id: 'u-b', items: [gid(orig)] }], [], Q, { now: NOW, hosted: HOSTED });
  const g = b.find(x => x.founder === 'u-a');
  assert.ok(g, 'the original guild is still listed');
  assert.deepEqual(g.members.sort(), ['u-a', 'u-b']);
  // A backdated `at` doesn't move a guild up either: equal members rank by founder id, which no player writes.
  const b2 = Rules.guildBoard([G('u-b', 'Bee', at(2026, 12, 1)), G('u-a', 'Ay', at(2026, 12, 2))], [], [], Q, { now: NOW, hosted: HOSTED });
  assert.deepEqual(who(b2), ['@cot', 'u-a', 'u-b']);
});

test('guilds: a founded guild takes one of the five places, whichever came first', () => {
  const docs = ['a', 'b', 'c', 'd', 'e'].map((k, i) => G('u-' + k, 'Guild ' + k, at(2026, 12, 1, i)));
  const mine = G('u-me', 'My Own', at(2026, 12, 2));
  // Joined five, then founded one.
  const b = Rules.guildBoard([...docs, mine], [{ id: 'u-me', items: docs.map(gid) }], [], Q, { now: NOW, hosted: HOSTED });
  const inG = b.filter(g => g.members.includes('u-me'));
  assert.equal(inG.length, Rules.GUILD_MAX);
  assert.ok(inG.some(g => g.founder === 'u-me'), 'the guild you founded always counts');
  // Founded one, then joined five others (own guild listed in items too).
  const b2 = Rules.guildBoard([...docs, mine], [{ id: 'u-me', items: [gid(mine), '@cot', ...docs.map(gid)] }], [], Q, { now: NOW, hosted: HOSTED });
  assert.equal(b2.filter(g => g.members.includes('u-me')).length, Rules.GUILD_MAX);
  assert.equal(Rules.guildJoinRoom(true), Rules.GUILD_MAX - 1);
  assert.equal(Rules.guildJoinRoom(false), Rules.GUILD_MAX);
});

test('asks: a faded ask keeps its fields for the player’s own form, cleaned the same way', () => {
  const faded = { kinds: ['testers', 'nope', 'design'], note: 'Try my\n\napp', link: 'https://example.com/x', at: NOW - (Rules.ASK_DAYS + 5) * 864e5 };
  assert.equal(Rules.askOf(faded, { now: NOW }), null);
  assert.deepEqual(Rules.askDraft(faded), { kinds: ['testers', 'design'], note: 'Try my app', link: 'https://example.com/x' });
  assert.deepEqual(Rules.askDraft(null), { kinds: [], note: '', link: '' });
  assert.equal(Rules.askDraft({ kinds: ['testers'], link: 'javascript:alert(1)' }).link, '');
});

test('guilds: a hide is keyed by the founder, so a new `at` or a refounding stays hidden', () => {
  const docs = [G('u-a', 'Night Shippers', at(2026, 12, 1))];
  assert.equal(Rules.guildBoard(docs, [], [], Q, { now: NOW, hosted: HOSTED, hidden: ['u-a'] }).length, 1);
  const moved = [G('u-a', 'Night Shippers', at(2026, 12, 2, 5))];
  assert.equal(Rules.guildBoard(moved, [], [], Q, { now: NOW, hosted: HOSTED, hidden: ['u-a'] }).length, 1);
  assert.equal(Rules.guildBoard(moved, [], [], Q, { now: NOW, hosted: HOSTED, hidden: [] }).length, 2);
});

test('guilds: a member shows their recorded XP and level, capped at what their badges and secrets can be worth', () => {
  const players = [
    { id: 'u-bronze', xp: 25, badges: ['m1'], secret: [] }, // a bronze m1 from before self-reporting retired
    { id: 'u-owl', xp: 150, badges: ['m1'], secret: ['owl', 'bogus', 'owl'] }, // m1 judged + Night Owl
    { id: 'u-forger', xp: 999999, badges: ['m1'], secret: ['made-up'] },
    { id: 'u-junk', xp: 'lots', badges: ['m1'] },
  ];
  const b = Rules.guildBoard([], [{ id: 'u-bronze', items: ['@cot'] }, { id: 'u-owl', items: ['@cot'] }, { id: 'u-forger', items: ['@cot'] }, { id: 'u-junk', items: ['@cot'] }], players, Q, { now: NOW, hosted: HOSTED });
  const lv = Object.fromEntries(b[0].members.map((id, i) => [id, b[0].levels[i]]));
  assert.equal(b[0].xp, 25 + 150 + 100 + 0);
  assert.deepEqual(lv, { 'u-owl': 2, 'u-forger': 2, 'u-bronze': 1, 'u-junk': 1 });
});

test('guilds: the cap is applied across hidden guilds too, so hiding one never brings an over-cap membership onto the board', () => {
  const docs = ['a', 'b', 'c', 'd', 'e'].map((k, i) => G('u-' + k, 'Guild ' + k, at(2026, 12, 1, i)));
  const m = [{ id: 'u-me', items: ['@cot', ...docs.map(gid)] }]; // six items: the fifth player guild is over the cap
  const shown = Rules.guildBoard(docs, m, [], Q, { now: NOW, hosted: HOSTED });
  assert.equal(shown.find(g => g.founder === 'u-e').members.includes('u-me'), false);
  const hid = Rules.guildBoard(docs, m, [], Q, { now: NOW, hosted: HOSTED, hidden: ['u-a'] });
  assert.equal(hid.some(g => g.founder === 'u-a'), false);
  assert.equal(hid.find(g => g.founder === 'u-e').members.includes('u-me'), false);
});

test('guilds: guildFounder reads the founder out of a player guild id; hosted and malformed ids have none', () => {
  assert.equal(Rules.guildFounder('u-a.mwsm1'), 'u-a');
  assert.equal(Rules.guildFounder('u.with.dots.mwsm1'), 'u.with.dots');
  assert.equal(Rules.guildFounder('@cot'), null);
  assert.equal(Rules.guildFounder('nodot'), null);
  assert.equal(Rules.guildFounder('.x'), null);
  assert.equal(Rules.guildFounder(42), null);
});

test('guilds: a membership is bound to the guild name, so a founder can’t reuse an old id for a new guild', () => {
  const orig = G('u-a', 'Night Shippers', at(2026, 12, 1));
  const m = [{ id: 'u-b', items: [gid(orig)] }, { id: 'u-c', items: [gid(orig)] }];
  // Disbanded, then founded again by hand with the old time but a different name: the old members don't come along.
  const swap = Rules.guildBoard([{ ...orig, name: 'Pump Group' }], m, [], Q, { now: NOW, hosted: HOSTED });
  assert.deepEqual(swap.find(g => g.founder === 'u-a').members, ['u-a']);
  // The same name and time is the same guild, restored: its members are back.
  const same = Rules.guildBoard([{ ...orig, name: '  Night   Shippers ' }], m, [], Q, { now: NOW, hosted: HOSTED });
  assert.deepEqual(same.find(g => g.founder === 'u-a').members.sort(), ['u-a', 'u-b', 'u-c']);
  assert.equal(Rules.guildFounder(gid(orig)), 'u-a');
});

test('guilds: the id keeps the whole name, so a rename that folds the same still drops old members', () => {
  const orig = G('u-a', 'Therapist', at(2026, 12, 1));
  const m = [{ id: 'u-b', items: [gid(orig)] }];
  const renamed = Rules.guildBoard([{ ...orig, name: 'The rapist' }], m, [], Q, { now: NOW, hosted: HOSTED });
  assert.deepEqual(renamed.find(g => g.founder === 'u-a').members, ['u-a']);
  const recased = Rules.guildBoard([{ ...orig, name: '  Therapist ' }], m, [], Q, { now: NOW, hosted: HOSTED });
  assert.deepEqual(recased.find(g => g.founder === 'u-a').members.sort(), ['u-a', 'u-b']);
  // Dots and dashes in a name never confuse the founder.
  assert.equal(Rules.guildFounder(Rules.guildId('u.x', at(2026, 12, 1), 'A.B-C')), 'u.x');
});

test('guilds: names that end mid-emoji or hold lone surrogates never break the board', () => {
  const docs = [G('u-a', 'a'.repeat(39) + '\u{1F600}', at(2026, 12, 1)), G('u-b', 'Bad\uD800name', at(2026, 12, 1)), G('u-c', '\uDC00\uDC00', at(2026, 12, 1))];
  const b = Rules.guildBoard(docs, [], [], Q, { now: NOW, hosted: HOSTED });
  assert.deepEqual(who(b).sort(), ['@cot', 'u-a', 'u-b']);
  assert.equal(b.find(g => g.founder === 'u-a').name, 'a'.repeat(39) + '\u{1F600}'); // 40 characters, the emoji whole
  assert.equal(b.find(g => g.founder === 'u-b').name, 'Badname');
});

test('guilds: the id keeps compatibility characters and case, so x² and x2 are different guilds', () => {
  assert.notEqual(Rules.guildId('u-a', 1, 'x² builders'), Rules.guildId('u-a', 1, 'x2 builders'));
  assert.notEqual(Rules.guildId('u-a', 1, 'Night Shippers'), Rules.guildId('u-a', 1, 'night shippers'));
  assert.equal(Rules.guildId('u-a', 1, ' Night   Shippers '), Rules.guildId('u-a', 1, 'Night Shippers'));
});

test('guilds: a membership is bound to the guild line too, so a founder cannot change what members signed up for', () => {
  const orig = G('u-a', 'Night Shippers', at(2026, 12, 1), { line: 'Parents who build after bedtime.' });
  const m = [{ id: 'u-b', items: [gid(orig)] }];
  const edited = Rules.guildBoard([{ ...orig, line: 'Vote for my candidate.' }], m, [], Q, { now: NOW, hosted: HOSTED });
  assert.deepEqual(edited.find(g => g.founder === 'u-a').members, ['u-a']);
  const tidied = Rules.guildBoard([{ ...orig, line: '  Parents who build   after bedtime. ' }], m, [], Q, { now: NOW, hosted: HOSTED });
  assert.deepEqual(tidied.find(g => g.founder === 'u-a').members.sort(), ['u-a', 'u-b']);
  assert.equal(Rules.guildFounder(Rules.guildId('u.x', 1, 'A.B', 'c.d-e')), 'u.x');
});

test('guilds: a hyphen in the name or line can never make two guilds share an id', () => {
  assert.notEqual(Rules.guildId('u-a', 1, 'AB-CD', 'EF'), Rules.guildId('u-a', 1, 'AB', 'CD-EF'));
  const orig = G('u-a', 'AB-CD', at(2026, 12, 1), { line: 'EF' });
  const m = [{ id: 'u-b', items: [gid(orig)] }];
  const moved = Rules.guildBoard([{ ...orig, name: 'AB', line: 'CD-EF' }], m, [], Q, { now: NOW, hosted: HOSTED });
  assert.deepEqual(moved.find(g => g.founder === 'u-a').members, ['u-a']);
  assert.equal(Rules.guildFounder(Rules.guildId('u-x.y', 5, 'a-b.c', 'd-e')), 'u-x.y');
});

test('guilds: each founder gets a stable short tag, different for different founders', () => {
  assert.equal(Rules.founderTag('u-ann'), Rules.founderTag('u-ann'));
  assert.notEqual(Rules.founderTag('u-ann'), Rules.founderTag('u-bob'));
  assert.match(Rules.founderTag('u-ann'), /^[0-9a-z]{6}$/);
});

test('guilds: founder tags never collide among the founders shown; a clash falls back to the whole id', () => {
  assert.equal(Rules.founderTag('u-1wezm37'), Rules.founderTag('u-1doevrq')); // a real six-character clash
  const t = Rules.founderTags(['u-1wezm37', 'u-1doevrq', 'u-ann', 'u-ann']);
  assert.equal(t['u-1wezm37'], 'u-1wezm37');
  assert.equal(t['u-1doevrq'], 'u-1doevrq');
  assert.equal(t['u-ann'], Rules.founderTag('u-ann'));
  const many = Array.from({ length: 300000 }, (_, i) => 'u-' + i.toString(36));
  const all = Rules.founderTags(many);
  assert.equal(new Set(many.map(id => all[id])).size, many.length);
});

test('guilds: a stored guild id reads back as the founder, time, name and line it was made from', () => {
  const id = Rules.guildId('u-x.y', 1764720000000, 'AB-CD. %20', 'line-one.two');
  assert.deepEqual(Rules.guildIdParts(id), { founder: 'u-x.y', at: 1764720000000, name: 'AB-CD. %20', line: 'line-one.two' });
  assert.equal(Rules.guildIdParts('@chain-of-thought'), null);
  assert.equal(Rules.guildIdParts('u-a.zz-%E0%A4%A'), null);
  assert.equal(Rules.guildIdParts('nodot'), null);
});

test('help: a legacy self-reported badge cannot back a credit; only a pass Ada checked can', () => {
  const bronze = [{ id: 'u-a', badges: ['m1'], judged: [] }, { id: 'u-h', badges: [] }];
  assert.equal(Rules.helpCredits([{ id: 'u-a', items: [T('m1', ['u-h'], at(2026, 12, 10))] }], bronze, Q, { now: HNOW }).helpers.size, 0);
  const subs = [{ questId: 'm1', tier: 'claimed', at: at(2026, 11, 1) }, { questId: 'm2', tier: 'judged', verdict: 'pass', at: at(2026, 12, 1) }, { questId: 'm3', tier: 'judged', verdict: 'needs_more', at: at(2026, 12, 2) }];
  assert.deepEqual(Rules.judgedPasses(subs, Q), ['m2']);
});

test('help: the weekly cap uses UTC weeks, so every viewer counts the same credits', () => {
  // Sunday 23:00 UTC and Monday 01:00 UTC fall in different UTC weeks, whatever the local zone says
  const sun = Date.UTC(2026, 11, 13, 23), mon = Date.UTC(2026, 11, 14, 1);
  assert.notEqual(Rules.utcWeek(sun), Rules.utcWeek(mon));
  assert.equal(Rules.utcWeek(mon), Date.UTC(2026, 11, 14));
  const docs = ['u-a', 'u-b', 'u-c'].map(id => ({ id, items: [T('m1', ['u-h'], sun)] })).concat([{ id: 'u-d', items: [T('m1', ['u-h'], mon)] }]);
  assert.equal(Rules.helpCredits(docs, PL, Q, { now: HNOW }).helpers.get('u-h').count, 4);
});

test('guilds: a name that looks like a reserved or taken one is refused, whatever alphabet it is written in', () => {
  const b = Rules.guildBoard([{ id: 'u-a', name: 'Night Shippers', line: '', at: NOW }, { id: 'u-b', name: 'Ape', line: '', at: NOW }, { id: 'u-c', name: 'Illinois', line: '', at: NOW }], [], [], Q, {});
  assert.equal(b.length, 4);
  // Two alphabets: Cyrillic С and о; Greek Τ, ο and υ; Cyrillic а and е; Cherokee Ꮯ; Armenian ս; double-struck ℂ with Cyrillic а and Т.
  for (const n of ['Сhain of Thоught', 'Chain of Τhουght', 'Chаin of Thought', 'Night Shippеrs', 'ᏟHAIN OF THOUGHT', 'Chain of Thoսght', 'ℂhаin of Тhought']) assert.equal(Rules.guildNameFree(n, b), false, n);
  // One alphabet: Cyrillic, small and capital; Greek capitals; Lisu; Latin small capitals.
  for (const n of ['Аре', 'АРЕ', 'аре', 'ΑΡΕ', 'ꓮꓑꓰ', 'ᴀᴘᴇ', 'ɴɪɢʜᴛ ꜱʜɪᴘᴘᴇʀꜱ', 'ᴄʜᴀɪɴ ᴏꜰ ᴛʜᴏᴜɢʜᴛ']) assert.equal(Rules.guildNameFree(n, b), false, n);
  // Capital I, small l and the digit 1; a letter O and a zero; an invisible character; full-width letters.
  for (const n of ['lllinois', 'IIIinois', '1llinois', 'ILLINOIS', 'Chain 0f Thought', 'CHAlN OF THOUGHT', 'CHA1N OF THOUGHT', 'Cha1n of Thought', 'N1ght Shippers', 'A\u200Dpe', 'A\u034Fpe', 'Ap\u0332e', 'Night\u2014Shippers', 'Night \u0332Shippers', 'N|ght Sh|ppers', 'Ａｐｅ']) assert.equal(Rules.guildNameFree(n, b), false, n);
  // Only a match is refused: names in any alphabet, in two, or near a taken one stay free.
  for (const n of ['Ночные кодеры', 'Сова', 'Обʼєднання', 'Здоровʼя', 'Νίκη', 'Café Builders', '東京ビルダーズ', '東京 Builders', '서울 빌더', 'கட்டிடம்', 'بناة الليل', 'Apes', 'Аре Builders', 'Night Ships', 'Mail Room']) assert.equal(Rules.guildNameFree(n, b), true, n);
  assert.equal(Rules.guildNameFree('\u0301\u0302\u0303', b), false, 'marks alone are not a name');
  // Accents and vowel signs are part of a name.
  assert.equal(Rules.guildNameFree('கிக', Rules.guildBoard([{ id: 'u-t', name: 'கக', line: '', at: NOW }], [], [], Q, {})), true);
  assert.equal(Rules.guildNameFree('Cafe', Rules.guildBoard([{ id: 'u-d', name: 'Café', line: '', at: NOW }], [], [], Q, {})), true);
  // A guild saved by hand with a copy of the hosted name is never listed; one in its own alphabet is.
  const listed = name => Rules.guildBoard([{ id: 'u-x', name, line: '', at: NOW }], [], [], Q, {}).some(g => !g.hosted);
  for (const name of ['Cha1n of Thought', 'Сhain of Thоught', 'ᏟHAIN OF THOUGHT', 'СΗΑΙΝ OF ΤΗΟUGΗΤ', 'ᴄʜᴀɪɴ ᴏꜰ ᴛʜᴏᴜɢʜᴛ', 'ꓚꓧꓮꓲꓠ ꓳꓝ ꓔꓧꓳꓴꓖꓧꓔ']) assert.equal(listed(name), false, name);
  for (const name of ['Ночные кодеры', '東京 Builders', 'Chain of Boats']) assert.equal(listed(name), true, name);
});

test('the lookalike table is Unicode\'s, with its version, checksum and licence', () => {
  const fs = require('node:fs'), path = require('node:path'), core = path.join(__dirname, '..', 'core');
  const src = fs.readFileSync(path.join(core, 'confusables.js'), 'utf8'), table = require('../core/confusables.js');
  assert.match(src, /version 18\.0\.0, dated 2026-08-06/);
  assert.match(src, /SHA-256 6ed3ee967c9dfdf6677d563c9985182fbc50a2efb7d6059cd57b2e2ce18f5b92/);
  const rows = src.match(/const TABLE = `([^`]+)`/)[1];
  assert.equal(require('node:crypto').createHash('sha256').update(rows).digest('hex'), '193f6c52d1cf5a357672de5d6940e9cc97a6fbd842cafcdd4de72aa43da3549e', 'the table was edited by hand, or rebuilt: check scripts/confusables.py and update this');
  // The notice travels inside the one-file game, so it has to be in the script itself, whole.
  const words = t => t.replace(/^ \*/gm, '').replace(/\s+/g, ' ');
  assert.ok(words(src).includes(words(fs.readFileSync(path.join(core, 'confusables-LICENSE.txt'), 'utf8')).trim()));
  assert.ok(table.size > 2500, String(table.size));
  for (const [from, to] of [['а', 'a'], ['Н', 'H'], ['ꓮ', 'A'], ['I', 'l'], ['0', 'O'], ['m', 'rn'], ['ᴍ', 'rn'], ['ʜ', 'h'], ['н', 'h']]) assert.equal(table.get(from), to, from);
  // One pass is enough: nothing a character turns into turns into something else.
  for (const [from, to] of table) for (const c of to) assert.ok(!table.has(c), from + ' to ' + to);
});

test('guilds: a capital lookalike folds as it looks, so "CHAIΝ OF THOUGHT" (Greek capital Nu) is the reserved name', () => {
  const b = Rules.guildBoard([], [], [], Q, {});
  for (const n of ['CHAIΝ OF THOUGHT', 'СHAIN OF THOUGHT', 'CHAIN OF ТHOUGHT', 'CΗAIN OF THOUGHT']) assert.equal(Rules.guildNameFree(n, b), false, n);
  const im = Rules.guildBoard([{ id: 'u-x', name: 'CHAIΝ OF THOUGHT', line: '', at: NOW }], [], [], Q, {});
  assert.equal(im.some(g => !g.hosted), false);
});

test('guilds: a name wholly in another alphabet is fine, and its capital and small forms are the same name', () => {
  const b = Rules.guildBoard([{ id: 'u-a', name: 'Νίκη', line: '', at: NOW }], [], [], Q, {});
  assert.equal(b.some(g => g.name === 'Νίκη'), true, 'an all-Greek guild is listed');
  assert.equal(Rules.guildNameFree('ΝΊΚΗ', b), false, 'its capitals are the same name');
  assert.equal(Rules.guildNameFree('νίκη', b), false);
  assert.equal(Rules.guildNameFree('Νίκη Shippers', b), true, 'a name in two alphabets that copies nobody is free');
});

// The real quest files, for the recommended order.
const REAL = (() => { const fs = require('node:fs'), path = require('node:path'), root = path.join(__dirname, '..', 'quests'), out = [];
  for (const dir of fs.readdirSync(root)) for (const f of fs.readdirSync(path.join(root, dir)).sort()) if (f.endsWith('.json')) out.push(JSON.parse(fs.readFileSync(path.join(root, dir, f), 'utf8')));
  // The order the build loads them in: track folders in the game's order, as scripts/quests.py does.
  const T = ['maker', 'writer', 'founder', 'seller', 'show'];
  return out.sort((a, b) => T.indexOf(a.track) - T.indexOf(b.track)); })();
const walk = (quests, trackIds) => { const done = {}, seen = []; for (let q; (q = Rules.nextQuest(done, quests, trackIds));) { seen.push(q.id); done[q.id] = { verdict: 'pass' }; } return seen; };

test('next quest: every district’s tier 1 first, then tier 2, then tier 3, then side quests, then featured ones', () => {
  const T = ['maker', 'writer', 'founder', 'seller', 'show'];
  const order = walk(REAL, T);
  assert.deepEqual(order.slice(0, 5), ['m1', 'w1', 'f1', 's1', 'x1']);
  assert.deepEqual(order.slice(5, 10), ['m2', 'w2', 'f2', 's2', 'x2']);
  assert.deepEqual(order.slice(10, 14), ['m3', 'w3', 'f3', 'x3'], 'a sealed tier is skipped, never waited on');
  const side = REAL.filter(q => q.side).map(q => q.id), featured = REAL.filter(q => q.partner).map(q => q.id);
  assert.deepEqual(order.slice(14, 14 + side.length).sort(), [...side].sort());
  assert.deepEqual(order.slice(14 + side.length).sort(), [...featured].sort());
  assert.equal(order.length, REAL.filter(q => !q.future).length, 'every playable quest, once');
  assert.ok(!order.some(id => REAL.find(q => q.id === id).future), 'never a future quest');
});

test('next quest: only open, unfinished quests; Idea Jar is not the quest after Name Your Town', () => {
  const T = ['maker', 'writer', 'founder', 'seller', 'show'];
  assert.equal(Rules.nextQuest({}, REAL, T).id, 'm1');
  assert.equal(Rules.nextQuest({ m1: {} }, REAL, T).id, 'w1');
  // Finished out of order: the earliest open tier still comes first.
  assert.equal(Rules.nextQuest({ m1: {}, m2: {}, w1: {}, f1: {}, s1: {}, x1: {} }, REAL, T).id, 'w2');
  // Without a track list it reads the order the quests come in.
  assert.equal(Rules.nextQuest({ m1: {} }, REAL).id, 'w1');
  assert.equal(Rules.nextQuest(Object.fromEntries(REAL.map(q => [q.id, {}])), REAL), null);
  assert.equal(Rules.nextQuest({}, [{ id: 'z', track: 'maker', tier: 1, future: 'later' }]), null);
});

test('acts: open all five districts, then tier 2, then tier 3; sealed quests never block an act', () => {
  assert.deepEqual(Rules.act({}, REAL), { act: 1, done: 0, total: 5 });
  assert.deepEqual(Rules.act({ m1: {}, w1: {}, 'sq-map': {} }, REAL), { act: 1, done: 2, total: 5 });
  const tier = n => Object.fromEntries(REAL.filter(q => !q.side && !q.partner && q.tier <= n && !q.future).map(q => [q.id, {}]));
  assert.deepEqual(Rules.act(tier(1), REAL), { act: 2, done: 0, total: 5 });
  assert.deepEqual(Rules.act(tier(2), REAL), { act: 3, done: 0, total: 4 }, 'the Market’s tier 3 is sealed');
  assert.equal(Rules.act(tier(3), REAL), null);
});
