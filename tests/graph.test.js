// The side graph's records (core/graph.js): what goes in, what stays out, and that it counts what the page counts.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Rules = require('../core/rules.js');
const Graph = require('../core/graph.js');

const root = path.join(__dirname, '..');
const Q = [];
for (const dir of fs.readdirSync(path.join(root, 'quests'))) {
  for (const f of fs.readdirSync(path.join(root, 'quests', dir))) if (f.endsWith('.json')) Q.push(JSON.parse(fs.readFileSync(path.join(root, 'quests', dir, f), 'utf8')));
}
const NOW = Date.UTC(2026, 11, 10, 12);
const AT = NOW - 3600e3;
const SECRET = 'A private caption nobody should see in the graph';
const gid = Rules.guildId('ana', AT, 'Night Shippers', 'We ship after dark');
const hiddenGid = Rules.guildId('bo', AT, 'Hidden Club', 'gone');

function snapshot() {
  return {
    players: [
      { id: 'ana', badges: ['m1', 'w1'], judged: ['m1', 'w1'], xp: 999999, level: 50 }, // forged xp and level: must not count
      { id: 'bo', badges: ['m1', 'not-a-quest'], judged: ['m1'], xp: 100 },
      { id: 'cy', badges: [], xp: 0, name: 'Cyrus Longname' },
    ],
    guilds: [
      { id: '', name: 'Nobody', line: 'line of nobody', at: AT }, // no founder: must not fall back to the page's id
      { id: 'ana', name: 'Night Shippers', line: 'We ship after dark', at: AT },
      { id: 'bo', name: 'Hidden Club', line: 'gone', at: AT },
    ],
    members: [{ id: 'bo', items: [gid, '@chain-of-thought'] }, { id: 'cy', items: [hiddenGid] }],
    square: [
      { id: 'ana', items: [{ id: 'p1', questId: 'm1', caption: SECRET, link: 'https://example.com/secret', at: AT }, { id: 'p2', questId: 'w1', caption: 'hide me', at: AT }] },
      { id: 'bo', items: [{ id: 'r1', questId: 'm1', caption: 'my remix', at: AT, remixOf: { by: 'ana', id: 'p1' } }] },
      { id: 'cy', items: [{ id: 'x1', questId: 'm1', caption: 'no badge', at: AT }] }, // cy hasn't earned m1
    ],
    cheers: [{ id: 'bo', items: ['ana:p1'] }, { id: 'ana', items: ['ana:p1'] }], // a self-cheer never counts
    thanks: [
      { id: 'ana', items: [{ questId: 'm1', to: ['bo', 'ana'], at: AT }] }, // ana can't credit herself
      { id: 'cy', items: [{ questId: 'm1', to: ['ana'], at: AT }] }, // cy doesn't hold m1
    ],
    asks: [
      { id: 'bo', kinds: ['testers', 'mentor'], note: 'Secret note about my startup', link: 'https://example.com/note', at: AT },
      { id: 'cy', kinds: ['feedback'], note: 'stale', at: NOW - 90 * 86400e3 }, // faded
    ],
    hidden: { square: { keys: ['ana:p2'] }, guilds: { keys: ['bo'] } },
  };
}
const build = () => Graph.records(snapshot(), Q, { now: NOW });
const nodes = (recs, type) => recs.filter(r => r.type === type).map(r => r.data);
const edges = (recs, name) => recs.filter(r => r.edge === name).map(r => [r.from, r.to]);
const KEY = { Player: 'pid', Quest: 'qid', Guild: 'gid', Post: 'key', Credit: 'cid', Need: 'kind' };

test('every edge joins two nodes that exist, nodes come first, and no node is written twice', () => {
  const recs = build();
  const keys = new Set();
  let edgeSeen = false;
  for (const r of recs) {
    if (r.edge) { edgeSeen = true; continue; }
    assert.ok(!edgeSeen, 'a node after an edge');
    const k = r.type + ':' + r.data[KEY[r.type]];
    assert.ok(!keys.has(k), `duplicate ${k}`);
    keys.add(k);
  }
  const ends = { Earned: ['Player', 'Quest'], MemberOf: ['Player', 'Guild'], Founded: ['Player', 'Guild'], Posted: ['Player', 'Post'], About: ['Post', 'Quest'], RemixOf: ['Post', 'Post'], Cheered: ['Player', 'Post'], CreditFrom: ['Credit', 'Player'], CreditTo: ['Credit', 'Player'], CreditFor: ['Credit', 'Quest'], Seeks: ['Player', 'Need'] };
  for (const r of recs.filter(x => x.edge)) {
    assert.ok(ends[r.edge], `edge ${r.edge} is not in the schema`);
    assert.ok(keys.has(ends[r.edge][0] + ':' + r.from) && keys.has(ends[r.edge][1] + ':' + r.to), `${r.edge} ${r.from} -> ${r.to}`);
    assert.match(Graph.SCHEMA, new RegExp(`edge ${r.edge}: ${ends[r.edge][0]} -> ${ends[r.edge][1]}`));
  }
});

test('nothing a player wrote goes in: no captions, notes, links or names', () => {
  const raw = JSON.stringify(build());
  const text = raw + decodeURIComponent(raw); // an encoded copy counts too
  for (const s of [SECRET, 'hide me', 'my remix', 'Secret note', 'example.com', 'We ship after dark', 'Longname', 'line of nobody']) assert.ok(!text.includes(s), s);
});

