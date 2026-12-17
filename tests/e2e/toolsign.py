"""End-to-end check of the Workshop sign (your Toolsmith tool's name over the Workshop) against the in-memory runtime
stub (stub.js), and of text contrast in every skin as the browser draws it: the map's signs and headline, buttons and
marks on track colours, avatars and the PASSED stamp, at rest and on hover. Asserts values, not shapes.

Needs Python Playwright and Google Chrome. From the repo root, after `python3 scripts/build.py`:
    python3 tests/e2e/toolsign.py          # screenshots go to tests/e2e/shots/ (ignored)
"""
import functools, http.server, json, os, sys, threading
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
DIST = os.path.join(HERE, '..', '..', 'web', 'dist')
CHROME = os.environ.get('CHROME', r"C:\Program Files\Google\Chrome\Application\chrome.exe")
class _Quiet(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, '.html': 'text/html; charset=utf-8'}
    def log_message(self, *a): pass
_srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(_Quiet, directory=DIST))
threading.Thread(target=_srv.serve_forever, daemon=True).start()
URL = f'http://127.0.0.1:{_srv.server_port}/index.html'
SHOTS = os.path.join(HERE, 'shots'); os.makedirs(SHOTS, exist_ok=True)
STUB = open(os.path.join(HERE, 'stub.js'), encoding='utf-8').read()
WORK = 'I built Batch Timer at https://x.test/timer. It fixes forgetting the oven. I used it on Sunday for bread.'
def sub(i, qid, at): return {'id': f'seed{i}', 'questId': qid, 'tier': 'judged', 'verdict': 'pass', 'feedback': 'ok', 'quote': '', 'evidence': 'seeded', 'link': '', 'at': at}
SEED = {'data/users/u-me/seed1': sub(1, 'm1', 1764000000000), 'data/users/u-me/seed2': sub(2, 'm2', 1764000100000),
        'data/users/u-me/town': {'id': 'town', 'kind': 'town', 'name': 'Lanternfall', 'at': 1}}

