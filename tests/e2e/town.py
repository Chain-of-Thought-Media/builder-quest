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
    ov = pg.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
    check('battle map phone: the open dispatch adds no sideways scroll', ov <= 0, ov)
    check('battle map phone: no page errors', not errs, errs)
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
    b.close()

failed = [k for k, v in results.items() if not v]
print(f'\n{len(results) - len(failed)}/{len(results)} passed')
sys.exit(1 if failed else 0)
