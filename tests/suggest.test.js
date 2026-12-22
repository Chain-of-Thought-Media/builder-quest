// "What do you want to build today?": the instant quest suggestions shared by the web game and the connector.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Rules = require('../core/rules.js');
const { suggest, STARTERS } = require('../core/suggest.js');

const root = path.join(__dirname, '..');
const Q = [];
for (const dir of fs.readdirSync(path.join(root, 'quests'))) {
  for (const f of fs.readdirSync(path.join(root, 'quests', dir))) if (f.endsWith('.json')) Q.push(JSON.parse(fs.readFileSync(path.join(root, 'quests', dir, f), 'utf8')));
}
const byId = Object.fromEntries(Q.map(q => [q.id, q]));
const run = (text, mode, done = {}) => suggest({ text, mode, quests: Q, done, isOpen: q => Rules.isOpen(q, done, Q) });

test('every id the suggester names is a real quest', () => {
  const src = fs.readFileSync(path.join(root, 'core', 'suggest.js'), 'utf8');
  const ids = new Set([...src.matchAll(/'((?:[a-z]+-)?[a-z0-9-]+)'/g)].map(m => m[1]).filter(s => /^(sq-|p-|[mwfsx]\d$)/.test(s)));
  assert.ok(ids.size > 10);
  for (const id of ids) assert.ok(byId[id], `${id} is a quest`);
  for (const id of STARTERS) assert.equal(byId[id].tier, 1, `${id} is open on day one`);
});

test('quick first wins need nothing published: no starter asks for a link, a featured tool or a later season', () => {
  assert.ok(STARTERS.length >= 3);
  for (const id of STARTERS) {
    const q = byId[id];
    assert.ok(!q.link, `${id} needs no hosted page`);
    assert.ok(!q.partner && !q.future && q.tier === 1, `${id} is a day-one quest`);
  }
  assert.ok(!STARTERS.includes('sq-postcard'), 'Postcard Generator needs a published page');
});

test('no idea: three small first wins, all open on day one', () => {
  const r = run('', 'unsure');
  assert.equal(r.length, 3);
  for (const p of r) { assert.ok(Rules.isOpen(byId[p.id], {}, Q)); assert.equal(p.why, 'A quick first win'); }
  assert.deepEqual(run('zzz qqq', 'new').map(p => p.id), r.map(p => p.id), 'unmatched words fall back to the same starters');
});

test('an idea points at the quests that fit it, best fit first', () => {
  assert.equal(run('a podcast about local history').at(0).id, 'x1');
  assert.equal(run('sell candles on Etsy').at(0).id, 's1');
  assert.equal(run('competitors for my YouTube channel', 'grow').at(0).id, 'sq-rivals');
  assert.equal(run('who are the competitors for my startup').at(0).id, 'sq-rivals');
  assert.equal(run('a bedtime fantasy story').at(0).id, 'sq-bedtime');
  assert.equal(run('a bedtime story for my niece').at(0).id, 'sq-bedtime');
  for (const text of ['bedtime', 'a bedtime story about music']) assert.equal(run(text).at(0).id, 'sq-bedtime', text);
  assert.deepEqual(run('a bedtime song').map(p => p.id).slice(0, 2), ['p-suno', 'sq-bedtime'], 'a bedtime song is a song first');
  for (const text of ['a menu for my food cart', 'a little café', 'my market stall']) assert.equal(run(text).at(0).id, 'sq-menu', text);
  assert.equal(run('Grandma’s recipes').at(0).id, 'sq-recipe');
  assert.equal(run('a newsletter for my town').at(0).why, 'Fits “newsletter”');
});

test('never suggests a locked, finished or future quest', () => {
  const done = { x1: { verdict: 'pass' } };
  const r = run('my youtube channel and podcast', 'grow', done);
  assert.ok(!r.some(p => p.id === 'x1'), 'finished');
  assert.ok(r.some(p => p.id === 'x2'), 'x2 opens once x1 is done');
  for (const text of ['sell', 'newsletter subscribers', 'app users', 'business llc']) {
    for (const p of run(text, 'new')) {
      const q = byId[p.id];
      assert.ok(!q.future && Rules.isOpen(q, {}, Q), `${text} -> ${p.id}`);
    }
  }
});

