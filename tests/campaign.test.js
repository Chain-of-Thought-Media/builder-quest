const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const Rules = require('../core/rules.js');

const dir = path.join(__dirname, '..', 'quests');
const Q = fs.readdirSync(dir, { recursive: true }).filter(f => f.endsWith('.json')).map(f => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')));
const TRACKS = ['maker', 'writer', 'founder', 'seller', 'show'];
const at = i => Date.UTC(2026, 11, 1) + i * 1000;
const pass = (questId, i = 0, extra = {}) => ({ questId, tier: 'judged', verdict: 'pass', at: at(i), ...extra });
const miss = (questId, i = 0, checks) => ({ questId, tier: 'judged', verdict: 'needs_more', at: at(i), ...(checks ? { checks } : {}) });
const foe = (c, id) => Object.values(c.fronts).flatMap(f => f.foes).find(f => f.id === id);
const ladder = Q.filter(q => !q.side && !q.partner && !q.future);

test('a new campaign faces one foe per front, in ladder order', () => {
  const c = Rules.campaign([], Q, TRACKS);
  assert.deepEqual(TRACKS.map(t => c.fronts[t].facing), ['m1', 'w1', 'f1', 's1', 'x1']);
  assert.deepEqual(c.fronts.maker.foes.map(f => [f.id, f.state]), [['m1', 'facing'], ['m2', 'waiting'], ['m3', 'waiting'], ['m4', 'sealed']]);
  assert.equal(c.fallen, 0); assert.equal(c.total, ladder.length); assert.equal(c.won, false);
});

test('foe states agree with the quest gates at every step', () => {
  const subs = [];
  for (const q of [...ladder].sort((a, b) => a.tier - b.tier)) {
    const c = Rules.campaign(subs, Q, TRACKS), { done } = Rules.derive(subs, Q);
    for (const o of ladder) assert.equal(foe(c, o.id).state, done[o.id] ? 'fallen' : Rules.isOpen(o, done, Q) ? 'facing' : 'waiting', o.id);
    subs.push(pass(q.id, subs.length));
  }
});

test('a not-yet shows the last reading, and a pass or a malformed reading shows none', () => {
  const n = Q.find(q => q.id === 'm1').rubric.length;
  assert.deepEqual(foe(Rules.campaign([miss('m1', 2, Array(n).fill(false)), miss('m1', 1, Array(n).fill(true))], Q, TRACKS), 'm1').checks, Array(n).fill(false));
  assert.equal(foe(Rules.campaign([miss('m1', 1, [true, false, 'yes'])], Q, TRACKS), 'm1').checks[2], null);
  assert.equal(foe(Rules.campaign([miss('m1', 1, [true])], Q, TRACKS), 'm1').checks, null);
  const old = foe(Rules.campaign([miss('m1', 1)], Q, TRACKS), 'm1');
  assert.equal(old.checks, null); assert.equal(old.tries, 1);
  assert.equal(foe(Rules.campaign([miss('m1', 1, Array(n).fill(false)), pass('m1', 2)], Q, TRACKS), 'm1').checks, null);
});

test('future quests stay sealed and never block a victory', () => {
  const c = Rules.campaign(ladder.map((q, i) => pass(q.id, i)), Q, TRACKS);
  assert.equal(c.won, true);
  for (const t of TRACKS) assert.equal(c.fronts[t].won, true, t);
  for (const q of Q.filter(q => q.future)) assert.equal(foe(c, q.id).state, 'sealed');
});

test('side and featured quests are camps, never foes', () => {
  const c = Rules.campaign([pass('sq-map')], Q, TRACKS);
  for (const q of Q.filter(q => q.side || q.partner)) assert.equal(foe(c, q.id), undefined);
  assert.equal(c.camps.find(x => x.id === 'sq-map').done, true);
  assert.equal(c.camps.length, Q.filter(q => (q.side || q.partner) && !q.future).length);
  assert.equal(c.fallen, 0);
});

test('a self-report dated after the cutoff fells nothing', () => {
  const c = Rules.campaign([{ questId: 'm1', tier: 'claimed', verdict: 'claimed', at: Rules.BRONZE_RETIRED + 1 }], Q, TRACKS);
  assert.equal(foe(c, 'm1').state, 'facing');
});
