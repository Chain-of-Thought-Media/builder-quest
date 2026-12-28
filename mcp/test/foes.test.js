// The battle map through the connector: foe names and states for a new, a mid-game and a finished player, read from
// the connector's own record, with the note that Ada's verdicts live in the web game. Reading the map changes nothing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { buildServer } from '../src/server.js';
import { createGame, TRACKS, Rules } from '../src/game.js';

const at = i => Date.UTC(2026, 11, 1) + i * 1000;
const pass = (questId, i) => ({ questId, tier: 'judged', verdict: 'pass', at: at(i) });
const LADDER = ['m1', 'm2', 'm3', 'w1', 'w2', 'w3', 'f1', 'f2', 'f3', 's1', 's2', 'x1', 'x2', 'x3'];
const NOTE = /Foe states come from this connector's own record, not from Ada's verdicts/;

async function connect(subs) {
  const progressFile = join(mkdtempSync(join(tmpdir(), 'bq-foes-')), 'progress.json');
  if (subs) writeFileSync(progressFile, JSON.stringify({ version: 1, subs }));
  const game = createGame({ progressFile });
  const server = buildServer(game, { token: '', cacheFile: '' });
  const client = new Client({ name: 'test', version: '0' });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(a), client.connect(b)]);
  const call = async (name, args = {}) => { const r = await client.callTool({ name, arguments: args }); return { text: r.content[0].text, isError: !!r.isError }; };
  return { game, call, progressFile };
}
// "- m1 · ... · foe: The Blank Page (facing)" -> { m1: 'The Blank Page (facing)' }
const foeTags = t => Object.fromEntries([...t.matchAll(/^- (\S+) · .* · foe: (.+)$/gm)].map(m => [m[1], m[2]]));

