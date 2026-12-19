// The bestiary (web/src/bestiary.js): cards read from Rules.campaign, and a foe you haven't met keeps its secrets.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const Rules = require('../core/rules.js');

const src = f => fs.readFileSync(path.join(__dirname, '..', 'web', 'src', f), 'utf8');
const ctx = vm.createContext({});
// The page loads the shared core (core/foes.js, the roster) before its UI modules; load them in the same order here.
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'core', 'foes.js'), 'utf8'), ctx);
vm.runInContext(src('foes.js') + '\n' + src('bestiary.js') + '\n;globalThis.Foes = Foes; globalThis.Bestiary = Bestiary;', ctx);
const { Foes, Bestiary } = ctx;

const dir = path.join(__dirname, '..', 'quests');
const Q = fs.readdirSync(dir, { recursive: true }).filter(f => f.endsWith('.json')).map(f => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')));
const TRACKS = ['maker', 'writer', 'founder', 'seller', 'show'].map(id => ({ id, place: id, c: '--t-' + id }));
const ids = TRACKS.map(t => t.id);
const at = i => Date.UTC(2026, 11, 1) + i * 1000;
const pass = (questId, i) => ({ questId, tier: 'judged', verdict: 'pass', at: at(i) });
const miss = (questId, i) => ({ questId, tier: 'judged', verdict: 'needs_more', at: at(i) });
const view = subs => Bestiary.cards(Rules.campaign(subs, Q, ids), Q, TRACKS, Foes.of, Rules.derive(subs, Q).done);
const all = b => b.districts.flatMap(d => d.cards);
const ladder = Q.filter(q => !q.side && !q.partner);

test('a new player: twenty foes, the first tier faced, the rest hidden or sealed', () => {
  const b = view([]);
  assert.equal(all(b).length, 20);
  assert.equal(b.beaten, 0); assert.equal(b.total, 14); assert.equal(b.sealed, 6);
  assert.deepEqual(all(b).filter(c => c.state === 'facing').map(c => c.id), ['m1', 'w1', 'f1', 's1', 'x1']);
  assert.equal(all(b).filter(c => c.state === 'waiting').length, 9);
  assert.equal(all(b).find(c => c.id === 'm1').title, Q.find(q => q.id === 'm1').title);
});

test('waiting and sealed cards carry no name, title, taunt or weakness', () => {
  for (const subs of [[], [pass('m1', 0), pass('m2', 1)]]) {
    for (const c of all(view(subs)).filter(c => c.state === 'waiting' || c.state === 'sealed')) {
      assert.deepEqual(Object.keys(c).sort(), ['id', 'state'], c.id);
    }
  }
});

test('mid-game: counts by value, and tries are the not-yets before the win', () => {
  const b = view([miss('m1', 0), miss('m1', 1), pass('m1', 2), pass('w1', 3), miss('m2', 4)]);
  assert.equal(b.beaten, 2); assert.equal(b.total, 14);
  const m = b.districts.find(d => d.id === 'maker');
  assert.equal(m.fallen, 1); assert.equal(m.total, 3);
  const m1 = all(b).find(c => c.id === 'm1');
  assert.equal(m1.state, 'fallen'); assert.equal(m1.tries, 2);
  assert.equal(m1.name, Foes.of('m1').name); assert.equal(m1.taunt, Foes.of('m1').taunt); assert.equal(m1.parting, Foes.of('m1').fallen);
  assert.equal(all(b).find(c => c.id === 'w1').tries, 0);
  const m2 = all(b).find(c => c.id === 'm2');
  assert.equal(m2.state, 'facing'); assert.equal(m2.tries, 1);
  assert.equal(all(b).find(c => c.id === 'm3').state, 'waiting');
});

test('a finished game: every playable foe has fallen, the sealed ones stay sealed', () => {
  const subs = ladder.filter(q => !q.future).map((q, i) => pass(q.id, i));
  const b = view(subs);
  assert.equal(b.beaten, 14); assert.equal(b.total, 14);
  assert.deepEqual([...new Set(all(b).map(c => c.state))].sort(), ['fallen', 'sealed']);
  assert.equal(all(b).filter(c => c.state === 'sealed').length, 6);
});

test('a self-reported win from before Ada is marked as logged, not beaten on a try', () => {
  const old = { questId: 'm1', tier: 'claimed', verdict: 'pass', at: Date.UTC(2026, 0, 1) };
  const b = view([old, pass('w1', 1)]);
  assert.equal(all(b).find(c => c.id === 'm1').logged, true);
  assert.equal(all(b).find(c => c.id === 'w1').logged, false);
});