results = {}
def check(name, cond, detail=''):
    results[name] = bool(cond)
    print(('PASS ' if cond else 'FAIL ') + name + (f'  [{detail}]' if detail and not cond else ''))

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CHROME, headless=True, chromium_sandbox=os.environ.get('CHROME_SANDBOX', '1') != '0')
    ctx = b.new_context(viewport={'width': 1280, 'height': 900}); pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.add_init_script('window.__SEED = ' + json.dumps(SEED) + ';\n' + STUB)
    pg.goto(URL); pg.wait_for_timeout(900)
    sign = lambda q=None: (q or pg).locator('#world .tool-sign')
    check('before Toolsmith, no sign over the Workshop', sign().count() == 0)
    g = pg.evaluate("""[guessToolName('I built Batch Timer to stop burning bread.'), guessToolName("It's called Fridge Ledger, and it works."),
      guessToolName('I built a tiny thing for my week.'), guessToolName('named The'), guessToolName('')]""")
    check('the tool-name guess reads the common ways of saying it', g == ['Batch Timer', 'Fridge Ledger', '', '', ''], g)

    pg.locator('.node.open', has_text='A Tool You').click(); pg.wait_for_timeout(300)
    pg.fill('#lnk', 'https://x.test/timer'); pg.fill('#ev', WORK); pg.click('#go'); pg.wait_for_timeout(800)
    check('the pass offers to hang the sign, prefilled', pg.locator('#tooln').count() == 1 and pg.input_value('#tooln') == 'Batch Timer', pg.locator('#tooln').count() and pg.input_value('#tooln'))
    check('and no gate form on this quest', pg.locator('#gaten').count() == 0)
    pg.click('#toolf button[type=submit]'); pg.wait_for_timeout(300)
    check('once saved, the form says it is the sign over your Workshop', 'The sign over your Workshop' in pg.locator('#toolf label').inner_text())
    pg.keyboard.press('Escape'); pg.wait_for_timeout(3500)
    check('the Workshop wears the name', sign().count() == 1 and sign().text_content() == 'Batch Timer', sign().count() and sign().text_content())
    check('screen readers hear it on the map', 'The Workshop (Batch Timer), ' in (pg.get_attribute('#world', 'aria-label') or ''), pg.get_attribute('#world', 'aria-label'))
    st = json.loads(pg.evaluate("JSON.stringify(Object.fromEntries(window.__STORE))"))
    town = st.get('data/users/u-me/town', {})
    check('the gate name survives naming the tool', town.get('name') == 'Lanternfall' and town.get('tool') == 'Batch Timer', town)
    check('the gate still reads the town name', pg.locator('#world .gate-sign').text_content() == 'Lanternfall')
    check('the tool name is nowhere others can read', not any('Batch Timer' in json.dumps(v) for k, v in st.items() if not k.startswith('data/users/')))
    pg.locator('#world').screenshot(path=os.path.join(SHOTS, 'toolsign.png'))

    # Your sign is a button back into Toolsmith (keyboard users too), prefilled with the name.
    check('your sign is a focusable button', pg.evaluate("document.querySelector('#world .tool-sign').tagName") == 'BUTTON')
    sign().focus(); pg.keyboard.press('Enter'); pg.wait_for_timeout(400)
    check('it reopens Toolsmith with the name to rename', (pg.locator('#dlgTitle').text_content() or '').startswith('A Tool You') and pg.input_value('#tooln') == 'Batch Timer')
    pg.keyboard.press('Escape'); pg.wait_for_timeout(400)
    # Renaming from the Town Founder quest leaves the tool alone.
    pg.evaluate("openQuest('m1')"); pg.wait_for_timeout(400)
    pg.fill('#gaten', 'Emberly'); pg.click('#gatef button[type=submit]'); pg.wait_for_timeout(300); pg.keyboard.press('Escape'); pg.wait_for_timeout(600)
    check('renaming the town keeps the tool', sign().text_content() == 'Batch Timer' and pg.locator('#world .gate-sign').text_content() == 'Emberly')

    # Only ever text.
    pg.evaluate("S.town={...S.town, tool:'<img src=x onerror=window.__PWN=1>'}; render()"); pg.wait_for_timeout(400)
    check('markup in a tool name stays text', sign().text_content() == '<img src=x onerror=window.__PWN=1>' and pg.locator('#world .tool-sign *').count() == 0 and not pg.evaluate('window.__PWN||0'))
    pg.evaluate("S.town={...S.town, tool:'Batch Timer'}; render()"); pg.wait_for_timeout(300)

    # Sample games show theirs, never yours.
    pg.evaluate("enterSample('maya')"); pg.wait_for_timeout(700)
    check("Maya's Workshop has her tool's name", sign().count() == 1 and sign().text_content() == 'Batch Scaler', sign().count() and sign().text_content())
    check("her sign isn't a button into your quest", pg.evaluate("document.querySelector('#world .tool-sign').tagName") == 'SPAN')
    pg.evaluate("enterSample('rosa')"); pg.wait_for_timeout(700)
    check('a sample player without Toolsmith has no sign', sign().count() == 0)
    pg.evaluate("exitSample()"); pg.wait_for_timeout(700)
    check('back home, yours is back', sign().text_content() == 'Batch Timer')

    # Phone width.
    store = pg.evaluate("JSON.stringify(Object.fromEntries(window.__STORE))")
    pg3 = b.new_page(viewport={'width': 320, 'height': 800}); pg3.on('pageerror', lambda e: errs.append(str(e)))
    pg3.add_init_script('window.__SEED = ' + store + ';\n' + STUB)
    pg3.goto(URL); pg3.wait_for_timeout(1200); pg3.evaluate("document.getElementById('world').scrollLeft=0"); pg3.wait_for_timeout(200)
    r = pg3.evaluate("(()=>{const s=document.querySelector('#world .tool-sign').getBoundingClientRect(), w=document.getElementById('world').getBoundingClientRect(); return [Math.round(s.left-w.left), Math.round(s.top-w.top), document.documentElement.scrollWidth, document.querySelector('#world .tool-sign').scrollWidth <= document.querySelector('#world .tool-sign').clientWidth]})()")
    check('at 320px the sign sits inside the town, unclipped', r[0] >= 0 and r[1] >= 0 and r[3], r)
    check('and the page does not scroll sideways', r[2] <= 320, r)
    pg3.locator('#world').screenshot(path=os.path.join(SHOTS, 'toolsign-320.png'))

    check('no page errors', not errs, errs)
    b.close()

