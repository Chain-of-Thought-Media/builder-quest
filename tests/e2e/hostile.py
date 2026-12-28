"""End-to-end check that other players' docs can't inject HTML, claim another player's id, or break the owner's
Beta view; and that every view, the Beta view included, has exactly one h1 for owner and player alike. Every player writes their own players/, square/, cheers/, beta/ and suggestions/ doc, and the database
rules check only who writes, not what (web/capabilities.json). Runs against the in-memory stub (stub.js).

Needs Python Playwright and Google Chrome. From the repo root, after `python3 scripts/build.py`:
    python3 tests/e2e/hostile.py
Set CHROME to another Chrome binary if yours isn't at the Windows default path, and CHROME_SANDBOX=0 when running as root.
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

PWN = '<img src=x onerror="window.__PWN=(window.__PWN||0)+1">'
# Seed 1, injection and spoofing: every field has the right shape except the ones carrying HTML, so nothing crashes
# before the HTML would render.
inject = {
    'players/u-ann': {'xp': 100, 'level': 2, 'badges': ['m1'], 'secret': []},
    'players/u-bob': {'xp': PWN, 'level': PWN, 'badges': [], 'secret': []},
    'square/u-ann': {'items': [{'id': 'a1', 'questId': 'm1', 'caption': 'A real post by Ann', 'at': 1795400000000}]},
    # Bob has no badges, so his posts can't show; claiming Ann's id must not post them as Ann.
    'square/u-bob': {'id': 'u-ann', 'items': [{'id': 'b1', 'questId': 'm1', 'caption': 'Spoofed as Ann', 'at': 1795400000001}]},
    # Bob's cheer, claiming Ann's id, would turn into a self-cheer; it must count as Bob's.
    'cheers/u-bob': {'id': 'u-ann', 'items': ['u-ann:a1']},
    'beta/u-bob': {'ideas': PWN, 'days': [], 'lastAt': 1795400000000, 'opened': {}, 'results': {}},
}
# Seed 2, wrong types: lists that aren't lists, null results, a __proto__ key, junk suggestions.
broken = {
    'players/u-ann': {'xp': 100, 'level': 2, 'badges': ['m1'], 'secret': []},
    'players/u-bob': {'xp': 'lots', 'level': None, 'badges': 'm1', 'secret': []},
    # beta/u-bob is stored through JSON.parse below: in the seed's object literal, "__proto__" would set the prototype, not a key.
    'suggestions/u-bob': {'items': [None, 'text', {'title': 'A quest', 'make': 'Make it', 'at': 'soon', 'track': 'maker'},
                                    {'title': {'toString': None}, 'make': {'toString': None}, 'check': {'toString': None}, 'at': 1}]},
    # Ann's post is hidden, then her Square doc's items become an object: the Beta view's hidden list must survive it.
    'square/u-ann': {'items': {}},
    # ...and Bob's hidden post has a caption String() can't print.
    'square/u-bob': {'items': [{'id': 'b9', 'questId': 'm1', 'caption': {'toString': None}, 'at': 1}]},
    'hidden/square': {'keys': ['u-ann:a1', 'u-bob:b9']},
}
results = {}
def check(name, cond, detail=''):
    results[name] = bool(cond)
    print(('PASS ' if cond else 'FAIL ') + name + (f'  [{detail}]' if detail and not cond else ''))

VIEWS = ['map', 'square', 'profile', 'players', 'beta']
# The h1s a reader can reach: not in a hidden view, not in a closed dialog.
H1S = "[...document.querySelectorAll('h1')].filter(h => !h.closest('[hidden]') && !h.closest('dialog:not([open])')).map(h => h.textContent.trim())"
def one_h1(pg, who):
    for v in VIEWS:
        pg.evaluate(f"location.hash='#{v}'"); pg.wait_for_timeout(300)
        h = pg.evaluate(H1S)
        check(f'{who}: #{v} has exactly one h1', len(h) == 1, h)

def page(b, seed, owner=True):
    ctx = b.new_context(viewport={'width': 1280, 'height': 900})
    pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.add_init_script(f'window.__OWNER = {"true" if owner else "false"}; window.__SEED = ' + json.dumps(seed) + ';' + chr(10) + open(os.path.join(HERE, 'stub.js'), encoding='utf-8').read())
    return ctx, pg, errs

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CHROME, headless=True, chromium_sandbox=os.environ.get('CHROME_SANDBOX', '1') != '0')
    ctx, pg, errs = page(b, inject)
    pg.goto(URL + '#players'); pg.wait_for_timeout(700)
    bob = pg.locator('#v-players .crow', has_text='Bob Example')
    check('players: the board renders with Bob on it', bob.count() == 1)
    check('players: no HTML from a player doc runs', pg.evaluate('window.__PWN || 0') == 0, pg.evaluate('window.__PWN || 0'))
    check('players: no injected image on the board', pg.locator('#v-players img[src="x"]').count() == 0)
    check('players: HTML in level and XP shows as Lv 1 and 0 XP', bob.count() == 1 and 'Lv 1' in bob.inner_text() and '0 XP' in bob.inner_text(), bob.inner_text() if bob.count() else 'no row')
    pg.evaluate("location.hash='#square'"); pg.wait_for_timeout(500)
    feed = pg.locator('#v-square article.post:not(.example)')
    check('square: the real post shows', feed.filter(has_text='A real post by Ann').count() == 1, feed.count())
    check('square: a doc claiming another id posts nothing as them', feed.filter(has_text='Spoofed as Ann').count() == 0, feed.count())
    by = pg.evaluate("Rules.squareFeed(S.squareDocs, S.cheerDocs, S.players, Q, squareOpts()).find(i=>i.key==='u-ann:a1')?.cheeredBy.join(',')")
    check("square: a cheer claiming the author's id counts as its writer's", by == 'u-bob', by)
    pg.evaluate("location.hash='#beta'"); pg.wait_for_timeout(500)
    check('beta: the players table renders with Bob in it', pg.locator('#v-beta table.tbl tbody tr', has_text='Bob Example').count() == 1)
    check('beta: no HTML from a beta doc runs', pg.evaluate('window.__PWN || 0') == 0, pg.evaluate('window.__PWN || 0'))
    check('beta: no injected image', pg.locator('#v-beta img[src="x"]').count() == 0)
    one_h1(pg, 'owner')
    check('injection seed: no page errors', not errs, errs[:3])
    ctx.close()

    # A player who isn't the page's owner, opening #beta by hand, gets the owner-only note: still one h1.
    ctx, pg, errs = page(b, inject, owner=False)
    pg.goto(URL + '#beta'); pg.wait_for_timeout(700)
    check('player: #beta shows the owner-only note, not the tables', 'Only the owner of this page can see it.' in pg.locator('#v-beta').inner_text() and pg.locator('#v-beta table').count() == 0)
    one_h1(pg, 'player')
    check('player: no page errors', not errs, errs[:3])
    ctx.close()

    ctx, pg, errs = page(b, broken)
    pg.goto(URL + '#players'); pg.wait_for_timeout(700)
    pg.evaluate("""(async()=>{ const db = await claude.use('db'); await db.doc('beta/u-bob').set(JSON.parse('{"ideas":"many","days":"not a list","lastAt":"yesterday","opened":{"__proto__":1,"m1":1},"results":{"m1":null,"m2":"x"}}')); })()"""); pg.wait_for_timeout(200)
    bob = pg.locator('#v-players .crow', has_text='Bob Example')
    check('wrong types: the board still renders, Bob at Lv 1 and 0 XP', bob.count() == 1 and 'Lv 1' in bob.inner_text() and '0 XP' in bob.inner_text(), bob.inner_text() if bob.count() else 'no row')
    pg.evaluate("location.hash='#beta'"); pg.wait_for_timeout(500)
    check('wrong types: the Beta players table still renders', pg.locator('#v-beta table.tbl tbody tr', has_text='Bob Example').count() == 1)
    check('wrong types: a __proto__ quest id touches no shared prototype', pg.evaluate("({}).opened === undefined"))
    check('wrong types: the good suggestion still shows', pg.locator('#v-beta', has_text='A quest').count() == 1)
    check('wrong types: a hidden post whose doc broke is listed as gone', pg.locator('#v-beta', has_text='No longer in the author').count() == 1)
    check('wrong types: a hidden post with an unprintable caption is listed', pg.locator('#v-beta button[data-unhide="u-bob:b9"]').count() == 1)
    check('wrong types: no page errors', not errs, errs[:3])
    ctx.close(); b.close()

failed = [k for k, v in results.items() if not v]
print(f'\n{len(results) - len(failed)}/{len(results)} passed')
sys.exit(1 if failed else 0)
