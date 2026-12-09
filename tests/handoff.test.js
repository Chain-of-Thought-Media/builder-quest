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
