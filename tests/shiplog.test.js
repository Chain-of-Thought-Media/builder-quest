const test = require('node:test');
const assert = require('node:assert');
const ShipLog = require('../core/shiplog.js');
const studio = require('../studios/chain-of-thought.json');

const S = { ships: [
  { id: 'ep-a', date: '2026-11-16', kind: 'episode', title: 'Newest', link: 'https://share.transistor.fm/s/a', source: 'feed' },
  { id: 'm-site', date: '2025-06-01', kind: 'launch', title: 'Site', link: 'https://example.com/', source: 'manual' },
  { id: 'ep-b', date: '2026-11-01', kind: 'episode', title: 'Older', link: 'https://share.transistor.fm/s/b', source: 'feed' },
  { id: 'ep-x', date: '2026-11-10', kind: 'episode', title: 'Bad link', link: 'javascript:alert(1)', source: 'feed' },
  { id: 'ep-y', date: 'soon', kind: 'episode', title: 'Bad date', link: 'https://x.y/', source: 'feed' },
  { id: 'm-t', date: '2026-11-02', kind: 'tweet', title: 'Unknown kind', link: 'https://x.y/', source: 'manual' },
  { id: 'm-h', date: '2026-11-03', kind: 'launch', title: 'No host', link: 'https://?missing-host', source: 'manual' },
] };

test('entries: only renderable ones, newest first', () => {
  assert.deepStrictEqual(ShipLog.entries(S).map(s => s.id), ['ep-a', 'ep-b', 'm-site']);
  assert.deepStrictEqual(ShipLog.entries(null), []);
  assert.deepStrictEqual(ShipLog.entries({ ships: 'nope' }), []);
});

test('summary: counts per kind, first and last date, last 30 days', () => {
  const sm = ShipLog.summary(S, '2026-11-25');
  assert.deepStrictEqual(sm, { total: 3, by: { episode: 2, launch: 1, release: 0 }, first: '2025-06-01', last: '2026-11-16', recent: 2 });
  assert.strictEqual(ShipLog.summary(S, '2026-12-17').recent, 0);
  assert.strictEqual(ShipLog.summary(S, '2026-11-15').recent, 1); // a future-dated entry is not "recent"
});

test('byYear groups newest year first', () => {
  assert.deepStrictEqual(ShipLog.byYear(S).map(([y, l]) => [y, l.length]), [['2026', 2], ['2025', 1]]);
});

test('the committed Chain of Thought log renders every entry', () => {
  assert.strictEqual(ShipLog.entries(studio).length, studio.ships.length);
  assert.ok(studio.ships.length > 0);
});
