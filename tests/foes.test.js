// The foes (core/foes.js names them, web/src/foes.js draws them): one for every ladder quest and none elsewhere, short
// lines, and sprites that draw.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const file = path.join(__dirname, '..', 'web', 'src', 'foes.js');
const src = fs.readFileSync(file, 'utf8');
const ctx = vm.createContext({});
// The page loads the shared core (core/foes.js among it) before its UI modules; load them in the same order here.
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'core', 'foes.js'), 'utf8'), ctx);
vm.runInContext(src + '\n;globalThis.Foes = Foes;', ctx);
const Foes = ctx.Foes;

const dir = path.join(__dirname, '..', 'quests');
const Q = fs.readdirSync(dir, { recursive: true }).filter(f => f.endsWith('.json')).map(f => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')));
const ladder = Q.filter(q => !q.side && !q.partner);
const others = Q.filter(q => q.side || q.partner);
// The raw sprites, read from the source: id -> {pal, rows}.
const SPRITES = Object.fromEntries([...src.matchAll(/\n\s{4}(\w+):\{weakness:[\s\S]*?pal:'([^']*)', eyes:'([^']*)',\s*px:'([^']*)'\}/g)].map(m => [m[1], { pal: m[2], eyes: m[3].split(' ').map(Number), rows: m[4].split('/') }]));

test('every ladder quest has a foe, future ones included, and nothing else does', () => {
  assert.equal(ladder.length, 20);
  for (const q of ladder) {
    const f = Foes.of(q.id);
    assert.ok(f, q.id);
    assert.equal(f.id, q.id);
    for (const k of ['name', 'taunt', 'weakness', 'fallen']) assert.equal(typeof f[k], 'string', `${q.id}.${k}`);
  }
  for (const q of others) { assert.equal(Foes.of(q.id), null, q.id); assert.equal(Foes.art(q.id), '', q.id); }
  assert.deepEqual([...Foes.ids()].sort(), ladder.map(q => q.id).sort());
  for (const id of ['nope', '', null, undefined, 'toString', '__proto__']) { assert.equal(Foes.of(id), null); assert.equal(Foes.art(id), ''); }
});

test('the lines are short, plain and kind to the player', () => {
  const names = new Set();
  for (const q of ladder) {
    const f = Foes.of(q.id);
    assert.ok(f.name.length > 3 && !names.has(f.name), q.id); names.add(f.name);
    assert.ok(f.taunt.length <= 90, `${q.id} taunt is ${f.taunt.length}`);
    assert.ok(f.weakness.length <= 60, `${q.id} weakness is ${f.weakness.length}`);
    assert.ok(f.fallen.length <= 90, `${q.id} fallen is ${f.fallen.length}`);
    for (const line of [f.name, f.taunt, f.weakness, f.fallen]) {
      assert.ok(!/[—–]/.test(line), `${q.id}: no dashes in “${line}”`);
      assert.ok(!line.includes("'"), `${q.id}: curly apostrophes in “${line}”`);
      assert.ok(!/\b(stupid|idiot|loser|lazy|dumb|fail(ure)?)\b/i.test(line), `${q.id}: kind words in “${line}”`);
    }
  }
});

test('each sprite is a 32 × 32 grid in its own few colours', () => {
  assert.deepEqual(Object.keys(SPRITES).sort(), ladder.map(q => q.id).sort());
  for (const [id, s] of Object.entries(SPRITES)) {
    const pal = Object.fromEntries(s.pal.split(' ').map(p => [p[0], p.slice(1)]));
    for (const hex of Object.values(pal)) assert.match(hex, /^[0-9a-f]{6}$/i, id);
    assert.equal(s.rows.length, 32, id);
    for (const r of s.rows) {
      assert.equal(r.length, 32, id);
      for (const ch of r) assert.ok('.konew'.includes(ch) || ch in pal, `${id}: ${ch} has no colour`);
    }
    const used = new Set(s.rows.join('').replace(/[.kon]/g, '').split('').map(ch => 'ew'.includes(ch) ? 'fffaf0' : pal[ch].toLowerCase()));
    assert.ok(used.size >= 4 && used.size <= 7, `${id} uses ${used.size} colours besides its outline`);
    assert.ok(s.rows.join('').includes('e'), `${id} has eyes`);
  }
});

test('a waiting silhouette has two separate glowing eyes on its face', () => {
  for (const [id, s] of Object.entries(SPRITES)) {
    assert.equal(s.eyes.length, 4, id);
    const [x1, y1, x2, y2] = s.eyes;
    assert.ok(Math.abs(x2 - x1) >= 3 || Math.abs(y2 - y1) >= 3, `${id}: the eyes don't merge`);
    for (const [x, y] of [[x1, y1], [x2, y2]]) for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]])
      assert.notEqual(s.rows[y + dy]?.[x + dx] ?? '.', '.', `${id}: eye at ${x},${y} sits on the sprite`);
    const glow = Foes.art(id, { state: 'waiting' }).match(/<path fill="#ffd75e" d="([^"]*)"/);
    assert.ok(glow && glow[1].split('M').length - 1 === 4, `${id}: two 2 × 2 eyes`);
  }
});

test('no two silhouettes are alike', () => {
  const mask = id => SPRITES[id].rows.join('').split('').map(c => c !== '.');
  const ids = Object.keys(SPRITES);
  for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
    const a = mask(ids[i]), b = mask(ids[j]);
    let both = 0, either = 0;
    for (let k = 0; k < a.length; k++) { both += a[k] && b[k]; either += a[k] || b[k]; }
    assert.ok(both / either < 0.85, `${ids[i]} and ${ids[j]} overlap ${(both / either).toFixed(2)}`);
  }
});

test('art draws every state as a small, hidden, crisp SVG', () => {
  for (const q of ladder) {
    const seen = new Set();
    for (const state of Foes.STATES) {
      const svg = Foes.art(q.id, { size: 28, state });
      assert.match(svg, /^<svg [^>]*aria-hidden="true"/, `${q.id} ${state}`);
      assert.match(svg, /shape-rendering="crispEdges"/);
      assert.match(svg, /width="28" height="28"/);
      assert.match(svg, new RegExp(`class="foe-art foe-${state}"`));
      assert.ok(svg.endsWith('</svg>'));
      assert.ok((svg.match(/<path /g) || []).length >= 3, `${q.id} ${state} draws`);
      assert.ok(!/NaN|undefined/.test(svg), `${q.id} ${state}`);
      seen.add(svg);
    }
    assert.equal(seen.size, 4, `${q.id}: each state looks different`);
    assert.match(Foes.art(q.id, { state: 'sealed' }), /#c9cbd6/, 'a sealed foe wears a padlock');
    assert.match(Foes.art(q.id, { state: 'fallen' }), /#ffffff/, 'a fallen foe waves a white flag');
    assert.match(Foes.art(q.id), /width="48"/, 'default size');
    assert.equal(Foes.art(q.id, { state: 'bogus' }), Foes.art(q.id), 'an unknown state draws the foe facing');
  }
});

test('the file stays small', () => {
  assert.ok(fs.statSync(file).size < 46 * 1024, `${fs.statSync(file).size} bytes`);
});
