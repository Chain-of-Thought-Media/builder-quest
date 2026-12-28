// A first-time player's agent, from zero: what each tool tells it, and what it says when the input is wrong.
// Assertions are on exact text, because the text is the interface an agent reads.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { buildServer } from '../src/server.js';
import { createGame } from '../src/game.js';
const Handoff = createRequire(import.meta.url)('../../core/handoff.js');

const PASTE = 'choose "Paste a code" on the map (or "Paste from your agent" under "Bring your own agent")';
const OPEN = "open the Builder Quest web game (wherever they play it; ask them if you don't know)";

async function connect() {
  const progressFile = join(mkdtempSync(join(tmpdir(), 'bq-first-')), 'progress.json');
  const server = buildServer(createGame({ progressFile }), { token: '', cacheFile: '' });
  const client = new Client({ name: 'first-run', version: '0' });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(a), client.connect(b)]);
  const raw = (name, args = {}) => client.callTool({ name, arguments: args });
  const call = async (name, args = {}) => { const r = await raw(name, args); return { text: r.content[0].text, isError: !!r.isError, content: r.content }; };
  return { client, call, progressFile };
}

test('the instructions say where the code goes and that no tool awards anything', async () => {
  const { client } = await connect();
  const ins = client.getInstructions();
  assert.ok(ins.includes(`Give the player the whole code. They ${OPEN}, ${PASTE}, paste it, open the quest and send it to Ada, the judge, who checks it there.`));
  assert.ok(ins.includes('No tool here awards a badge or XP, so never tell the player they earned one because a tool succeeded.'));
  assert.ok(ins.includes("the player's real badges, XP and level are in the web game"));
  for (const t of ['build_line', 'build_log']) assert.ok(ins.includes(t), t);
});

