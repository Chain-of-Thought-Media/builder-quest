import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, cpSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { buildServer } from '../src/server.js';
import { createGame, DEFAULT_QUEST_DIR } from '../src/game.js';
import { createRequire } from 'node:module';
const Handoff = createRequire(import.meta.url)('../../core/handoff.js');
const Builds = createRequire(import.meta.url)('../../core/builds.js');

// Tests of the featured-quest path add a made-up one, so they don't depend on the launch set.
function questsWithPartner() {
  const dir = join(mkdtempSync(join(tmpdir(), 'bq-q-')), 'quests');
  cpSync(DEFAULT_QUEST_DIR, dir, { recursive: true });
  mkdirSync(join(dir, 'partners'), { recursive: true });
  writeFileSync(join(dir, 'partners', 'p-example.json'), JSON.stringify({ id: 'p-example', track: 'maker', tier: 1, partner: 'Example Co', disclosure: 'Conor is an investor in Example Co.', website: 'https://example.com', title: 'Make an Example', badge: 'Example Maker', make: 'Make a small example.', rubric: ['Shows the example'], prompt: 'Help me make a small example.' }));
  return dir;
}

async function connect({ partner = false } = {}) {
  const progressFile = join(mkdtempSync(join(tmpdir(), 'bq-')), 'progress.json');
  const server = buildServer(createGame({ progressFile, ...(partner ? { questDir: questsWithPartner() } : {}) }), { token: '', cacheFile: '' });
  const client = new Client({ name: 'test', version: '0' });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(a), client.connect(b)]);
  const call = async (name, args = {}) => { const r = await client.callTool({ name, arguments: args }); return { text: r.content[0].text, isError: !!r.isError }; };
  return { client, call, progressFile };
}

test('lists the seven tools', async () => {
  const { client } = await connect();
  const { tools } = await client.listTools();
  assert.deepEqual(tools.map(t => t.name).sort(), ['build_line', 'build_log', 'get_profile', 'get_quest', 'list_quests', 'submit_work', 'suggest_quests']);
});

test('a new player sees tier-1 and partner quests open, the rest locked or coming', async () => {
  const { call } = await connect({ partner: true });
  const open = (await call('list_quests', { status: 'open' })).text;
  for (const id of ['m1', 'w1', 'f1', 's1', 'x1', 'p-dreamforge', 'p-example']) assert.match(open, new RegExp(`- ${id} `));
  assert.doesNotMatch(open, /- m2 /);
  assert.match((await call('list_quests', { track: 'seller', status: 'coming' })).text, /First Sale to a Stranger/);
});

test('get_quest shows the checklist, starter prompt and partner disclosure', async () => {
  const { call } = await connect({ partner: true });
  const t = (await call('get_quest', { quest_id: 'p-example' })).text;
  assert.match(t, /Ada, the judge, checks for:\n- Shows the example\n/);
  assert.match(t, /Starter prompt/);
  assert.match(t, /Featured tool: Example Co · https:\/\/example\.com \(Conor is an investor in Example Co\.\)/);
  assert.equal((await call('get_quest', { quest_id: 'nope' })).isError, true);
});

test('submit_work packs the work for Ada and awards nothing', async () => {
  const { call, progressFile } = await connect();
  const r = await call('submit_work', { quest_id: 'm1', what_you_made: 'Named my town Marrowmere and wrote its welcome sign', link: 'https://x.test/town', agent: 'TestAgent' });
  assert.equal(r.isError, false);
  assert.match(r.text, /nothing is earned until she passes it/);
  const code = r.text.match(/BQ1\.[A-Za-z0-9_-]+/)[0];
  assert.deepEqual(Handoff.decode(code), { questId: 'm1', work: 'Named my town Marrowmere and wrote its welcome sign', link: 'https://x.test/town', agent: 'TestAgent' });
  // No badge, no XP, no unlock: the player's word (or their agent's) is never enough.
  const p = (await call('get_profile')).text;
  assert.match(p, /^No badges or XP recorded here\./m);
  assert.match(p, /^Codes packed here: 1 \(latest: m1 · Name Your Town\)\. Each counts only once the player pastes it into the web game and Ada passes it\.$/m);
  const g = createGame({ progressFile });
  assert.equal(g.profile().xp, 0);
  assert.deepEqual(g.profile().done, {});
  assert.equal(g.profile().badges.length, 0);
  assert.doesNotMatch((await call('list_quests', { status: 'open' })).text, /- m2 /);
  assert.match((await call('list_quests', { status: 'done' })).text, /No quests match/);
});