# ---------- Contrast in every skin, from the browser's own computed colours ----------
# For each element: its computed text colour against every colour that can sit behind it. That is its own background,
# each stop of its own background gradient, then whatever shows through, walking up the ancestors to the first opaque
# ground. color-mix() and var() are resolved by the browser, so a skin override, a :hover rule or a selector spelled
# another way is measured exactly as it is drawn. WCAG AA: 4.5:1, or 3:1 for large text (24px, or 18.66px bold).
CONTRAST = r"""([sel, one]) => {
  const probe = document.body.appendChild(document.createElement('i')); probe.style.display = 'none';
  const rgba = str => {  // any CSS colour -> [r, g, b, a] on 0..1, as the browser computes it
    probe.style.color = ''; probe.style.color = str; const c = getComputedStyle(probe).color;
    let m = c.match(/^rgba?\(([^)]+)\)$/);
    if (m) { const v = m[1].split(/[\s,/]+/).filter(Boolean).map(parseFloat); return [v[0] / 255, v[1] / 255, v[2] / 255, v.length > 3 ? v[3] : 1]; }
    m = c.match(/^color\(srgb\s+([^)]+)\)$/);
    if (m) { const v = m[1].split(/[\s/]+/).filter(Boolean).map(x => x.endsWith('%') ? parseFloat(x) / 100 : parseFloat(x)); return [v[0], v[1], v[2], v.length > 3 ? v[3] : 1]; }
    throw new Error('unparsed colour ' + str + ' -> ' + c);
  };
  const over = (top, under) => { const a = top[3]; return [0, 1, 2].map(i => top[i] * a + under[i] * (1 - a)).concat(1); };
  const stops = (img, cur) => {  // the colours in a background-image, nested color-mix() kept whole
    const out = [], re = /(color-mix|rgba?|hsla?|color|oklch|oklab|lab|lch)\(|\btransparent\b|\bcurrentcolor\b/gi; let m;
    while ((m = re.exec(img))) {
      const w = m[0].toLowerCase(); if (w === 'transparent') { out.push('transparent'); continue; } if (w === 'currentcolor') { out.push(cur); continue; }
      let d = 1, j = re.lastIndex; while (d && j < img.length) { d += img[j] === '(' ? 1 : img[j] === ')' ? -1 : 0; j++; }
      out.push(img.slice(m.index, j)); re.lastIndex = j;
    }
    return out;
  };
  const grounds = el => {
    if (!el) return [[1, 1, 1, 1]];
    const cs = getComputedStyle(el), own = rgba(cs.backgroundColor);
    // The page texture on body is a scatter of faint 1px dots, not a ground: body counts by its colour alone.
    const img = el === document.body || el === document.documentElement || cs.backgroundImage === 'none' ? [] : stops(cs.backgroundImage, cs.color).map(rgba);
    const below = own[3] === 1 ? [own] : grounds(el.parentElement).map(g => over(own, g));
    return img.length ? img.flatMap(s => below.map(g => over(s, g))) : below;
  };
  const lum = c => { const f = v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const hex = c => '#' + c.slice(0, 3).map(v => Math.round(v * 255).toString(16).padStart(2, '0')).join('');
  const els = one ? [one] : [...document.querySelectorAll(sel)].filter(el => el.getClientRects().length && !el.closest('[hidden]') && !el.closest('dialog:not([open])'));
  const rows = els.map(el => {
    const cs = getComputedStyle(el), size = parseFloat(cs.fontSize), large = size >= 24 || (size >= 18.66 && parseInt(cs.fontWeight) >= 700);
    const need = large ? 3 : 4.5, fg = rgba(cs.color);
    const worst = grounds(el).map(g => ({ g, r: ratio(over(fg, g), g) })).sort((a, b) => a.r - b.r)[0];
    return { text: el.textContent.trim().slice(0, 24), r: Math.round(worst.r * 100) / 100, need, fg: hex(fg), bg: hex(worst.g) };
  });
  probe.remove(); return rows;
}"""
CSEED = {**SEED, 'data/users/u-me/seed3': sub(3, 'm3', 1764000200000),
         'data/users/u-me/town': {'id': 'town', 'kind': 'town', 'name': 'Lanternfall', 'tool': 'Batch Timer', 'at': 1}}
