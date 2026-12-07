// Build log: what a player's agents shipped, read from session logs. A record only: it never awards anything.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const B = require('../core/builds.js');

const LOG = `# Session Log: 2026-11-24

## Session: 13:03

### Topics
- Builder Quest hill-climb

### Built
- https://github.com/o/r/pull/1 · merged · autonomous · Add a dark mode
- https://claude.ai/artifact/example123 · published · paired · Builder Quest v6
- shipped the square, trust me
- https://github.com/o/r/pull/9 · done · autonomous · Wrong state

### Open Threads
- https://github.com/o/r/pull/10 · merged · autonomous · Not under Built, so ignored
`;

test('reads only the Built section and counts lines it could not read', () => {
  const { builds, skipped } = B.parse(LOG, '2026-11-24');
  assert.equal(builds.length, 2);
  assert.equal(skipped, 2);
  assert.deepEqual(builds[0], { link: 'https://github.com/o/r/pull/1', state: 'merged', how: 'autonomous', title: 'Add a dark mode', date: '2026-11-24', kind: 'pr', where: 'o/r' });
  assert.equal(builds[1].kind, 'page');
});

test('examples in code fences are not builds', () => {
  const log = [
    '## Examples', '```markdown', '### Built', '- https://github.com/o/r/pull/7 · merged · autonomous · An example', '```',
    '### Built', '~~~', '- https://github.com/o/r/pull/8 · merged · autonomous · Example inside Built', '````', '~~~',
    '- https://github.com/o/r/pull/1 · merged · autonomous · Real build',
  ].join('\n');
  const { builds, skipped } = B.parse(log, '2026-11-24');
  assert.deepEqual(builds.map(x => x.link), ['https://github.com/o/r/pull/1']);
  assert.equal(skipped, 0);
  // Not fences (CommonMark): an inline code span with triple backticks, and a marker indented by a tab.
  for (const notFence of ['```inline code``` here', '\t```']) {
    const real = B.parse([notFence, '### Built', '- https://github.com/o/r/pull/1 · merged · autonomous · Real'].join('\n'));
    assert.deepEqual(real.builds.map(x => x.link), ['https://github.com/o/r/pull/1'], JSON.stringify(notFence));
  }
  // A fence whose info string holds U+2028 (part of the line in CommonMark) is still a fence.
  const sep = B.parse(['### Built', '```markdown sample', '- https://github.com/o/r/pull/9 · merged · autonomous · Example', '```'].join('\n'));
  assert.deepEqual(sep.builds, []);
  // Only spaces and tabs may follow a closing marker: a marker followed by U+2028 leaves the fence open.
  const open = B.parse(['### Built', '```', '``` ', '- https://github.com/o/r/pull/9 · merged · autonomous · Example', '```'].join('\n'));
  assert.deepEqual(open.builds, []);
  const real = '- https://github.com/o/r/pull/1 · merged · autonomous · Real';
  const ex = '- https://github.com/o/r/pull/9 · merged · autonomous · Example';
  // A fence inside a list item ends with the item, so it can't hide the Built section after it.
  const inItem = B.parse(['## Notes', '- Notes', '  ```', '  some code', '### Built', real].join('\n'));
  assert.deepEqual(inItem.builds.map(x => x.link), ['https://github.com/o/r/pull/1'], 'fence ends with its list item');
  // A fence indented four spaces inside a list item is still a fence, so its example is not a build.
  const deep = B.parse(['### Built', '- A note on the format:', '    ```', `    ${ex}`, '    ```', real].join('\n'));
  assert.deepEqual(deep.builds.map(x => x.link), ['https://github.com/o/r/pull/1'], 'fence inside a list item');
  // Outside any list, an indented fence holds unindented lines until it closes.
  const page = B.parse(['### Built', '  ```', ex, '  ```', real].join('\n'));
  assert.deepEqual(page.builds.map(x => x.link), ['https://github.com/o/r/pull/1'], 'indented fence on the page');
  const only = (lines, why) => assert.deepEqual(B.parse(['### Built', ...lines, real].join('\n')).builds.map(x => x.link), ['https://github.com/o/r/pull/1'], why);
  only(['- - -', '  ```', ex, '  ```'], '"- - -" is a break, not a list item');
  only(['- ```', `  ${ex}`, '  ```'], 'a list marker can open a fence on its own line');
  only(['- outer', '  1. nested', '    ```', `    ${ex}`, '    ```'], 'back in the outer item after a nested one');
  only(['- \tnote', '      ```', `      ${ex}`, '      ```'], 'a marker padded by a space and a tab');
  // HTML comments and pre blocks hold raw text: a fence marker inside one opens nothing, and their examples are skipped.
  only(['<!--', '```', ex, '-->'], 'a fence marker inside a comment');
  only(['<pre>', '```', ex, '</pre>'], 'a fence marker inside a pre block');
  only(['<!-- one-line note -->', '<PRE class="x">', ex, '</pre>'], 'one-line comment, then a pre block');
  assert.deepEqual(B.parse(['### Built', '<!-- one-line note -->', real, '<!--', ex, '-->'].join('\n')).builds.map(x => x.link), ['https://github.com/o/r/pull/1'], 'a comment that closes on its own line');
  // In a <details> block a fence marker is raw HTML until the next blank line, so it can't pair with a later fence.
  assert.deepEqual(B.parse(['<details>', '```', '</details>', '', '### Built', real, '```', ex, '```'].join('\n')).builds.map(x => x.link), ['https://github.com/o/r/pull/1'], 'a fence marker inside <details>');
  only(['<details>', '', '```', ex, '```'], 'after the blank line that ends <details>, a fence is a fence again');
  // A list marker in a <div> block is raw HTML: it opens no list item that could shift a later fence.
  only(['<div></div>', '- literal marker', '', '  ```', ex, '  ```'], 'a list marker inside a <div> block');
  // A <div> block inside a list item ends with the item, so it can't stop the next item from opening.
  assert.deepEqual(B.parse(['- <div></div>', '### Built', '- Notes', '', '  ```', '  code', real, '```', ex, '```'].join('\n')).builds.map(x => x.link), ['https://github.com/o/r/pull/1'], 'a <div> block ends with its list item');
  // Only spaces and tabs make a blank line: a line of U+2028 or a no-break space doesn't end a <details> block.
  for (const sp of [' ', ' ']) {
    assert.deepEqual(B.parse(['<details>', sp, '```', '</details>', '', '### Built', real, '```', ex, '```'].join('\n')).builds.map(x => x.link), ['https://github.com/o/r/pull/1'], `a ${JSON.stringify(sp)} line inside <details>`);
  }
  // Only CommonMark whitespace may follow "<pre": with a no-break space it is not a pre block, so it hides nothing.
  assert.deepEqual(B.parse(['<pre class="x">', '### Built', real, '</pre>'].join('\n')).builds.map(x => x.link), ['https://github.com/o/r/pull/1'], '"<pre" then a no-break space');
  // Layouts where a build that main imports, and CommonMark shows as text under Built, was hidden: found in review or
  // by checking generated logs against commonmark.js. Each rule they name fails at least one of them when reverted.
  const has = (lines, why) => assert.ok(B.parse(lines.join('\n')).builds.some(x => x.link === 'https://github.com/o/r/pull/1'), why);
  has(['### Built', '<span>', '  ```', '', ' ' + real, '```'], 'a tag alone on its line is raw HTML up to the blank line (type 7)');
  has(['### Built', '   <![CDATA[', '   <style>', '  ]]>', real, ' </style>'], 'CDATA is raw HTML up to "]]>"');
  has(['### Built', ' - Notes', '<?php x ?>', '\t```', '   ' + real, '<div></div>'], '<?...?> is raw HTML');
  has(['### Built', '+ Notes', '<!DOCTYPE html>', '\t~~~', '   ' + real, 'Notes'], '<!DOCTYPE> is raw HTML');
  has(['### Built', '* Notes', '<span>', '   ~~~', real, '~~~'], 'an unindented line that continues an item\'s paragraph stays in the item');
  has(['### Built', '- Notes', '```inline code``` here', '  ```js', ' ' + real, '  ````'], 'inline code is not a fence, so it can\'t end an item');
  has(['### Built', 'Built', '2. Notes', '    ~~~', '    ' + real, '</pre>'], 'an ordered list from 2 can\'t interrupt a paragraph');
  has(['### Built', '\t1. Notes', '-', '   <pre>', ' ' + real, '  </style>'], 'nor an empty item, even indented four columns past the page');
  has(['### Built', '* Notes', ' -', '   ```js', '[docs]: https://example.com', '      ' + real, '````'], 'but an item of an open list still opens after one');
  has(['### Built', ' \u00a0', '2. Notes', '\t<script>', '   ' + real, '```'], 'a no-break-space line is paragraph text');
  has(['### Built', ' ---', '2. Notes', '   <script>', real, '\t</script>'], 'a break is not');
  has(['### Built', '- ## Example', ' ```inline code``` here', '    ```', '  ' + real, '- - -'], 'nor is a heading');
  // The Built section is read as on main (unindented "#" lines, even inside a block), whatever CommonMark makes of them.
  has(['``` x', '### Built', '````', ' ### Built', ' ' + real], 'a Built heading inside a fence still starts the section');
  has(['### Built', '<table>', '  ## Notes', '', real], 'an indented heading doesn\'t end it');
  has(['### Built', '- Notes', '  ## Example heading', real], 'nor does one inside a list item');
  assert.deepEqual(B.parse(['## Notes', '- Notes', '  ### Built', real].join('\n')).builds, [], 'and an indented Built heading doesn\'t start it');
  has(['### Built', '[docs]: https://example.com', '---', real], 'nor does an underline');
  has(['### Built', '**Built**', '=====', real], 'even under text that renders as Built');
  has(['### Built', 'Some prose', '<span>', '```', ex, '', ex, '```', real, '```', ex, '```'], 'a tag line can\'t interrupt a paragraph');
  has(['### Built', 'Some prose', '    - - -', '2. Notes', '   ```', 'sample', '   ```', real, '```'], 'a break four columns in continues one');
  has(['### Built', '[docs]: https://example.com', '=====', '<span>', '```', '', 'sample', '```', real, '```'], 'a link definition is not a paragraph to underline');
  has(['### Built', '[docs]: https://example.com "Docs"', '=====', '<span>', '```', '', 'sample', '```', real, '```'], 'nor one with a title');
  for (const d of ['https://example.com "A \\"quote\\" in it"', "https://example.com 'it\\'s'", 'https://example.com (a \\(b\\))', '<https://example.com/\\>>', 'https://example.com "a \\  b"', 'https://example.com "a \\  b"'])
    has(['### Built', '[docs]: ' + d, '=====', '<span>', '```', '', 'sample', '```', real, '```'], 'nor one with escapes: ' + d);
  // A bare carriage return is a line ending, so an escape can't swallow it.
  has(['### Built', '[docs]: <https://example.com\\\rx>', '=====', '<span>', '```', '', real, '```', ex, '```'], 'an escape doesn\'t join two lines');
  has(['### Built', '[docs]: https://example.com/docs)', '=====', '<span>', '```', '', real, '```', ex, '```'], 'an unbalanced ")" makes it text');
  for (const d of ['https://example.com/a(b', 'https://example.com/a)(b'])
    has(['### Built', '[docs]: ' + d, '=====', '<span>', '```', '', real, '```', ex, '```'], 'so does an unclosed or early-closed "(": ' + d);
  has(['### Built', '[docs]: <https://example.com\rx>', '=====', '<span>', '```', '', real, '```', ex, '```'], 'as does a line ending inside <...>');
  for (const l of ['[[docs]: https://example.com', '[ ]: https://example.com', '[a]b]: https://example.com'])
    has(['### Built', l, '=====', '<span>', '```', '', real, '```', ex, '```'], 'as does a bad label: ' + l);
  has(['### Built', '[' + 'a'.repeat(998) + '\\[]: https://example.com', '=====', '<span>', '```', '', real, '```', ex, '```'], 'as does a label over 999 characters (an escape counts as two)');
  has(['### Built', '[a\\]b]: https://example.com', '=====', '<span>', '```', '', 'sample', '```', real, '```'], 'but an escaped bracket is fine');
  has(['### Built', '[docs]: https://example.com/a(b)', '=====', '<span>', '```', '', 'sample', '```', real, '```'], 'but balanced parentheses are fine');
  has(['### Built', '[docs]: https://example.com extra words', '=====', '<span>', '```', '', real, '```', ex, '```'], 'but text after the link makes it a paragraph');
  has(['### Built', '[docs]: https://example.com', '2. Notes', '      <![CDATA[', '\t' + real, '- 1. Notes'], 'but a list from 2 still can\'t interrupt it');
  has(['### Built', '> quote', '=====', '<span>', '```', '', 'sample', '```', real, '```'], 'a line outside a quote doesn\'t underline it');
  has(['### Built', '> ```', '2. Notes', '   ```', '   code', real, '```', ex, '```'], 'a quoted fence opener ends one');
  has(['### Built', '100. Notes', '    ---', '     2. Notes', '        ```', '     body', '        ```', '     ' + real, '     ```'], 'a lazy line, even one that looks like a break, continues one');
  // More layouts from review rounds and generated logs (each once hid a build).
  has(['Some text', '</script>', '### Built', real], 'a tag line after a paragraph');
  has(['> quote', '    - - -', '  </script>', '### Built', '   ' + real], 'an indented break after a quote');
  has(['### Built', '   > ```', '  </pre>', ex, '', '    <pre>', '   ' + real, '1. Notes'], 'a quoted fence marker');
  has(['### Built', 'Built', '=====', '<span>', '```', '', real, '```'], 'an underlined heading, then a tag line');
  has(['### Built', '> quote', '---', real], 'a break after a quote');
  has(['### Built', '   1) Notes', '\t---', ' -->', ' =====', ' ' + real], 'lazy lines that look like blocks');
  // A block that never closes would hide the rest of the log, so it is read as plain text instead.
  const tail = (lines, why) => assert.deepEqual(B.parse(['### Built', ...lines].join('\n')).builds.map(x => x.link), ['https://github.com/o/r/pull/1'], why);
  tail(['```', real], 'an unclosed fence hides nothing');
  tail(['<!--', real], 'an unclosed comment hides nothing');
  tail(['<!--', '```', '-->', '~~~', ex, '~~~', '```', real], 'an unclosed fence after a closed example');
  // Past 50 unclosed blocks the parser stops reading blocks (as before fences were read), so a hostile log stays fast.
  const t0 = Date.now();
  const flood = B.parse([...Array(20000).fill('<!--'), '### Built', real].join('\n'));
  assert.ok(Date.now() - t0 < 3000, `20,000 unclosed comments took ${Date.now() - t0} ms`);
  assert.deepEqual(flood.builds.map(x => x.link), ['https://github.com/o/r/pull/1']);
  const capped = B.parse([...Array(50).fill('<!--'), '### Built', '~~~', ex, '~~~', real].join('\n'));
  assert.deepEqual(capped.builds.map(x => x.link), ['https://github.com/o/r/pull/9', 'https://github.com/o/r/pull/1'], 'past the cap, fences are plain text');
});

