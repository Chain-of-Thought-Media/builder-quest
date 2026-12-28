import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync, cpSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { buildServer } from '../src/server.js';
import { createGame, DEFAULT_QUEST_DIR } from '../src/game.js';
import { checkBuilds } from '../src/verify.js';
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

async function connect({ partner = false, ...opts } = {}) {
  const progressFile = join(mkdtempSync(join(tmpdir(), 'bq-')), 'progress.json');
  const server = buildServer(createGame({ progressFile, ...(partner ? { questDir: questsWithPartner() } : {}) }), { token: '', cacheFile: '', ...opts });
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
  for (const id of ['m1', 'w1', 'f1', 's1', 'x1', 'p-suno', 'p-example']) assert.match(open, new RegExp(`- ${id} `));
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
  const anthem = (await call('suggest_quests', { idea: 'I want to write a song' })).text;
  assert.match(anthem, /- p-suno · Write Your Town an Anthem \(featured: Suno\)/);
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

const MERGED = 'https://github.com/o/r/pull/1', OPEN = 'https://github.com/o/r/pull/2';
const GH = { '/user': { login: 'octo' }, '/repos/o/r/pulls/1': { merged_at: '2026-11-24T18:00:00Z', user: { login: 'octo' } }, '/repos/o/r/pulls/2': { merged_at: null, user: { login: 'octo' } } };
function github() {
  const seen = { tokens: 0, fetched: [] };
  const fake = async url => { seen.fetched.push(url); const body = GH[url.replace('https://api.github.com', '')]; return { ok: !!body, status: body ? 200 : 404, json: async () => body }; };
  return { seen, opts: { token: () => { seen.tokens++; return 't0k'; }, check: (builds, o) => checkBuilds(builds, { ...o, fetch: fake }) } };
}
const WORK = 'A small tool that renames my screenshots; I used it on Friday’s batch.';

test('submit_work checks GitHub proof itself, sends the result with the work, and still awards nothing', async () => {
  const gh = github();
  const { call, progressFile } = await connect(gh.opts);
  const r = await call('submit_work', { quest_id: 'm1', what_you_made: WORK, proof: [`${MERGED}/files`, MERGED, OPEN] });
  assert.equal(r.isError, false);
  assert.match(r.text, /^Packed for Ada: /);
  assert.match(r.text, /Proof check on GitHub: 1 of 2 made by the player's account\./);
  assert.match(r.text, /- checked · https:\/\/github\.com\/o\/r\/pull\/1 · merged, opened by octo/);
  assert.match(r.text, /- not checked · https:\/\/github\.com\/o\/r\/pull\/2 · not merged yet/);
  assert.match(r.text, /nothing is earned until she passes it/);
  assert.ok(!r.text.includes('t0k'));
  const code = r.text.match(/BQ1\.[A-Za-z0-9_-]+/)[0];
  assert.deepEqual(Handoff.decode(code).proof, [{ link: MERGED, ok: true, at: Date.parse('2026-11-24T18:00:00Z'), by: 'octo' }, { link: OPEN, ok: false }]);
  assert.equal(Handoff.decode(code).work, `${WORK}\n\nProof: ${MERGED}\nProof: ${OPEN}`);
  // A passed check is still not a badge: no XP, no unlock, nothing done.
  const p = (await call('get_profile')).text;
  assert.match(p, /^No badges or XP recorded here\./m);
  assert.match(p, /^Codes packed here: 1 .*With checked GitHub proof: 1\./m);
  assert.match((await call('list_quests', { status: 'done' })).text, /No quests match/);
  const [sub] = JSON.parse(readFileSync(progressFile, 'utf8')).subs;
  assert.equal(sub.verdict, 'pending'); assert.equal(sub.tier, 'pending'); assert.equal(sub.proof.length, 2);
  assert.doesNotMatch(r.text, /the code keeps the first/); // added proof lines aren't work that was cut
  // An id an agent mistypes the usual ways still works with proof.
  const loose = await call('submit_work', { quest_id: ' M1 ', what_you_made: WORK, proof: [MERGED] });
  assert.equal(Handoff.decode(loose.text.match(/BQ1\.[A-Za-z0-9_-]+/)[0]).questId, 'm1');
});

test('the caller can’t say its own proof passed', async () => {
  const { call } = await connect();
  assert.equal((await call('submit_work', { quest_id: 'm1', what_you_made: WORK, proof: [{ link: MERGED, ok: true }] })).isError, true);
  const r = await call('submit_work', { quest_id: 'm1', what_you_made: WORK, proof: [MERGED], ok: true, checked: true });
  assert.match(r.text, /0 of 1 made by the player's account/);
  assert.match(r.text, /No GitHub sign-in found, so nothing was checked\. Set GITHUB_TOKEN, or sign in with the gh CLI, and call submit_work again\./);
  assert.deepEqual(Handoff.decode(r.text.match(/BQ1\.[A-Za-z0-9_-]+/)[0]).proof, [{ link: MERGED, ok: false }]);
});

test('the GitHub sign-in is touched only for a good submission that carries proof', async () => {
  const gh = github();
  const { call, progressFile } = await connect(gh.opts);
  const old = await call('submit_work', { quest_id: 'm1', what_you_made: WORK, link: 'https://x.test/tool' });
  assert.equal(old.isError, false);
  assert.doesNotMatch(old.text, /Proof check/);
  assert.deepEqual(Handoff.decode(old.text.match(/BQ1\.[A-Za-z0-9_-]+/)[0]), { questId: 'm1', work: WORK, link: 'https://x.test/tool', agent: '' });
  const before = readFileSync(progressFile, 'utf8');
  for (const bad of [{ quest_id: 'nope' }, { quest_id: 's3' }, { quest_id: 'm1', what_you_made: 'a'.repeat(4000) }, { quest_id: 'm1', link: 'http://insecure.test' }, { quest_id: 'm1', proof: ['https://example.com/pull/1'] }, { quest_id: 'm1', proof: [MERGED, OPEN, MERGED, OPEN] }])
    assert.equal((await call('submit_work', { what_you_made: WORK, proof: [MERGED], ...bad })).isError, true, JSON.stringify(bad));
  assert.deepEqual(gh.seen, { tokens: 0, fetched: [] });
  assert.equal(readFileSync(progressFile, 'utf8'), before); // a refused submission isn't recorded
});

test('no tool awards a badge, even with proof GitHub confirms', async () => {
  const gh = github();
  const { client, call } = await connect(gh.opts);
  const sessions = mkdtempSync(join(tmpdir(), 'bq-sessions-'));
  writeFileSync(join(sessions, '2026-11-24.md'), `### Built\n- ${MERGED} · merged · paired · The tool\n`);
  const args = { suggest_quests: {}, list_quests: {}, get_quest: { quest_id: 'm1' }, submit_work: { quest_id: 'm1', what_you_made: WORK, proof: [MERGED] }, build_line: { link: MERGED, state: 'merged', how: 'paired', title: 'The tool' }, build_log: { sessions_dir: sessions }, get_profile: {} };
  const { tools } = await client.listTools();
  assert.deepEqual(tools.map(t => t.name).sort(), Object.keys(args).sort()); // a new tool has to be added here
  for (const [name, a] of Object.entries(args)) assert.equal((await call(name, a)).isError, false, name);
  const p = (await call('get_profile')).text;
  assert.match(p, /^No badges or XP recorded here\./m);
});
