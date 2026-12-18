"""End-to-end check of the living town against the in-memory runtime stub (stub.js). Asserts values, not shapes.

Needs Python Playwright and Google Chrome. From the repo root, after `python3 scripts/build.py`:
    python3 tests/e2e/town.py              # screenshots go to tests/e2e/shots/ (ignored)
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
    check('focus comes back to the quest after the pass re-renders the page', pg.evaluate("document.activeElement.dataset.q") == 'm1', pg.evaluate("document.activeElement.outerHTML.slice(0,80)"))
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

    # Safari doesn't focus a clicked button, so the browser hands focus back to whatever had it before. The quest that was
    # pressed gets it after a pass instead.
    ctx = b.new_context(viewport={'width': 1280, 'height': 900}); pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.add_init_script('window.__SEED = {};\n' + STUB)
    pg.goto(URL); pg.wait_for_timeout(700)
    pg.focus('#skinBtn'); pg.evaluate("document.querySelector('#map .node.open[data-q=\"m1\"]').click()"); pg.wait_for_timeout(300)
    pg.fill('#ev', WORK); pg.click('#go'); pg.wait_for_timeout(700); pg.keyboard.press('Escape'); pg.wait_for_timeout(400)
    check('a clicked quest that never took focus still gets it back after a pass', pg.evaluate("document.activeElement.dataset.q") == 'm1', pg.evaluate("document.activeElement.outerHTML.slice(0,80)"))
    check('unfocused click: no page errors', not errs, errs)
    ctx.close()

    # A pass synced from another tab redraws the next-quest card while Paste a code is open: focus comes back to the new
    # Paste a code button, the same control redrawn, not to some other button.
    ctx = b.new_context(viewport={'width': 1280, 'height': 900}); pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.add_init_script('window.__SEED = {};\n' + STUB)
    pg.goto(URL); pg.wait_for_timeout(700)
    pg.focus('#quickPaste'); pg.keyboard.press('Enter'); pg.wait_for_timeout(300)
    pg.evaluate("window.__OLD = document.getElementById('quickPaste'); window.__STORE.set('data/users/u-me/synced', {id:'synced',questId:'m1',tier:'judged',verdict:'pass',feedback:'',quote:'',evidence:'',link:'',at:1765000099000}); window.__FIRE()"); pg.wait_for_timeout(500)
    check('a synced pass redraws Paste a code behind its dialog', pg.evaluate("dlg.open && document.getElementById('quickPaste') !== window.__OLD"))
    pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    check('focus goes to the redrawn Paste a code button', pg.evaluate("document.activeElement.id") == 'quickPaste', pg.evaluate("document.activeElement.outerHTML.slice(0,80)"))
    check('redrawn opener: no page errors', not errs, errs)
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
    ctx.close()

    # The battle map: the same campaign read as a war table (web/src/battlemap.js).
    def sub(qid, i, verdict='pass', checks=None):
        d = {'id': f'b{i}', 'questId': qid, 'tier': 'judged', 'verdict': verdict, 'checks': checks, 'feedback': '', 'quote': '', 'evidence': '', 'link': '', 'at': 1765000000000 + i * 1000}
        return {f'data/users/u-me/b{i}': d}
    MID = {}
    for i, q in enumerate(['m1', 'f1', 'm2', 'x1', 'w1', 'sq-recipe']): MID.update(sub(q, i))
    MID.update(sub('m3', 20, 'needs_more', [True, False, False]))
    STATES = """(()=>{ const c = BattleMap.campaign(mySubs()), bad = [];
      for(const f of Object.values(c.fronts).flatMap(x=>x.foes)){ const el = document.querySelector(`[data-bm="${f.id}"]`);
        if(!el || !el.classList.contains(f.state)) bad.push(f.id + ':' + f.state + ':' + (el && el.className)); }
      return bad; })()"""
    ctx = b.new_context(viewport={'width': 1280, 'height': 900}); pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.add_init_script('window.__SEED = ' + json.dumps(MID) + ';\n' + STUB)
    pg.goto(URL); pg.wait_for_timeout(800)
    check('battle map: the town shows by default', pg.is_visible('#world') and pg.is_hidden('#battleMap') and pg.get_attribute('[data-world="town"]', 'aria-pressed') == 'true')
    pg.click('[data-world="battle"]'); pg.wait_for_timeout(400)
    check('battle map: the tab switches the view', pg.is_hidden('#world') and pg.is_visible('#battleMap') and pg.get_attribute('[data-world="battle"]', 'aria-pressed') == 'true')
    check('battle map: town-only controls hide, sound and motion stay', pg.is_hidden('#weatherBtn') and pg.is_hidden('#cinemaBtn') and pg.is_hidden('#panStops') and pg.is_visible('#soundBtn') and pg.is_visible('#motionBtn'))
    pg.reload(); pg.wait_for_timeout(900)
    check('battle map: the choice survives a reload', pg.is_visible('#battleMap') and pg.is_hidden('#world'))
    bad = pg.evaluate(STATES)
    check('battle map: every marker shows its Rules.campaign state', not bad and pg.locator('.bm-foe').count() == 20, bad)
    check('battle map: the not-yet reading shows one broken shield of three', pg.locator('[data-bm="m3"] .bm-pips i').count() == 3 and pg.locator('[data-bm="m3"] .bm-pips i.broke').count() == 1)
    check('battle map: the recommended foe carries the YOU pin', pg.locator('.bm-mk.you').count() == 1 and pg.get_attribute('.bm-mk.you', 'data-bm') == pg.evaluate("document.querySelector('#nextCard [data-q]').dataset.q"))
    lab = pg.get_attribute('[data-bm="w3"]', 'aria-label') or ''
    check('battle map: a waiting foe keeps its quest in the clouds', 'waits in the fog' in lab and 'Mailbox' not in lab, lab)
    check('battle map: the status line counts the fallen', pg.locator('.bm-status').inner_text().startswith('5 of 14 foes fallen'), pg.locator('.bm-status').inner_text())
    small = pg.evaluate("[...document.querySelectorAll('#battleMap button')].filter(b=>b.offsetParent).map(b=>b.getBoundingClientRect()).filter(r=>r.width<44||r.height<44).length")
    check('battle map: every button is at least 44 px', small == 0, small)
    pg.click('[data-bm="m3"]'); pg.wait_for_timeout(200)
    check('battle map: a marker opens its dispatch', pg.is_visible('.bm-dispatch') and pg.evaluate("document.querySelector('.bm-dispatch').contains(document.activeElement)"))
    check('battle map: the dispatch reads Ada’s last reading and offers one try', pg.locator('.bm-shields li').count() == 3 and pg.locator('.bm-dispatch [data-q="m3"]').inner_text() == 'Try again')
    pg.keyboard.press('Escape'); pg.wait_for_timeout(150)
    check('battle map: Escape closes it and returns focus to the marker', pg.is_hidden('.bm-dispatch') and pg.evaluate("document.activeElement.dataset.bm") == 'm3')
    pg.click('[data-bm="m3"]'); pg.wait_for_timeout(150); pg.click('.bm-dispatch [data-bm-x]'); pg.wait_for_timeout(150)
    check('battle map: the close button closes it and returns focus too', pg.is_hidden('.bm-dispatch') and pg.evaluate("document.activeElement.dataset.bm") == 'm3')
    pg.evaluate("window.__bmNode = document.querySelector('[data-bm=\"m3\"]'); window.__bmT = document.getAnimations().filter(a=>document.getElementById('battleMap').contains(a.effect?.target)).map(a=>a.startTime)")
    pg.evaluate("render()"); pg.wait_for_timeout(150)
    same = pg.evaluate("document.querySelector('[data-bm=\"m3\"]') === window.__bmNode && JSON.stringify(document.getAnimations().filter(a=>document.getElementById('battleMap').contains(a.effect?.target)).map(a=>a.startTime)) === JSON.stringify(window.__bmT)")
    check('battle map: an unchanged render keeps the markers and their animations', same)
    pg.locator('#battleMap').screenshot(path=os.path.join(SHOTS, 'battle-mid.png'))
    pg.click('[data-bm="m3"]'); pg.wait_for_timeout(150); pg.focus('.bm-dispatch [data-q="m3"]')
    pg.evaluate("window.__STORE.set('data/users/u-me/live', {id:'live',questId:'w2',tier:'judged',verdict:'pass',feedback:'',quote:'',evidence:'',link:'',at:1765000099000}); window.__FIRE()"); pg.wait_for_timeout(500)
    check('battle map: a live update keeps the dispatch open and focus in place', pg.is_visible('.bm-dispatch') and pg.evaluate("document.activeElement.dataset.q") == 'm3' and 'fallen' in (pg.get_attribute('[data-bm="w2"]', 'class') or ''))
    pg.click('.bm-dispatch [data-q="m3"]'); pg.wait_for_timeout(300)
    check('battle map: the dispatch button opens the quest', pg.evaluate("dlg.open") and 'Tool' in pg.locator('#dlgTitle').inner_text())
    pg.keyboard.press('Escape'); pg.wait_for_timeout(400)
    # A foe that falls while you look at the town waits for you on the battle map.
    pg.click('[data-world="town"]'); pg.wait_for_timeout(200)
    pg.evaluate("BattleMap.fell('w2')"); pg.wait_for_timeout(200)
    check('battle map: the tab says a foe fell while you were in town', pg.locator('[data-world="battle"] .bm-new').inner_text() == '1 foe fell')
    pg.click('[data-world="battle"]'); pg.wait_for_timeout(300)
    check('battle map: the victory plays when you look, and the tab clears', pg.locator('.bm-burst').count() == 1 and pg.locator('.bm-new').count() == 0)
    pg.mouse.click(5, 5); pg.wait_for_timeout(200)
    check('battle map: any click skips it', pg.locator('.bm-burst').count() == 0 and 'fell' in pg.locator('.bm-live').inner_text())
    pg.evaluate("enterSample('maya')"); pg.wait_for_timeout(700)
    bad = pg.evaluate(STATES)
    check('battle map: a sample game shows the sample campaign', not bad and 'Maya' in pg.locator('.bm-status').inner_text(), bad)
    pg.click('[data-bm="x2"]'); pg.wait_for_timeout(150); pg.click('.bm-dispatch [data-q]'); pg.wait_for_timeout(200)
    check('battle map: a sample game opens no quest', not pg.evaluate("dlg.open"))
    check('battle map: no page errors', not errs, errs)
    ctx.close()

    # A real pass from the battle map: no victory behind the dialog, then the foe falls and focus comes back.
    ctx = b.new_context(viewport={'width': 1280, 'height': 900}); pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.add_init_script("localStorage.setItem('bq-world-view','battle');window.__SEED = {};\n" + STUB)
    pg.goto(URL); pg.wait_for_timeout(800)
    pg.locator('#battleMap').screenshot(path=os.path.join(SHOTS, 'battle-new.png'))
    pg.click('[data-bm="m1"]'); pg.wait_for_timeout(150); pg.click('.bm-dispatch [data-q="m1"]'); pg.wait_for_timeout(300)
    pg.fill('#ev', WORK); pg.click('#go'); pg.wait_for_timeout(800)
    check('battle pass: nothing plays behind the dialog', pg.locator('.bm-burst').count() == 0)
    pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    check('battle pass: the foe falls once the dialog closes', pg.locator('.bm-burst').count() == 1 and 'fallen' in (pg.get_attribute('[data-bm="m1"]', 'class') or ''))
    check('battle pass: focus returns to the dispatch', pg.evaluate("document.activeElement.dataset.q") == 'm1' and pg.locator('.bm-dispatch [data-q="m1"]').inner_text() == 'View your win')
    pg.wait_for_timeout(2600)
    check('battle pass: it is announced and the next foe faces you', 'fell' in pg.locator('.bm-live').inner_text() and 'facing' in (pg.get_attribute('[data-bm="m2"]', 'class') or ''))
    check('battle pass: no page errors', not errs, errs)
    ctx.close()

    # Reduced motion: the victory is the final state and an announcement, nothing moves.
    ctx = b.new_context(viewport={'width': 1280, 'height': 900}, reduced_motion='reduce'); pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.add_init_script("localStorage.setItem('bq-world-view','battle');window.__SEED = " + json.dumps(sub('m1', 0)) + ';\n' + STUB)
    pg.goto(URL); pg.wait_for_timeout(800)
    pg.evaluate("BattleMap.fell('m1')"); pg.wait_for_timeout(300)
    check('reduced motion: a foe falls with an announcement and no burst', pg.locator('.bm-burst').count() == 0 and 'fell' in pg.locator('.bm-live').inner_text(), pg.locator('.bm-live').inner_text())
    moving = pg.evaluate("document.getAnimations().filter(a=>a.playState==='running' && document.getElementById('battleMap').contains(a.effect?.target)).length")
    check('reduced motion: nothing on the table animates', moving == 0, moving)
    check('reduced motion: no page errors', not errs, errs)
    ctx.close()

    # A won front flies its banner on its own hilltop, and motion stops the moment the player turns it off.
    ctx = b.new_context(viewport={'width': 1280, 'height': 900}); pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    WON = {}
    for i, q in enumerate(['m1', 'm2', 'm3']): WON.update(sub(q, i))
    pg.add_init_script("localStorage.setItem('bq-world-view','battle');window.__SEED = " + json.dumps(WON) + ';\n' + STUB)
    pg.goto(URL); pg.wait_for_timeout(2600)
    r = pg.evaluate("""(async()=>{ const out = []; for(let i=0;i<10;i++){ await new Promise(r=>setTimeout(r, 170)); const t = document.querySelector('.bm-table').getBoundingClientRect(), f = document.querySelector('.bm-banner[data-banner="maker"]')?.getBoundingClientRect();
      out.push(f ? [Math.round((f.left - t.left) / t.width * 100), Math.round((f.top - t.top) / t.height * 100), Math.round(f.width)] : null); } return out; })()""")
    # Sampled across the banner's wave: it must stay over its own front at every frame.
    check('battle map: a won front’s banner flies over its own front, not the corner', all(x and 5 <= x[0] <= 35 and 5 <= x[1] <= 80 and x[2] > 10 for x in r), r)
    pg.emulate_media(reduced_motion='reduce'); pg.wait_for_timeout(200)
    moving = pg.evaluate("document.getAnimations().filter(a=>a.playState==='running' && document.getElementById('battleMap').contains(a.effect?.target)).length")
    check('battle map: turning on reduced motion stops the table at once', moving == 0, moving)
    check('battle map won front: no page errors', not errs, errs)
    ctx.close()

    # Phone: a tall table, all five fronts usable, no sideways scroll.
    ctx = b.new_context(viewport={'width': 390, 'height': 844}); pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.add_init_script("localStorage.setItem('bq-world-view','battle');window.__SEED = " + json.dumps(MID) + ';\n' + STUB)
    pg.goto(URL); pg.wait_for_timeout(900)
    ov = pg.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
    check('battle map phone: no sideways page scroll', ov <= 0, ov)
    check('battle map phone: the tall table is used', pg.locator('.bm-table.tall').count() == 1)
    pg.locator('#battleMap').screenshot(path=os.path.join(SHOTS, 'battle-phone.png'))
    geo = pg.evaluate("""(()=>{ const r = [...document.querySelectorAll('.bm-marks button')].map(b=>[b.dataset.bm, b.getBoundingClientRect()]); const out = [];
      for(const [k,a] of r){ if(a.left < 0 || a.right > innerWidth || a.width < 44 || a.height < 44) out.push('edge:'+k); }
      for(let i=0;i<r.length;i++) for(let j=i+1;j<r.length;j++){ const [k1,a] = r[i], [k2,c] = r[j];
        if(a.left < c.right-1 && c.left < a.right-1 && a.top < c.bottom-1 && c.top < a.bottom-1) out.push(k1+'/'+k2); }
      return out; })()""")
    check('battle map phone: every marker fits, is 44 px and overlaps no other', not geo, geo)
    pg.click('[data-bm="camp:maker"]'); pg.wait_for_timeout(300)
    check('battle map phone: a camp lists its quests with start buttons', pg.locator('.bm-camps li').count() == 7 and pg.locator('.bm-camps [data-q]').count() == 7)
    check('battle map phone: camp quest names are light on the dark table', pg.evaluate("[...new Set([...document.querySelectorAll('.bm-camps li:not(.done) b')].map(b=>getComputedStyle(b).color))]") == ['rgb(255, 255, 255)'], pg.evaluate("[...document.querySelectorAll('.bm-camps b')].map(b=>getComputedStyle(b).color)"))
    ov = pg.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
    check('battle map phone: the open dispatch adds no sideways scroll', ov <= 0, ov)
    check('battle map phone: no page errors', not errs, errs)
    ctx.close()

    # A finished campaign on a touch phone: short front labels, the party stays on the table, and taps are 44 px.
    END = {}
    for i, q in enumerate(['m1', 'm2', 'm3', 'w1', 'w2', 'w3', 'f1', 'f2', 'f3', 's1', 's2', 'x1', 'x2', 'x3']): END.update(sub(q, i))
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True); pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.add_init_script("localStorage.setItem('bq-world-view','battle');window.__SEED = " + json.dumps(END) + ';\n' + STUB)
    pg.goto(URL); pg.wait_for_timeout(900)
    labels = pg.evaluate("[...document.querySelectorAll('.bm-front:not(.bm-gate)')].map(l=>l.textContent.trim())")
    check('battle won phone: each front label is its count alone, so it ends before the first flag', labels == ['Workshop 3/3', 'Library 3/3', 'Harbor 3/3', 'Market 2/2', 'Stage 3/3'], labels)
    box = pg.evaluate("(()=>{ const p = document.querySelector('.bm-party').getBoundingClientRect(), s = document.querySelector('.bm-stage').getBoundingClientRect(); return [p.left - s.left, s.right - p.right]; })()")
    check('battle won phone: the party stands inside the table', box[0] >= 0 and box[1] >= 0, box)
    check('battle won phone: no page errors', not errs, errs)
    ctx.close()

    # Touch screens, upright phone and landscape phone: every group of small controls is checked while it shows, and each
    # group must match at least one control, so a hidden group can't pass by being empty.
    TAPS = """(sels => sels.map(sel => { const els = [...document.querySelectorAll(sel)].filter(e=>e.getClientRects().length && !e.closest('[hidden]'));
      return [sel, els.length, els.map(e=>[e.textContent.trim().slice(0,20) || e.getAttribute('aria-label'), e.getBoundingClientRect()]).filter(([,r])=>r.width<44||r.height<44).map(([n,r])=>n+' '+Math.round(r.width)+'x'+Math.round(r.height))]; }))"""
    def taps(pg, where, sels):
        res = pg.evaluate(TAPS + '(' + json.dumps(sels) + ')')
        bad = [[sel, n, small] for sel, n, small in res if not n or small]
        check(f'{where}: {", ".join(sels)} are shown and 44 px', not bad, bad)
    for vw, vh, mob, where in ((390, 844, True, 'touch phone'), (844, 390, True, 'touch landscape phone')):
        ctx = b.new_context(viewport={'width': vw, 'height': vh}, has_touch=True, is_mobile=mob); pg = ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.add_init_script('window.__SEED = {};\n' + STUB)
        pg.goto(URL); pg.wait_for_timeout(900)
        taps(pg, where, ['nav.tabs a', '#skinBtn', '#worldTabs button', '.panorama-controls button', '#panStops button', '#wardrobeBtn', '#samplePreview'])
        pg.locator('.node.open', has_text='Name Your Town').tap(); pg.wait_for_timeout(400)
        taps(pg, where + ' quest dialog', ['#dlgX', '#dlg .pick', '#dlg .btn.link'])
        pg.fill('#ev', WORK); pg.wait_for_timeout(400); pg.locator('#postDesign').tap(); pg.wait_for_timeout(300)
        taps(pg, where + ' postcard design', ['#postDesign', '#savePostcard', '#dlg select'])
        check(f'{where}: no page errors', not errs, errs)
        ctx.close()
    b.close()

failed = [k for k, v in results.items() if not v]
print(f'\n{len(results) - len(failed)}/{len(results)} passed')
sys.exit(1 if failed else 0)
