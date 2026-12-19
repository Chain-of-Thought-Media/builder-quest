"""End-to-end check of "Helped by" credit against the in-memory runtime stub (stub.js). Asserts values, not shapes.

Needs Python Playwright and Google Chrome. From the repo root, after `python3 scripts/build.py`:
    python3 tests/e2e/helped.py            # screenshots go to tests/e2e/shots/ (ignored)
Set CHROME to another Chrome binary if yours isn't at the Windows default path.
"""
import functools, http.server, json, os, re, sys, threading, time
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
    'players/u-ann': {'xp': 100, 'level': 2, 'badges': ['m1'], 'judged': ['m1'], 'secret': []},
    # Bob's m1 badge is a legacy self-reported one: it's in badges but not judged, so it can't back a credit.
    # A second player who took Ann's display name (review of 558736f): the credit form must tell them apart.
    'players/u-ann2': {'xp': 0, 'level': 1, 'badges': [], 'judged': [], 'secret': []},
    'players/u-bob': {'xp': 25, 'level': 1, 'badges': ['m1'], 'judged': [], 'secret': []},
    'square/u-ann': {'items': [{'id': 'a1', 'questId': 'm1', 'caption': 'Welcome to Marrowmere, where the fog is friendly.', 'at': NOW - 3600000}]},
    # Ann passed m1 and credits me and Bob.
    'thanks/u-ann': {'items': [{'questId': 'm1', 'to': ['u-me', 'u-bob'], 'at': NOW - 3600000}]},
    # Bob never passed m1 with Ada's check, so his credit to me must not count.
    'thanks/u-bob': {'items': [{'questId': 'm1', 'to': ['u-me'], 'at': NOW - 3600000}]},
}
# The stub enforces the published access rules, read from the real declaration.
RULES = json.load(open(os.path.join(HERE, '..', '..', 'web', 'capabilities.json'), encoding='utf-8'))['db']['rules']
STUB = 'window.__RULES = ' + json.dumps(RULES) + ';' + chr(10) + open(os.path.join(HERE, 'stub.js'), encoding='utf-8').read()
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
    pg.add_init_script('window.__NAMES = {"u-ann2": "Ann Example"}; window.__SEED = ' + json.dumps(seed) + ';\n' + STUB)
    pg.goto(URL + '#square'); pg.wait_for_timeout(700)
    store = lambda k: pg.evaluate(f"(()=>{{const v=window.__STORE.get({json.dumps(k)}); return v?JSON.parse(JSON.stringify(v)):null}})()")
    post = pg.locator('#v-square article.post', has_text='fog is friendly')
    check('Square post shows who helped, with player tags', re.search(r'Helped by Test Player #[0-9a-z-]+ and Bob Example #[0-9a-z-]+', post.inner_text()), post.inner_text())

    pg.evaluate("location.hash='#profile'"); pg.wait_for_timeout(300)
    idc = pg.locator('#v-profile .idcard').inner_text()
    check('my room counts one builder helped (Bob\u2019s unearned credit ignored)', '1\nbuilders helped' in idc or '1 builders helped' in idc.replace('\n', ' '), idc)
    shelf = pg.locator('#v-profile .shelf.helper')
    check('helper shelf: Helping Hand earned, the others not yet', shelf.locator('figure.got').count() == 1 and 'Helping Hand' in shelf.locator('figure.got').inner_text())
    pg.evaluate("location.hash='#players'"); pg.wait_for_timeout(300)
    bob = pg.locator('#v-players .crow', has_text='Bob Example')
    check('Players: Bob shows helped 1', 'helped 1' in bob.inner_text(), bob.inner_text())

    pg.evaluate("location.hash='#map'"); pg.wait_for_timeout(300)
    pg.locator('.node', has_text='Name Your Town').first.click(); pg.wait_for_timeout(300)
    pg.fill('#ev', 'My town is called Lanternfall. Welcome, traveller: our streetlamps hum and the bakery never closes.')
    pg.click('#go'); pg.wait_for_timeout(700)
    check('after a pass, the credit form appears', pg.locator('#helpForm').count() == 1)
    # The credit form sits with the other sharing options under "Share or save this": the player opens it.
    pg.click('#shareMore > summary'); pg.wait_for_timeout(100)
    opts = pg.eval_on_selector_all('#help1 option', 'os => os.map(o => o.value)')
    labels = pg.eval_on_selector_all('#help1 option', 'os => os.map(o => o.textContent)')
    anns = [l for l in labels if l.startswith('Ann Example')]
    check('two players named Ann Example get different tags in the credit form', len(anns) == 2 and len(set(anns)) == 2 and all('#' in l for l in anns), labels)
    check('I can\u2019t credit myself', 'u-me' not in opts and 'u-ann' in opts and 'u-bob' in opts, opts)
    pg.select_option('#help1', 'u-ann'); pg.select_option('#help2', 'u-ann'); pg.click('#helpGo'); pg.wait_for_timeout(300)
    mine = (store('thanks/u-me') or {}).get('items') or []
    check('credit saved once to my own doc, duplicate pick dropped', len(mine) == 1 and mine[0]['questId'] == 'm1' and mine[0]['to'] == ['u-ann'], mine)
    check('form shows who I credited', 'Credited: Ann Example #' in pg.locator('#helpForm').inner_text())
    pg.screenshot(path=os.path.join(SHOTS, 'helped-form.png'))
    # Someone else's credit, written in another tab, survives mine.
    pg.evaluate("window.__STORE.set('thanks/u-me', {items:[{questId:'w1', to:['u-bob'], at:%d}, ...window.__STORE.get('thanks/u-me').items]})" % (NOW - 7200000))
    pg.select_option('#help1', ''); pg.select_option('#help2', ''); pg.click('#helpGo'); pg.wait_for_timeout(300)
    mine = (store('thanks/u-me') or {}).get('items') or []
    check('removing a credit keeps credits for other quests', [i['questId'] for i in mine] == ['w1'], mine)
    pg.select_option('#help1', 'u-bob'); pg.click('#helpForm', position={'x': 4, 'y': 4}); pg.wait_for_timeout(300)
    check('clicking the form itself keeps the choice (it does not reopen the quest)', pg.locator('#help1').count() == 1 and pg.eval_on_selector('#help1', 'e => e.value') == 'u-bob')
    pg.click('#helpGo'); pg.wait_for_timeout(300)
    # Codex round 2 on 2c282fe: another tab changes this quest's credit, unseen here. My edit must not overwrite it.
    m1 = lambda: [i['to'] for i in (store('thanks/u-me') or {}).get('items', []) if i['questId'] == 'm1']
    pg.evaluate("(()=>{ const t = window.__STORE.get('thanks/u-me'); window.__STORE.set('thanks/u-me', {items: t.items.map(i => i.questId === 'm1' ? {...i, to:['u-ann']} : i)}); })()")
    pg.select_option('#help1', ''); pg.click('#helpGo'); pg.wait_for_timeout(400)
    check('an edit drawn from an older credit never overwrites another tab’s', m1() == [['u-ann']] and 'another tab' in pg.locator('.toast').inner_text(), (m1(), pg.locator('.toast').inner_text()))
    check('and the form now shows that credit', 'Credited: Ann Example #' in pg.locator('#helpForm').inner_text(), pg.locator('#helpForm').inner_text())
    pg.select_option('#help1', 'u-bob'); pg.click('#helpGo'); pg.wait_for_timeout(300)
    check('a fresh edit then saves', m1() == [['u-bob']], m1())
    # Codex round 3 on 564acb6: the quest is closed and reopened while a save is pending, so the new form is drawn
    # before that write lands. Its edit must save, not be refused as another tab's change.
    pg.evaluate("window.__SLOW_SET = 600"); pg.select_option('#help1', 'u-ann'); pg.click('#helpGo'); pg.wait_for_timeout(100)
    pg.evaluate("(()=>{ const q = qById('m1'); document.getElementById('helpForm').outerHTML = helpFormHTML(q); wireHelp(q); })()")
    pg.evaluate("window.__SLOW_SET = 0"); pg.select_option('#help1', ''); pg.click('#helpGo'); pg.wait_for_timeout(1500)
    check('a form reopened during my own pending save still saves', m1() == [] and 'another tab' not in pg.locator('.toast').inner_text(), (m1(), pg.locator('.toast').inner_text()))
    pg.select_option('#help1', 'u-bob'); pg.click('#helpGo'); pg.wait_for_timeout(300)
    check('and the next credit saves too', m1() == [['u-bob']], m1())
    # Codex on d09ec0d: Bob is credited; I save Ann and reopen before it lands, so the form still shows Bob. Choosing Bob
    # then is a real change (Ann is stored now), not "no change".
    pg.evaluate("window.__SLOW_SET = 600"); pg.select_option('#help1', 'u-ann'); pg.click('#helpGo'); pg.wait_for_timeout(100)
    pg.evaluate("(()=>{ const q = qById('m1'); document.getElementById('helpForm').outerHTML = helpFormHTML(q); wireHelp(q); })()")
    pg.evaluate("window.__SLOW_SET = 0"); pg.wait_for_timeout(900)
    pg.select_option('#help1', 'u-bob'); pg.click('#helpGo'); pg.wait_for_timeout(600)
    check('a reopened form that still shows the old helper can put them back', m1() == [['u-bob']] and 'No change' not in pg.locator('.toast').inner_text(), (m1(), pg.locator('.toast').inner_text()))
    # Codex/Sonnet on 00f4a79: Bob is credited; I save Ann and reopen while that write is still held. The form must show
    # Ann (my latest choice), and choosing Bob again then is a real change that lands after Ann, not "no change".
    REOPEN = "(()=>{ const q = qById('m1'); document.getElementById('helpForm').outerHTML = helpFormHTML(q); wireHelp(q); })()"
    pg.evaluate("window.__SLOW_SET = 800"); pg.select_option('#help1', 'u-ann'); pg.click('#helpGo'); pg.wait_for_timeout(100)
    pg.evaluate(REOPEN)
    check('a form reopened mid-save shows the choice being saved', pg.eval_on_selector('#help1', 'e => e.value') == 'u-ann' and m1() == [['u-bob']], (pg.eval_on_selector('#help1', 'e => e.value'), m1()))
    pg.select_option('#help1', 'u-bob'); pg.click('#helpGo'); pg.wait_for_timeout(100)
    toast_now = pg.locator('.toast').inner_text() if pg.locator('.toast').count() else ''
    check('choosing the old helper again mid-save is a change, not "No change"', 'No change' not in toast_now, toast_now)
    pg.wait_for_timeout(2200); pg.evaluate("window.__SLOW_SET = 0")
    check('the later choice wins once both writes land', m1() == [['u-bob']], m1())
    # Sonnet on 00f4a79, again: picking what's being saved is "no change", even before it lands.
    pg.evaluate("window.__SLOW_SET = 800"); pg.select_option('#help1', 'u-ann'); pg.click('#helpGo'); pg.wait_for_timeout(100)
    pg.evaluate(REOPEN); w0 = pg.evaluate("window.__WRITES"); pg.click('#helpGo'); pg.wait_for_timeout(100)
    check('re-saving the pending choice is "No change"', 'No change' in pg.locator('.toast').inner_text(), pg.locator('.toast').inner_text())
    pg.wait_for_timeout(1200); pg.evaluate("window.__SLOW_SET = 0")
    check('and only the one write lands', m1() == [['u-ann']] and pg.evaluate("window.__WRITES") == w0 + 1, (m1(), w0, pg.evaluate("window.__WRITES")))
    pg.evaluate(REOPEN); pg.select_option('#help1', 'u-bob'); pg.click('#helpGo'); pg.wait_for_timeout(300)
    check('back to Bob', m1() == [['u-bob']], m1())
    # Codex on 00f4a79: adding a second helper must not re-date the first, or it can move into a full week.
    item = lambda: [i for i in (store('thanks/u-me') or {}).get('items', []) if i['questId'] == 'm1'][0]
    pg.evaluate("(()=>{ const t = window.__STORE.get('thanks/u-me'); window.__STORE.set('thanks/u-me', {items: t.items.map(i => i.questId === 'm1' ? {...i, at: %d, since: {'u-bob': %d}} : i)}); const d = S.thankDocs.find(x=>x.id===S.uid); d.items = window.__STORE.get('thanks/u-me').items; })()" % (NOW - 60000, NOW - 60000))
    pg.evaluate(REOPEN); pg.select_option('#help2', 'u-ann'); pg.click('#helpGo'); pg.wait_for_timeout(300)
    it = item()
    check('adding Ann keeps Bob\u2019s first credit time; only Ann is dated now', it['to'] == ['u-bob', 'u-ann'] and it['since']['u-bob'] == NOW - 60000 and it['since']['u-ann'] > NOW and it['at'] == it['since']['u-ann'], it)
    pg.select_option('#help2', ''); pg.click('#helpGo'); pg.wait_for_timeout(300)
    check('and dropping Ann still keeps Bob\u2019s time', item()['since'] == {'u-bob': NOW - 60000}, item())
    # Codex on f4bd8f2: a save that fails must not leave its choice behind. Bob is credited; I pick Ann and reopen while
    # that save is held, and it fails. The reopened form goes back to Bob, and choosing Ann again then saves.
    pg.evaluate("window.__SLOW_ACQUIRE = 600; window.__FAIL_SET = 'thanks/u-me'")
    pg.evaluate(REOPEN); pg.select_option('#help1', 'u-ann'); pg.click('#helpGo'); pg.wait_for_timeout(100)
    pg.evaluate(REOPEN)
    check('reopened during a save that will fail: shows the pending choice', pg.eval_on_selector('#help1', 'e => e.value') == 'u-ann')
    pg.wait_for_timeout(1200); pg.evaluate("window.__SLOW_ACQUIRE = 0; window.__FAIL_SET = ''")
    check('after the failure the reopened form shows what is stored again', pg.eval_on_selector('#help1', 'e => e.value') == 'u-bob' and m1() == [['u-bob']] and 'Couldn' in pg.locator('.toast').inner_text(), (pg.eval_on_selector('#help1', 'e => e.value'), m1()))
    pg.select_option('#help1', 'u-ann'); pg.click('#helpGo'); pg.wait_for_timeout(400)
    check('and retrying the failed choice saves it', m1() == [['u-ann']] and 'No change' not in pg.locator('.toast').inner_text(), (m1(), pg.locator('.toast').inner_text()))
    # Codex on f4bd8f2: on our own site the server owns players/<id> and refuses the page's writes. A credit must not try
    # to republish it first (that refusal used to stop the thanks write), even when my record doesn't list the pass yet.
    pg.evaluate("window.BQHost = {}; window.__FAIL_SET = 'players/u-me'; S.players.find(p=>p.id===S.uid).judged = []")
    pg.evaluate(REOPEN); pg.select_option('#help1', 'u-bob'); pg.click('#helpGo'); pg.wait_for_timeout(400)
    check('hosted: a credit saves without republishing players/<id>', m1() == [['u-bob']] and 'Couldn' not in pg.locator('.toast').inner_text(), (m1(), pg.locator('.toast').inner_text()))
    pg.evaluate("delete window.BQHost; window.__FAIL_SET = ''; S.players.find(p=>p.id===S.uid).judged = ['m1']")
    # Sonnet on 00f4a79: the form's handler refuses outside live mode too, not only its HTML.
    pg.evaluate(REOPEN); pg.select_option('#help1', 'u-ann'); w0 = pg.evaluate("window.__WRITES")
    pg.evaluate("S.live = false"); pg.click('#helpGo'); pg.wait_for_timeout(400)
    check('not live: the form is not drawn and a stale one saves nothing', pg.evaluate("helpFormHTML(qById('m1'))") == '' and pg.evaluate("window.__WRITES") == w0 and m1() == [['u-bob']], (pg.evaluate("window.__WRITES"), w0, m1()))
    pg.evaluate("S.live = true")
    # A player always sees their own credits, even when the owner hid them.
    pg.evaluate("window.__STORE.set('hidden/thanks', {keys:['u-me']}); window.__FIRE('hidden/thanks')"); pg.wait_for_timeout(200)
    form = pg.evaluate("helpFormHTML(qById('m1'))")
    check('hidden by the owner, I still see my own credit', 'Credited: Bob Example <span class="ptag"' in form and pg.evaluate("helpNow().helpers.get('u-bob')?.count") == 2, form)
    pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    pg.evaluate("location.hash='#players'"); pg.wait_for_timeout(300)
    bob = pg.locator('#v-players .crow', has_text='Bob Example')
    check('my credit reaches Bob: helped 2', 'helped 2' in bob.inner_text(), bob.inner_text())
    mine = store('thanks/u-me')
    check('my own credit was saved under the published rules', bool(mine and mine.get('items')), mine)
    check('my record lists the pass Ada checked', 'm1' in ((store('players/u-me') or {}).get('judged') or []), store('players/u-me'))
    # thanks are write:"self": not the page owner, not anyone, can credit on another player's behalf.
    pg.evaluate("window.__OWNER = true")
    check('the page owner can’t write another player’s credits', pg.evaluate(TRY_SET, ['thanks/u-bob', {'items': []}]) == 'permission_denied' and store('thanks/u-bob') == seed['thanks/u-bob'], store('thanks/u-bob'))
    pg.evaluate("window.__OWNER = false")
    check('no page errors or dialogs', not errs and not dialogs, (errs, dialogs))
    ctx.close()

    # The owner can take down an abusive credit (Codex on 00f4a79). Ann's credits name me and Bob.
    ctx = b.new_context(viewport={'width': 1280, 'height': 900}); pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.add_init_script('window.__OWNER = true; window.__NAMES = {"u-ann2": "Ann Example"}; window.__SEED = ' + json.dumps(seed) + ';\n' + STUB)
    pg.goto(URL + '#square'); pg.wait_for_timeout(700)
    store = lambda k: pg.evaluate(f"(()=>{{const v=window.__STORE.get({json.dumps(k)}); return v?JSON.parse(JSON.stringify(v)):null}})()")
    post = pg.locator('#v-square article.post', has_text='fog is friendly')
    check('owner: a Hide credit control on the Helped by line', post.locator('[data-hidethanks="u-ann"]').count() == 1)
    post.locator('[data-hidethanks="u-ann"]').click(); pg.wait_for_timeout(300)
    check('owner: Hide adds the crediting player to hidden/thanks', (store('hidden/thanks') or {}).get('keys') == ['u-ann'], store('hidden/thanks'))
    check('owner: the Helped by line is gone from the post', 'Helped by' not in post.inner_text(), post.inner_text())
    check('owner: the toast says the credits were hidden, and the Square’s own hide list is untouched', 'no longer count' in pg.locator('.toast').inner_text() and pg.evaluate("S.hiddenKeys.length") == 0 and store('hidden/square') is None, (pg.locator('.toast').inner_text(), store('hidden/square')))
    # A new post on the same quest doesn't bring the credit back.
    pg.evaluate("(()=>{ const d = window.__STORE.get('square/u-ann'); d.items.push({id:'a2', questId:'m1', caption:'Second try: the fog now hums.', at:%d}); window.__FIRE('square'); })()" % (NOW - 60000)); pg.wait_for_timeout(300)
    post2 = pg.locator('#v-square article.post', has_text='fog now hums')
    check('a new post from the hidden player shows no credit either', post2.count() == 1 and 'Helped by' not in post2.inner_text(), post2.inner_text() if post2.count() else '')
    pg.evaluate("location.hash='#profile'"); pg.wait_for_timeout(300)
    idc = pg.locator('#v-profile .idcard').inner_text().replace('\n', ' ')
    check('hidden credits leave my builders-helped count', '0 builders helped' in idc, idc)
    check('and my helper badges', pg.locator('#v-profile .shelf.helper figure.got').count() == 0)
    pg.evaluate("location.hash='#players'"); pg.wait_for_timeout(300)
    check('and Bob\u2019s Players total', 'helped' not in pg.locator('#v-players .crow', has_text='Bob Example').inner_text())
    pg.evaluate("location.hash='#beta'"); pg.wait_for_timeout(300)
    row = pg.locator('#betaThanks li', has_text='Ann Example')
    check('Beta view lists Ann as hidden, with Unhide', row.count() == 1 and '(hidden)' in row.inner_text() and row.locator('[data-unhidethanks="u-ann"]').count() == 1, row.inner_text() if row.count() else '')
    row.locator('[data-unhidethanks="u-ann"]').click(); pg.wait_for_timeout(300)
    check('Unhide clears the list', (store('hidden/thanks') or {}).get('keys') == [], store('hidden/thanks'))
    pg.evaluate("location.hash='#square'"); pg.wait_for_timeout(300)
    check('and the credit is back on the post', 'Helped by' in pg.locator('#v-square article.post', has_text='fog is friendly').inner_text())
    pg.evaluate("location.hash='#beta'"); pg.wait_for_timeout(300)
    pg.locator('#betaThanks [data-hidethanks="u-ann"]').click(); pg.wait_for_timeout(300)
    check('Hide from the Beta view works too', (store('hidden/thanks') or {}).get('keys') == ['u-ann'], store('hidden/thanks'))
    check('owner: no page errors', not errs, errs)
    ctx.close()

    # Fail closed: until hidden/thanks loads, and for good if it can't, other players' credits count for nothing.
    for mode, flag in (('loading', '__HOLD_SNAP'), ('failed', '__ERR_SNAP')):
        ctx = b.new_context(viewport={'width': 1280, 'height': 900}); pg = ctx.new_page()
        pg.add_init_script(f'window.{flag} = "hidden/thanks"; window.__NAMES = {{"u-ann2": "Ann Example"}}; window.__SEED = ' + json.dumps(seed) + ';\n' + STUB)
        pg.goto(URL + '#square'); pg.wait_for_timeout(700)
        check(f'{mode}: no Helped by line', 'Helped by' not in pg.locator('#v-square article.post', has_text='fog is friendly').inner_text())
        pg.evaluate("location.hash='#profile'"); pg.wait_for_timeout(300)
        idc = pg.locator('#v-profile .idcard').inner_text().replace('\n', ' ')
        note = pg.locator('#v-profile .wall').inner_text()
        check(f'{mode}: credits don\u2019t count, and the room says why', '0 builders helped' in idc and ('Loading other players' in note if mode == 'loading' else 'load other players' in note), (idc, note))
        if mode == 'loading':
            pg.evaluate("window.__FIRE('hidden/thanks')"); pg.wait_for_timeout(300)
            idc = pg.locator('#v-profile .idcard').inner_text().replace('\n', ' ')
            check('loaded: credits count again', '1 builders helped' in idc, idc)
        ctx.close()

    ctx = b.new_context(viewport={'width': 320, 'height': 700}); pg = ctx.new_page()
    pg.add_init_script('window.__NAMES = {"u-ann2": "Ann Example"}; window.__SEED = ' + json.dumps(seed) + ';\n' + STUB)
    pg.goto(URL + '#map'); pg.wait_for_timeout(700)
    pg.locator('.node', has_text='Name Your Town').first.click(); pg.wait_for_timeout(300)
    pg.fill('#ev', 'My town is called Lanternfall. Welcome, traveller: our streetlamps hum.'); pg.click('#go'); pg.wait_for_timeout(700)
    pg.click('#shareMore > summary'); pg.wait_for_timeout(100)
    check('320px phone: credit form fits', pg.evaluate("(()=>{const f=document.getElementById('helpForm'); if(!f) return false; const r=f.getBoundingClientRect(); return r.right <= innerWidth + 1;})()"))
    pg.screenshot(path=os.path.join(SHOTS, 'helped-phone.png'))
    ctx.close()

    ctx = b.new_context(viewport={'width': 1280, 'height': 900}); pg = ctx.new_page()
    pg.goto(URL + '#profile'); pg.wait_for_timeout(400)
    check('signed out: no helper shelf', pg.locator('#v-profile .shelf.helper').count() == 0)
    ctx.close(); b.close()

failed = [k for k, v in results.items() if not v]
print(f'\n{len(results) - len(failed)}/{len(results)} passed')
sys.exit(1 if failed else 0)
