"""End-to-end check of the Workshop sign (your Toolsmith tool's name over the Workshop) against the in-memory runtime
stub (stub.js). Asserts values, not shapes.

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

failed = [k for k, v in results.items() if not v]
print(f'\n{len(results) - len(failed)}/{len(results)} passed')
sys.exit(1 if failed else 0)
