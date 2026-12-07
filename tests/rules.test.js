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
