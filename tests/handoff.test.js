// Handoff codes: the only way work from a player's own agent reaches Ada.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const H = require('../core/handoff.js');

test('round trip, including non-ASCII text', () => {
  const code = H.encode({ questId: 'm1', work: 'My town is Ñandú Falls — welcome, traveller! 🏮', link: 'https://x.test/a', agent: 'Claude' });
  assert.match(code, /^BQ1\.[A-Za-z0-9_-]+$/);
  assert.deepEqual(H.decode(`Here you go:\n${code}\nGood luck`), { questId: 'm1', work: 'My town is Ñandú Falls — welcome, traveller! 🏮', link: 'https://x.test/a', agent: 'Claude' });
});

test('encode refuses thin work, bad ids and non-https links', () => {
  assert.throws(() => H.encode({ questId: 'm1', work: 'did it' }), /few sentences/);
  assert.throws(() => H.encode({ questId: 'M1;drop', work: 'a long enough description of work' }), /quest id/);
  assert.throws(() => H.encode({ questId: 'm1', work: 'a long enough description of work', link: 'javascript:alert(1)' }), /https/);
});

test('decode rejects tampered or hostile codes instead of throwing', () => {
  const b64 = s => Buffer.from(s).toString('base64url');
  assert.equal(H.decode('no code here'), null);
  assert.equal(H.decode('BQ1.!!!!'), null);
  assert.equal(H.decode('BQ1.' + b64('[1,2]')), null);
  assert.equal(H.decode('BQ1.' + b64('{"q":"../x","w":"work"}')), null);
  assert.equal(H.decode('BQ1.' + b64('{"q":"m1","w":"   "}')), null);
  assert.equal(H.decode('BQ1.' + 'A'.repeat(13000)), null);
  const r = H.decode('BQ1.' + b64(JSON.stringify({ q: 'm1', w: 'x'.repeat(5000), l: 'javascript:alert(1)', a: 7 })));
  assert.equal(r.work.length, 4000); assert.equal(r.link, ''); assert.equal(r.agent, '');
});

test('a full 4000-character non-Latin description round-trips', () => {
  const work = '日本語の町'.repeat(800); // 4000 three-byte characters
  const code = H.encode({ questId: 'w1', work, link: 'https://x.test/' + 'a'.repeat(280), agent: 'エージェント'.repeat(10) });
  assert.equal(H.decode(code).work, work);
});

test('decode survives broken base64, invalid UTF-8 and prototype keys', () => {
  const b64 = s => Buffer.from(s).toString('base64url');
  assert.equal(H.decode('BQ1.A'), null);
  assert.equal(H.decode('BQ1.' + Buffer.from([0xff, 0xfe, 0xfd]).toString('base64url')), null);
  assert.equal(H.decode('BQ1.' + b64('{"__proto__":{"q":"m1","w":"some work here"}}')), null);
});

test('an emoji at the length limit is never split', () => {
  const work = 'a'.repeat(3999) + '😀' + 'tail';
  const out = H.decode(H.encode({ questId: 'w1', work })).work;
  assert.equal(out, 'a'.repeat(3999) + '😀');
  const emoji = '😀'.repeat(4000);
  assert.equal(H.decode(H.encode({ questId: 'w1', work: emoji })).work, emoji);
});

test('links are never cut: too long is refused on encode and dropped on decode', () => {
  assert.throws(() => H.encode({ questId: 'm1', work: 'a long enough description of work', link: 'https://x.test/' + 'a'.repeat(300) }), /too long/);
  const b64 = s => Buffer.from(s).toString('base64url');
  assert.equal(H.decode('BQ1.' + b64(JSON.stringify({ q: 'm1', w: 'some work here', l: 'https://x.test/' + '😀'.repeat(300) }))).link, '');
});

