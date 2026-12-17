"""End-to-end check of the Square against an in-memory runtime stub (stub.js). Asserts values, not shapes.

Needs Python Playwright and Google Chrome. From the repo root, after `python3 scripts/build.py`:
    python3 tests/e2e/square.py            # serves web/dist itself; screenshots go to tests/e2e/shots/ (ignored)
Set CHROME to another Chrome binary if yours isn't at the Windows default path.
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
seed = {
    'players/u-ann': {'xp': 100, 'level': 2, 'badges': ['m1'], 'secret': []},
    'players/u-bob': {'xp': 0, 'level': 1, 'badges': [], 'secret': []},
    'square/u-ann': {'items': [
        {'id': 'a1', 'questId': 'm1', 'caption': 'Welcome to Marrowmere, where the fog is friendly.', 'link': 'https://example.com/town', 'at': 1795400000000},
        {'id': 'a2', 'questId': 'm3', 'caption': 'Not earned, must not show', 'at': 1795400000001},
        {'id': 'a3', 'questId': 'm1', 'caption': '<img src=x onerror=alert(1)>', 'link': 'javascript:alert(1)', 'at': 1795300000000},
        {'id': 'x|m9', 'questId': 'm1', 'caption': 'Pipe in the id, must not show', 'at': 1795400000002},
    ]},
    'cheers/u-bob': {'items': ['u-ann:a1']},
    'cheers/u-ann': {'items': ['u-ann:a1']},  # a self-cheer: must not count
}
results = {}
def check(name, cond, detail=''):
    results[name] = bool(cond)
    print(('PASS ' if cond else 'FAIL ') + name + (f'  [{detail}]' if detail and not cond else ''))

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CHROME, headless=True, chromium_sandbox=os.environ.get('CHROME_SANDBOX', '1') != '0')
    ctx = b.new_context(viewport={'width': 1280, 'height': 900})
    pg = ctx.new_page(); errs = []; dialogs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('dialog', lambda d: (dialogs.append(d.message), d.dismiss()))
    pg.add_init_script('window.__SEED = ' + json.dumps(seed) + ';\n' + open(os.path.join(HERE, 'stub.js'), encoding='utf-8').read())
    pg.goto(URL + '#square'); pg.wait_for_timeout(700)

    posts = pg.locator('#v-square article.post:not(.example)')
    check('feed shows only the earned, valid posts', posts.count() == 2, posts.count())
    first = posts.nth(0)
    check('newest first, author name resolved', 'Ann Example' in first.inner_text() and 'Marrowmere' in first.inner_text(), first.inner_text()[:120])
    check('self-cheer ignored: count is 1', first.locator('[data-cheer]').inner_text().strip() == '1', first.locator('[data-cheer]').inner_text())
    check('https link rendered', first.locator('a.open').get_attribute('href') == 'https://example.com/town')
    second = posts.nth(1)
    check('markup in a caption is text, not HTML', second.locator('img').count() == 0 and '<img' in second.inner_text())
    check('javascript: link dropped', second.locator('a.open').count() == 0)
    pg.screenshot(path=os.path.join(SHOTS, 'square-feed.png'))

    first.locator('[data-cheer]').click(); pg.wait_for_timeout(200)
    store = lambda k: pg.evaluate(f"(()=>{{const v=window.__STORE.get({json.dumps(k)}); return v?JSON.parse(JSON.stringify(v)):null}})()")
    check('cheer saved once to my own doc', store('cheers/u-me') == {'items': ['u-ann:a1']}, store('cheers/u-me'))
    first = pg.locator('#v-square article.post:not(.example)').nth(0)
    check('cheer count goes to 2 and button pressed', first.locator('[data-cheer]').inner_text().strip() == '2' and first.locator('[data-cheer]').get_attribute('aria-pressed') == 'true')
    first.locator('[data-cheer]').click(); pg.wait_for_timeout(200)
    check('second tap removes the cheer', store('cheers/u-me') == {'items': []}, store('cheers/u-me'))
    btn = lambda: pg.locator('#v-square article.post', has_text='fog is friendly').locator('[data-cheer]')
    btn().click(); btn().click(); btn().click(); pg.wait_for_timeout(400)
    check('three quick taps save what the last tap said (cheered)', store('cheers/u-me') == {'items': ['u-ann:a1']}, store('cheers/u-me'))
    btn().click(); pg.wait_for_timeout(300)

    pg.locator('#v-square article.post:not(.example)').nth(0).locator('[data-remix]').click(); pg.wait_for_timeout(300)
    check('remix opens the quest with a credit banner', pg.locator('#dlgBody .remixing').count() == 1 and 'Ann Example' in pg.locator('#dlgBody .remixing').inner_text())
    pg.fill('#ev', 'My town is called Lanternfall. Welcome, traveller: our streetlamps hum and the bakery never closes.')
    pg.click('#go'); pg.wait_for_timeout(600)
    check('judge passes and offers the Square', pg.locator('#sqBtn').count() == 1)
    # Sharing sits behind one disclosure on the pass screen, so a player opens it first.
    check('the share options start folded', not pg.locator('#sqBtn').is_visible())
    pg.click('#shareMore > summary'); pg.click('#sqBtn'); pg.wait_for_timeout(150)
    check('remix banner carried into the post form', pg.locator('#sqForm .remixing').count() == 1)
    pg.fill('#sqCap', 'Lanternfall: a remix of Marrowmere with streetlamps that hum.')
    pg.fill('#sqLink', 'javascript:alert(1)'); pg.click('#sqGo'); pg.wait_for_timeout(200)
    check('a non-https link is refused', (store('square/u-me') or {}).get('items') is None)
    # The store has a post this page's snapshot hasn't delivered yet (as when another tab just posted):
    # posting here must read fresh and keep it. This doesn't simulate two tabs writing at the same instant.
    pg.evaluate("window.__STORE.set('square/u-me', {items:[{id:'othertab',questId:'m1',caption:'From my other tab',at:1795450000000}]})")
    pg.fill('#sqLink', 'https://example.com/lanternfall'); pg.click('#sqGo'); pg.wait_for_timeout(300)
    allmine = (store('square/u-me') or {}).get('items') or []
    check('a post from another tab survives this one', [i['id'] for i in allmine][:1] == ['othertab'] and len(allmine) == 2, allmine)
    mine = [i for i in allmine if i['id'] != 'othertab']
    check('post saved with remix credit and no submission text', len(mine) == 1 and mine[0].get('remixOf') == {'by': 'u-ann', 'id': 'a1'} and 'evidence' not in mine[0] and 'Lanternfall' in mine[0]['caption'], mine)
    pl = store('players/u-me') or {}
    check('player card lists the badge (so the post validates)', 'm1' in (pl.get('badges') or []), pl)
    pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    pg.evaluate("location.hash='#square'"); pg.wait_for_timeout(400)
    posts = pg.locator('#v-square article.post:not(.example)')
    check('my post leads the feed', posts.count() == 4 and 'Test Player' in posts.nth(0).inner_text(), posts.count())
    check('my post carries the credit line', 'Remix of Ann Example' in posts.nth(0).inner_text())
    check('I cannot cheer my own post', posts.nth(0).locator('[data-cheer]').is_disabled())
    check('the original shows one remix', '1 remix' in pg.locator('#v-square article.post', has_text='fog is friendly').first.inner_text())
    check('I can take my post down; others show no Hide', posts.nth(0).locator('[data-down]').count() == 1 and pg.locator('#v-square article.post', has_text='fog is friendly').locator('[data-down]').count() == 0)
    pg.screenshot(path=os.path.join(SHOTS, 'square-after.png'), full_page=False)
    posts.nth(0).locator('[data-down]').click(); pg.wait_for_timeout(300)
    check('take down removes only that post', [i['id'] for i in (store('square/u-me') or {}).get('items') or []] == ['othertab'])
    check('no page errors or dialogs', not errs and not dialogs, (errs, dialogs))
    ctx.close()

    # Owner can hide someone else's post; a signed-out page shows examples only.
    ctx = b.new_context(viewport={'width': 390, 'height': 844}); pg = ctx.new_page()
    pg.add_init_script('window.__OWNER = true; window.__SEED = ' + json.dumps(seed) + ';\n' + open(os.path.join(HERE, 'stub.js'), encoding='utf-8').read())
    pg.goto(URL + '#square'); pg.wait_for_timeout(700)
    check('owner sees Hide on other posts', pg.locator('#v-square [data-down]').count() == 2)
    check('phone: no sideways scroll', pg.evaluate('document.documentElement.scrollWidth - innerWidth') == 0)
    check('phone: every tab reachable by scrolling the tab row', pg.evaluate("(()=>{ const n=document.querySelector('nav.tabs'); n.scrollLeft=1e4; const last=[...n.querySelectorAll('a:not([hidden])')].pop().getBoundingClientRect(); return last.right <= n.getBoundingClientRect().right + 1 && last.left >= 0; })()"))
    stops = pg.evaluate("[...document.querySelectorAll('#v-square .post .stage svg linearGradient[id^=r] stop')].map(s=>s.getAttribute('style'))")
    check('posts draw a neutral badge, not a judge ring', len(stops) > 0 and not any('silver' in (x or '') for x in stops), stops[:3])
    pg.locator('#v-square article.post', has_text='fog is friendly').locator('[data-down]').click(); pg.wait_for_timeout(300)
    hk = pg.evaluate("(()=>{const v=window.__STORE.get('hidden/square'); return v?v.keys:null})()")
    check('owner hide is recorded where only the owner writes', hk == ['u-ann:a1'], hk)
    # Right after Hide, before anything else writes: the post is still in its author's doc.
    ann = [i['id'] for i in (pg.evaluate("(()=>{const v=window.__STORE.get('square/u-ann'); return v?JSON.parse(JSON.stringify(v)):null})()") or {}).get('items', [])]
    check('hide is a flag: the post stays in its author\u2019s doc', ann.count('a1') == 1, ann)
    # The author rewrites the same post (as after a write race): the feed still leaves it out.
    pg.evaluate("(async()=>{ const c = await claude.use('db'); const d = (await c.doc('square/u-ann').get()).data(); await c.doc('square/u-ann').set({items:d.items.map(x=>x.id==='a1'?{...x, caption:x.caption}:x)}); })()"); pg.wait_for_timeout(300)
    check('a hidden post that is rewritten stays hidden', pg.locator('#v-square article.post', has_text='fog is friendly').count() == 0)
    # Two quick hides both land.
    pg.evaluate("Promise.all([setHidden('u-ann:a3', true), setHidden('u-bob:zz', true)])"); pg.wait_for_timeout(400)
    hk2 = pg.evaluate("window.__STORE.get('hidden/square').keys")
    check('two quick hides both land', sorted(hk2) == ['u-ann:a1', 'u-ann:a3', 'u-bob:zz'], hk2)
    pg.evaluate("Promise.all([setHidden('u-ann:a3', false), setHidden('u-bob:zz', false)])"); pg.wait_for_timeout(400)
    pg.evaluate("location.hash='#beta'"); pg.wait_for_timeout(400)
    pg.locator('[data-unhide="u-ann:a1"]').click(); pg.wait_for_timeout(300)
    pg.evaluate("location.hash='#square'"); pg.wait_for_timeout(400)
    check('Unhide in the Beta view puts it back, once', pg.locator('#v-square article.post', has_text='fog is friendly').count() == 1 and pg.evaluate("window.__STORE.get('hidden/square').keys.length") == 0)
    pg.screenshot(path=os.path.join(SHOTS, 'square-phone.png'))
    pg.set_viewport_size({'width': 320, 'height': 700}); pg.wait_for_timeout(300)
    check('320px phone: no sideways scroll', pg.evaluate('document.documentElement.scrollWidth - innerWidth') == 0, pg.evaluate('document.documentElement.scrollWidth - innerWidth'))
    ctx.close()
    # The source is taken down mid-remix: the first press stops and says so, the second posts without credit.
    ctx = b.new_context(viewport={'width': 1280, 'height': 900}); pg = ctx.new_page()
    pg.add_init_script('window.__SEED = ' + json.dumps(seed) + ';\n' + open(os.path.join(HERE, 'stub.js'), encoding='utf-8').read())
    pg.goto(URL + '#square'); pg.wait_for_timeout(700)
    store =lambda k: pg.evaluate(f"(()=>{{const v=window.__STORE.get({json.dumps(k)}); return v?JSON.parse(JSON.stringify(v)):null}})()")
    pg.locator('#v-square article.post', has_text='fog is friendly').locator('[data-remix]').click(); pg.wait_for_timeout(300)
    pg.fill('#ev', 'My town is called Lanternfall. Welcome, traveller: our streetlamps hum.'); pg.click('#go'); pg.wait_for_timeout(600)
    pg.click('#shareMore > summary'); pg.click('#sqBtn'); pg.wait_for_timeout(150)
    pg.evaluate("(async()=>{ const c = await claude.use('db'); await c.doc('square/u-ann').set({items:[]}); })()"); pg.wait_for_timeout(200)
    pg.fill('#sqCap', 'Lanternfall, my own take.'); pg.click('#sqGo'); pg.wait_for_timeout(300)
    check('vanished source: first press posts nothing and drops the banner', store('square/u-me') is None and pg.locator('#sqForm .remixing').count() == 0)
    pg.click('#sqGo'); pg.wait_for_timeout(300)
    it = ((store('square/u-me') or {}).get('items') or [{}])[0]
    check('vanished source: second press posts without credit', it.get('caption') == 'Lanternfall, my own take.' and 'remixOf' not in it, it)
    ctx.close()
    # A quest you already finished can't be remixed (a remix is new work for Ada),
    # and a self-reported badge from before isn't posted with a judge's ring.
    seed2 = {**seed, 'data/users/u-me/old1': {'questId': 'm1', 'tier': 'claimed', 'verdict': 'claimed', 'at': 1795000000000}, 'players/u-me': {'badges': ['m1']}}
    ctx = b.new_context(viewport={'width': 1280, 'height': 900}); pg = ctx.new_page()
    pg.add_init_script('window.__SEED = ' + json.dumps(seed2) + ';\n' + open(os.path.join(HERE, 'stub.js'), encoding='utf-8').read())
    pg.goto(URL + '#square'); pg.wait_for_timeout(700)
    pg.locator('#v-square article.post', has_text='fog is friendly').locator('[data-remix]').click(); pg.wait_for_timeout(300)
    check('finished quest: remix refused, no dialog', not pg.evaluate('dlg.open') and 'already finished' in pg.locator('.toast').inner_text())
    pg.evaluate("location.hash='#map'"); pg.wait_for_timeout(300)
    pg.locator('.node.done', has_text='Name Your Town').click(); pg.wait_for_timeout(300)
    check('self-reported badge: no Post to the Square button', pg.locator('#sqBtn').count() == 0 and pg.locator('#cardBtn').count() == 1)
    ctx.close()
    ctx = b.new_context(viewport={'width': 1280, 'height': 900}); pg = ctx.new_page()
    pg.goto(URL + '#square'); pg.wait_for_timeout(400)
    check('signed out: labelled examples only', pg.locator('#v-square article.post.example').count() == 3 and pg.locator('#v-square article.post:not(.example)').count() == 0)
    ctx.close(); b.close()

failed = [k for k, v in results.items() if not v]
print(f'\n{len(results) - len(failed)}/{len(results)} passed')
sys.exit(1 if failed else 0)
