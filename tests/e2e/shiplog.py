"""End-to-end check of the studio ship log on the Players page, against the in-memory runtime stub (stub.js).

Needs Python Playwright and Google Chrome. From the repo root, after `python3 scripts/build.py`:
    python3 tests/e2e/shiplog.py           # screenshots go to tests/e2e/shots/ (ignored)
"""
import functools, http.server, json, os, sys, threading
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '..', '..')
DIST = os.path.join(ROOT, 'web', 'dist')
CHROME = os.environ.get('CHROME', r"C:\Program Files\Google\Chrome\Application\chrome.exe")
class _Quiet(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, '.html': 'text/html; charset=utf-8'}
    def log_message(self, *a): pass
_srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(_Quiet, directory=DIST))
threading.Thread(target=_srv.serve_forever, daemon=True).start()
URL = f'http://127.0.0.1:{_srv.server_port}/index.html'
SHOTS = os.path.join(HERE, 'shots'); os.makedirs(SHOTS, exist_ok=True)
studio = json.load(open(os.path.join(ROOT, 'studios', 'chain-of-thought.json'), encoding='utf-8'))
newest = studio['ships'][0]
results = {}
def check(name, cond, detail=''):
    results[name] = bool(cond)
    print(('PASS ' if cond else 'FAIL ') + name + (f'  [{detail}]' if detail and not cond else ''))

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CHROME, headless=True, chromium_sandbox=os.environ.get('CHROME_SANDBOX', '1') != '0')
    ctx = b.new_context(viewport={'width': 1280, 'height': 900})
    pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.add_init_script('window.__SEED = {};\n' + open(os.path.join(HERE, 'stub.js'), encoding='utf-8').read())
    pg.goto(URL + '#players'); pg.wait_for_timeout(700)

    card = pg.locator('#v-players article.studio')
    check('one studio card', card.count() == 1, card.count())
    text = card.inner_text()
    check('name and public-record label', 'Chain of Thought' in text and 'PUBLIC RECORD' in text.upper(), text[:200])
    check('newest ship first', card.locator('ol.tl.ship li').first.inner_text().startswith(newest['date']), card.locator('ol.tl.ship li').first.inner_text())
    check('ten in the head, the rest folded', card.locator(':scope > ol.tl.ship li').count() == 10 and card.locator('details ol.tl.ship li').count() == len(studio['ships']) - 10)
    hrefs = card.locator('a').evaluate_all('as => as.map(a => a.getAttribute("href"))')
    check('every link is https', hrefs and all(h.startswith('https://') for h in hrefs), [h for h in hrefs if not h.startswith('https://')])
    check('count line says how many episodes', f"{sum(1 for s in studio['ships'] if s['kind']=='episode')} episodes" in text, text[:300])
    builds = pg.evaluate('S.builds.length'); streak = pg.evaluate('streakOf().weeks')
    check('ship log never reaches the Built list or the streak', builds == 0 and streak == 0, (builds, streak))
    check('no page errors', not errs, errs)
    card.screenshot(path=os.path.join(SHOTS, 'shiplog-studio.png'))
    ctx.close(); b.close()

failed = [k for k, v in results.items() if not v]
print(f'\n{len(results) - len(failed)}/{len(results)} passed')
sys.exit(1 if failed else 0)
