"""End-to-end check of "Looking for" against the in-memory runtime stub (stub.js). Asserts values, not shapes.

Needs Python Playwright and Google Chrome. From the repo root, after `python3 scripts/build.py`:
    python3 tests/e2e/asks.py              # screenshots go to tests/e2e/shots/ (ignored)
Set CHROME to another Chrome binary if yours isn't at the Windows default path.
"""
import functools, http.server, json, os, sys, threading, time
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

NOW = int(time.time() * 1000)
seed = {
    'players/u-ann': {'xp': 100, 'level': 2, 'badges': ['m1'], 'secret': []},
    'players/u-bob': {'xp': 0, 'level': 1, 'badges': [], 'secret': []},
    'asks/u-ann': {'kinds': ['testers', 'bogus', 'feedback'], 'note': '<img src=x onerror=alert(1)> try my town', 'link': 'https://example.com/beta', 'at': NOW - 86400000},
    'asks/u-bob': {'kinds': ['cofounder'], 'note': 'Stale ask', 'at': NOW - 61 * 86400000},  # faded: must not show
    'members/u-ann': {'items': ['@chain-of-thought']},
}
# The stub enforces the published access rules, read from the real declaration.
RULES = json.load(open(os.path.join(HERE, '..', '..', 'web', 'capabilities.json'), encoding='utf-8'))['db']['rules']
STUB = 'window.__RULES = ' + json.dumps(RULES) + ';\n' + open(os.path.join(HERE, 'stub.js'), encoding='utf-8').read()
TRY_SET = "(async([p,v])=>{ try{ const c = await claude.use('db'); await c.doc(p).set(v); return 'ok'; }catch(e){ return e.code||String(e); } })"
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
    pg.add_init_script('window.__SEED = ' + json.dumps(seed) + ';\n' + STUB)
    pg.goto(URL + '#players'); pg.wait_for_timeout(700)
    store = lambda k: pg.evaluate(f"(()=>{{const v=window.__STORE.get({json.dumps(k)}); return v?JSON.parse(JSON.stringify(v)):null}})()")
    ann = pg.locator('#v-players .asks-board li', has_text='Ann Example')
    t = ann.inner_text()
    check('Players: Ann\u2019s ask shows known kinds only, in the Looking for help section', 'Looking for: Beta testers, Feedback' in t and 'bogus' not in t, t)
    check('Players: markup in a note is text', ann.locator('img').count() == 0 and '<img' in t)
    check('Players: https answer link rendered', ann.locator('.ask a').get_attribute('href') == 'https://example.com/beta')
    check('Players: a faded ask shows nothing', 'Stale ask' not in pg.locator('#v-players').inner_text())
    check('Players: cohort rows don\u2019t repeat the ask', pg.locator('#v-players .crow .ask').count() == 0)
    pl = pg.locator('#v-players').inner_text()
    check('Players: real-person unclaimed profiles stay hidden', 'Unclaimed profiles' not in pl and 'Bill Gates' not in pl and 'Example players' in pl)
    check('their data does not ship in the page at all', pg.evaluate('UNCLAIMED.length') == 0 and not any(n in pg.content() for n in ('Bill Gates', 'Pieter Levels', 'Sara Blakely', 'Jack Dorsey', 'Whitney Wolfe Herd')))
    pg.evaluate("location.hash='#guilds'"); pg.wait_for_timeout(300)
    cot = pg.locator('#v-guilds article.guild[data-guild="@chain-of-thought"]')
    check('Guild card lists members looking for help', 'members looking for help' in cot.inner_text().lower() and 'Beta testers' in cot.inner_text())

    pg.evaluate("location.hash='#profile'"); pg.wait_for_timeout(300)
    check('My room has the Looking for form', pg.locator('#v-profile .askform').count() == 1 and pg.locator('#askClear').count() == 0)
    pg.click('#askSave'); pg.wait_for_timeout(200)
    check('nothing picked: refused', store('asks/u-me') is None and 'at least one' in pg.locator('.toast').inner_text())
    for k in ['testers', 'feedback', 'design']: pg.click(f'[data-askkind="{k}"]')
    pg.click('[data-askkind="mentor"]'); pg.wait_for_timeout(100)
    check('a fourth pick is refused', pg.locator('[data-askkind="mentor"]').get_attribute('aria-pressed') == 'false' and 'up to 3' in pg.locator('.toast').inner_text())
    pg.click('[data-askkind="design"]')
    pg.fill('#askNote', 'Five people to try my recipe app')
    # Another player's update arrives mid-typing: the text and focus must survive the redraw.
    pg.focus('#askNote')
    pg.evaluate("window.__STORE.set('players/u-bob', {xp:0,level:1,badges:[],secret:[]}); window.__FIRE()"); pg.wait_for_timeout(300)
    check('typed note survives a redraw from another player', pg.input_value('#askNote') == 'Five people to try my recipe app' and pg.evaluate("document.activeElement.id") == 'askNote')
    check('picks survive the redraw', pg.locator('[data-askkind="testers"]').get_attribute('aria-pressed') == 'true' and pg.locator('[data-askkind="design"]').get_attribute('aria-pressed') == 'false')
    pg.fill('#askLink', 'javascript:alert(1)'); pg.click('#askSave'); pg.wait_for_timeout(200)
    check('a non-https link is refused', store('asks/u-me') is None)
    pg.fill('#askLink', 'https://example.com/recipes'); pg.click('#askSave'); pg.wait_for_timeout(300)
    mine = store('asks/u-me') or {}
    check('saved to my own doc', mine.get('kinds') == ['testers', 'feedback'] and mine.get('note') == 'Five people to try my recipe app' and mine.get('link') == 'https://example.com/recipes' and isinstance(mine.get('at'), (int, float)), mine)
    check('form says it is showing now', 'Showing now' in pg.locator('#v-profile .askform').inner_text() and pg.locator('#askClear').count() == 1)
    pg.screenshot(path=os.path.join(SHOTS, 'asks-room.png'), full_page=True)
    pg.evaluate("location.hash='#players'"); pg.wait_for_timeout(300)
    me = pg.locator('#v-players .asks-board li', has_text='Test Player')
    check('my ask shows on the Players page before I\u2019ve passed any quest', 'Looking for: Beta testers, Feedback' in me.inner_text() and 'recipe app' in me.inner_text(), me.inner_text() if me.count() else 'no row')
    pg.evaluate("location.hash='#profile'"); pg.wait_for_timeout(300)
    pg.click('#askClear'); pg.wait_for_timeout(300)
    check('clear empties my ask', (store('asks/u-me') or {}).get('kinds') == [] and pg.input_value('#askNote') == '' and pg.locator('#askClear').count() == 0)
    pg.evaluate("location.hash='#players'"); pg.wait_for_timeout(300)
    check('cleared ask leaves the Players page', 'recipe app' not in pg.locator('#v-players').inner_text())
    check('another player’s ask can’t be written', pg.evaluate(TRY_SET, ['asks/u-ann', {'kinds': []}]) == 'permission_denied' and (store('asks/u-ann') or {}).get('kinds') == ['testers', 'bogus', 'feedback'])
    pg.evaluate("window.__OWNER = true")  # asks are write:"self": not even the page owner can publish one as another player
    check('the page owner can’t write another player’s ask either', pg.evaluate(TRY_SET, ['asks/u-ann', {'kinds': ['cofounder']}]) == 'permission_denied' and (store('asks/u-ann') or {}).get('kinds') == ['testers', 'bogus', 'feedback'])
    pg.evaluate("window.__OWNER = false")
    check('no page errors or dialogs', not errs and not dialogs, (errs, dialogs))
    ctx.close()

    # An existing ask that arrives after My room has drawn fills the form; nothing is lost to an empty form.
    mine = {'kinds': ['testers', 'mentor'], 'note': 'Try my recipe app', 'link': 'https://example.com/r', 'at': NOW - 86400000}
    late = dict(seed); late['asks/u-me'] = mine
    ctx = b.new_context(viewport={'width': 1280, 'height': 900}); pg = ctx.new_page()
    pg.add_init_script("window.__HOLD = ['asks'];\nwindow.__SEED = " + json.dumps(late) + ';\n' + STUB)
    pg.goto(URL + '#profile'); pg.wait_for_timeout(700)
    store = lambda k: pg.evaluate(f"(()=>{{const v=window.__STORE.get({json.dumps(k)}); return v?JSON.parse(JSON.stringify(v)):null}})()")
    check('before my ask loads, the form can’t save over it', pg.locator('#askSave').count() == 0)
    pg.evaluate("window.__RELEASE('asks')"); pg.wait_for_timeout(300)
    pressed = lambda: sorted(pg.eval_on_selector_all('[data-askkind][aria-pressed="true"]', 'bs=>bs.map(b=>b.dataset.askkind)'))
    check('a late ask fills the form: picks, note and link', pressed() == ['mentor', 'testers'] and pg.input_value('#askNote') == 'Try my recipe app' and pg.input_value('#askLink') == 'https://example.com/r', (pressed(), pg.input_value('#askNote') if pg.locator('#askNote').count() else None))
    ctx.close()

    # Another tab saved a newer ask that hasn't reached this tab: Save never silently replaces it.
    have = dict(seed); have['asks/u-me'] = mine
    ctx = b.new_context(viewport={'width': 1280, 'height': 900}); pg = ctx.new_page()
    pg.add_init_script('window.__SEED = ' + json.dumps(have) + ';' + chr(10) + STUB)
    pg.goto(URL + '#profile'); pg.wait_for_timeout(700)
    store = lambda k: pg.evaluate(f"(()=>{{const v=window.__STORE.get({json.dumps(k)}); return v?JSON.parse(JSON.stringify(v)):null}})()")
    newer = {'kinds': ['cofounder'], 'note': 'From my other tab', 'link': '', 'at': NOW - 1000}
    pg.evaluate(f"window.__STORE.set('asks/u-me', {json.dumps(newer)})")
    pg.click('#askSave'); pg.wait_for_timeout(300)
    check('Save refuses to overwrite a newer ask from another tab, and shows it', store('asks/u-me') == newer and 'another tab' in pg.locator('.toast').inner_text() and pg.input_value('#askNote') == 'From my other tab', (store('asks/u-me'), pg.input_value('#askNote')))
    pg.fill('#askNote', 'My edit wins'); pg.evaluate(f"window.__STORE.set('asks/u-me', {json.dumps({**newer, 'at': NOW - 500})})")
    pg.click('#askSave'); pg.wait_for_timeout(300)
    check('with edits: the first Save warns and keeps them', (store('asks/u-me') or {}).get('note') == 'From my other tab' and pg.input_value('#askNote') == 'My edit wins' and 'another tab' in pg.locator('.toast').inner_text())
    pg.click('#askSave'); pg.wait_for_timeout(300)
    check('with edits: a second Save replaces it', (store('asks/u-me') or {}).get('note') == 'My edit wins', store('asks/u-me'))
    ctx.close()

    # Round 2 of #51's review: edits during a pending Save survive; a same-millisecond change is still caught;
    # a subscription that fails later takes the form back to "couldn't load".
    ctx = b.new_context(viewport={'width': 1280, 'height': 900}); pg = ctx.new_page()
    pg.add_init_script('window.__SEED = ' + json.dumps(have) + ';' + chr(10) + STUB)
    pg.goto(URL + '#profile'); pg.wait_for_timeout(700)
    store = lambda k: pg.evaluate(f"(()=>{{const v=window.__STORE.get({json.dumps(k)}); return v?JSON.parse(JSON.stringify(v)):null}})()")
    pg.evaluate("window.__SLOW_GET = 800"); pg.click('#askSave'); pg.wait_for_timeout(150)
    pg.fill('#askNote', 'Typed while saving'); pg.wait_for_timeout(1500)
    check('edits made while Save is pending survive it', (store('asks/u-me') or {}).get('note') == 'Try my recipe app' and pg.input_value('#askNote') == 'Typed while saving', (store('asks/u-me'), pg.input_value('#askNote')))
    pg.evaluate("window.__SLOW_GET = 0"); pg.click('#askSave'); pg.wait_for_timeout(300)
    check('and a second Save keeps them', (store('asks/u-me') or {}).get('note') == 'Typed while saving', store('asks/u-me'))
    ctx.close()

    # Round 4 of #51's review: a conflict cancels Saves already queued; a conflict never discards edits made on a form
    # that was refreshed while the Save was pending.
    other = {**mine, 'kinds': ['design'], 'note': 'From the other tab', 'at': NOW}
    ctx = b.new_context(viewport={'width': 1280, 'height': 900}); pg = ctx.new_page()
    pg.add_init_script('window.__SEED = ' + json.dumps(have) + ';' + chr(10) + STUB)
    pg.goto(URL + '#profile'); pg.wait_for_timeout(700)
    store = lambda k: pg.evaluate(f"(()=>{{const v=window.__STORE.get({json.dumps(k)}); return v?JSON.parse(JSON.stringify(v)):null}})()")
    pg.fill('#askNote', 'Mine'); pg.evaluate(f"window.__STORE.set('asks/u-me', {json.dumps(other)})")  # unseen here
    # Both presses in one tick, so the second is queued before the first has seen the conflict.
    pg.evaluate("window.__SLOW_GET = 300; const s = document.getElementById('askSave'); s.click(); s.click();"); pg.wait_for_timeout(1200)
    check('a second queued Save never skips the "changed in another tab" warning', store('asks/u-me') == other and 'another tab' in pg.locator('.toast').inner_text(), (store('asks/u-me'), pg.locator('.toast').inner_text()))
    pg.click('#askSave'); pg.wait_for_timeout(900)
    check('a Save pressed after the warning replaces it', (store('asks/u-me') or {}).get('note') == 'Mine', store('asks/u-me'))
    ctx.close()
    ctx = b.new_context(viewport={'width': 1280, 'height': 900}); pg = ctx.new_page()
    pg.add_init_script('window.__SEED = ' + json.dumps(have) + ';' + chr(10) + STUB)
    pg.goto(URL + '#profile'); pg.wait_for_timeout(700)
    store = lambda k: pg.evaluate(f"(()=>{{const v=window.__STORE.get({json.dumps(k)}); return v?JSON.parse(JSON.stringify(v)):null}})()")
    pg.evaluate("window.__SLOW_GET = 1000"); pg.click('#askSave'); pg.wait_for_timeout(100)  # unedited Save, read pending
    pg.evaluate(f"window.__STORE.set('asks/u-me', {json.dumps(other)}); window.__FIRE()"); pg.wait_for_timeout(200)  # the form refreshes
    pg.fill('#askNote', 'Edited after refresh'); pg.wait_for_timeout(1500)
    check('a conflict never discards edits made on the refreshed form', pg.input_value('#askNote') == 'Edited after refresh' and store('asks/u-me') == other, (pg.input_value('#askNote'), store('asks/u-me')))
    pg.evaluate("window.__SLOW_GET = 0"); ctx.close()

    # Round 3 of #51's review: two Saves from one tab run in turn, so an older write never lands after a newer one.
    ctx = b.new_context(viewport={'width': 1280, 'height': 900}); pg = ctx.new_page()
    pg.add_init_script('window.__SEED = ' + json.dumps(have) + ';' + chr(10) + STUB)
    pg.goto(URL + '#profile'); pg.wait_for_timeout(700)
    store = lambda k: pg.evaluate(f"(()=>{{const v=window.__STORE.get({json.dumps(k)}); return v?JSON.parse(JSON.stringify(v)):null}})()")
    pg.fill('#askNote', 'First save'); pg.evaluate("window.__SLOW_SET = 800"); pg.click('#askSave'); pg.wait_for_timeout(150)
    pg.evaluate("window.__SLOW_SET = 0"); pg.fill('#askNote', 'Second save'); pg.click('#askSave'); pg.wait_for_timeout(1500)
    check('two Saves in one tab land in order: the newer one wins', (store('asks/u-me') or {}).get('note') == 'Second save', store('asks/u-me'))
    # Codex blocker on 87808dc: a Save queued behind a slow one must publish what the form held at its click, not
    # what was typed after it.
    pg.fill('#askNote', 'Queued save'); pg.evaluate("window.__SLOW_SET = 800"); pg.click('#askSave'); pg.wait_for_timeout(150)
    pg.evaluate("window.__SLOW_SET = 0"); pg.click('#askSave'); pg.fill('#askNote', 'Typed after the click'); pg.wait_for_timeout(1500)
    check('a queued Save publishes what the form held when it was pressed', (store('asks/u-me') or {}).get('note') == 'Queued save' and pg.input_value('#askNote') == 'Typed after the click', (store('asks/u-me'), pg.input_value('#askNote')))
    pg.fill('#askNote', 'Second save'); pg.click('#askSave'); pg.wait_for_timeout(300)
    # Codex round 2 on bb18d8d: double-click Save on a slow write, then edit and Save while the second write is pending.
    # The third Save must not be taken for another tab's change.
    pg.evaluate("window.__SLOW_SET = 600"); pg.click('#askSave'); pg.click('#askSave'); pg.wait_for_timeout(750)
    pg.fill('#askNote', 'Third save'); pg.click('#askSave'); pg.evaluate("window.__SLOW_SET = 0"); pg.wait_for_timeout(2000)
    check('a Save pressed while my own earlier Save is pending is never called another tab’s change', (store('asks/u-me') or {}).get('note') == 'Third save' and 'another tab' not in pg.locator('.toast').inner_text(), (store('asks/u-me'), pg.locator('.toast').inner_text()))
    pg.fill('#askNote', 'Second save'); pg.click('#askSave'); pg.wait_for_timeout(300)
    # Codex round 3 on 3b0ed07: Clear pressed while a Save is pending must leave the form empty, not showing the old ask.
    pg.fill('#askNote', 'About to clear'); pg.evaluate("window.__SLOW_SET = 600"); pg.click('#askSave'); pg.wait_for_timeout(100)
    pg.click('#askClear'); pg.evaluate("window.__SLOW_SET = 0"); pg.wait_for_timeout(1800)
    check('Clear queued behind a Save empties the form too', (store('asks/u-me') or {}).get('kinds') == [] and pg.input_value('#askNote') == '' and pg.input_value('#askLink') == '' and pg.locator('[data-askkind][aria-pressed="true"]').count() == 0, (store('asks/u-me'), pg.input_value('#askNote'), pg.input_value('#askLink')))
    pg.locator('[data-askkind]').first.click(); pg.fill('#askNote', 'Second save'); pg.click('#askSave'); pg.wait_for_timeout(300)
    # Codex on 15f7b67: Save pressed twice on a slow write, then Clear pressed after the first lands but while the second
    # is pending. Both are this tab's own writes, so Clear must go through and leave nothing public.
    pg.evaluate("window.__SLOW_SET = 700"); pg.click('#askSave'); pg.click('#askSave'); pg.wait_for_timeout(900)
    pg.click('#askClear'); pg.evaluate("window.__SLOW_SET = 0"); pg.wait_for_timeout(2000)
    check('Clear after two queued Saves goes through', (store('asks/u-me') or {}).get('kinds') == [] and not (store('asks/u-me') or {}).get('link') and 'another tab' not in pg.locator('.toast').inner_text(), (store('asks/u-me'), pg.locator('.toast').inner_text()))
    pg.locator('[data-askkind]').first.click(); pg.fill('#askNote', 'Second save'); pg.click('#askSave'); pg.wait_for_timeout(300)
    pg.click('#askSave'); pg.click('#askSave'); pg.wait_for_timeout(600)
    check('pressing Save twice with nothing new keeps the ask and says nothing about another tab', (store('asks/u-me') or {}).get('note') == 'Second save' and 'another tab' not in pg.locator('.toast').inner_text(), (store('asks/u-me'), pg.locator('.toast').inner_text()))
    ctx.close()
    ctx = b.new_context(viewport={'width': 1280, 'height': 900}); pg = ctx.new_page()
    pg.add_init_script('window.__SEED = ' + json.dumps(have) + ';' + chr(10) + STUB)
    pg.goto(URL + '#profile'); pg.wait_for_timeout(700)
    store = lambda k: pg.evaluate(f"(()=>{{const v=window.__STORE.get({json.dumps(k)}); return v?JSON.parse(JSON.stringify(v)):null}})()")
    same = {**mine, 'kinds': ['cofounder'], 'note': 'Same millisecond'}
    pg.evaluate(f"window.__STORE.set('asks/u-me', {json.dumps(same)})")  # another tab, same `at`
    pg.click('#askSave'); pg.wait_for_timeout(300)
    check('a change from another tab with the same timestamp is still caught', store('asks/u-me') == same and 'another tab' in pg.locator('.toast').inner_text(), store('asks/u-me'))
    pg.evaluate("window.__FAIL_SNAP('asks')"); pg.wait_for_timeout(200)
    check('a subscription that fails later shows "couldn\u2019t load", with no Save', 'couldn' in pg.locator('#v-profile .askform').inner_text().lower() and pg.locator('#askSave').count() == 0, pg.locator('#v-profile .askform').inner_text())
    ctx.close()

    # If the asks can't be read, the form says so instead of loading for ever, and offers no Save.
    deny = [{**r, 'read': 'admin'} if r['path'] == 'asks' else r for r in RULES]
    ctx = b.new_context(viewport={'width': 1280, 'height': 900}); pg = ctx.new_page()
    pg.add_init_script('window.__SEED = ' + json.dumps(seed) + ';' + chr(10) + STUB + chr(10) + 'window.__RULES = ' + json.dumps(deny) + ';')
    pg.goto(URL + '#profile'); pg.wait_for_timeout(700)
    check('asks unreadable: the form says it couldn’t load, with no Save', 'couldn' in pg.locator('#v-profile .askform').inner_text().lower() and pg.locator('#askSave').count() == 0, pg.locator('#v-profile .askform').inner_text())
    ctx.close()

    # A faded ask can be saved again as it was.
    faded = dict(seed); faded['asks/u-me'] = {**mine, 'at': NOW - 70 * 86400000}
    ctx = b.new_context(viewport={'width': 1280, 'height': 900}); pg = ctx.new_page()
    pg.add_init_script('window.__SEED = ' + json.dumps(faded) + ';\n' + STUB)
    pg.goto(URL + '#profile'); pg.wait_for_timeout(700)
    store = lambda k: pg.evaluate(f"(()=>{{const v=window.__STORE.get({json.dumps(k)}); return v?JSON.parse(JSON.stringify(v)):null}})()")
    pressed = lambda: sorted(pg.eval_on_selector_all('[data-askkind][aria-pressed="true"]', 'bs=>bs.map(b=>b.dataset.askkind)'))
    check('a faded ask says so and keeps its picks, note and link', 'has faded' in pg.locator('#v-profile .askform').inner_text() and pressed() == ['mentor', 'testers'] and pg.input_value('#askNote') == 'Try my recipe app' and pg.input_value('#askLink') == 'https://example.com/r', pressed())
    pg.click('#askSave'); pg.wait_for_timeout(300)
    again = store('asks/u-me') or {}
    check('saving it again shows it as it was', again.get('kinds') == ['testers', 'mentor'] and again.get('note') == 'Try my recipe app' and again.get('link') == 'https://example.com/r' and again.get('at', 0) > NOW - 60000 and 'Showing now' in pg.locator('#v-profile .askform').inner_text(), again)
    ctx.close()

    # A faded ask is still stored and readable, so its author can clear it without publishing it again first.
    ctx = b.new_context(viewport={'width': 1280, 'height': 900}); pg = ctx.new_page()
    pg.add_init_script('window.__SEED = ' + json.dumps(faded) + ';' + chr(10) + STUB)
    pg.goto(URL + '#profile'); pg.wait_for_timeout(700)
    store = lambda k: pg.evaluate(f"(()=>{{const v=window.__STORE.get({json.dumps(k)}); return v?JSON.parse(JSON.stringify(v)):null}})()")
    check('a faded ask can be cleared without showing it again', pg.locator('#askClear').count() == 1)
    pg.click('#askClear'); pg.wait_for_timeout(300)
    check('clearing it leaves nothing stored', (store('asks/u-me') or {}).get('kinds') == [] and not (store('asks/u-me') or {}).get('note'), store('asks/u-me'))
    ctx.close()

    # An ask a fast clock stamped an hour ahead: the next Save uses today's time, so the ask shows again.
    ahead = dict(seed); ahead['asks/u-me'] = {**mine, 'at': NOW + 3600000}
    ctx = b.new_context(viewport={'width': 1280, 'height': 900}); pg = ctx.new_page()
    pg.add_init_script('window.__SEED = ' + json.dumps(ahead) + ';' + chr(10) + STUB)
    pg.goto(URL + '#profile'); pg.wait_for_timeout(700)
    store = lambda k: pg.evaluate(f"(()=>{{const v=window.__STORE.get({json.dumps(k)}); return v?JSON.parse(JSON.stringify(v)):null}})()")
    pg.click('#askSave'); pg.wait_for_timeout(300)
    at = (store('asks/u-me') or {}).get('at', 0)
    check('a Save after a fast clock is corrected stamps today', NOW - 60000 < at < NOW + 600000, at - NOW)
    pg.evaluate("location.hash='#players'"); pg.wait_for_timeout(300)
    check('and the ask shows on the Players page', pg.locator('#v-players .asks-board li', has_text='Test Player').count() == 1)
    ctx.close()

    ctx = b.new_context(viewport={'width': 320, 'height': 700}); pg = ctx.new_page()
    pg.add_init_script('window.__SEED = ' + json.dumps(seed) + ';\n' + STUB)
    pg.goto(URL + '#profile'); pg.wait_for_timeout(700)
    check('320px phone: no sideways scroll in my room', pg.evaluate('document.documentElement.scrollWidth - innerWidth') == 0, pg.evaluate('document.documentElement.scrollWidth - innerWidth'))
    pg.evaluate("location.hash='#players'"); pg.wait_for_timeout(300)
    check('320px phone: no sideways scroll on Players', pg.evaluate('document.documentElement.scrollWidth - innerWidth') == 0, pg.evaluate('document.documentElement.scrollWidth - innerWidth'))
    ctx.close()

    # The owner takes down an abusive ask: Hide on the board, Unhide in the Beta view. Other players never see it.
    ctx = b.new_context(viewport={'width': 1280, 'height': 900}); pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.add_init_script('window.__SEED = ' + json.dumps(seed) + ';\nwindow.__OWNER = true;\n' + STUB)
    pg.goto(URL + '#players'); pg.wait_for_timeout(700)
    store = lambda k: pg.evaluate(f"(()=>{{const v=window.__STORE.get({json.dumps(k)}); return v?JSON.parse(JSON.stringify(v)):null}})()")
    pg.locator('#v-players .asks-board li', has_text='Ann Example').locator('[data-hideask]').click(); pg.wait_for_timeout(300)
    check('owner: Hide takes an ask off the board', store('hidden/asks') == {'keys': ['u-ann']} and pg.locator('#v-players .asks-board li', has_text='Ann Example').count() == 0, store('hidden/asks'))
    pg.evaluate("location.hash='#beta'"); pg.wait_for_timeout(300)
    row = pg.locator('#v-beta li', has_text='Ann Example')
    check('owner: the Beta view lists the hidden ask', row.count() == 1 and 'Beta testers' in row.inner_text(), row.count())
    row.locator('[data-unhideask]').click(); pg.wait_for_timeout(300)
    pg.evaluate("location.hash='#players'"); pg.wait_for_timeout(300)
    check('owner: Unhide puts it back', store('hidden/asks') == {'keys': []} and pg.locator('#v-players .asks-board li', has_text='Ann Example').count() == 1)
    check('owner: no page errors', not errs, errs)
    ctx.close()

    ctx = b.new_context(viewport={'width': 1280, 'height': 900}); pg = ctx.new_page()
    pg.add_init_script('window.__SEED = ' + json.dumps({**seed, 'hidden/asks': {'keys': ['u-ann']}}) + ';\n' + STUB)
    pg.goto(URL + '#players'); pg.wait_for_timeout(700)
    check('a hidden ask is gone for other players, with no Hide button for them', pg.locator('#v-players .asks-board li', has_text='Ann Example').count() == 0 and pg.locator('[data-hideask]').count() == 0)
    ctx.close()

    # The hide list can't be read: other players' asks stay hidden rather than showing one the owner took down.
    ctx = b.new_context(viewport={'width': 1280, 'height': 900}); pg = ctx.new_page()
    pg.add_init_script('window.__SEED = ' + json.dumps(seed) + ';' + STUB)
    pg.goto(URL + '#players'); pg.wait_for_timeout(700)
    check('hide list loaded: Ann’s ask shows', pg.locator('#v-players .asks-board li', has_text='Ann Example').count() == 1)
    pg.evaluate("window.__FAIL_SNAP('hidden/asks')"); pg.wait_for_timeout(300)
    check('hide list unreadable: no other player’s ask shows, and the board says so', pg.locator('#v-players .asks-board li', has_text='Ann Example').count() == 0 and 'Couldn' in pg.locator('#v-players').inner_text())
    ctx.close()

    # Before the hide list arrives, an ask the owner hid must not flash up; the player's own ask still shows, with a note.
    mine_ask = {'kinds': ['feedback'], 'note': 'my own ask', 'at': NOW - 3600000}
    ctx = b.new_context(viewport={'width': 1280, 'height': 900}); pg = ctx.new_page()
    pg.add_init_script('window.__SEED = ' + json.dumps({**seed, 'asks/u-me': mine_ask, 'hidden/asks': {'keys': ['u-ann']}}) + ';' + STUB + ";window.__HOLD_SNAP = 'hidden/asks';")
    pg.goto(URL + '#players'); pg.wait_for_timeout(700)
    board = pg.locator('#v-players').inner_text()
    check('hide list not loaded yet: the hidden ask does not show, my own does, with a loading note', pg.locator('#v-players .asks-board li', has_text='Ann Example').count() == 0 and pg.locator('#v-players .asks-board li', has_text='my own ask').count() == 1 and 'Loading other players' in board)
    pg.evaluate("window.__FIRE('hidden/asks')"); pg.wait_for_timeout(300)
    check('hide list loaded: still hidden, and the note goes', pg.locator('#v-players .asks-board li', has_text='Ann Example').count() == 0 and 'Loading other players' not in pg.locator('#v-players').inner_text())
    pg.evaluate("window.__FAIL_SNAP('hidden/asks')"); pg.wait_for_timeout(300)
    check('hide list fails beside my own ask: the board says so', 'Couldn' in pg.locator('#v-players').inner_text() and pg.locator('#v-players .asks-board li', has_text='my own ask').count() == 1)
    ctx.close()

    ctx = b.new_context(viewport={'width': 1280, 'height': 900}); pg = ctx.new_page()
    pg.goto(URL + '#profile'); pg.wait_for_timeout(400)
    check('signed out: no Looking for form', pg.locator('#v-profile .askform').count() == 0)
    ctx.close(); b.close()

failed = [k for k, v in results.items() if not v]
print(f'\n{len(results) - len(failed)}/{len(results)} passed')
sys.exit(1 if failed else 0)