test('a featured quest is never suggested unless the suggester names its id', () => {
  // A made-up featured quest the suggester doesn't name, so this holds whatever the launch set is.
  const P = [...Q, { id: 'p-example', track: 'maker', tier: 1, partner: 'Example', disclosure: 'Example tie.', title: 'Example', badge: 'Example', make: 'x', rubric: ['x'], prompt: 'x' }];
  const runP = (text, mode) => suggest({ text, mode, quests: P, done: {}, isOpen: q => Rules.isOpen(q, {}, P) });
  for (const text of ['', 'a startup', 'my business', 'a website', 'write a poem', 'grow my channel', 'compare claude and chatgpt']) {
    for (const mode of ['new', 'grow', 'unsure']) assert.ok(!runP(text, mode).some(p => p.id === 'p-example'), `${text}/${mode}`);
  }
  const game = run('a little game');
  assert.equal(game.at(0).id, 'm1');
  assert.ok(game.every(q => !q.id.startsWith('p-')));
  assert.equal(run('a song for my town').at(0).id, 'p-suno');
  // Naming a featured tool outright points at its quest first, even when a generic word matches too.
  // Whatever order the quests come in (the game, the hosted server and the tests each load them their own way).
  for (const quests of [Q, [...Q].reverse()]) {
    const r = text => suggest({ text, mode: 'new', quests, done: {}, isOpen: q => Rules.isOpen(q, {}, quests) });
    assert.equal(r('build an app with Lovable').at(0).id, 'p-lovable');
    assert.equal(r('build an app with Lovable to sell things to a friend').at(0).id, 'p-lovable');
    assert.equal(r('start a newsletter on Substack').at(0).id, 'p-substack');
    assert.equal(r('my substack').at(0).id, 'p-substack');
    assert.equal(r('a song made with suno for my shop').at(0).id, 'p-suno');
    // Several generic topics at once still don't outrank the tool the player named.
    assert.equal(r('I want to write a fantasy story on Substack').at(0).id, 'p-substack');
    assert.equal(r('I want to write a fantasy story and narrate it with ElevenLabs').at(0).id, 'p-elevenlabs');
  }
  // A newsletter with the newsletter quest still locked offers the open featured one.
  assert.ok(run('a newsletter').some(r => r.id === 'p-substack'));
  assert.equal(run('a radio ad with a funny voice').at(0).id, 'p-elevenlabs');
  assert.equal(run('compare claude and chatgpt').at(0).id, 'sq-taste');
});

test('when everything is done there is nothing to suggest', () => {
  const done = Object.fromEntries(Q.map(q => [q.id, true]));
  assert.deepEqual(run('anything', 'new', done), []);
});

test('each featured quest that asks for a link names the thing made with the tool, so the judge can’t pass a description', () => {
  // On the Air needs the voiceover itself, not just the voice's name.
  assert.match(byId['p-elevenlabs'].rubric[0], /link to the voiceover you made with ElevenLabs/);
  assert.ok(!byId['p-elevenlabs'].rubric.some(r => /name of the voice/i.test(r)));
  for (const q of Q.filter(q => q.partner && q.link)) assert.ok(q.rubric.some(r => /\blink\b/i.test(r)), q.id);
});

test('the newer side quests come up when the player asks for what they make', () => {
  for (const [text, id] of [
    ['an auction for my old mug', 'sq-auction'], ['a silent auction for our school', 'sq-auction'],
    ['an FAQ for my shop', 'sq-faq'], ['an onboarding email for new customers', 'sq-welcome'],
    ['a demo of my app', 'sq-demo'], ['a time capsule letter', 'sq-capsule'],
    ['the biggest risks for my startup', 'sq-premortem'], ['an MVP for my idea', 'sq-whittle'],
  ]) assert.equal(run(text).at(0).id, id, text);
  // Broad ideas still start on the ladder.
  for (const [text, id] of [['sell candles on Etsy', 's1'], ['sell candles on eBay', 's1'], ['a startup', 'f1'], ['a youtube video', 'x1'], ['write a story about failure', 'w1']]) assert.equal(run(text).at(0).id, id, text);
});