test('every tool description says when to call it, and none promises a reward', async () => {
  const { client } = await connect();
  const { tools } = await client.listTools();
  const by = Object.fromEntries(tools.map(t => [t.name, t]));
  assert.match(by.suggest_quests.description, /Use this first when a player connects/);
  assert.match(by.list_quests.description, /Use it when the player wants to browse or you need an id/);
  assert.match(by.get_quest.description, /Call it once the player has picked a quest/);
  assert.match(by.submit_work.description, /^Call this when the player has finished the work for a quest\./);
  assert.match(by.submit_work.description, /It sends the work nowhere and awards nothing/);
  assert.match(by.build_line.description, /^Call this after the player or an agent ships something/);
  assert.match(by.build_log.description, /^Call this when the player wants what they and their agents shipped to show in the game/);
  assert.match(by.get_profile.description, /don't report what this shows as their progress there/);
  assert.equal(by.submit_work.title, 'Pack finished work for Ada, the judge'); // it sends the work nowhere, so the title doesn't say "Send"
  // Tool names and inputs a client may already use stay the same.
  assert.deepEqual(Object.keys(by.submit_work.inputSchema.properties), ['quest_id', 'what_you_made', 'link', 'proof', 'agent']);
  assert.deepEqual(by.submit_work.inputSchema.required, ['quest_id', 'what_you_made']);
  assert.deepEqual(by.get_quest.inputSchema.required, ['quest_id']);
});

test('submit_work says what the player does next, and that nothing was sent or earned', async () => {
  const { call } = await connect();
  const r = await call('submit_work', { quest_id: 'm1', what_you_made: 'Named my town Marrowmere; the sign says come for the fog.' });
  assert.equal(r.isError, false);
  const lines = r.text.split('\n');
  assert.equal(lines[0], 'Packed for Ada: Name Your Town (quest id m1). Nothing has been sent or earned yet.');
  assert.equal(lines[1], `Give the player the whole code below, exactly as it is. Next, they ${OPEN}, ${PASTE}, paste the code, open the quest, check the work and send it to Ada. She judges it there; nothing is earned until she passes it.`);
  assert.equal(lines[2], 'If she says not yet, the player can copy her notes back to you: help them fix what is missing, then call submit_work again.');
  assert.equal(lines[3], '');
  assert.match(lines[4], /^BQ1\.[A-Za-z0-9_-]+$/); // the code alone on the last line
  assert.equal(lines.length, 5);
  assert.doesNotMatch(r.text, /\b(earned|you got|you have) (the|a) badge\b/i);
});

test('with BUILDER_QUEST_URL set, the next step names the game\'s address', async () => {
  process.env.BUILDER_QUEST_URL = 'https://game.example';
  try {
    const { buildServer: fresh } = await import(`../src/server.js?url=${Date.now()}`);
    const progressFile = join(mkdtempSync(join(tmpdir(), 'bq-first-')), 'progress.json');
    const server = fresh(createGame({ progressFile }), { token: '', cacheFile: '' });
    const client = new Client({ name: 'first-run', version: '0' });
    const [a, b] = InMemoryTransport.createLinkedPair();
    await Promise.all([server.connect(a), client.connect(b)]);
    const r = await client.callTool({ name: 'submit_work', arguments: { quest_id: 'm1', what_you_made: 'Named my town Marrowmere; the sign says come for the fog.' } });
    assert.match(r.content[0].text, /Next, they open https:\/\/game\.example, choose "Paste a code"/);
  } finally { delete process.env.BUILDER_QUEST_URL; }
});

test('submit_work explains bad or thin input in words an agent can act on, and makes no code', async () => {
  const { call, progressFile } = await connect();
  const thin = await call('submit_work', { quest_id: 'm1', what_you_made: '  done  ' });
  assert.equal(thin.isError, true);
  assert.equal(thin.text, 'what_you_made is too short for Ada to judge (4 characters; she needs at least 15). Put the work itself in it: the text the player wrote, or what was built and how it meets each checklist item. "Done" is not enough. No code was made.');
  const link = await call('submit_work', { quest_id: 'm1', what_you_made: 'Named my town Marrowmere today', link: 'example.com/town' });
  assert.equal(link.isError, true);
  assert.equal(link.text, 'link must be a full web address starting with https://, like https://example.com/my-page; "example.com/town" isn\'t one. Leave link out if the work isn\'t online. No code was made.');
  const missing = await call('submit_work', { quest_id: 'm1' });
  assert.equal(missing.isError, true);
  assert.match(missing.text, /what_you_made is required: the work itself, or what was built and how it meets each checklist item/);
  const future = await call('submit_work', { quest_id: 's3', what_you_made: 'I sold a thing to a stranger today' });
  assert.equal(future.text, 'First Sale to a Stranger can\'t be submitted yet: Proven with Stripe, Shopify or Gumroad in Season 1. No code was made. Pick an open quest with suggest_quests.');
  // Links that start https:// but aren't URLs with a host are refused, as zod's .url() refused them before.
  const broken = [];
  for (const bad of ['https://:443', 'https://', 'https://exa mple.com', 'http://example.com']) {
    const r = await call('submit_work', { quest_id: 'm1', what_you_made: 'Named my town Marrowmere today', link: bad });
    assert.equal(r.isError, true, bad);
    assert.match(r.text, /^link must be a full web address starting with https:\/\//, bad);
    broken.push(r);
  }
  for (const r of [thin, link, missing, future, ...broken]) assert.doesNotMatch(r.text, /BQ1\./);
  assert.equal(existsSync(progressFile), false); // nothing recorded for a refused submission
  // An empty link is the same as no link.
  const blank = await call('submit_work', { quest_id: 'm1', what_you_made: 'Named my town Marrowmere today', link: '  ' });
  assert.equal(blank.isError, false);
  assert.equal(Handoff.decode(blank.text).link, '');
});

test('submit_work says when the work was too long for one code', async () => {
  const { call } = await connect();
  const work = 'A line of villager dialogue. '.repeat(160).trim(); // 4639 characters
  const r = await call('submit_work', { quest_id: 'w1', what_you_made: work });
  assert.equal(r.isError, false);
  assert.match(r.text, /^Note: the work was 4639 characters and the code keeps the first 4000\. Put the full work online and call submit_work again with link, or trim it\.$/m);
  assert.equal(Array.from(Handoff.decode(r.text).work).length, 4000);
  const short = await call('submit_work', { quest_id: 'w1', what_you_made: 'Five lines of dialogue for a villager who hums.' });
  assert.doesNotMatch(short.text, /^Note:/m);
});

test('a locked quest names the quest that opens it', async () => {
  const { call } = await connect();
  const q = await call('get_quest', { quest_id: 'm2' });
  assert.match(q.text, /^Idea Jar \(quest id m2\) · badge: Jar Keeper · status: locked$/m);
  assert.match(q.text, /^Locked: the web game opens it once Ada passes m1 · Name Your Town\. Start there, unless the player has already passed it in the web game \(this connector never hears Ada's verdicts\)\.$/m);
  const w3 = await call('get_quest', { quest_id: 'w3' });
  assert.match(w3.text, /once Ada passes w2 · Publish a Poem\./);
  assert.doesNotMatch((await call('get_quest', { quest_id: 'm1' })).text, /Locked:/);
});

test('get_quest accepts any case, stray spaces or the exact title, and a miss says what an id looks like', async () => {
  const { call, progressFile } = await connect();
  for (const id of ['M1', ' m1 ', 'Name Your Town', 'name your town']) {
    const r = await call('get_quest', { quest_id: id });
    assert.equal(r.isError, false, id);
    assert.match(r.text, /^Name Your Town \(quest id m1\) · badge: Town Founder · status: open\n/, id);
  }
  assert.match((await call('get_quest', { quest_id: 'Tiny Garden Tracker' })).text, /quest id sq-garden/);
  const miss = await call('get_quest', { quest_id: 'nope' });
  assert.equal(miss.isError, true);
  assert.equal(miss.text, 'No quest called "nope". Quest ids look like m1, w1 or sq-garden: call suggest_quests to pick one for the player, or list_quests to see every id.');
  const near = await call('get_quest', { quest_id: 'garden' });
  assert.equal(near.text, 'No quest called "garden". Did you mean sq-garden (Tiny Garden Tracker)? Quest ids look like m1, w1 or sq-garden: call suggest_quests to pick one for the player, or list_quests to see every id.');
  // Object keys are not quest ids: both tools refuse them with the ordinary miss, not a crash, and record nothing.
  for (const id of ['constructor', '__proto__', 'toString', 'hasOwnProperty', 'valueOf']) {
    const miss = `No quest called "${id}". Quest ids look like m1, w1 or sq-garden: call suggest_quests to pick one for the player, or list_quests to see every id.`;
    const g = await call('get_quest', { quest_id: id });
    assert.deepEqual([g.isError, g.text], [true, miss], id);
    const s = await call('submit_work', { quest_id: id, what_you_made: 'Something long enough to judge here' });
    assert.deepEqual([s.isError, s.text], [true, miss], id);
  }
  assert.equal(existsSync(progressFile), false);
  const none = await call('get_quest', {});
  assert.equal(none.isError, true);
  assert.match(none.text, /quest_id is required: an id such as m1 or sq-garden, from suggest_quests or list_quests/);
  // A title works for submit_work too, and the code carries the real id.
  const sub = await call('submit_work', { quest_id: 'Name Your Town', what_you_made: 'Named my town Marrowmere; the sign says hello.' });
  assert.equal(Handoff.decode(sub.text).questId, 'm1');
});

test('a coming quest says it cannot be played here and what to do instead', async () => {
  const { call } = await connect();
  const r = await call('get_quest', { quest_id: 's3' });
  const [head, foe] = r.text.split('\n\n');
  assert.equal(head, 'First Sale to a Stranger (quest id s3, badge: First Dollar) · status: coming\nProven with Stripe, Shopify or Gumroad in Season 1. It can\'t be played or packed for Ada through this connector yet. Call suggest_quests to pick an open quest.');
  assert.match(foe, /^Foe: The Stranger’s Shrug · sealed until a later season \(in this connector's record\)\n/); // the battle map's sealed foe (#37)
});

test('get_quest ends with the exact next call', async () => {
  const { call } = await connect();
  const t = (await call('get_quest', { quest_id: 'w1' })).text;
  assert.ok(t.endsWith('\nWhen the player has made it, call submit_work with quest_id "w1" and the work itself. Pass any GitHub pull request, commit or release that holds the work as proof. It returns a code for the Builder Quest web game, where Ada judges it against the checklist above. Nothing is earned before she passes it.'));
});

test('list_quests says XP is what a pass is worth and that status is only the local record', async () => {
  const { call } = await connect();
  const lines = (await call('list_quests', { track: 'maker' })).text.split('\n');
  assert.equal(lines[0], `${lines.filter(l => l.startsWith('- ')).length} quests. The XP and badge are what Ada's pass is worth; nothing here awards them. Status is the connector's own record, which never hears Ada's verdicts: a quest the player has already passed in the web game can still show open or locked here.`);
  assert.equal(lines[1], '- m1 · Name Your Town (maker, tier 1) · open · worth 100 XP · badge: Town Founder · foe: The Blank Page (facing)');
  assert.equal(lines.at(-1), 'Next: get_quest with an id for its checklist and starter prompt.');
  const bad = await call('list_quests', { track: 'Maker' });
  assert.equal(bad.isError, true);
  assert.match(bad.text, /track must be one of: maker, writer, founder, seller, show/);
});

test('suggest_quests ends with a reminder that it reads only the local record', async () => {
  const { call } = await connect();
  const lines = (await call('suggest_quests', {})).text.split('\n');
  assert.equal(lines[0], 'Quests to start with, best first. Ask the player which one appeals, then call get_quest with its id (the part before the first ·).');
  assert.equal(lines.at(-1), "Picked from the connector's own record. If the player has already passed one of these in the web game, offer another.");
});

test('get_profile never reads as the player\'s progress in the game', async () => {
  const { call } = await connect();
  assert.equal((await call('get_profile')).text.split('\nBattle map (')[0], [
    "This connector's own record. It never hears Ada's verdicts, so the player's real badges, XP and level are in the Builder Quest web game.",
    'No badges or XP recorded here. Badges and XP are earned in the web game when Ada passes the work.',
    'No codes packed here yet. When the player finishes a quest, submit_work makes one.',
  ].join('\n'));
  await call('submit_work', { quest_id: 'm1', what_you_made: 'Named my town Marrowmere; the sign says hello.' });
  await call('submit_work', { quest_id: 'w1', what_you_made: 'Five lines of dialogue for a villager who hums.' });
  await call('submit_work', { quest_id: 'm1', what_you_made: 'Named my town Marrowmere; the sign now says hi.' });
  const p = (await call('get_profile')).text;
  assert.match(p, /^Codes packed here: 3 \(latest: m1 · Name Your Town, w1 · Villager Hello\)\. Each counts only once the player pastes it into the web game and Ada passes it\.$/m);
  assert.match(p, /^No badges or XP recorded here\./m);
  assert.doesNotMatch(p, /Level \d/); // a level here would read as theirs
});

test('build_line keeps the line alone in its first block and says where it goes', async () => {
  const { call } = await connect();
  const r = await call('build_line', { link: 'https://github.com/o/r/pull/5', state: 'merged', how: 'paired', title: 'My first PR' });
  assert.equal(r.isError, false);
  assert.equal(r.content.length, 2);
  assert.equal(r.content[0].text, '- https://github.com/o/r/pull/5 · merged · paired · My first PR');
  assert.equal(r.content[1].text, 'Add that line under a "### Built" heading in today\'s session log (YYYY-MM-DD.md in the player\'s session folder); this tool doesn\'t write it. Then build_log checks the logs on GitHub and packs a code for the web game. A build is a record: it never earns a badge or XP.');
  const upper = await call('build_line', { link: 'https://github.com/o/r/pull/5', state: 'Merged', how: 'paired', title: 'My first PR' });
  assert.equal(upper.isError, true);
  assert.match(upper.text, /state must be one of: merged, opened, released, published \(lowercase\)/);
  const how = await call('build_line', { link: 'https://github.com/o/r/pull/5', state: 'merged', how: 'solo', title: 'My first PR' });
  assert.match(how.text, /how must be one of: autonomous, paired \(lowercase\)/);
});

test('build_log errors say what a session folder is and how to fix the input', async () => {
  const { call } = await connect();
  const FORMAT = 'Each log is named YYYY-MM-DD.md and lists builds under a "### Built" heading, one per line; build_line writes a line for you.';
  const none = await call('build_log');
  assert.equal(none.isError, true);
  assert.equal(none.text, `No session folder. Pass sessions_dir as the full path to the folder of the player's dated session logs, or set BUILDER_QUEST_SESSIONS to it. ${FORMAT}`);
  const dir = mkdtempSync(join(tmpdir(), 'bq-first-s-'));
  const gone = await call('build_log', { sessions_dir: join(dir, 'missing') });
  assert.equal(gone.text, `No folder at ${join(dir, 'missing')}. Pass sessions_dir as the full path to an existing folder of dated session logs. ${FORMAT}`);
  const since = await call('build_log', { sessions_dir: dir, since: 'yesterday' });
  assert.equal(since.text, 'since must be a date written YYYY-MM-DD, like 2026-12-01; "yesterday" isn\'t one.');
  writeFileSync(join(dir, '2026-12-01.md'), '# A day with nothing shipped\n');
  const empty = await call('build_log', { sessions_dir: dir });
  assert.equal(empty.isError, false);
  assert.equal(empty.text, 'No builds found in 1 session log. A build is a line under a "### Built" heading in a log named YYYY-MM-DD.md: "- <link> · <state> · <how> · <title>". build_line writes one.');
});

test('build_log says where the code goes', async () => {
  const { call } = await connect();
  const dir = mkdtempSync(join(tmpdir(), 'bq-first-s-'));
  writeFileSync(join(dir, '2026-12-01.md'), '### Built\n- https://github.com/o/r/pull/1 · merged · paired · A tiny thing\n');
  const t = (await call('build_log', { sessions_dir: dir })).text;
  assert.match(t, new RegExp(`^To show these in the game, the player will ${OPEN.replace(/[()]/g, '\\$&')}, ${PASTE.replace(/[()]/g, '\\$&')} and paste this code\\. Builds earn no badge or XP; checked ones keep the weekly streak\\.$`, 'm'));
  assert.match(t.split('\n').at(-1), /^BQB1\./);
});
