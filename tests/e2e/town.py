"""End-to-end check of the living town against the in-memory runtime stub (stub.js). Asserts values, not shapes.

Needs Python Playwright and Google Chrome. From the repo root, after `python3 scripts/build.py`:
    python3 tests/e2e/town.py              # screenshots go to tests/e2e/shots/ (ignored)
"""
import functools, http.server, json, os, re, sys, threading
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
    # Smoothness: every idle animation on the table is one the compositor can run alone, and nothing moves unseen.
    props = pg.evaluate("""[...new Set(document.getAnimations().filter(a=>document.getElementById('battleMap').contains(a.effect?.target))
      .flatMap(a=>a.effect.getKeyframes().flatMap(k=>Object.keys(k).filter(p=>!['offset','computedOffset','easing','composite'].includes(p)))))].sort()""")
    check('battle map: idle animations touch only transform and opacity', props and set(props) <= {'transform', 'opacity'}, props)
    check('battle map: the road dashes march by transform', pg.locator('.bm-road.march .bm-dash').count() > 0 and pg.evaluate("getComputedStyle(document.querySelector('.bm-dash')).animationName") == 'bm-march')
    RUN = """(()=>{ const m = document.getElementById('battleMap'), a = document.getAnimations().filter(x=>m.contains(x.effect?.target));
      return [a.filter(x=>x.playState==='running').length, a.filter(x=>x.playState==='paused').length]; })()"""
    on0 = pg.evaluate(RUN)
    pg.evaluate("window.scrollTo(0, document.documentElement.scrollHeight)"); pg.wait_for_timeout(400)
    away = pg.evaluate("document.querySelector('.bm-table').getBoundingClientRect().bottom < 0")
    off = pg.evaluate(RUN)
    pg.evaluate("document.querySelector('.bm-table').scrollIntoView({block:'center'})"); pg.wait_for_timeout(400)
    on1 = pg.evaluate(RUN)
    check('battle map: scrolled off screen, every animation pauses; back on screen they run', away and on0[0] > 0 and off[0] == 0 and off[1] > 0 and on1[0] > 0, (away, on0, off, on1))
    pg.evaluate("Object.defineProperty(document,'hidden',{configurable:true,value:true}); document.dispatchEvent(new Event('visibilitychange'))"); pg.wait_for_timeout(100)
    hid = pg.evaluate(RUN)
    pg.evaluate("Object.defineProperty(document,'hidden',{configurable:true,value:false}); document.dispatchEvent(new Event('visibilitychange'))"); pg.wait_for_timeout(100)
    check('battle map: a hidden tab pauses the table, a visible one resumes it', hid[0] == 0 and hid[1] > 0 and pg.evaluate(RUN)[0] > 0, hid)
    pg.click('[data-world="town"]'); pg.wait_for_timeout(200)
    check('battle map: in town view the table runs no animation at all', pg.evaluate(RUN) == [0, 0], pg.evaluate(RUN))
    pg.click('[data-world="battle"]'); pg.wait_for_timeout(300)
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
    expected = pg.evaluate("Q.filter(q => q.track === 'maker' && !q.future && (q.side || q.partner)).map(q => q.id)")
    buttons = pg.locator('.bm-camps li button[data-q]').evaluate_all("els => els.map(el => el.dataset.q)")
    check('battle map phone: a camp lists its quests with start buttons',
          bool(expected) and pg.locator('.bm-camps li').count() == len(expected) and sorted(buttons) == sorted(expected),
          {'expected': expected, 'actual': buttons})
    check('battle map phone: camp quest names are light on the dark table', pg.evaluate("[...new Set([...document.querySelectorAll('.bm-camps li:not(.done) b')].map(b=>getComputedStyle(b).color))]") == ['rgb(255, 255, 255)'], pg.evaluate("[...document.querySelectorAll('.bm-camps b')].map(b=>getComputedStyle(b).color)"))
    ov = pg.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
    check('battle map phone: the open dispatch adds no sideways scroll', ov <= 0, ov)
    check('battle map phone: no page errors', not errs, errs)
    ctx.close()

    # Save as image: the campaign at share size, drawn from the campaign alone. Seed work and feedback that must not
    # reach the picture, record every string drawn and every SVG handed to an image, and check the pixels.
    SECRETS = ['Quokka-feedback-7731', 'Zephyr-evidence-5520', 'Marmot-quote-9013', 'https://secret.example/work']
    PRINT = dict(MID)
    for k, v in PRINT.items():
        if v['questId'] in ('m1', 'm3'): PRINT[k] = {**v, 'feedback': SECRETS[0], 'evidence': SECRETS[1], 'quote': SECRETS[2], 'link': SECRETS[3]}
    PRINT['data/users/u-me/town'] = {'id': 'town', 'kind': 'town', 'name': 'Lanternfall', 'at': 1765000000500}
    SPY = """(()=>{ const T = window.__TXT = [], I = window.__IMG = [];
      for(const k of ['fillText','strokeText']){ const f = CanvasRenderingContext2D.prototype[k];
        CanvasRenderingContext2D.prototype[k] = function(s, ...r){ T.push(String(s)); return f.call(this, s, ...r); }; }
      const d = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src');
      Object.defineProperty(HTMLImageElement.prototype, 'src', {...d, set(v){ if(String(v).startsWith('data:image/svg')) I.push(decodeURIComponent(String(v))); d.set.call(this, v); }}); })();"""
    PIXELS = """(()=>{ const c = document.querySelector('.bm-print canvas'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, seen = new Set();
      let lit = 0, n = 0; for(let i=0;i<d.length;i+=4*97){ n++; seen.add(d[i]>>3<<10|d[i+1]>>3<<5|d[i+2]>>3); if(d[i]+d[i+1]+d[i+2] > 150) lit++; }
      return {w:c.width, h:c.height, colours:seen.size, lit:lit/n}; })()"""
    def drawn(pg): return pg.evaluate("[window.__TXT.join('\\n'), window.__IMG.join('\\n')]")
    for label, opts in [('', {}), ('reduced motion: ', {'reduced_motion': 'reduce'})]:
        ctx = b.new_context(viewport={'width': 1280, 'height': 900}, **opts); pg = ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.add_init_script(SPY + "\nlocalStorage.setItem('bq-world-view','battle');window.__SEED = " + json.dumps(PRINT) + ';\n' + STUB)
        pg.goto(URL); pg.wait_for_timeout(900)
        check(label + 'save image: the button sits by the status line and is 44 px', pg.is_visible('.bm-bar .bm-save') and pg.locator('.bm-save').bounding_box()['height'] >= 44)
        pg.click('.bm-save'); pg.wait_for_selector('.bm-print canvas:not([hidden])')
        px = pg.evaluate(PIXELS)
        check(label + 'save image: 2400 x 1260 and not blank', px['w'] == 2400 and px['h'] == 1260 and px['colours'] > 40 and 0.02 < px['lit'] < 0.9, px)
        txt, img = drawn(pg)
        titles = pg.evaluate("Q.map(q=>q.title).concat(Q.map(q=>q.badge).filter(Boolean))")
        leaked = [s for s in SECRETS + titles + ['XP', 'Lanternfall'] if s in txt or s in img]
        check(label + 'save image: no work, feedback, quest title, badge, XP or town name by default', len(img) > 5000 and len(txt) > 20 and not leaked, (len(img), len(txt), leaked))
        check(label + 'save image: it counts the fallen and names the districts', '5' in txt.split('\n') and ' of 14 foes fallen' in txt and 'WORKSHOP ' in txt and 'Your town' in txt, txt[:300])
        check(label + 'save image: the town name is an option, off by default', pg.is_visible('#bmPrintName') and not pg.is_checked('#bmPrintName'))
        xb = pg.locator('.bm-print #dlgX').bounding_box()
        check(label + 'save image: the close button is at least 44 px each way', xb['width'] >= 44 and xb['height'] >= 44, xb)
        pg.check('#bmPrintName'); pg.wait_for_timeout(100)
        check(label + 'save image: ticked, the town name is drawn', 'Lanternfall' in drawn(pg)[0] and 'Lanternfall' in (pg.get_attribute('.bm-print canvas', 'aria-label') or ''))
        with pg.expect_download() as dl: pg.click('#bmPrintSave')
        check(label + 'save image: it downloads a PNG', dl.value.suggested_filename == 'builder-quest-battle-map.png' and 'PNG ready' in pg.locator('.bm-print [role=status]').inner_text())
        pg.evaluate("HTMLCanvasElement.prototype.toBlob = function(cb){ cb(null); }; 0")
        pg.click('#bmPrintSave'); pg.wait_for_timeout(200)
        check(label + 'save image: an export that fails says so plainly', pg.locator('.bm-print [role=status]').inner_text() == 'Couldn’t save this image. Try again.')
        pg.evaluate("window.__gc = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function(){ return null; }; 0")
        pg.uncheck('#bmPrintName'); pg.wait_for_timeout(100)
        check(label + 'save image: a redraw that fails says so and offers no download', pg.locator('.bm-print [role=status]').inner_text() == 'Couldn’t draw the map. Close this and try again.' and pg.is_disabled('#bmPrintSave'))
        pg.evaluate("HTMLCanvasElement.prototype.getContext = window.__gc; 0")
        pg.keyboard.press('Escape'); pg.wait_for_timeout(200)
        if not label:
            for skin in ['parchment', 'night', 'neon', 'classical']:
                pg.evaluate(f"document.documentElement.dataset.skin='{skin}'"); pg.wait_for_timeout(100)
                pg.click('.bm-save'); pg.wait_for_selector('.bm-print canvas:not([hidden])')
                px = pg.evaluate(PIXELS)
                check(f'save image: draws in the {skin} skin', px['colours'] > 40 and 0.02 < px['lit'] < 0.9, px)
                pg.keyboard.press('Escape'); pg.wait_for_timeout(150)
            pg.evaluate("enterSample('maya')"); pg.wait_for_timeout(700)
            check('save image: a sample game offers no picture', pg.is_hidden('.bm-save'))
        check(label + 'save image: no page errors', not errs, errs)
        ctx.close()

    # A finished campaign's picture keeps its supply roads: each won front's road from the town is drawn in its colour.
    WONALL = {}
    ctx = b.new_context(viewport={'width': 1280, 'height': 900}); pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.add_init_script('window.__SEED = {};\n' + STUB); pg.goto(URL); pg.wait_for_timeout(600)
    for i, q in enumerate(pg.evaluate("Q.filter(q=>!q.side&&!q.partner&&!q.future).map(q=>q.id)")): WONALL.update(sub(q, 100 + i))
    pg.close(); pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.add_init_script(SPY + "\nlocalStorage.setItem('bq-world-view','battle');window.__SEED = " + json.dumps(WONALL) + ';\n' + STUB)
    pg.goto(URL); pg.wait_for_timeout(900)
    pg.click('.bm-save'); pg.wait_for_selector('.bm-print canvas:not([hidden])')
    img = drawn(pg)[1]
    trunks = re.findall(r'<path class="bm-road done" d="M500\.0 [^"]+" style="--rc:#[0-9a-f]{6}"/>', img)
    check('save image: a won front keeps its road from the town', len(trunks) == 5 and 'stroke:transparent' not in img and 'stroke:var(--rc)' in img and '14' in drawn(pg)[0].split('\n'), (len(trunks), img.count('transparent')))
    check('save image: finished campaign, no page errors', not errs, errs)
    ctx.close()

    # Sound: a foe falling and a front being won play their cues, only with sound and effects on.
    PROBE = """window.probe = {contexts: [], pitches: []};
    window.AudioContext = class extends AudioContext { constructor(){ super(); probe.contexts.push(this); }
      createOscillator(){ const o = super.createOscillator(), set = o.frequency.setValueAtTime.bind(o.frequency);
        o.frequency.setValueAtTime = (f, t) => { probe.pitches.push(Math.round(f)); return set(f, t); }; return o; } };"""
    WON3 = {}
    for i, q in enumerate(['m1', 'm2', 'm3']): WON3.update(sub(q, i))
    ctx = b.new_context(viewport={'width': 1280, 'height': 900}); pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.add_init_script(PROBE + "\nlocalStorage.setItem('bq-world-view','battle');window.__SEED = " + json.dumps(WON3) + ';\n' + STUB)
    pg.goto(URL); pg.wait_for_timeout(900)
    pg.evaluate("BattleMap.fell('m3')"); pg.wait_for_timeout(1200)
    check('sound: with sound off a fallen foe makes no audio at all', pg.evaluate("probe.contexts.length") == 0 and pg.locator('.bm-burst').count() == 1)
    pg.mouse.click(5, 5); pg.wait_for_timeout(200)
    pg.click('#soundBtn'); pg.click('#soundPower'); pg.wait_for_function('probe.contexts[0]?.state==="running"')
    pg.uncheck('#soundMixer input[name=music]'); pg.uncheck('#soundMixer input[name=nature]'); pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    pg.evaluate("probe.pitches.length = 0; BattleMap.fell('m3')"); pg.wait_for_timeout(1300)
    got = pg.evaluate("probe.pitches.splice(0)")
    FELL, FRONT = [440, 330, 220, 147], [220, 294, 440, 587, 880, 1175]
    check('sound: the foe topples, then the won front plays its fanfare', got[:4] == FELL and sorted(got[4:]) == sorted(FRONT + [110, 147, 220, 294, 440, 587]), got)
    pg.mouse.click(5, 5); pg.wait_for_timeout(200)
    pg.click('#soundBtn'); pg.uncheck('#soundMixer input[name=effects]'); pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    pg.evaluate("probe.pitches.length = 0; BattleMap.fell('m3')"); pg.wait_for_timeout(1300)
    check('sound: with effects off the fall is silent', pg.evaluate("probe.pitches.length") == 0, pg.evaluate("probe.pitches"))
    check('sound: no page errors', not errs, errs)
    ctx.close()

    # The bestiary (web/src/bestiary.js): every foe as a collection in My room, read from the campaign.
    CARDS = "[...document.querySelectorAll('.bst-card')].map(c=>c.dataset.foe+':'+c.dataset.state)"
    CONTRAST = """(()=>{ const rgb = s => (s.match(/[\\d.]+/g)||[]).map(Number);
      const lum = ([r,g,b]) => [r,g,b].map(v=>{ v/=255; return v<=.03928 ? v/12.92 : ((v+.055)/1.055)**2.4; }).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0);
      const bg = el => { for(let e=el; e; e=e.parentElement){ const c = rgb(getComputedStyle(e).backgroundColor); if(c.length===3 || c[3]>0) return c.slice(0,3); } return [255,255,255]; };
      const bad = [];
      for(const el of document.querySelectorAll('.bestiary *')){ if(![...el.childNodes].some(n=>n.nodeType===3 && n.textContent.trim())) continue;
        const cs = getComputedStyle(el), a = lum(rgb(cs.color)), b = lum(bg(el)), r = (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
        if(r < 4.5 || parseFloat(cs.fontSize) < 12) bad.push(el.className+':'+r.toFixed(2)+':'+cs.fontSize); }
      return bad; })()"""
    def bestiary(seed, size=(1280, 900)):
        c = b.new_context(viewport={'width': size[0], 'height': size[1]}); pg = c.new_page(); e = []
        pg.on('pageerror', lambda x: e.append(str(x)))
        pg.add_init_script('window.__SEED = ' + json.dumps(seed) + ';\n' + STUB)
        pg.goto(URL + '#profile'); pg.wait_for_timeout(900)
        return c, pg, e
    def tl(qid): return pg.evaluate("id=>qById(id).title", qid)

    # A new player: twenty foes, the first tier faced, waiting ones show no quest title anywhere in their markup.
    ctx, pg, errs = bestiary({})
    pg.focus('#bestiaryBtn'); pg.keyboard.press('Enter'); pg.wait_for_timeout(300)
    cards = pg.evaluate(CARDS)
    check('bestiary new: the entry button opens it', pg.evaluate("dlg.open") and pg.locator('#dlgTitle').inner_text() == 'Bestiary')
    check('bestiary new: twenty foe cards in five districts', len(cards) == 20 and pg.locator('.bst-district').count() == 5, cards)
    check('bestiary new: the first tier is faced, nothing beaten', [c.split(':')[0] for c in cards if c.endswith(':facing')] == ['m1', 'w1', 'f1', 's1', 'x1'] and not [c for c in cards if c.endswith(':fallen')], cards)
    check('bestiary new: nine wait, six are sealed', len([c for c in cards if c.endswith(':waiting')]) == 9 and len([c for c in cards if c.endswith(':sealed')]) == 6)
    check('bestiary new: the header counts 0 of 14', pg.locator('#bstScore').inner_text() == '0 of 14 foes beaten', pg.locator('#bstScore').inner_text())
    leak = pg.evaluate("""[...document.querySelectorAll('.bst-card[data-state="waiting"],.bst-card[data-state="sealed"]')].filter(c=>{ const q = qById(c.dataset.foe), h = c.outerHTML;
      return h.includes(q.title) || h.includes(Foes.of(q.id).name) || h.includes(Foes.of(q.id).taunt) || h.includes(Foes.of(q.id).weakness); }).map(c=>c.dataset.foe)""")
    check('bestiary new: waiting and sealed cards hold no title, name, taunt or weakness', not leak, leak)
    check('bestiary new: waiting cards say Not met yet', set(pg.locator('.bst-card[data-state="waiting"] .bst-tag').all_inner_texts()) == {'NOT MET YET'}, pg.locator('.bst-card[data-state="waiting"] .bst-tag').all_inner_texts())
    check('bestiary new: sealed cards say Next season', set(pg.locator('.bst-card[data-state="sealed"] .bst-tag').all_inner_texts()) == {'NEXT SEASON'})
    check('bestiary new: the facing card is named and offers its quest', pg.locator('.bst-card[data-foe="w1"] .bst-name').inner_text() == pg.evaluate("Foes.of('w1').name") and pg.locator('.bst-card[data-foe="w1"] [data-q="w1"]').inner_text() == 'Try ' + tl('w1') + ' →')
    pg.keyboard.press('Escape'); pg.wait_for_timeout(400)
    check('bestiary new: Escape closes it and focus returns to the entry button', not pg.evaluate("dlg.open") and pg.evaluate("document.activeElement.id") == 'bestiaryBtn', pg.evaluate("document.activeElement.id"))
    pg.focus('#bestiaryBtn'); pg.keyboard.press('Enter'); pg.wait_for_timeout(300)
    pg.evaluate("render()"); pg.wait_for_timeout(100)  # a live redraw replaces My room under the open dialog
    pg.click('#dlgX'); pg.wait_for_timeout(400)
    check('bestiary new: the close button returns focus to the redrawn entry button', pg.evaluate("document.activeElement.id") == 'bestiaryBtn')
    waited = pg.evaluate("(()=>{ const was = S.live; S.live = false; Bestiary.open(); const o = dlg.open; S.live = was; return [!!window.claude?.use, o, document.querySelector('.toast')?.textContent || '']; })()")
    check('bestiary new: on Claude it waits until the game has loaded', waited[0] and not waited[1] and 'Waiting for your game to load' in waited[2], waited)
    pg.evaluate("enterSample('maya')"); pg.wait_for_timeout(300); pg.evaluate("location.hash='#profile'"); pg.wait_for_timeout(500)
    check('bestiary sample: a sample room has no bestiary, like the journal', pg.locator('#bestiaryBtn').count() == 0 and pg.locator('#journalBtn').count() == 0 and 'Maya' in pg.locator('#v-profile').inner_text())
    pg.evaluate("Bestiary.open()"); pg.wait_for_timeout(200)
    check('bestiary sample: and it refuses to open', not pg.evaluate("dlg.open"))
    check('bestiary new: no page errors', not errs, errs)
    ctx.close()

    # Mid-game: counts and tries by value, and the facing card opens its quest.
    MIDB = dict(MID)
    for k in (1, 2): MIDB.update(sub('w1', 100 + k, 'needs_more'))
    MIDB['data/users/u-me/b1'] = {**MIDB['data/users/u-me/b1'], 'tier': 'claimed', 'at': 1750000000000}  # f1, self-reported before Ada
    MIDB['data/users/u-me/b101']['at'] = MIDB['data/users/u-me/b102']['at'] = 1765000000000 - 5000  # before the pass
    ctx, pg, errs = bestiary(MIDB)
    pg.click('#bestiaryBtn'); pg.wait_for_timeout(300)
    cards = pg.evaluate(CARDS)
    check('bestiary mid: 5 of 14 foes beaten', pg.locator('#bstScore').inner_text() == '5 of 14 foes beaten', pg.locator('#bstScore').inner_text())
    check('bestiary mid: the five passed ladder quests are the fallen ones', sorted(c.split(':')[0] for c in cards if c.endswith(':fallen')) == ['f1', 'm1', 'm2', 'w1', 'x1'], cards)
    check('bestiary mid: the facing foes are next in line', [c.split(':')[0] for c in cards if c.endswith(':facing')] == ['m3', 'w2', 'f2', 's1', 'x2'], cards)
    check('bestiary mid: the Workshop counts 2 of 3', pg.locator('#bst-maker .bst-count').inner_text() == '2 of 3 beaten', pg.locator('#bst-maker .bst-count').inner_text())
    how = lambda i: pg.locator(f'.bst-card[data-foe="{i}"] .bst-how').inner_text()
    check('bestiary mid: two not-yets then a pass fell on try 3', how('w1') == f'Fell to {tl("w1")} on try 3.', how('w1'))
    check('bestiary mid: a self-reported win says so instead of counting tries', how('f1') == f'Fell to {tl("f1")}. Self-reported, from before Ada checked work.', how('f1'))
    check('bestiary mid: a clean pass fell on the first try', how('m1') == f'Fell to {tl("m1")} on the first try.', how('m1'))
    check('bestiary mid: a fallen card shows its taunt and parting line', pg.locator('.bst-card[data-foe="m1"] .bst-taunt').inner_text() == '“' + pg.evaluate("Foes.of('m1').taunt") + '”' and pg.locator('.bst-card[data-foe="m1"] .bst-part').inner_text() == pg.evaluate("Foes.of('m1').fallen"))
    check('bestiary mid: the facing foe counts its try', how('m3') == '1 try so far.', how('m3'))
    check('bestiary mid: the side quest is no foe', pg.locator('.bst-card[data-foe="sq-recipe"]').count() == 0)
    check('bestiary mid: text is 12 px and 4.5:1 or better', not pg.evaluate(CONTRAST), pg.evaluate(CONTRAST))
    for skin in ('night', 'neon', 'classical'):
        pg.evaluate("s=>document.documentElement.dataset.skin=s", skin)
        bad = pg.evaluate(CONTRAST)
        check(f'bestiary mid: contrast holds in the {skin} skin', not bad, bad)
        if skin == 'night': pg.screenshot(path=os.path.join(SHOTS, 'bestiary-mid-night.png'))
    pg.evaluate("delete document.documentElement.dataset.skin; document.documentElement.dataset.theme='dark'")
    bad = pg.evaluate(CONTRAST)
    check('bestiary mid: contrast holds in dark mode', not bad, bad)
    pg.evaluate("delete document.documentElement.dataset.theme")
    pg.screenshot(path=os.path.join(SHOTS, 'bestiary-mid.png'))
    pg.click('.bst-card[data-foe="m3"] [data-q="m3"]'); pg.wait_for_timeout(400)
    check('bestiary mid: the facing card opens its quest', pg.evaluate("dlg.open") and pg.locator('#dlgTitle').inner_text() == tl('m3'), pg.locator('#dlgTitle').inner_text())
    check('bestiary mid: no page errors', not errs, errs)
    ctx.close()

    # A finished game, on a phone: every playable foe fallen, nothing wider than the screen.
    DONE = {}
    for i, q in enumerate(['m1', 'm2', 'm3', 'w1', 'w2', 'w3', 'f1', 'f2', 'f3', 's1', 's2', 'x1', 'x2', 'x3']): DONE.update(sub(q, i))
    ctx, pg, errs = bestiary(DONE, (390, 844))
    pg.click('#bestiaryBtn'); pg.wait_for_timeout(300)
    cards = pg.evaluate(CARDS)
    check('bestiary done: 14 of 14 foes beaten', pg.locator('#bstScore').inner_text() == '14 of 14 foes beaten', pg.locator('#bstScore').inner_text())
    check('bestiary done: every playable foe has fallen, six stay sealed', len([c for c in cards if c.endswith(':fallen')]) == 14 and len([c for c in cards if c.endswith(':sealed')]) == 6 and len(cards) == 20, cards)
    ov = pg.evaluate("[document.documentElement.scrollWidth - document.documentElement.clientWidth, dlg.scrollWidth - dlg.clientWidth]")
    check('bestiary phone: no sideways scroll in the page or the dialog', ov[0] <= 0 and ov[1] <= 0, ov)
    small = pg.evaluate("[...document.querySelectorAll('.bestiary button')].map(b=>b.getBoundingClientRect()).filter(r=>r.width<44||r.height<44).length")
    check('bestiary phone: every button is at least 44 px', small == 0, small)
    pg.screenshot(path=os.path.join(SHOTS, 'bestiary-done-phone.png'))
    pg.evaluate("document.documentElement.dataset.skin='neon'"); pg.wait_for_timeout(100)
    pg.screenshot(path=os.path.join(SHOTS, 'bestiary-done-phone-neon.png'))
    pg.keyboard.press('Escape'); pg.wait_for_timeout(400)
    for skin in ('default', 'classical'):
        pg.evaluate("s=>{ if(s==='default') delete document.documentElement.dataset.skin; else document.documentElement.dataset.skin=s; }", skin); pg.wait_for_timeout(100)
        hs = pg.evaluate("['#bestiaryBtn','[data-gallery]'].map(s=>document.querySelector('#v-profile '+s).getBoundingClientRect()).map(r=>[Math.round(r.width),Math.round(r.height)])")
        check(f'bestiary phone: the entry and gallery buttons are 44 px tall in the {skin} skin', all(w >= 44 and h >= 44 for w, h in hs), hs)
    check('bestiary done: no page errors', not errs, errs)
    ctx.close()
    ctx, pg, errs = bestiary(MID, (390, 844))
    pg.click('#bestiaryBtn'); pg.wait_for_timeout(300)
    small = pg.evaluate("[...document.querySelectorAll('.bestiary button')].map(b=>b.getBoundingClientRect()).filter(r=>r.width<44||r.height<44).length")
    check('bestiary phone mid: the try buttons are at least 44 px', small == 0 and pg.locator('.bestiary [data-q]').count() == 5, small)
    pg.screenshot(path=os.path.join(SHOTS, 'bestiary-mid-phone.png'))
    pg.evaluate("document.documentElement.dataset.skin='night'"); pg.wait_for_timeout(100)
    pg.screenshot(path=os.path.join(SHOTS, 'bestiary-mid-phone-night.png'))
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
