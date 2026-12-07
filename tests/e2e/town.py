"""End-to-end check of the living town against the in-memory runtime stub (stub.js). Asserts values, not shapes.

Needs Python Playwright and Google Chrome. From the repo root, after `python3 scripts/build.py`:
    python3 tests/e2e/town.py              # screenshots go to tests/e2e/shots/ (ignored)
"""
import functools, http.server, os, sys, threading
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
WORK = 'My town is Lanternfall. Welcome, traveller: our streetlamps hum and the bakery never closes.'

results = {}
def check(name, cond, detail=''):
    results[name] = bool(cond)
    print(('PASS ' if cond else 'FAIL ') + name + (f'  [{detail}]' if detail and not cond else ''))

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CHROME, headless=True, chromium_sandbox=os.environ.get('CHROME_SANDBOX', '1') != '0')
    ctx = b.new_context(viewport={'width': 1280, 'height': 900}); pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.add_init_script('window.__SEED = {};\n' + STUB)
    pg.goto(URL); pg.wait_for_timeout(700)
    stages = lambda: pg.evaluate("[...document.querySelectorAll('#world .district')].map(e=>e.dataset.t+':'+e.className.match(/st(\\d)/)[1])")
    check('a new town: five districts, all building sites', stages() == ['maker:0', 'writer:0', 'founder:0', 'seller:0', 'show:0'], stages())
    check('the map says so to screen readers', 'The Workshop, building site' in (pg.get_attribute('#world', 'aria-label') or ''))
    check('a camp fire burns on each empty plot', pg.locator('#world .fire').count() == 5, pg.locator('#world .fire').count())
    check('no smoke before the Workshop opens', pg.locator('#world .smoke').count() == 0)
    check('two villagers walk the road of a new town', pg.locator('#world .life > g:has(> animateMotion)').count() == 2, pg.locator('#world .life > g:has(> animateMotion)').count())
    check('a builder hammers on every empty plot', pg.locator('#world .life animateTransform[type="rotate"]').count() == 5)
    check('every district layer was drawn as pixel art', pg.locator('#world .district img.px').count() == 5, pg.locator('#world .district img.px').count())

    # Pass the first quest: nothing plays behind the dialog, then the Workshop rises when it closes.
    pg.locator('.node.open', has_text='Name Your Town').click(); pg.wait_for_timeout(300)
    pg.fill('#ev', WORK); pg.click('#go'); pg.wait_for_timeout(700)
    check('no rise while the dialog is open', pg.locator('#world .district.rise').count() == 0)
    pg.keyboard.press('Escape'); pg.wait_for_timeout(1500)
    check('the Workshop grew to its first stage', stages()[0] == 'maker:1', stages())
    check('it rises into place once, alone', pg.evaluate("[...document.querySelectorAll('#world .district.rise')].map(e=>e.dataset.t)") == ['maker'])
    check('and the toast names it', 'The Workshop grew: open.' in (pg.locator('.toast').inner_text() if pg.locator('.toast').count() else ''))
    check('smoke rises from the Workshop now', pg.locator('#world .smoke').count() == 3)
    check('the plate reads Open', pg.locator('#world .lm[data-go="maker"] .stage').text_content() == 'Open', pg.locator('#world .lm[data-go="maker"] .stage').text_content())
    pg.locator('#world').screenshot(path=os.path.join(SHOTS, 'town-after-pass.png'))

    # A fresh load of the same saved game shows the grown town with no replay.
    saved = pg.evaluate("JSON.stringify(Object.fromEntries(window.__STORE))")
    pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.add_init_script('window.__SEED = ' + saved + ';\n' + STUB)
    pg.goto(URL); pg.wait_for_timeout(1500)
    check('after a reload it stays grown', stages()[0] == 'maker:1', stages())
    check('and does not replay the rise', pg.locator('#world .district.rise').count() == 0)

    # A sample game is another town: switching to it is not growth.
    pg.evaluate("enterSample('maya')"); pg.wait_for_timeout(1500)
    check('Maya\'s town shows her progress', stages()[0] != 'maker:0' and stages() != ['maker:1', 'writer:0', 'founder:0', 'seller:0', 'show:0'], stages())
    check('entering a sample plays no rise', pg.locator('#world .district.rise').count() == 0)
    pg.click('[data-sample-exit]'); pg.wait_for_timeout(1200)
    check('leaving it plays none either', pg.locator('#world .district.rise').count() == 0)
    check('no page errors', not errs, errs)
    ctx.close()

    # Growth that is still queued when the player opens a sample game waits for their own town.
    ctx = b.new_context(viewport={'width': 1280, 'height': 900}); pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.add_init_script('window.__SEED = {};\n' + STUB)
    pg.goto(URL); pg.wait_for_timeout(700)
    pg.locator('.node.open', has_text='Name Your Town').click(); pg.wait_for_timeout(300)
    pg.fill('#ev', WORK); pg.click('#go'); pg.wait_for_timeout(700)
    pg.evaluate("dlg.close(); enterSample('maya')"); pg.wait_for_timeout(1600)
    check('a queued rise never plays over a sample town', pg.locator('#world .district.rise').count() == 0)
    pg.click('[data-sample-exit]'); pg.wait_for_timeout(1600)
    check('it plays on your own Workshop when you come back', pg.evaluate("[...document.querySelectorAll('#world .district.rise')].map(e=>e.dataset.t)") == ['maker'] and stages()[0] == 'maker:1', stages())
    check('sample round trip: no page errors', not errs, errs)
    ctx.close()

    # Phone width: the town scrolls sideways and starts on the district you're heading for.
    ctx = b.new_context(viewport={'width': 390, 'height': 844}); pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.add_init_script('window.__SEED = {};\n' + STUB)
    pg.goto(URL); pg.wait_for_timeout(900)
    ov = pg.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
    check('phone: no sideways page scroll', ov <= 0, ov)
    check('phone: the town itself scrolls', pg.evaluate("(()=>{const w=document.getElementById('world');return w.scrollWidth>w.clientWidth})()"))
    check('phone: no page errors', not errs, errs)
    ctx.close()

    # Reduced motion: everything still draws, nothing animates.
    ctx = b.new_context(viewport={'width': 1280, 'height': 900}, reduced_motion='reduce'); pg = ctx.new_page()
    pg.add_init_script('window.__SEED = {};\n' + STUB)
    pg.goto(URL); pg.wait_for_timeout(700)
    anim = pg.evaluate("[...document.querySelectorAll('#world .fire,#world .boat,#world .birds,#world .cloudd')].filter(e=>getComputedStyle(e).animationName!=='none').length")
    check('reduced motion: the town holds still', anim == 0, anim)
    check('reduced motion: villagers stand, nothing moves in the life layer', pg.locator('#world .life animateMotion, #world .life animate, #world .life animateTransform').count() == 0 and pg.locator('#world .life rect').count() > 10)
    ctx.close(); b.close()

failed = [k for k, v in results.items() if not v]
print(f'\n{len(results) - len(failed)}/{len(results)} passed')
sys.exit(1 if failed else 0)
