// The shared foe roster (core/foes.js): names for exactly the ladder quests, read with Rules.campaign() the way the
// web game and the connector both read it.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Rules = require('../core/rules.js');
const FoeRoster = require('../core/foes.js');

const dir = path.join(__dirname, '..', 'quests');
const Q = fs.readdirSync(dir, { recursive: true }).filter(f => f.endsWith('.json')).map(f => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')));
const TRACKS = ['maker', 'writer', 'founder', 'seller', 'show'];
const at = i => Date.UTC(2026, 11, 1) + i * 1000;
const pass = (questId, i) => ({ questId, tier: 'judged', verdict: 'pass', at: at(i) });
// Every foe on the map as [quest id, name, state], front by front.
const roll = subs => { const c = Rules.campaign(subs, Q, TRACKS); return TRACKS.flatMap(t => c.fronts[t].foes.map(f => [f.id, FoeRoster.of(f.id).name, f.state])); };
const facing = subs => { const c = Rules.campaign(subs, Q, TRACKS); return TRACKS.map(t => c.fronts[t].facing && FoeRoster.of(c.fronts[t].facing).name); };

test('the roster names exactly the ladder quests, and nothing else resolves', () => {
  const ladder = Q.filter(q => !q.side && !q.partner).map(q => q.id).sort();
  assert.deepEqual([...FoeRoster.ids()].sort(), ladder);
  for (const q of Q.filter(q => q.side || q.partner)) assert.equal(FoeRoster.of(q.id), null, q.id);
  for (const id of ['nope', '', null, undefined, 'toString', '__proto__', 'hasOwnProperty']) assert.equal(FoeRoster.of(id), null);
  assert.deepEqual(FoeRoster.of('m1'), { id: 'm1', name: 'The Blank Page', taunt: 'Stare all you like. I’m very good at staying exactly this empty.' });
  assert.ok(Object.isFrozen(FoeRoster.of('m1')));
  assert.equal(FoeRoster.of('m1'), FoeRoster.of('m1'));
});

test('a new player faces the five tier-1 foes; the rest wait or stay sealed', () => {
  assert.deepEqual(facing([]), ['The Blank Page', 'The Monotone Moth', 'The Jargon Fog', 'The Invisible Stall', 'Stage Fright']);
  assert.deepEqual(roll([]), [
    ['m1', 'The Blank Page', 'facing'], ['m2', 'The Someday Swamp', 'waiting'], ['m3', 'The Busywork Golem', 'waiting'], ['m4', 'The Empty Room', 'sealed'],
    ['w1', 'The Monotone Moth', 'facing'], ['w2', 'The Inner Critic', 'waiting'], ['w3', 'The Unsent Ghost', 'waiting'], ['w4', 'The Crickets', 'sealed'],
    ['f1', 'The Jargon Fog', 'facing'], ['f2', 'The Mirage', 'waiting'], ['f3', 'The Dread of No', 'waiting'], ['f4', 'The Paper Kraken', 'sealed'],
    ['s1', 'The Invisible Stall', 'facing'], ['s2', 'The Underpricer', 'waiting'], ['s3', 'The Stranger’s Shrug', 'sealed'], ['s4', 'The Once-Only Ghost', 'sealed'],
    ['x1', 'Stage Fright', 'facing'], ['x2', 'The Perfectionist', 'waiting'], ['x3', 'The Zombie Project', 'waiting'], ['x4', 'The Hush', 'sealed'],
  ]);
});

test('mid-game: passed quests fell their foes and the next ones step up', () => {
  const subs = [pass('m1', 1), pass('m2', 2), pass('w1', 3), pass('sq-map', 4), { questId: 'f1', tier: 'judged', verdict: 'needs_more', at: at(5) }];
  assert.deepEqual(facing(subs), ['The Busywork Golem', 'The Inner Critic', 'The Jargon Fog', 'The Invisible Stall', 'Stage Fright']);
  const states = Object.fromEntries(roll(subs).map(([id, , s]) => [id, s]));
  assert.deepEqual(states, {
    m1: 'fallen', m2: 'fallen', m3: 'facing', m4: 'sealed', w1: 'fallen', w2: 'facing', w3: 'waiting', w4: 'sealed',
    f1: 'facing', f2: 'waiting', f3: 'waiting', f4: 'sealed', s1: 'facing', s2: 'waiting', s3: 'sealed', s4: 'sealed',
    x1: 'facing', x2: 'waiting', x3: 'waiting', x4: 'sealed',
  });
});

test('a finished player has felled every foe but the sealed ones', () => {
  const subs = Q.filter(q => !q.side && !q.partner && !q.future).map((q, i) => pass(q.id, i));
  assert.deepEqual(facing(subs), [null, null, null, null, null]);
  const sealed = roll(subs).filter(([, , s]) => s !== 'fallen');
  assert.deepEqual(sealed, [['m4', 'The Empty Room', 'sealed'], ['w4', 'The Crickets', 'sealed'], ['f4', 'The Paper Kraken', 'sealed'], ['s3', 'The Stranger’s Shrug', 'sealed'], ['s4', 'The Once-Only Ghost', 'sealed'], ['x4', 'The Hush', 'sealed']]);
  assert.equal(Rules.campaign(subs, Q, TRACKS).won, true);
});

test('the build inlines the roster with the rest of the shared core', () => {
  const build = fs.readFileSync(path.join(__dirname, '..', 'scripts', 'build.py'), 'utf8');
  assert.match(build, /ROOT \/ "core" \/ "foes\.js"/);
});
