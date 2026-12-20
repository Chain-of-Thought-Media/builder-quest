"""End-to-end check of the town gate (your town's name over the road) against the in-memory runtime stub (stub.js).
Asserts values, not shapes.

Needs Python Playwright and Google Chrome. From the repo root, after `python3 scripts/build.py`:
    python3 tests/e2e/gate.py              # screenshots go to tests/e2e/shots/ (ignored)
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
    sign = lambda: pg.locator('#world .gate-sign')
    sign_text = lambda: sign().text_content() if sign().count() else None
    check('a new town has no gate yet', pg.locator('#world .life .gate').count() == 0 and sign().count() == 0)

    # Featured quests (stored as `partner` quests): the section shows with its disclosure, and hides when there are none.
    head = pg.locator('#partnersHead')
    # Featured quests share a tab strip with side quests and bringing your own agent: the player opens their tab.
    check('featured quests start behind their tab', not head.is_visible() and pg.locator('#tab-featured').is_visible())
    pg.click('#tab-featured'); pg.wait_for_timeout(100)
    check('the featured section shows, named as featured not partner', head.is_visible() and 'Featured quests' in head.text_content() and 'Partner' not in head.text_content(), head.text_content())
    card = pg.locator('#hall .pq', has_text='Suno')
    check('Suno is featured', card.count() == 1 and 'investor' not in card.text_content().lower())
    check('the featured set is on the board', pg.locator('#hall .pq').count() == 4, pg.locator('#hall .pq').count())
    site = card.locator('a.site')
    check('the card links to the tool in a new tab', site.count() == 1 and site.get_attribute('href') == 'https://suno.com' and site.get_attribute('rel') == 'noopener' and site.get_attribute('target') == '_blank')
    sub = pg.locator('#hall .pq', has_text='Substack')
    check('Substack carries no card disclosure (investments are in the README)', sub.count() == 1 and sub.locator('.disc').count() == 0 and sub.locator('a.site').get_attribute('href') == 'https://substack.com')
    bad = pg.evaluate("[siteLink({website:'javascript:alert(1)'}), siteLink({website:'http://x.com'}), siteLink({}), siteLink({website:'https://x.com/\"><img src=x>'}).includes('<img')]")
    check('a website that isn’t plain https never becomes a link', bad == ['', '', '', False], bad)
    pg.evaluate("for (let i = Q.length - 1; i >= 0; i--) if (Q[i].partner) Q.splice(i, 1); render()")
    check('with no featured quests the section and its tab hide, and side quests show', not head.is_visible() and pg.locator('#hall .pq').count() == 0
          and not pg.locator('#tab-featured').is_visible() and pg.locator('#board').is_visible())
    pg.reload(); pg.wait_for_timeout(700)
    check('a fresh page restores the featured tab', pg.locator('#tab-featured').is_visible())

    # The guess only ever prefills the box; it is never drawn on its own.
    g = pg.evaluate("""[guessTownName('My town is Lanternfall. Welcome!'), guessTownName('Welcome to Marrowmere, where the jam is warm.'),
      guessTownName('I picked Little Hollow because it sounds snug.'), guessTownName('a cozy place by the sea'), guessTownName('')]""")
    check('the name guess reads the common ways of saying it', g == ['Lanternfall', 'Marrowmere', 'Little Hollow', '', ''], g)

    # Pass Name Your Town: once the pass has saved, the gate goes up with the name the work gives, and says so.
    pg.locator('.node.open', has_text='Name Your Town').click(); pg.wait_for_timeout(300)
    pg.fill('#ev', WORK); pg.click('#go'); pg.wait_for_timeout(900)
    st = json.loads(pg.evaluate("JSON.stringify(Object.fromEntries(window.__STORE))"))
    check('the pass raises the gate with the name from the work', st.get('data/users/u-me/town', {}).get('name') == 'Lanternfall', st.get('data/users/u-me/town'))
    check('and says so, with a way to change it', pg.locator('#gateSet').inner_text().startswith('Your gate now reads Lanternfall') and pg.locator('#gateChange').count() == 1,
          pg.locator('#gateSet').count() and pg.locator('#gateSet').inner_text())
    check('the pass and the name are the only writes', len([k for k in st if k.startswith('data/users/u-me/')]) == 2, [k for k in st if k.startswith('data/users/u-me/')])
    pg.click('#gateChange'); pg.wait_for_timeout(200)
    check('Change opens the gate form, prefilled with the name', pg.input_value('#gaten') == 'Lanternfall', pg.locator('#gaten').count() and pg.input_value('#gaten'))
    check('the gate form in the verdict is its own form, not inside the quest form', pg.locator('#gatef').count() == 1 and pg.evaluate("!document.getElementById('gaten').closest('#fm')"))
    # Pressing Enter in the name box must not send the work to the judge again.
    pg.fill('#gaten', 'Lanternfall'); pg.press('#gaten', 'Enter'); pg.wait_for_timeout(600)
    st = json.loads(pg.evaluate("JSON.stringify(Object.fromEntries(window.__STORE))"))
    check('Enter in the name box saves the gate from the verdict', st.get('data/users/u-me/town', {}).get('name') == 'Lanternfall', st.get('data/users/u-me/town'))
    check('and sends nothing to the judge again', len([k for k in st if k.startswith('data/users/u-me/') and not k.endswith('/town')]) == 1)
    # Put it back to unnamed so the steps below test the sign's nudge.
    pg.evaluate("S.town = null; window.__STORE.delete('data/users/u-me/town')")
    pg.keyboard.press('Escape'); pg.wait_for_timeout(1200)
    check('the gate stands once the town is founded', pg.locator('#world .life .gate').count() == 1)
    check('its sign asks you to name the town', sign_text() == 'Name your town', sign_text())

    # Name it from the sign, which opens the Town Founder quest.
    sign().click(); pg.wait_for_timeout(400)
    check('the sign opens the Town Founder quest', (pg.locator('#dlgTitle').text_content() or '') == 'Name Your Town')
    check('reopened, the box is prefilled from the saved work', pg.input_value('#gaten') == 'Lanternfall', pg.input_value('#gaten'))
    pg.click('#gatef button[type=submit]'); pg.wait_for_timeout(300)
    check('once saved, the form says it is the name on your gate', 'The name on your town gate' in pg.locator('#gatef label').inner_text() and pg.locator('#gatef button').inner_text() == 'Rename', pg.locator('#gatef').inner_text())
    pg.keyboard.press('Escape'); pg.wait_for_timeout(600)
    check('the gate shows the name', sign_text() == 'Lanternfall', sign_text())
    check('the map is named for screen readers', (pg.get_attribute('#world', 'aria-label') or '').startswith('Lanternfall: '))
    store = pg.evaluate("JSON.stringify(Object.fromEntries(window.__STORE))"); st = json.loads(store)
    check('the name is kept with your own data', st.get('data/users/u-me/town', {}).get('name') == 'Lanternfall' and st['data/users/u-me/town'].get('kind') == 'town')
    check('and nowhere others can read', not any('Lanternfall' in json.dumps(v) for k, v in st.items() if not k.startswith('data/users/')),
          [k for k, v in st.items() if 'Lanternfall' in json.dumps(v)])
    check('a town doc is not counted as a quest', pg.evaluate("S.subs.every(x=>x.questId) && S.subs.length===1"))
    pg.locator('#world').screenshot(path=os.path.join(SHOTS, 'gate-named.png'))

    # Rename to something with markup in it: the gate redraws, and it is only ever text.
    sign().click(); pg.wait_for_timeout(400)
    pg.fill('#gaten', '<i>RyeByTheSea</i> & "Oat"'); pg.click('#gatef button[type=submit]'); pg.wait_for_timeout(300)
    pg.keyboard.press('Escape'); pg.wait_for_timeout(600)
    check('a rename redraws the gate, angle brackets dropped', sign_text() == 'iRyeByTheSea/i & "Oat"', sign_text())
    # Even a name that skipped the cleaner (an old or hand-edited doc) is drawn only as text.
    pg.evaluate("S.town={id:'town',kind:'town',name:'<img src=x onerror=window.__PWN=1>'}; render()"); pg.wait_for_timeout(400)
    check('markup in a stored name stays text', sign_text() == '<img src=x onerror=window.__PWN=1>' and pg.locator('#world .gate-sign *').count() == 0 and not pg.evaluate("window.__PWN||0"), sign_text())
    pg.evaluate("S.town={id:'town',kind:'town',name:'iRyeByTheSea/i & \\\"Oat\\\"'}; render()"); pg.wait_for_timeout(300)

    # Use a distinctive name above. Short names can occur by chance in base64 town art.
    # A sample game shows that player's town, never yours.
    pg.evaluate("enterSample('maya')"); pg.wait_for_timeout(700)
    check("Maya's sample town has her name on its gate", sign_text() == 'Marrowmere', sign_text())
    check('and your name is nowhere in it', 'RyeByTheSea' not in (pg.locator('#world').inner_html()) and 'RyeByTheSea' not in (pg.get_attribute('#world', 'aria-label') or ''))
    check("her sign isn't a button into your quest", pg.evaluate("document.querySelector('#world .gate-sign').tagName") == 'SPAN')
    pg.evaluate("enterSample('dev')"); pg.wait_for_timeout(700)
    check("a sample player who hasn't founded a town has no gate", pg.locator('#world .life .gate').count() == 0 and sign().count() == 0)
    pg.evaluate("exitSample()"); pg.wait_for_timeout(700)
    check('back home, your name is back', sign_text() == 'iRyeByTheSea/i & "Oat"', sign_text())

    # A fresh load keeps it.
    pg2 = ctx.new_page(); pg2.on('pageerror', lambda e: errs.append(str(e)))
    pg2.add_init_script('window.__SEED = ' + store + ';\n' + STUB)
    pg2.goto(URL); pg2.wait_for_timeout(1200)
    check('after a reload the gate keeps its name', pg2.locator('#world .gate-sign').text_content() == 'Lanternfall')

    # A stored doc with markup in it (written by an older build, or by hand) loads as text.
    bad = json.loads(store); bad['data/users/u-me/town'] = {'id': 'town', 'kind': 'town', 'name': '<img src=x onerror=window.__PWN=1>', 'at': 1}
    pg4 = ctx.new_page(); pg4.on('pageerror', lambda e: errs.append(str(e)))
    pg4.add_init_script('window.__SEED = ' + json.dumps(bad) + ';\n' + STUB)
    pg4.goto(URL); pg4.wait_for_timeout(1200)
    check('a stored name with markup loads as text', pg4.locator('#world .gate-sign').text_content() == '<img src=x onerror=window.__PWN=1>' and pg4.locator('#world .gate-sign *').count() == 0 and not pg4.evaluate('window.__PWN||0'))

    # Phone width: the sign fits, and the page doesn't scroll sideways.
    pg3 = b.new_page(viewport={'width': 320, 'height': 800}); pg3.on('pageerror', lambda e: errs.append(str(e)))
    pg3.add_init_script('window.__SEED = ' + store + ';\n' + STUB)
    pg3.goto(URL); pg3.wait_for_timeout(1200); pg3.evaluate("document.getElementById('world').scrollLeft=0"); pg3.wait_for_timeout(200)
    r = pg3.evaluate("(()=>{const s=document.querySelector('#world .gate-sign').getBoundingClientRect(), w=document.getElementById('world').getBoundingClientRect(); return [s.left-w.left, s.top-w.top, document.documentElement.scrollWidth]})()")
    check('at 320px the sign sits inside the town', r[0] >= 0 and r[1] >= 0, r)
    check('and the page does not scroll sideways', r[2] <= 320, r)
    pg3.locator('#world').screenshot(path=os.path.join(SHOTS, 'gate-320.png'))

    # The gate only goes up on its own when the work clearly names the town, the save worked, and no name is set yet.
    def pass_m1(work, seed='{}', fail=False):
        pgx = b.new_page(viewport={'width': 390, 'height': 844}); pgx.on('pageerror', lambda e: errs.append(str(e)))
        pgx.add_init_script('window.__SEED = ' + seed + ';\n' + STUB + ("\nwindow.__FAIL_SET='data/users/u-me/town';" if fail else ''))
        pgx.goto(URL); pgx.wait_for_timeout(800)
        pgx.locator('.node.open', has_text='Name Your Town').click(); pgx.wait_for_timeout(300)
        pgx.fill('#ev', work); pgx.click('#go'); pgx.wait_for_timeout(900)
        town = pgx.evaluate("(()=>{const v=window.__STORE.get('data/users/u-me/town'); return v?v.name:null})()")
        out = (town, pgx.locator('#gateSet').count(), pgx.locator('#gaten').count() and pgx.input_value('#gaten'))
        pgx.close(); return out
    r = pass_m1('A cozy place by the sea where the fog is friendly. Welcome, traveller, stay a while.')
    check('no clear name in the work: nothing saved, the form asks', r[0] is None and r[1] == 0 and r[2] == '', r)
    r = pass_m1(WORK, fail=True)
    check('the save fails: the form is back, prefilled, and nothing claims the gate is up', r[0] is None and r[1] == 0 and r[2] == 'Lanternfall', r)
    r = pass_m1(WORK, seed=json.dumps({'data/users/u-me/town': {'id': 'town', 'kind': 'town', 'name': 'Oldharbour', 'tool': '', 'at': 1}}))
    check('a name the player already set is never overwritten', r[0] == 'Oldharbour' and r[1] == 0 and r[2] == 'Oldharbour', r)

    # Two saves close together: a slow earlier one must not land after, and replace, the later one.
    pg.goto(URL); pg.wait_for_timeout(700)
    r = pg.evaluate("""(async()=>{ window.__SLOW_SET = 400; const a = saveTown({name:'Autoname'});
      await new Promise(r=>setTimeout(r, 80)); window.__SLOW_SET = 0; const b = saveTown({name:'Mine'});
      await Promise.all([a, b]); await new Promise(r=>setTimeout(r, 500));
      return [window.__STORE.get('data/users/u-me/town')?.name, S.town?.name]; })()""")
    check('town saves land in the order they were asked for', r == ['Mine', 'Mine'], r)
    # Another tab names the town while this one hasn't heard yet: the automatic gate gives way to the stored name.
    pgo = b.new_page(viewport={'width': 1280, 'height': 900}); pgo.on('pageerror', lambda e: errs.append(str(e)))
    pgo.add_init_script('window.__SEED = {};\n' + STUB); pgo.goto(URL); pgo.wait_for_timeout(800)
    r = pgo.evaluate("""(async()=>{ window.__STORE.set('data/users/u-me/town', {id:'town', kind:'town', name:'Othertab', tool:'', at:5});
      const before = S.town?.name || ''; await autoGate(null, 'My town is Lanternfall. Welcome, traveller.');
      return [before, window.__STORE.get('data/users/u-me/town').name]; })()""")
    check('a name set in another tab is not replaced by the automatic gate', r == ['', 'Othertab'], r)
    # The same race on the pass screen: the gate panel shows the stored name, and a sign saved in the other tab is kept.
    r = pgo.evaluate("""(async()=>{ window.__STORE.set('data/users/u-me/town', {id:'town', kind:'town', name:'', tool:'Batch Scaler', at:6});
      S.town = null; TOWN_PENDING = null; const f = document.createElement('div'); document.body.append(f);
      await autoGate(f, 'My town is Lanternfall. Welcome, traveller.');
      return [window.__STORE.get('data/users/u-me/town').name, window.__STORE.get('data/users/u-me/town').tool]; })()""")
    check('the automatic gate keeps a sign saved in another tab', r == ['Lanternfall', 'Batch Scaler'], r)
    r = pgo.evaluate("""(async()=>{ window.__STORE.set('data/users/u-me/town', {id:'town', kind:'town', name:'Othertab', tool:'', at:7});
      S.town = null; TOWN_PENDING = null; document.getElementById('gateSet')?.remove(); const f = document.createElement('div'); document.body.append(f);
      await autoGate(f, 'My town is Lanternfall. Welcome, traveller.');
      return [S.town?.name, document.getElementById('gaten')?.value]; })()""")
    check('when another tab named the town, the form shows that name, not a blank', r == ['Othertab', 'Othertab'], r)
    pgo.close()
    pg.evaluate("document.getElementById('goByo').click()"); pg.wait_for_timeout(300)  # the button sits in the idea panel, shut here
    check('"I\'ll bring my own agent" moves focus to its open tab', pg.evaluate("document.activeElement.id") == 'tab-byo' and pg.locator('#tp-byo').is_visible(), pg.evaluate("document.activeElement.id"))

    check('no page errors', not errs, errs)
    b.close()

failed = [k for k, v in results.items() if not v]
print(f'\n{len(results) - len(failed)}/{len(results)} passed')
sys.exit(1 if failed else 0)
