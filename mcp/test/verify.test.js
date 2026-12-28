// The proof check: a build counts toward the streak only if GitHub shows it, made by the signed-in account.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { checkBuilds, checkProof, proofLink, target } from '../src/verify.js';

const require = createRequire(import.meta.url);
const Handoff = require('../../core/handoff.js'), Prompts = require('../../core/prompts.js');

const GH = {
  '/user': { login: 'Conor' },
  '/repos/o/r/pulls/1': { merged_at: '2026-11-24T18:00:00Z', user: { login: 'conor' } },
  '/repos/o/r/pulls/2': { merged_at: null, user: { login: 'conor' } },
  '/repos/o/r/pulls/3': { merged_at: '2026-11-24T18:00:00Z', user: { login: 'someone' } },
  '/repos/o/r/commits/abc1234': { author: { login: 'conor' }, commit: { committer: { date: '2026-11-23T10:00:00Z' } } },
  '/repos/o/r/releases/tags/v1.0.0': { author: { login: 'github-actions[bot]' }, published_at: '2026-11-22T10:00:00Z' },
};
function fakeFetch(log = []) {
  return async (url, opts) => {
    log.push(url);
    assert.equal(opts.headers.Authorization, 'Bearer t0k');
    const body = GH[url.replace('https://api.github.com', '')];
    return { ok: !!body, status: body ? 200 : 404, json: async () => body };
  };
}
const b = (link, kind = 'pr') => ({ link, kind });

test('only links GitHub can answer for are fetched', () => {
  assert.deepEqual(target('https://github.com/o/r/pull/12'), { kind: 'pr', path: '/repos/o/r/pulls/12' });
  assert.equal(target('https://github.com/o/r/commit/zz'), null);
  assert.equal(target('https://github.com/../x/pull/1'), null);
  assert.equal(target('https://claude.ai/artifact/abc'), null);
  assert.deepEqual(target('https://github.com/o/r/releases/tag/v1.0.0'), { kind: 'release', path: '/repos/o/r/releases/tags/v1.0.0' });
  assert.equal(target('https://github.com/o/r/releases/tag/v1.%E0%A4%A'), null); // a broken %-escape: this link fails, nothing throws
});