def legible(pg, skin, sel, label, hover=False):
    if hover:  # every match, each measured while the pointer is on it: a hover rule scoped to one container counts
        rows = []; els = pg.locator(sel).locator('visible=true')
        for i in range(els.count()):
            el = els.nth(i); el.hover(); pg.wait_for_timeout(60)
            rows += el.evaluate(f'el => ({CONTRAST})([null, el])')
        pg.mouse.move(0, 0)
    else: rows = pg.evaluate(CONTRAST, [sel, None])
    bad = [f"{r['text']!r} {r['fg']} on {r['bg']}: {r['r']} < {r['need']}" for r in rows if r['r'] < r['need']]
    check(f'{skin}: {label}{" on hover" if hover else ""} is legible', rows and not bad, bad[:3] or 'no element found')

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CHROME, headless=True, chromium_sandbox=os.environ.get('CHROME_SANDBOX', '1') != '0')
    pg = b.new_page(viewport={'width': 1280, 'height': 900}); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.add_init_script('window.__SEED = ' + json.dumps(CSEED) + ';\n' + STUB)
    pg.goto(URL); pg.wait_for_timeout(900)
    surfaces = {}
    for skin in ['parchment', 'night', 'neon', 'classical']:
        pg.evaluate(f"location.hash='#map'; applySkin('{skin}'); render()"); pg.wait_for_timeout(500); pg.mouse.move(0, 0)
        # The skin must really be on: otherwise every pass would measure the same colours.
        on, surface = pg.evaluate("[document.documentElement.dataset.skin, getComputedStyle(document.documentElement).getPropertyValue('--surface').trim()]")
        check(f'{skin}: the skin is applied, with a --surface no other skin had', on == skin and surface and surface not in surfaces.values(), [on, surface, surfaces])
        surfaces[skin] = surface
        legible(pg, skin, '#world .tool-sign', 'the tool sign'); legible(pg, skin, '#world .tool-sign', 'the tool sign', hover=True)
        legible(pg, skin, '#world .gate-sign', 'the town gate sign'); legible(pg, skin, '#world .gate-sign', 'the town gate sign', hover=True)
        legible(pg, skin, '.hero h1 em', "the headline's highlighted words")
        legible(pg, skin, '#v-map .btn.tc', 'the Start buttons'); legible(pg, skin, '#v-map .btn.tc', 'a Start button', hover=True)
        pg.click('#tab-featured')  # featured quests share a tab strip below the quest paths
        legible(pg, skin, '#v-map .mono-mark', 'featured-quest marks')
        pg.click('#tab-side')
        pg.locator('#v-map .btn.tc').locator('visible=true').first.click(); pg.wait_for_timeout(400)
        legible(pg, skin, '#dlgBody .btn.tc', "the quest's send button"); legible(pg, skin, '#dlgBody .btn.tc', "the quest's send button", hover=True)
        pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
        pg.evaluate("openQuest('m1')"); pg.wait_for_timeout(400)
        legible(pg, skin, '#dlgBody .verdict.pass .stamp', 'the PASSED stamp')
        pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
        for v in ['profile', 'players']:
            pg.evaluate(f"location.hash='#{v}'"); pg.wait_for_timeout(400)
            legible(pg, skin, f'#v-{v} .avatar', f'avatars in #{v}')
    check('contrast pass: no page errors', not errs, errs[:3])
    b.close()

failed = [k for k, v in results.items() if not v]
print(f'\n{len(results) - len(failed)}/{len(results)} passed')
sys.exit(1 if failed else 0)
