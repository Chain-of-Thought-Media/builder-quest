// The sample players in the web game: fictional, but they must play by the real rules.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Rules = require('../core/rules.js');

const root = path.join(__dirname, '..');
const Q = [];
for (const dir of fs.readdirSync(path.join(root, 'quests'))) {
  for (const f of fs.readdirSync(path.join(root, 'quests', dir))) if (f.endsWith('.json')) Q.push(JSON.parse(fs.readFileSync(path.join(root, 'quests', dir, f), 'utf8')));
}
const html = fs.readFileSync(path.join(root, 'web', 'src', 'index.html'), 'utf8');
const src = html.slice(html.indexOf('const SAMPLE_PLAYERS = ['), html.indexOf('const sampleOf ='));
const SAMPLE_PLAYERS = new Function(src + '; return SAMPLE_PLAYERS;')();

test('sample players exist and are marked as sample data', () => {
  assert.deepEqual(SAMPLE_PLAYERS.map(p => p.key), ['maya', 'dev', 'rosa']);
  for (const p of SAMPLE_PLAYERS) {
    assert.equal(p.subs.sample, true, `${p.key} subs carry the sample flag`);
    for (const s of p.subs) assert.match(s.id, /^sample-/);
  }
});

test('every sample pass is a judged pass on a real quest that was open when it was earned', () => {
  for (const p of SAMPLE_PLAYERS) {
    const done = {};
    for (const s of [...p.subs].sort((a, b) => a.at - b.at)) {
      const q = Q.find(x => x.id === s.questId);
      assert.ok(q && !q.future, `${p.key}: ${s.questId} is a playable quest`);
      assert.equal(s.tier, 'judged'); assert.equal(s.verdict, 'pass');
      assert.ok(Rules.isOpen(q, done, Q), `${p.key}: ${s.questId} was open when passed`);
      done[q.id] = s;
    }
    const d = Rules.derive(p.subs, Q, { suggested: 0 });
    assert.equal(Object.keys(d.done).length, p.subs.length, `${p.key}: every pass counts`);
  }
});

test("Maya's sample game shows a streak and more than one level", () => {
  const maya = SAMPLE_PLAYERS[0];
  assert.ok(Rules.weekStreak(maya.subs, Date.now()).weeks >= 2);
  assert.ok(Rules.derive(maya.subs, Q, {}).level >= 2);
});

test('no fictional example card shows a self-reported badge', () => {
  const ex = html.slice(html.indexOf('const EXAMPLES = ['), html.indexOf('const SAMPLE_PLAYERS'));
  assert.doesNotMatch(ex, /'claimed'/);
});

test('sample players earn no secret badges by accident', () => {
  for (const p of SAMPLE_PLAYERS) assert.equal(Rules.derive(p.subs, Q, {}).hidden.size, 0, p.key);
});