test("counts merged PRs, commits and releases by the signed-in account, and nothing else", async () => {
  const log = [];
  const cacheFile = join(mkdtempSync(join(tmpdir(), 'bq-check-')), 'checked.json');
  const builds = [b('https://github.com/o/r/pull/1'), b('https://github.com/o/r/pull/2'), b('https://github.com/o/r/pull/3'), b('https://github.com/o/r/pull/404'),
    b('https://github.com/o/r/commit/abc1234', 'commit'), b('https://github.com/o/r/releases/tag/v1.0.0', 'release'), b('https://claude.ai/artifact/x', 'page')];
  const r = await checkBuilds(builds, { token: 't0k', fetch: fakeFetch(log), cacheFile });
  const ok = [...r].filter(([, v]) => v.ok).map(([k]) => k);
  assert.deepEqual(ok, ['https://github.com/o/r/pull/1', 'https://github.com/o/r/commit/abc1234']);
  assert.equal(r.get('https://github.com/o/r/pull/1').at, Date.parse('2026-11-24T18:00:00Z'));
  assert.equal(r.get('https://github.com/o/r/pull/1').by, 'Conor');
  assert.match(r.get('https://github.com/o/r/pull/2').why, /not merged/);
  assert.match(r.get('https://github.com/o/r/pull/3').why, /opened by someone/);
  assert.match(r.get('https://github.com/o/r/pull/404').why, /can't find/);
  assert.match(r.get('https://github.com/o/r/releases/tag/v1.0.0').why, /published by github-actions/);
  assert.match(r.get('https://claude.ai/artifact/x').why, /pages can't be checked/);
  // A second run reads passing checks from the cache and fetches only what failed.
  const again = [];
  await checkBuilds(builds, { token: 't0k', fetch: fakeFetch(again), cacheFile });
  assert.ok(!again.some(u => u.endsWith('/pulls/1') || u.includes('/commits/')));
  assert.ok(again.some(u => u.endsWith('/pulls/2')));
});

test('past 100 unchecked builds, the next run reaches the ones the last run left out', async () => {
  const cacheFile = join(mkdtempSync(join(tmpdir(), 'bq-check-')), 'checked.json');
  // 100 unmerged PRs first, then one merged PR: one run can't reach it.
  const builds = [...Array.from({ length: 100 }, () => b('https://github.com/o/r/pull/2')).map((x, i) => ({ ...x, link: `https://github.com/o/r/pull/2?n=${i}` })),
    b('https://github.com/o/r/pull/1')];
  const fetch = async (url, opts) => fakeFetch()(url.replace(/\?n=\d+$/, ''), opts);
  const first = await checkBuilds(builds, { token: 't0k', fetch, cacheFile });
  assert.match(first.get('https://github.com/o/r/pull/1').why, /more than 100/);
  const second = await checkBuilds(builds, { token: 't0k', fetch, cacheFile });
  assert.equal(second.get('https://github.com/o/r/pull/1').ok, true, 'the run after reaches the merged PR');
});

test('a malformed release link fails on its own; the other builds are still checked', async () => {
  const r = await checkBuilds([b('https://github.com/o/r/releases/tag/%E0%A4%A', 'release'), b('https://github.com/o/r/pull/1')], { token: 't0k', fetch: fakeFetch() });
  assert.equal(r.get('https://github.com/o/r/releases/tag/%E0%A4%A').ok, false);
  assert.equal(r.get('https://github.com/o/r/pull/1').ok, true);
});

test("a cached pass belongs to the account that earned it: another sign-in checks again", async () => {
  const cacheFile = join(mkdtempSync(join(tmpdir(), 'bq-check-')), 'checked.json');
  const pr = [b('https://github.com/o/r/pull/1')];
  assert.equal((await checkBuilds(pr, { token: 't0k', fetch: fakeFetch(), cacheFile })).get(pr[0].link).ok, true);
  const other = [];
  const asOther = async (url, opts) => { other.push(url); return url.endsWith('/user') ? { ok: true, status: 200, json: async () => ({ login: 'someone' }) } : fakeFetch()(url, opts); };
  const r = await checkBuilds(pr, { token: 't0k', fetch: asOther, cacheFile });
  assert.equal(r.get(pr[0].link).ok, false);
  assert.match(r.get(pr[0].link).why, /opened by conor, not someone/);
  assert.ok(other.some(u => u.endsWith('/pulls/1')));
  // The other account's failure didn't erase the first account's pass: back as Conor, it holds while GitHub is down.
  const down = async (url, opts) => url.endsWith('/user') ? fakeFetch()(url, opts) : { ok: false, status: 503, json: async () => ({}) };
  assert.equal((await checkBuilds(pr, { token: 't0k', fetch: down, cacheFile })).get(pr[0].link).ok, true);
});

test('cached failures are dropped after 30 days, not when a call sees only part of the logs', async () => {
  const cacheFile = join(mkdtempSync(join(tmpdir(), 'bq-check-')), 'checked.json');
  const keys = () => Object.keys(JSON.parse(readFileSync(cacheFile, 'utf8'))).sort();
  await checkBuilds([b('https://github.com/o/r/pull/2'), b('https://github.com/o/r/pull/1')], { token: 't0k', fetch: fakeFetch(), cacheFile });
  await checkBuilds([b('https://github.com/o/r/pull/3')], { token: 't0k', fetch: fakeFetch(), cacheFile });
  assert.deepEqual(keys(), ['https://github.com/o/r/pull/1', 'https://github.com/o/r/pull/2', 'https://github.com/o/r/pull/3'], 'a partial call keeps the other failures');
  const c = JSON.parse(readFileSync(cacheFile, 'utf8')); c['https://github.com/o/r/pull/2'].tried = Date.now() - 31 * 864e5;
  writeFileSync(cacheFile, JSON.stringify(c));
  await checkBuilds([b('https://github.com/o/r/pull/3')], { token: 't0k', fetch: fakeFetch(), cacheFile });
  assert.deepEqual(keys(), ['https://github.com/o/r/pull/1', 'https://github.com/o/r/pull/3'], 'the month-old failure goes; the pass stays');
});

test('runs a month apart still reach every build, past 200 failures', async () => {
  const cacheFile = join(mkdtempSync(join(tmpdir(), 'bq-check-')), 'checked.json');
  const builds = [...Array.from({ length: 200 }, (_, i) => b(`https://github.com/o/r/pull/2?n=${i}`)), b('https://github.com/o/r/pull/1')];
  const fetch = async (url, opts) => fakeFetch()(url.replace(/\?n=\d+$/, ''), opts);
  const monthLater = () => { const c = JSON.parse(readFileSync(cacheFile, 'utf8')); for (const v of Object.values(c)) v.tried -= 31 * 864e5; writeFileSync(cacheFile, JSON.stringify(c)); };
  let r;
  for (let run = 0; run < 3; run++) { r = await checkBuilds(builds, { token: 't0k', fetch, cacheFile }); monthLater(); }
  assert.equal(r.get('https://github.com/o/r/pull/1').ok, true, 'the third run reaches the merged PR');
});

test("after an account switch, the other account's 100 cached passes don't block the rest", async () => {
  const cacheFile = join(mkdtempSync(join(tmpdir(), 'bq-check-')), 'checked.json');
  const conors = Array.from({ length: 100 }, (_, i) => b(`https://github.com/o/r/pull/1?n=${i}`));
  const strip = async (url, opts) => fakeFetch()(url.replace(/\?n=\d+$/, ''), opts);
  await checkBuilds(conors, { token: 't0k', fetch: strip, cacheFile });
  // Signed in as "someone", whose merged PR is #3: the first run spends its 100 on Conor's links.
  const asSomeone = async (url, opts) => url.endsWith('/user') ? { ok: true, status: 200, json: async () => ({ login: 'someone' }) } : strip(url, opts);
  const mine = b('https://github.com/o/r/pull/3');
  assert.match((await checkBuilds([...conors, mine], { token: 't0k', fetch: asSomeone, cacheFile })).get(mine.link).why, /more than 100/);
  assert.equal((await checkBuilds([...conors, mine], { token: 't0k', fetch: asSomeone, cacheFile })).get(mine.link).ok, true, 'the next run reaches it');
  // And Conor's passes are still there for Conor.
  const down = async (url, opts) => url.endsWith('/user') ? fakeFetch()(url, opts) : { ok: false, status: 503, json: async () => ({}) };
  const back = await checkBuilds(conors, { token: 't0k', fetch: down, cacheFile });
  assert.equal([...back.values()].filter(v => v.ok).length, 100);
});

test('a broken entry in the cache file does not stop the check', async () => {
  const cacheFile = join(mkdtempSync(join(tmpdir(), 'bq-check-')), 'checked.json');
  writeFileSync(cacheFile, JSON.stringify({ 'https://github.com/o/r/pull/9': null }));
  assert.equal((await checkBuilds([b('https://github.com/o/r/pull/1')], { token: 't0k', fetch: fakeFetch(), cacheFile })).get('https://github.com/o/r/pull/1').ok, true);
});

test('without a sign-in nothing is fetched and nothing counts', async () => {
  const log = [];
  const r = await checkBuilds([b('https://github.com/o/r/pull/1')], { token: '', fetch: fakeFetch(log) });
  assert.equal(log.length, 0);
  assert.equal(r.get('https://github.com/o/r/pull/1').ok, false);
});

test('proof links are cut back to the thing that gets checked; anything else is refused', () => {
  assert.equal(proofLink(' https://github.com/o/r/pull/1/files?diff=split#top '), 'https://github.com/o/r/pull/1');
  assert.equal(proofLink('https://who@github.com/o/r/commit/abc1234/'), 'https://github.com/o/r/commit/abc1234');
  assert.equal(proofLink('https://github.com/o/r/releases/tag/mcp/v1'), 'https://github.com/o/r/releases/tag/mcp/v1');
  const odd = proofLink('https://github.com/o/r/releases/tag/&lt;submission&gt;');
  assert.equal(odd, 'https://github.com/o/r/releases/tag/%26lt;submission%26gt;');
  assert.deepEqual(target(odd), target('https://github.com/o/r/releases/tag/&lt;submission&gt;')); // still the same release
  const work = Handoff.decode(Handoff.encode({ questId: 'm1', work: 'A long enough description.', proof: [{ link: odd }] })).work;
  assert.ok(Prompts.judgePrompt({ title: 'T', make: 'M', rubric: ['One'] }, work, '').includes(odd));
  for (const bad of ['', 'not a link', 'http://github.com/o/r/pull/1', 'https://github.com:444/o/r/pull/1', 'https://github.com/o/r', 'https://github.com/o/r/issues/1',
    'https://github.com.evil.test/o/r/pull/1', 'https://example.com/o/r/pull/1', 'https://github.com/o/r/pull/1/../../../../user'])
    assert.throws(() => proofLink(bad), /Proof links need to be a GitHub/, bad);
});

test('a release counts only once it is published', async () => {
  const link = 'https://github.com/o/r/releases/tag/v2';
  const ask = async d => (await checkProof([link], { token: 't0k', fetch: async url => ({ ok: true, status: 200, json: async () => url.endsWith('/user') ? { login: 'conor' } : { author: { login: 'conor' }, created_at: '2026-11-22T10:00:00Z', ...d } }) }))[0];
  assert.equal((await ask({ draft: true, published_at: null })).ok, false);
  assert.match((await ask({ published_at: null })).why, /not published yet/);
  assert.equal((await ask({ draft: false, published_at: '2026-11-23T10:00:00Z' })).at, Date.parse('2026-11-23T10:00:00Z'));
});

test('checkProof decides each link from GitHub, in order', async () => {
  const links = ['https://github.com/o/r/pull/2', 'https://github.com/o/r/pull/1'];
  const r = await checkProof(links, { token: 't0k', fetch: fakeFetch() });
  assert.deepEqual(r.map(x => [x.link, x.ok]), [[links[0], false], [links[1], true]]);
  assert.equal(r[1].by, 'Conor');
  assert.match(r[0].why, /not merged/);
  assert.match((await checkProof(links, { token: '' }))[1].why, /no GitHub sign-in/);
  assert.deepEqual(await checkProof([], { token: 't0k', fetch: () => assert.fail('nothing to fetch') }), []);
});