test('merge keeps the GitHub check when the winning copy has none', () => {
  const link = 'https://github.com/o/r/pull/1';
  const [m] = B.merge([{ link, state: 'merged', how: 'autonomous', title: 'One', date: '2026-11-24', at: 1764000000000 },
    { link, state: 'merged', how: 'autonomous', title: 'One, renamed', date: '2026-11-24' }]);
  assert.equal(m.title, 'One, renamed'); assert.equal(m.at, 1764000000000);
});

test('line() writes what parse() reads, and refuses a build without proof', () => {
  const l = B.line({ link: 'https://github.com/o/r/commit/abc123', state: 'merged', how: 'paired', title: '  A fix\nwith · a dot ' });
  assert.equal(l, '- https://github.com/o/r/commit/abc123 · merged · paired · A fix with · a dot');
  const back = B.parse(`### Built\n${l}`).builds[0];
  assert.equal(back.title, 'A fix with · a dot'); assert.equal(back.kind, 'commit');
  assert.throws(() => B.line({ link: '', state: 'merged', how: 'paired', title: 'Nothing to show' }), /proof link/);
  assert.throws(() => B.line({ link: 'http://x.test', state: 'merged', how: 'paired', title: 'Plain http' }), /https/);
  assert.throws(() => B.line({ link: 'https://x.test', state: 'claimed', how: 'paired', title: 'Bad state' }), /state/);
  assert.throws(() => B.line({ link: 'https://x.test', state: 'merged', how: 'solo', title: 'Bad how' }), /how/);
});