test('submit_work warns about locked quests and refuses future ones and thin work', async () => {
  const { call } = await connect();
  const locked = await call('submit_work', { quest_id: 'm2', what_you_made: 'An idea jar app with a big draw button' });
  assert.equal(locked.isError, false);
  assert.match(locked.text, /^Heads-up: Idea Jar is locked in this connector's record\. The web game opens it once Ada passes m1 · Name Your Town; if the player hasn't passed that yet, the code will work after they do\.$/m);
  const future = await call('submit_work', { quest_id: 's3', what_you_made: 'I sold a thing to a stranger today' });
  assert.equal(future.isError, true);
  assert.match(future.text, /can't be submitted yet/);
  assert.equal((await call('submit_work', { quest_id: 'nope', what_you_made: 'Something long enough to pass zod' })).isError, true);
  assert.equal((await call('submit_work', { quest_id: 'constructor', what_you_made: 'Something long enough to pass zod' })).isError, true);
  const badLink = await call('submit_work', { quest_id: 'm1', what_you_made: 'Named my town and wrote the sign', link: 'http://insecure.test' });
  assert.equal(badLink.isError, true);
  assert.match(badLink.text, /https/);
});

test('old self-reported progress still shows, labelled as from before', async () => {
  const progressFile = join(mkdtempSync(join(tmpdir(), 'bq-')), 'progress.json');
  writeFileSync(progressFile, JSON.stringify({ version: 1, subs: [{ id: 'x', questId: 'm1', tier: 'claimed', verdict: 'claimed', at: 1 }] }));
  const server = buildServer(createGame({ progressFile }), { token: '', cacheFile: '' });
  const client = new Client({ name: 'test', version: '0' });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(a), client.connect(b)]);
  const r = await client.callTool({ name: 'get_profile', arguments: {} });
  assert.match(r.content[0].text, /Town Founder \(maker, self-reported, from before badges needed Ada\)/);
});

test('the server tells connecting agents the whole loop', async () => {
  const { client } = await connect();
  const ins = client.getInstructions();
  for (const step of ['suggest_quests', 'get_quest', 'submit_work', 'Paste from your agent', 'not yet']) assert.ok(ins.includes(step), step);
});

test('suggest_quests: "what should I build today?" for an idea, for growing, and for no idea', async () => {
  const { call } = await connect();
  const pod = (await call('suggest_quests', { idea: 'a podcast about local history' })).text;
  assert.match(pod.split('\n')[1], /^- x1 · Show a Friend · Fits “podcast”/);
  assert.doesNotMatch(pod, /- x2 /); // still in the clouds for a new player
  const unsure = (await call('suggest_quests', {})).text;
  assert.match(unsure.split('\n')[1], /^- m1 · Name Your Town · A quick first win/);
  const grow = (await call('suggest_quests', { mode: 'grow' })).text;
  assert.match(grow, /Good for something you already have/);
  for (const t of [pod, unsure, grow]) assert.equal(t.split('\n').filter(l => l.startsWith('- ')).length, 3);
  const game = (await call('suggest_quests', { idea: 'I want to make a little game' })).text;
  assert.match(game, /- p-dreamforge · Make a Game \(featured: DreamForge\)/);
});

test('build_line returns the session-log line and refuses a build with no proof', async () => {
  const { call } = await connect();
  const r = await call('build_line', { link: 'https://github.com/o/r/pull/5', state: 'merged', how: 'autonomous', title: 'Build log for Builder Quest' });
  assert.equal(r.isError, false);
  assert.equal(r.text, '- https://github.com/o/r/pull/5 \u00b7 merged \u00b7 autonomous \u00b7 Build log for Builder Quest');
  assert.equal((await call('build_line', { link: 'not a link', state: 'merged', how: 'autonomous', title: 'Nothing' })).isError, true);
});

test('build_log reads Built sections from dated session logs, packs a code and awards nothing', async () => {
  const { call } = await connect();
  const dir = mkdtempSync(join(tmpdir(), 'bq-sessions-'));
  writeFileSync(join(dir, '2026-11-23.md'), '# Session Log\n\n### Built\n- https://github.com/o/r/pull/1 \u00b7 opened \u00b7 autonomous \u00b7 First try\n');
  writeFileSync(join(dir, '2026-11-24.md'), '### Built\n- https://github.com/o/r/pull/1 \u00b7 merged \u00b7 autonomous \u00b7 First try\n- https://claude.ai/artifact/abc \u00b7 published \u00b7 paired \u00b7 The page\n- just vibes\n');
  writeFileSync(join(dir, 'notes.md'), '### Built\n- https://github.com/o/r/pull/99 \u00b7 merged \u00b7 autonomous \u00b7 Not a dated log\n');
  const r = await call('build_log', { sessions_dir: dir });
  assert.equal(r.isError, false);
  assert.match(r.text, /^2 builds, 1 autonomous\. 0 checked on GitHub and count toward the weekly streak\. Skipped 1 line/);
  assert.match(r.text, /listed only: no GitHub sign-in/);
  assert.match(r.text, /listed only: pages can't be checked yet/);
  assert.doesNotMatch(r.text, /pull\/99/);
  const code = r.text.match(/BQB1\.[A-Za-z0-9_-]+/)[0];
  assert.deepEqual(Builds.decode(code).map(b => [b.link, b.state]), [['https://github.com/o/r/pull/1', 'merged'], ['https://claude.ai/artifact/abc', 'published']]);
  assert.match((await call('build_log', { sessions_dir: dir, since: '2026-11-24' })).text, /^2 builds since 2026-11-24/);
  assert.equal((await call('build_log', { sessions_dir: join(dir, 'missing') })).isError, true);
  const p = (await call('get_profile')).text;
  assert.match(p, /^No badges or XP recorded here\./m);
  assert.match(p, /^No codes packed here yet\./m);
});