test('standing counts only real quests: a forged xp or level never shows', () => {
  const p = Object.fromEntries(nodes(build(), 'Player').map(x => [x.pid, x]));
  const real = Rules.standing(snapshot().players, Q).get('ana');
  assert.equal(p.ana.badges, 2);
  assert.equal(p.ana.level, real.level);
  assert.ok(p.ana.level < 50);
  assert.equal(p.bo.badges, 1); // 'not-a-quest' is dropped
  assert.deepEqual(edges(build(), 'Earned').filter(e => e[0] === 'bo'), [['bo', 'm1']]);
});

test('guilds: hidden ones stay out, and founders are members', () => {
  const recs = build();
  const g = nodes(recs, 'Guild').map(x => x.gid);
  assert.deepEqual(g.sort(), ['@chain-of-thought', 'ana']); // keyed by founder: the page's id spells out the line
  assert.deepEqual(edges(recs, 'Founded'), [['ana', 'ana']]);
  assert.deepEqual(edges(recs, 'MemberOf').filter(e => e[1] === 'ana').map(e => e[0]).sort(), ['ana', 'bo']);
  assert.ok(!edges(recs, 'MemberOf').some(e => e[1] === 'bo'));
});

test('posts: hidden and unearned ones stay out; remixes and cheers from others link up', () => {
  const recs = build();
  assert.deepEqual(nodes(recs, 'Post').map(x => x.key).sort(), ['ana:p1', 'bo:r1']);
  assert.deepEqual(edges(recs, 'RemixOf'), [['bo:r1', 'ana:p1']]);
  assert.deepEqual(edges(recs, 'Cheered'), [['bo', 'ana:p1']]);
  assert.deepEqual(edges(recs, 'About').sort(), [['ana:p1', 'm1'], ['bo:r1', 'm1']]);
});

test('credits: only from a player who holds the quest, never to themselves', () => {
  const recs = build();
  assert.deepEqual(nodes(recs, 'Credit').map(x => x.cid), ['ana:m1']);
  assert.deepEqual(edges(recs, 'CreditTo'), [['ana:m1', 'bo']]);
  assert.deepEqual(edges(recs, 'CreditFrom'), [['ana:m1', 'ana']]);
  assert.deepEqual(edges(recs, 'CreditFor'), [['ana:m1', 'm1']]);
});

test('needs: only current asks, by kind', () => {
  const recs = build();
  assert.deepEqual(edges(recs, 'Seeks').sort(), [['bo', 'mentor'], ['bo', 'testers']]);
  assert.deepEqual(nodes(recs, 'Need').map(n => n.kind).sort(), ['mentor', 'testers']);
});

test('thanks and asks the page owner hid stay out', () => {
  const snap = snapshot();
  snap.hidden.thanks = { keys: ['ana'] };
  snap.hidden.asks = { keys: ['bo'] };
  const recs = Graph.records(snap, Q, { now: NOW });
  assert.deepEqual(nodes(recs, 'Credit'), []);
  assert.deepEqual(edges(recs, 'Seeks'), []);
  assert.deepEqual(nodes(recs, 'Need'), []);
});

test('helped counts people under the page\'s weekly cap, not every credit', () => {
  const by = ['p1', 'p2', 'p3', 'p4'];
  const snap = { players: [...by, 'helper'].map(id => ({ id, badges: ['m1'], judged: ['m1'], xp: 100 })), thanks: by.map(id => ({ id, items: [{ questId: 'm1', to: ['helper'], at: AT }] })) };
  const recs = Graph.records(snap, Q, { now: NOW });
  assert.equal(edges(recs, 'CreditTo').length, 4);
  assert.equal(nodes(recs, 'Player').find(p => p.pid === 'helper').helped, Rules.HELP_WEEK_CAP);
});

test('a player carries when their ask fades, and nothing when they are not asking', () => {
  const p = Object.fromEntries(nodes(build(), 'Player').map(x => [x.pid, x]));
  assert.equal(p.bo.asksUntil, new Date(AT + Rules.ASK_DAYS * 86400e3).toISOString());
  assert.equal(p.cy.asksUntil, ''); // faded
  const { asks } = snapshot(); // no player card: level 1, as on the guild board
  assert.deepEqual(nodes(Graph.records({ asks }, Q, { now: NOW }), 'Player').map(x => [x.pid, x.level]), [['bo', 1]]);
});

test('a post time no date can hold drops that post and its remix link, not the build', () => {
  const snap = snapshot();
  snap.square[0].items[0].at = -1e20;
  const recs = Graph.records(snap, Q, { now: NOW });
  assert.deepEqual(nodes(recs, 'Post').map(x => x.key), ['bo:r1']);
  assert.deepEqual(edges(recs, 'RemixOf'), []);
  assert.deepEqual(edges(recs, 'Cheered'), []);
});

test('an empty or partial snapshot still builds the quest catalogue and the hosted guild', () => {
  const recs = Graph.records({}, Q, { now: NOW });
  assert.equal(nodes(recs, 'Quest').length, Q.filter(q => !q.future).length);
  assert.deepEqual(nodes(recs, 'Guild').map(g => g.gid), ['@chain-of-thought']);
  assert.equal(nodes(recs, 'Player').length, 0);
});