test('one entry per link: merged beats opened, and the first date is kept', () => {
  const pr = 'https://github.com/o/r/pull/3';
  const m = B.merge([
    ...B.parse(`### Built\n- ${pr} · opened · autonomous · Draft`, '2026-11-20').builds,
    ...B.parse(`### Built\n- ${pr} · merged · autonomous · Shipped`, '2026-11-22').builds,
    ...B.parse(`### Built\n- ${pr} · opened · autonomous · Reopened note`, '2026-11-23').builds,
  ]);
  assert.equal(m.length, 1);
  assert.equal(m[0].state, 'merged'); assert.equal(m[0].title, 'Shipped'); assert.equal(m[0].first, '2026-11-20');
});

test('build-log codes round-trip, split when large, and drop hostile rows', () => {
  const many = Array.from({ length: 130 }, (_, i) => ({ link: `https://github.com/o/r/pull/${i + 1}`, state: 'merged', how: 'autonomous', title: `Build number ${i + 1}`, date: '2026-11-24' }));
  const codes = B.encode(many);
  assert.equal(codes.length, 3);
  for (const c of codes) assert.match(c, /^BQB1\.[A-Za-z0-9_-]+$/);
  assert.equal(B.decode(codes.join('\n')).length, 130);
  const b64 = s => Buffer.from(s).toString('base64url');
  const bad = 'BQB1.' + b64(JSON.stringify({ b: [['javascript:alert(1)', 'merged', 'autonomous', 'xss'], ['https://x.test/a', 'merged', 'autonomous', '<img src=x onerror=1>', '2026-11-24'], 'nope', ['https://x.test/b', 'claimed', 'autonomous', 'bronze']] }));
  const d = B.decode(`paste: ${bad} and BQB1.!!!! and BQ1.abc`);
  assert.equal(d.length, 1); assert.equal(d[0].link, 'https://x.test/a');
  assert.equal(d[0].title, '<img src=x onerror=1>', 'titles stay plain text; the page escapes them');
  assert.deepEqual(B.decode('BQB1.' + b64('{"__proto__":{"b":[]}}')), []);
});

test('nothing in the build log can award a badge', () => {
  assert.equal(typeof B.award, 'undefined');
  for (const k of Object.keys(B)) assert.doesNotMatch(k, /xp|badge|award|pass/i);
});

test('a checked build carries when GitHub says it happened; an unchecked one does not', () => {
  const at = Date.UTC(2026, 10, 24, 18);
  const [checked, plain] = B.decode(B.encode([
    { link: 'https://github.com/o/r/pull/1', state: 'merged', how: 'autonomous', title: 'Checked one', date: '2026-11-24', at },
    { link: 'https://github.com/o/r/pull/2', state: 'merged', how: 'autonomous', title: 'Plain one', date: '2026-11-24' },
  ]));
  assert.equal(checked.at, at);
  assert.equal('at' in plain, false);
  const b64 = s => Buffer.from(s).toString('base64url');
  assert.equal('at' in B.decode('BQB1.' + b64(JSON.stringify({ b: [['https://x.test/a', 'merged', 'paired', 'Odd at', '', '1700000000000']] })))[0], false);
});