test('a new player: tier-1 foes facing, the next waiting, tier 4 sealed, nothing fallen', async () => {
  const { game, call, progressFile } = await connect();
  const c = game.campaign();
  assert.deepEqual(TRACKS.map(t => c.fronts[t].facing.name), ['The Blank Page', 'The Monotone Moth', 'The Jargon Fog', 'The Invisible Stall', 'Stage Fright']);
  assert.equal(c.fallen, 0); assert.equal(c.total, 14); assert.equal(c.won, false); assert.equal(c.source, 'local');

  const list = (await call('list_quests', { track: 'maker' })).text;
  assert.deepEqual(foeTags(list), {
    m1: 'The Blank Page (facing)', m2: 'The Someday Swamp (waiting behind the foe before it)',
    m3: 'The Busywork Golem (waiting behind the foe before it)', m4: 'The Empty Room (sealed until a later season)',
  });
  assert.match(list, NOTE);
  assert.doesNotMatch(list, /fallen\)/);
  const rows = game.list({});
  assert.deepEqual(rows.find(r => r.id === 'm1').foe, { id: 'm1', name: 'The Blank Page', state: 'facing', pending: false });
  for (const r of rows.filter(r => r.id.startsWith('sq-') || r.id.startsWith('p-'))) assert.equal(r.foe, null, r.id);

  const q = (await call('get_quest', { quest_id: 'm1' })).text;
  assert.match(q, /\nFoe: The Blank Page · facing \(in this connector's record\)\nTaunt: “Stare all you like\. I’m very good at staying exactly this empty\.”\nIts 3 shields are the checklist below/);
  assert.match(q, NOTE);
  assert.match(q, /Ada, the judge, checks for:\n- /, 'the checklist is still there');
  const sealed = (await call('get_quest', { quest_id: 'm4' })).text;
  assert.match(sealed, /Foe: The Empty Room · sealed until a later season/);

  const p = (await call('get_profile')).text;
  assert.match(p, /Battle map \(this connector's record\): 0 of 14 foes fallen\n- maker: 0 of 3 fallen · facing The Blank Page \(m1\)\n- writer: 0 of 3 fallen · facing The Monotone Moth \(w1\)\n- founder: 0 of 3 fallen · facing The Jargon Fog \(f1\)\n- seller: 0 of 2 fallen · facing The Invisible Stall \(s1\)\n- show: 0 of 3 fallen · facing Stage Fright \(x1\)\n/);
  assert.match(p, NOTE);
  assert.equal(existsSync(progressFile), false, 'reading the map writes nothing');
});

test('mid-game: foes fall only where the record says so, and work sent from here stays standing', async () => {
  const { game, call, progressFile } = await connect([pass('m1', 1), pass('w1', 2), pass('sq-map', 3)]);
  const r = await call('submit_work', { quest_id: 'm2', what_you_made: 'An idea jar at a link, with three ideas in it, and it drew the first one.' });
  assert.equal(r.isError, false);
  const before = readFileSync(progressFile, 'utf8');

  const maker = foeTags((await call('list_quests', { track: 'maker' })).text);
  assert.deepEqual(maker, {
    m1: 'The Blank Page (fallen)', m2: 'The Someday Swamp (facing, work packed for Ada)',
    m3: 'The Busywork Golem (waiting behind the foe before it)', m4: 'The Empty Room (sealed until a later season)',
  });
  const writer = foeTags((await call('list_quests', { track: 'writer' })).text);
  assert.deepEqual(writer, {
    w1: 'The Monotone Moth (fallen)', w2: 'The Inner Critic (facing)',
    w3: 'The Unsent Ghost (waiting behind the foe before it)', w4: 'The Crickets (sealed until a later season)',
  });
  const c = game.campaign();
  assert.deepEqual(TRACKS.map(t => c.fronts[t].facing.id), ['m2', 'w2', 'f1', 's1', 'x1']);
  assert.equal(c.fallen, 2, 'a side quest is a camp and fells no foe');

  const q = await game.get('m2');
  assert.deepEqual(q.foe, { id: 'm2', name: 'The Someday Swamp', state: 'facing', pending: true, taunt: 'Why build it today? Sink in. Someday is lovely this time of year.', shields: q.rubric, tries: 0, checks: null });
  assert.equal((await game.get('sq-map')).foe, null);
  assert.match((await call('get_quest', { quest_id: 'm2' })).text, /Foe: The Someday Swamp · facing, work packed for Ada \(in this connector's record\)/);
  assert.doesNotMatch((await call('get_quest', { quest_id: 'sq-map' })).text, /Foe:/);

  const p = (await call('get_profile')).text;
  assert.match(p, /2 of 14 foes fallen\n- maker: 1 of 3 fallen · facing The Someday Swamp \(m2\), work packed for Ada\n- writer: 1 of 3 fallen · facing The Inner Critic \(w2\)\n/);
  assert.equal(readFileSync(progressFile, 'utf8'), before, 'the read tools change no progress');
});

test('a finished player: every playable foe fallen, every front won, the sealed foes still sealed', async () => {
  const { game, call } = await connect(LADDER.map(pass));
  const c = game.campaign();
  assert.equal(c.fallen, 14); assert.equal(c.won, true);
  for (const t of TRACKS) { assert.equal(c.fronts[t].won, true, t); assert.equal(c.fronts[t].facing, null, t); }
  const tags = foeTags((await call('list_quests')).text);
  assert.equal(tags.m1, 'The Blank Page (fallen)');
  assert.equal(tags.x3, 'The Zombie Project (fallen)');
  assert.equal(tags.s3, 'The Stranger’s Shrug (sealed until a later season)');
  assert.deepEqual(Object.keys(tags).filter(id => !tags[id].endsWith('(fallen)')).sort(), ['f4', 'm4', 's3', 's4', 'w4', 'x4']);
  const p = (await call('get_profile')).text;
  assert.match(p, /14 of 14 foes fallen\. Every front is won\.\n- maker: 3 of 3 fallen · front won\n/);
  assert.match(p, /- show: 3 of 3 fallen · front won\n/);
});

test('a self-report after the cutoff fells no foe here either', async () => {
  const { game } = await connect([{ questId: 'm1', tier: 'claimed', verdict: 'claimed', at: Rules.BRONZE_RETIRED + 1 }]);
  assert.equal(game.campaign().fronts.maker.facing.id, 'm1');
});
