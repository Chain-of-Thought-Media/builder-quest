"""End-to-end check of the level-up moment on the town map, against the in-memory runtime stub (stub.js).
Asserts values, not shapes.

Needs Python Playwright and Google Chrome. From the repo root, after `python3 scripts/build.py`:
    python3 tests/e2e/levelup.py           # screenshots go to tests/e2e/shots/ (ignored)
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

def first_pass(pg):
    pg.locator('.node.open', has_text='Name Your Town').click(); pg.wait_for_timeout(300)
    pg.fill('#ev', WORK); pg.click('#go'); pg.wait_for_timeout(700)

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CHROME, headless=True, chromium_sandbox=os.environ.get('CHROME_SANDBOX', '1') != '0')
    errs = []
    ctx = b.new_context(viewport={'width': 1280, 'height': 900}); pg = ctx.new_page()
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.add_init_script('window.__SEED = {};\n' + STUB)
    pg.goto(URL); pg.wait_for_timeout(700)
    banner = lambda q=None: (q or pg).locator('#world .lvl-banner')
    first_pass(pg)
    check('the verdict names the new level', 'Level 2: Tinkerer!' in pg.locator('#out').inner_text(), pg.locator('#out').inner_text()[:200])
    check('no banner behind the dialog', banner().count() == 0)
    pg.keyboard.press('Escape'); pg.wait_for_timeout(2300)
    check('after the Workshop rises, the level-up banner shows', banner().count() == 1)
    check('it names the level and title', banner().count() == 1 and banner().inner_text().split('\n')[-2:] == ['Level 2', 'Tinkerer'], banner().count() and banner().inner_text())
    check('screen readers hear it', banner().count() == 1 and banner().get_attribute('role') == 'status')
    check('the town pulls back', pg.locator('#world .world-in.pullback').count() == 1)
    check('lanterns go up', pg.locator('#world .lantern').count() == 9, pg.locator('#world .lantern').count())
    pg.locator('#world').screenshot(path=os.path.join(SHOTS, 'levelup.png'))
    pg.wait_for_timeout(4000)
    check('then the banner and lanterns clear', banner().count() == 0 and pg.locator('#world .lantern').count() == 0 and pg.locator('#world .world-in.pullback').count() == 0)
    check('it plays once', pg.evaluate('S.lvl') is None)

    # A fresh load of the same saved game doesn't replay it.
    import json
    saved = pg.evaluate("JSON.stringify(Object.fromEntries(window.__STORE))")
    pg2 = ctx.new_page(); pg2.on('pageerror', lambda e: errs.append(str(e)))
    pg2.add_init_script('window.__SEED = ' + saved + ';\n' + STUB)
    pg2.goto(URL); pg2.wait_for_timeout(2500)
    check('a reload does not replay the level-up', banner(pg2).count() == 0)

    # Leveling up and stepping into a sample game: it waits until you're back in your own town.
    pg3 = ctx.new_page(); pg3.on('pageerror', lambda e: errs.append(str(e)))
    pg3.add_init_script('window.__SEED = {};\n' + STUB)
    pg3.goto(URL); pg3.wait_for_timeout(700); first_pass(pg3)
    pg3.evaluate("enterSample('maya')"); pg3.wait_for_timeout(3000)
    check("not in Maya's town", banner(pg3).count() == 0)
    pg3.evaluate("exitSample()"); pg3.wait_for_timeout(2600)
    check('back home, it plays', banner(pg3).count() == 1 and 'Tinkerer' in banner(pg3).inner_text())

    # Stepping into a sample game after the moment has started, before the banner: it still waits.
    pg6 = ctx.new_page(); pg6.on('pageerror', lambda e: errs.append(str(e)))
    pg6.add_init_script('window.__SEED = {};\n' + STUB)
    pg6.goto(URL); pg6.wait_for_timeout(700); first_pass(pg6)
    pg6.keyboard.press('Escape'); pg6.wait_for_timeout(900)
    pg6.evaluate("enterSample('maya')"); pg6.wait_for_timeout(2500)
    check('entering a sample mid-moment holds the banner', banner(pg6).count() == 0)
    pg6.evaluate("exitSample()"); pg6.wait_for_timeout(2600)
    check('and it plays on return', banner(pg6).count() == 1)

    # A pass that doesn't change your level plays no banner.
    pg4 = ctx.new_page(); pg4.on('pageerror', lambda e: errs.append(str(e)))
    pg4.add_init_script('window.__SEED = {};\n' + STUB)
    pg4.goto(URL); pg4.wait_for_timeout(700)
    pg4.evaluate("S.lvl = null; const d = derive(S.subs); levelUp(d, d)")
    check('no level change, nothing queued', pg4.evaluate('S.lvl') is None)

    # Reduced motion: the banner still says it, nothing moves.
    rctx = b.new_context(viewport={'width': 390, 'height': 844}, reduced_motion='reduce'); pg5 = rctx.new_page()
    pg5.on('pageerror', lambda e: errs.append(str(e)))
    pg5.add_init_script('window.__SEED = {};\n' + STUB)
    pg5.goto(URL); pg5.wait_for_timeout(700); first_pass(pg5)
    pg5.keyboard.press('Escape'); pg5.wait_for_timeout(2300)
    check('reduced motion: the banner shows', banner(pg5).count() == 1)
    check('reduced motion: no pull-back, no lanterns', pg5.locator('#world .world-in.pullback').count() == 0 and pg5.locator('#world .lantern').count() == 0)
    if banner(pg5).count():
        r = pg5.evaluate("(()=>{const b=document.querySelector('#world .lvl-banner').getBoundingClientRect(), w=document.getElementById('world').getBoundingClientRect(); return [Math.round(b.left-w.left), Math.round(w.right-b.right)]})()")
        check('at phone width the banner sits inside the visible town', r[0] >= 0 and r[1] >= 0, r)
        pg5.locator('#world').screenshot(path=os.path.join(SHOTS, 'levelup-390.png'))

    check('no page errors', not errs, errs)
    b.close()

failed = [k for k, v in results.items() if not v]
print(f'\n{len(results) - len(failed)}/{len(results)} passed')
sys.exit(1 if failed else 0)
