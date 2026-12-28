// Text contrast in every skin, read straight from the skin tokens in web/src/index.html.
// WCAG 2.1 AA asks 4.5:1 for normal text. Each pair below is a token used as text on a token used behind it.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const html = fs.readFileSync(path.join(__dirname, '..', 'web', 'src', 'index.html'), 'utf8');
const SKINS = ['parchment', 'night', 'neon', 'classical'];

// Comments stripped, so a commented-out declaration or selector never counts.
const CSS = html.slice(html.indexOf('<style>'), html.indexOf('</style>')).replace(/\/\*[\s\S]*?\*\//g, '');
/** Every innermost rule in the page's CSS: {sel, body}. A rule inside @media keeps only its own selector. */
const RULES = [...CSS.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(m => ({ sel: m[1].trim(), body: m[2] }));

/** The tokens of the one rule whose selector list names `selector` exactly; it must set --bg and --ink. */
function tokens(selector, where = r => true) {
  const hits = RULES.filter(r => where(r) && r.sel.split(',').map(x => x.trim()).includes(selector));
  assert.equal(hits.length, 1, `${hits.length} rules for ${selector}`);
  const out = {};
  for (const m of hits[0].body.matchAll(/(--[\w-]+)\s*:\s*([^;}]+)/g)) out[m[1]] = m[2].trim();
  assert.ok(out['--bg'] && out['--ink'], `${selector}: no --bg/--ink, so this isn't a skin's block`);
  return out;
}
const SKIN = Object.fromEntries(SKINS.map(s => [s, tokens(`[data-skin="${s}"]`)]));

/** [r, g, b] on 0..255 from a hex colour; an array (a mix, with fractional channels) passes through unrounded. */
function rgb(c) {
  if (Array.isArray(c)) return c;
  let h = c.replace('#', ''); if (h.length === 3) h = [...h].map(x => x + x).join('');
  assert.match(h, /^[0-9a-f]{6}$/i, `not a hex colour: ${c}`);
  return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16));
}
function lum(c) {
  const f = v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  const [r, g, b] = rgb(c).map(v => f(v / 255));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

const TRACKS = ['--t-maker', '--t-writer', '--t-founder', '--t-seller', '--t-show'];
// What --tc is set to anywhere in the page: a track colour, or --accent / --muted for the next-quest card and locked rows.
const TC = [...TRACKS, '--accent', '--muted'];
const GROUNDS = ['--bg', '--surface', '--sunk'];
const PAIRS = [
  ...['--ink', '--body', '--muted'].flatMap(fg => GROUNDS.map(bg => [fg, bg])),
  // Track colours are text on cards: region titles, quest lines and badge names.
  ...TRACKS.map(fg => [fg, '--surface']),
  // Text on a track colour: Start buttons, partner initials, the avatar.
  ...TRACKS.map(bg => ['--on-track', bg]),
  ['--cta-ink', '--cta'], ['--accent-ink', '--accent'], ['--accent', '--surface'], ['--accent', '--bg'],
  // The town's gate sign on the map: ink on a plank.
  ['--ink', '--plank'],
];

for (const skin of SKINS) {
  test(`${skin}: every text pair meets 4.5:1`, () => {
    const t = SKIN[skin], bad = [];
    for (const [fg, bg] of PAIRS) {
      assert.ok(t[fg] && t[bg], `${skin} is missing ${!t[fg] ? fg : bg}`);
      const r = ratio(t[fg], t[bg]);
      if (r < 4.5) bad.push(`${fg} ${t[fg]} on ${bg} ${t[bg]}: ${r.toFixed(2)}`);
    }
    assert.deepEqual(bad, []);
  });
}

/** CSS color-mix(in srgb, a p%, b): each sRGB channel mixed linearly, as browsers do.
 * The Square's badge sits on a gradient between two such mixes of one track colour with --surface. Every point between is
 * the same mix at a percentage between the two, and luminance moves one way along it, so the two stops are the extremes. */
function mix(a, p, b) {
  const [x, y] = [rgb(a), rgb(b)];
  return x.map((v, i) => v * p / 100 + y[i] * (1 - p / 100)); // not rounded: Chrome keeps the fractions too
}
/** Rules whose selector list ends in `selector`, with any prefix (a skin) or pseudo-class (:hover) on it. */
const esc = t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const targets = selector => RULES.filter(x => x.sel.split(',').some(p => new RegExp(esc(selector) + '(?::{1,2}[\\w-]+(?:\\([^)]*\\))?)*$').test(p.trim())));
/** The Square badge's ground: the two tint percentages of its gradient, read from the CSS. */
function stageStops() {
  // Only one rule may paint the badge's ground, with one background declaration: a later one would win unchecked.
  const painting = targets('.post .stage').filter(x => /(?:^|;)\s*background(?:-color|-image)?\s*:/.test(x.body));
  assert.deepEqual(painting.map(x => x.sel), ['.post .stage'], 'rules that paint the Square badge ground');
  assert.equal(painting[0].body.match(/(?:^|;)\s*background(?:-color|-image)?\s*:/g).length, 1, '.post .stage sets its background more than once');
  const r = RULES.filter(x => x.sel === '.post .stage');
  assert.equal(r.length, 1, '.post .stage');
  const stops = [...r[0].body.matchAll(/color-mix\(in srgb,\s*var\(--tc\)\s+(\d+)%,\s*var\(--surface\)\)/g)].map(m => +m[1]);
  assert.ok(/background\s*:\s*linear-gradient\(/.test(r[0].body) && stops.length === 2, `.post .stage: expected a two-stop tint gradient, got ${stops}`);
  // Only those two stops: any other colour in the gradient could sit between them and be darker than either.
  const start = r[0].body.indexOf('linear-gradient(') + 'linear-gradient('.length;
  let depth = 1, end = start;
  while (depth && end < r[0].body.length) { const c = r[0].body[end++]; depth += c === '(' ? 1 : c === ')' ? -1 : 0; }
  const grad = r[0].body.slice(start, end - 1); // the gradient's own arguments, not the border after it
  const rest = grad.replace(/color-mix\(in srgb,\s*var\(--tc\)\s+\d+%,\s*var\(--surface\)\)/g, '');
  // What's left may only be an angle or direction, stop positions and commas: any other word could be a colour.
  const left = rest.replace(/-?[\d.]+(?:deg|turn|rad|grad|%|px)?|\bto\b|\b(?:top|bottom|left|right)\b|[\s,]/gi, '');
  assert.equal(left, '', `.post .stage: another colour in the gradient: ${rest}`);
  return stops;
}
/** The text colour a rule sets, as color-mix(in srgb,var(--a) p%,var(--b)): [a, p, b]. */
function mixOf(selector) {
  const sets = x => /(?:^|;)\s*color\s*:/.test(x.body);
  // Any other rule colouring the same element (a skin-prefixed override, say) would win and go unchecked: refuse it.
  const others = targets(selector).filter(x => sets(x) && x.sel !== selector);
  assert.deepEqual(others.map(x => x.sel), [], `rules that override the text colour of ${selector}`);
  const r = RULES.filter(x => x.sel === selector && sets(x));
  assert.equal(r.length, 1, `${r.length} rules set the text colour of ${selector}`);
  const m = r[0].body.match(/(?:^|;)\s*color\s*:\s*color-mix\(in srgb,\s*var\((--[\w-]+)\)\s+(\d+)%,\s*var\((--[\w-]+)\)\)/);
  assert.ok(m, `${selector} doesn't set its text colour with color-mix`);
  return [m[1], +m[2], m[3]];
}

/** The value of the one declaration of `prop` ('color' or 'background') on `selector`. Any other rule setting it on the
 * same element (a skin-prefixed override, a :hover) would win unchecked, so there may be only this one. */
function declOf(selector, prop) {
  const re = prop === 'color' ? /(?:^|;)\s*color\s*:\s*([^;]+)/g : /(?:^|;)\s*background(?:-color|-image)?\s*:\s*([^;]+)/g;
  const rules = targets(selector).filter(x => x.body.match(re));
  assert.deepEqual(rules.map(x => x.sel), [selector], `rules that set ${prop} on ${selector}`);
  const vals = [...rules[0].body.matchAll(re)].map(m => m[1].trim());
  assert.equal(vals.length, 1, `${selector} sets ${prop} ${vals.length} times`);
  return vals[0];
}
/** The PASSED verdict's ground, color-mix(in srgb,var(--a) p%,var(--b)), read from the CSS: [a, p, b]. */
function passGround() {
  const m = declOf('.verdict.pass', 'background').match(/^color-mix\(in srgb,\s*var\((--[\w-]+)\)\s+(\d+)%,\s*var\((--[\w-]+)\)\)$/);
  assert.ok(m, '.verdict.pass: expected a color-mix tint for its background');
  return [m[1], +m[2], m[3]];
}
/** A token from a plain var(--x) value. */
const tokenOf = (v, what) => { const m = v.match(/^var\((--[\w-]+)\)$/); assert.ok(m, `${what}: expected var(--token), got ${v}`); return m[1]; };

for (const skin of SKINS) {
  test(`${skin}: text on tinted grounds meets 4.5:1 (Square badge line, shelf labels, the PASSED stamp)`, () => {
    const t = SKIN[skin], bad = [];
    const textOn = (sel, tc) => { const [a, p, b] = mixOf(sel); return mix(t[a === '--tc' ? tc : a], p, t[b === '--tc' ? tc : b]); };
    for (const tc of TRACKS) {
      const bdg = textOn('.post .stage .bdg', tc);
      for (const pct of stageStops()) { const g = mix(t[tc], pct, t['--surface']); const r = ratio(bdg, g); if (r < 4.5) bad.push(`Square badge ${tc} on ${pct}% tint: ${r.toFixed(2)}`); }
      const lab = textOn('.shelf .lab', tc); const r = ratio(lab, t['--wall']); if (r < 4.5) bad.push(`shelf label ${tc} on --wall: ${r.toFixed(2)}`);
    }
    const [ga, gp, gb] = passGround();
    const stamp = textOn('.verdict.pass .stamp'); const r = ratio(stamp, mix(t[ga], gp, t[gb]));
    if (r < 4.5) bad.push(`PASSED stamp on ${gp}% ${ga}: ${r.toFixed(2)}`);
    assert.deepEqual(bad, []);
  });
}

for (const skin of SKINS) {
  test(`${skin}: map text on its own grounds (the tool sign 4.5:1, the headline's highlighted words 3:1 as large text)`, () => {
    const t = SKIN[skin], bad = [];
    // The tool sign on the map, a button once Toolsmith is done.
    const [sf, sb] = [tokenOf(declOf('.tool-sign', 'color'), '.tool-sign color'), tokenOf(declOf('.tool-sign', 'background'), '.tool-sign background')];
    const rs = ratio(t[sf], t[sb]); if (rs < 4.5) bad.push(`tool sign ${sf} on ${sb}: ${rs.toFixed(2)}`);
    // The headline's <em>: a highlighter band over the lower part, the page's --bg above it. The text sits on both.
    const ef = tokenOf(declOf('.hero h1 em', 'color'), '.hero h1 em color');
    const band = declOf('.hero h1 em', 'background').match(/^linear-gradient\(transparent\s+(\d+)%,\s*color-mix\(in srgb,\s*var\((--[\w-]+)\)\s+(\d+)%,\s*var\((--[\w-]+)\)\)\s+(\d+)%\)$/);
    assert.ok(band && band[1] === band[5], '.hero h1 em: expected linear-gradient(transparent N%, color-mix(...) N%)');
    // Above the band is transparent, so the page shows through: the band must mix into that same --bg to be what's drawn.
    assert.equal(band[4], '--bg', '.hero h1 em: the band should mix into --bg, the ground it sits on');
    const grounds = { '--bg': t['--bg'], [`${band[3]}% ${band[2]} band`]: mix(t[band[2]], +band[3], t['--bg']) };
    for (const [name, g] of Object.entries(grounds)) { const r = ratio(t[ef], g); if (r < 3) bad.push(`headline em ${ef} on ${name}: ${r.toFixed(2)}`); }
    assert.deepEqual(bad, []);
  });
}

test('the streak flame, unlit, is drawn in --muted: 4.5:1 on the header in every skin', () => {
  assert.match(html, /const flameOut = \(size=16\) => sprite\(FLAME, \{o:'var\(--muted\)'/);
  for (const skin of SKINS) assert.ok(ratio(SKIN[skin]['--muted'], SKIN[skin]['--surface']) >= 4.5, skin);
});

test('the dark-mode fallback (no skin chosen, device in dark mode) uses Night\'s colours', () => {
  const sel = ':root:not([data-theme="light"]):not([data-skin])';
  const at = CSS.indexOf(sel), media = CSS.lastIndexOf('@media', at);
  assert.ok(at !== -1 && media !== -1 && /^@media\s*\(prefers-color-scheme:\s*dark\)\s*\{\s*$/.test(CSS.slice(media, at)), 'the fallback must sit directly inside @media (prefers-color-scheme: dark)');
  const auto = tokens(sel);
  const night = SKIN.night;
  const differ = Object.keys(auto).filter(k => k in night && auto[k] !== night[k]);
  const missing = Object.keys(night).filter(k => /^#/.test(night[k]) && !(k in auto));
  assert.deepEqual(differ, [], 'tokens the fallback sets differently from Night');
  assert.deepEqual(missing, [], 'Night colours the fallback leaves out');
});

test('text on a track colour reads --on-track in every rule that styles it, skin overrides included', () => {
  for (const cls of ['.btn.tc', '.mono-mark', '.avatar']) {
    // The last compound selector must carry every class of cls, in any order (.btn.tc or .tc.btn).
    const need = cls.split('.').filter(Boolean);
    const rules = RULES.filter(r => r.sel.split(',').some(x => { const last = x.trim().split(/\s+/).pop(); const has = new Set(last.match(/\.[\w-]+/g) || []); return need.every(c => has.has('.' + c)); }));
    const colours = rules.flatMap(r => [...r.body.matchAll(/(?:^|;)\s*color\s*:\s*([^;]+)/g)].map(m => [r.sel, m[1].trim()]));
    assert.ok(colours.some(([, v]) => v === 'var(--on-track)'), `${cls} never reads --on-track`);
    assert.deepEqual(colours.filter(([, v]) => v !== 'var(--on-track)'), [], `${cls} text set to something other than --on-track`);
    // ...and on a ground drawn only from track colours, each checked against --on-track in every skin.
    const grounds = rules.flatMap(r => [...r.body.matchAll(/(?:^|;)\s*background(?:-color|-image)?\s*:\s*([^;]+)/g)].map(m => [r.sel, m[1].trim()]));
    assert.ok(grounds.length, `${cls}: no rule sets its ground`);
    for (const [sel, v] of grounds) {
      const used = [...v.matchAll(/var\((--[\w-]+)\)/g)].map(m => m[1]);
      // Anything but those tokens, a gradient and its angle could be a colour of its own.
      const left = v.replace(/var\(--[\w-]+\)|linear-gradient\(|\)|-?[\d.]+(?:deg|turn|%)?|to|(?:top|bottom|left|right)|[\s,]/g, '');
      assert.ok(used.length && left === '', `${sel}: ground isn't only tokens: ${v}`);
      for (const skin of SKINS) for (const tok of used.flatMap(u => u === '--tc' ? TC : [u])) {
        const g = SKIN[skin][tok]; assert.ok(g, `${sel}: ${skin} has no ${tok}`);
        const r = ratio(SKIN[skin]['--on-track'], g); assert.ok(r >= 4.5, `${skin}: --on-track on ${sel}'s ${tok}: ${r.toFixed(2)}`);
      }
    }
  }
});

test('the ratio itself: black on white is 21, a colour on itself is 1', () => {
  assert.equal(ratio('#000000', '#ffffff').toFixed(2), '21.00');
  assert.equal(ratio('#C8611F', '#C8611F'), 1);
});