test('Ada’s notes for the agent: what’s missing, and how to send it back', () => {
  const q = { id: 'w2', title: 'Publish a Poem', rubric: ['Includes the poem or a link to it', 'It’s published where others can read it', 'Says where you published it'] };
  const more = H.feedbackPrompt(q, { verdict: 'needs_more', checks: [true, false, false], feedback: 'Lovely imagery. Where did you publish it?' });
  assert.match(more, /Verdict: NOT YET/);
  assert.match(more, /- \[x\] Includes the poem/);
  assert.match(more, /- \[ \] Says where you published it/);
  assert.match(more, /the 2 missing items myself/);
  assert.match(more, /don't do the work for me/);
  assert.match(more, /submit_work \(quest id w2\)/);
  assert.match(more, /Where did you publish it\?/);
  const pass = H.feedbackPrompt(q, { verdict: 'pass', checks: [true, true, true], feedback: 'Done.' });
  assert.match(pass, /Verdict: PASSED/);
  assert.match(pass, /suggest_quests/);
  assert.doesNotMatch(pass, /\[ \]/);
  const one = H.feedbackPrompt(q, { verdict: 'needs_more', checks: [true, true, false], feedback: 'x'.repeat(2000) });
  assert.match(one, /the missing item myself/);
  assert.ok(one.length < 1400, 'Ada’s note is capped');
  assert.doesNotMatch(more, /\[\?\]/, 'no [?] line when every item is settled');
});

test('Ada’s notes: an item her answer didn’t settle (null) is [?], not counted as missing', () => {
  const q = { id: 'w2', title: 'Publish a Poem', rubric: ['Includes the poem', 'It’s published', 'Says where'] };
  const all = H.feedbackPrompt(q, { verdict: 'needs_more', checks: [null, null, null], feedback: 'Item 1 is a mockup.' });
  assert.match(all, /- \[\?\] Includes the poem/);
  assert.match(all, /\[\?\] means Ada didn’t settle that item/);
  assert.match(all, /Help me finish what Ada asked for myself/);
  assert.doesNotMatch(all, /missing item/);
  const mixed = H.feedbackPrompt(q, { verdict: 'needs_more', checks: [true, null, false], feedback: 'x' });
  assert.match(mixed, /- \[x\] Includes the poem\n- \[\?\] It’s published\n- \[ \] Says where/);
  assert.match(mixed, /the missing item myself/);
  const short = H.feedbackPrompt(q, { verdict: 'needs_more', checks: [true], feedback: 'x' });
  assert.match(short, /- \[x\] Includes the poem\n- \[\?\] It’s published\n- \[\?\] Says where/, 'an omitted check is unsettled, like null');
  assert.match(short, /Help me finish what Ada asked for myself/);
});

const PR = 'https://github.com/o/r/pull/1', COMMIT = 'https://github.com/o/r/commit/abc1234';

test('proof travels with the work, and says which links the connector checked', () => {
  const code = H.encode({ questId: 'm3', work: 'A tool that renames my screenshots', proof: [
    { link: PR, ok: true, at: 1764000000000, by: 'octo', why: 'merged, opened by octo' },
    { link: COMMIT, ok: false, why: 'authored by someone else' },
  ] });
  assert.deepEqual(H.decode(code).proof, [{ link: PR, ok: true, at: 1764000000000, by: 'octo' }, { link: COMMIT, ok: false }]);
});

test('a code without proof is the same as before', () => {
  const b64 = s => Buffer.from(s).toString('base64url');
  const old = 'BQ1.' + b64(JSON.stringify({ q: 'm1', w: 'some work here' }));
  assert.equal(H.encode({ questId: 'm1', work: 'some work here' + ' now', proof: [] }), 'BQ1.' + b64(JSON.stringify({ q: 'm1', w: 'some work here now' })));
  assert.deepEqual(H.decode(old), { questId: 'm1', work: 'some work here', link: '', agent: '' });
});

test('proof is GitHub links only, at most three', () => {
  const work = 'a long enough description of work';
  for (const link of ['https://example.com/x', 'http://github.com/o/r/pull/1', 'https://github.com.evil.test/o', 'https://github.com/o/r/pull/1 "x', 'https://github.com/' + 'a'.repeat(300)])
    assert.throws(() => H.encode({ questId: 'm1', work, proof: [{ link }] }), /GitHub links/, link);
  assert.throws(() => H.encode({ questId: 'm1', work, proof: [1, 2, 3, 4].map(n => ({ link: `https://github.com/o/r/pull/${n}` })) }), /at most 3/);
});

test('decode drops hostile proof and never reads a half-filled check as passed', () => {
  const b64 = s => Buffer.from(s).toString('base64url');
  const read = p => H.decode('BQ1.' + b64(JSON.stringify({ q: 'm1', w: 'some work here', p }))).proof;
  assert.equal(read('nope'), undefined);
  assert.equal(read([null, 7, {}, ['javascript:alert(1)'], ['https://example.com/x', 1, 'a'], ['https://github.com/o/<img>']]), undefined);
  for (const row of [[PR], [PR, 1764000000000], [PR, '1764000000000', 'octo'], [PR, -1, 'octo'], [PR, 1e300, 'octo'], [PR, 1764000000000, '<b>x</b>'], [PR, 1764000000000, 'a'.repeat(99)]])
    assert.deepEqual(read([row]), [{ link: PR, ok: false }], JSON.stringify(row));
  assert.deepEqual(read([[PR], [PR, 1764000000000, 'octo']]), [{ link: PR, ok: false }]); // one entry per link
  assert.equal(read([1, 2, 3, 4].map(n => [`https://github.com/o/r/pull/${n}`])).length, 3);
});

test('proof stays only while its link is still in the work', () => {
  const p = [{ link: PR, ok: true }, { link: 'https://github.com/o/r/pull/12', ok: true }];
  const links = t => H.proofIn(p, t).map(x => x.link);
  assert.deepEqual(links(`Done, see ${PR}.`), [PR]);
  assert.deepEqual(links('Done, see https://github.com/o/r/pull/12'), ['https://github.com/o/r/pull/12']); // pull/1 is not inside pull/12
  assert.deepEqual(links(`(${PR})\nProof: https://github.com/o/r/pull/12`), [PR, 'https://github.com/o/r/pull/12']);
  assert.deepEqual(links('I removed the links'), []);
  assert.deepEqual(H.proofIn(undefined, PR), []);
  assert.deepEqual(H.proofIn(p, '', PR).map(x => x.link), [PR]); // the link field counts
  const end = n => 'a'.repeat(n - PR.length - 1) + ' ' + PR; // the link's last character is unit n
  assert.deepEqual(links(end(4000)), [PR]);
  assert.deepEqual(links(end(4000) + ' more'), [PR]);
  assert.deepEqual(links(end(4001)), []); // cut by one character: the saved work no longer holds the link
  assert.deepEqual(links(end(4000) + '2'), []); // the whole link is .../12, which is not this proof
  assert.deepEqual(links('a'.repeat(7000) + ' ' + PR), []);
});

test('proof needs its link in the text Ada reads, after her prompt strips our tags', () => {
  const P = require('../core/prompts.js');
  const proof = [{ link: PR, ok: true }];
  const kept = (work, link = '') => H.proofIn(proof, work, link, P.judgePrompt({ title: 'T', make: 'M', rubric: ['One'] }, work, link)).length;
  for (const work of [`My tool. <submission data-url="${PR}">`, `My tool. <player ${PR}`, `My tool. </appeal ${PR} >`]) {
    assert.equal(H.proofIn(proof, work).length, 1, work); // it is in the work the player typed
    assert.equal(kept(work), 0, work);
    assert.equal(kept(`${work}\nProof: ${PR}`), 1, work);
  }
  assert.equal(kept(`See ${PR}<submission>`), 1); // a tag right after the link takes nothing from it
  assert.equal(kept('My tool.', PR), 1);
});

test('every proof link gets its own line in the work, where any version of the page gives it to Ada', () => {
  const work = `A tool that renames my screenshots: ${PR}`;
  const out = H.decode(H.encode({ questId: 'm3', work, link: COMMIT, proof: [{ link: PR }, { link: COMMIT }] }));
  assert.equal(out.work, `${work}\n\nProof: ${PR}\nProof: ${COMMIT}`); // even links the work or the link field already name
});

test('a mention Ada’s prompt strips doesn’t cost her the proof link', () => {
  const P = require('../core/prompts.js');
  for (const work of [`A useful project <submission data-url="${PR}"> built it`, `A useful project, built <player ${PR}`]) {
    const out = H.decode(H.encode({ questId: 'm1', work, proof: [{ link: PR }] }));
    assert.ok(P.judgePrompt({ title: 'T', make: 'M', rubric: ['One'] }, out.work, '').includes(`Proof: ${PR}`), work);
  }
});

test('with proof nothing is cut: too long is refused, and the longest that fits still makes one code', () => {
  const link = n => `https://github.com/o/r/releases/tag/${n}`.padEnd(300, 'a');
  const proof = [1, 2, 3].map(n => ({ link: link(n), ok: true, at: 8.64e15, by: 'a'.repeat(40) + '[bot]' }));
  const rest = { questId: 'm1', link: 'https://x.test/' + '😀'.repeat(285), agent: '😀'.repeat(60), proof };
  const lines = proof.map(x => `Proof: ${x.link}`).join('\n').length + 2;
  const work = '町'.repeat(4000 - lines);
  const out = H.decode(H.encode({ ...rest, work }));
  assert.equal(out.work.length, 4000);
  for (const x of proof) assert.ok(out.work.includes(x.link));
  assert.equal(out.proof.filter(x => x.ok).length, 3);
  assert.throws(() => H.encode({ ...rest, work: work + '町' }), new RegExp(`under ${4000 - lines} characters`));
  // Ada's prompt counts UTF-16 units, so 4000 emoji would push the link past what she reads.
  assert.throws(() => H.encode({ questId: 'm1', work: '😀'.repeat(4000), proof: [{ link: PR }] }), /With proof/);
  assert.throws(() => H.encode({ questId: 'm1', work: `${'a'.repeat(4000)} ${PR}`, proof: [{ link: PR }] }), /With proof/);
});

test('a proof link can’t hold a character reference, which Ada’s prompt could read as a tag', () => {
  assert.throws(() => H.encode({ questId: 'm1', work: 'A long enough description.', proof: [{ link: 'https://github.com/o/r/releases/tag/&lt;submission&gt;' }] }), /Proof links need/);
});

test('Ada’s prompt holds every proof link of the longest submission', () => {
  const P = require('../core/prompts.js');
  const out = H.decode(H.encode({ questId: 'm1', work: '😀'.repeat(1900), proof: [{ link: PR }, { link: COMMIT }] }));
  const prompt = P.judgePrompt({ title: 'T', make: 'M', rubric: ['One'] }, out.work, '');
  assert.ok(prompt.includes(PR) && prompt.includes(COMMIT));
});
