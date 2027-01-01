"""End-to-end check of "no badge on the player's word": the connector's handoff code reaches Ada through the web game.

Needs Python Playwright, Google Chrome and Node. From the repo root, after `python3 scripts/build.py`:
    python3 tests/e2e/handoff.py
"""
import functools, http.server, json, os, subprocess, sys, threading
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
STUB = open(os.path.join(HERE, 'stub.js'), encoding='utf-8').read()

def code(q, w, link='', agent='TestAgent', proof=()):
    js = f"process.stdout.write(require('./core/handoff.js').encode({json.dumps({'questId': q, 'work': w, 'link': link, 'agent': agent, 'proof': list(proof)})}))"
    return subprocess.run(['node', '-e', js], cwd=ROOT, capture_output=True, text=True, check=True).stdout

results = {}
def check(name, cond, detail=''):
    results[name] = bool(cond)
    print(('PASS ' if cond else 'FAIL ') + name + (f'  [{detail}]' if detail and not cond else ''))

WORK = 'My town is Lanternfall. Welcome, traveller: our streetlamps hum and the bakery never closes.'
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CHROME, headless=True, chromium_sandbox=os.environ.get('CHROME_SANDBOX', '1') != '0')
    ctx = b.new_context(viewport={'width': 1280, 'height': 900}); pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.add_init_script('window.__SEED = {};\n' + STUB)
    pg.goto(URL); pg.wait_for_timeout(600)
    store = lambda k: pg.evaluate(f"(()=>{{const v=window.__STORE.get({json.dumps(k)}); return v?JSON.parse(JSON.stringify(v)):null}})()")
    subs = lambda: [v for k, v in pg.evaluate("[...window.__STORE.entries()]") if k.startswith('data/users/u-me/')]

    pg.locator('.node.open').first.click(); pg.wait_for_timeout(300)
    check('no "Log it myself" button anywhere in a quest', pg.locator('#claim').count() == 0 and 'Log it myself' not in pg.locator('#dlgBody').inner_text())
    pg.keyboard.press('Escape'); pg.wait_for_timeout(200)

    pg.click('#tab-byo'); pg.click('#pasteBtn'); pg.wait_for_timeout(200)
    pg.fill('#hcode', 'not a code'); pg.wait_for_timeout(100)
    check('garbage is refused', pg.locator('#hgo').is_disabled() and 'doesn’t look like a handoff code' in pg.locator('#hout').inner_text())
    pg.fill('#hcode', code('m2', 'An idea jar with a big draw button and a cozy animation.')); pg.wait_for_timeout(100)
    check('a locked quest is refused with a reason', pg.locator('#hgo').is_disabled() and 'still in the clouds' in pg.locator('#hout').inner_text())
    pg.fill('#hcode', 'Build logs use BQB1. codes; this one is a quest:\n' + code('m1', WORK)); pg.wait_for_timeout(100)
    check('a mention of BQB1. beside a quest code still opens the quest', not pg.locator('#hgo').is_disabled() and 'Name Your Town' in pg.locator('#hout').inner_text(), pg.locator('#hout').inner_text())
    pg.fill('#hcode', 'BQB1.notacode'); pg.wait_for_timeout(100)
    check('a broken build-log code on its own still says so', pg.locator('#hgo').is_disabled() and 'build-log code' in pg.locator('#hout').inner_text())
    pg.fill('#hcode', 'Here is your code:\n' + code('m1', WORK, 'https://example.com/lanternfall') + '\nGood luck!'); pg.wait_for_timeout(100)
    check('a valid code previews the quest and agent', not pg.locator('#hgo').is_disabled() and 'Name Your Town' in pg.locator('#hout').inner_text() and 'TestAgent' in pg.locator('#hout').inner_text())
    check('pasting alone earns nothing', subs() == [], subs())
    pg.click('#hgo'); pg.wait_for_timeout(300)
    # Name Your Town has no link field, so the link rides along in the work.
    check('the quest opens with the work and link filled in', pg.locator('#lnk').count() == 0 and pg.input_value('#ev') == WORK + '\n\nLink: https://example.com/lanternfall', pg.input_value('#ev')[-60:])
    check('still nothing earned before Ada judges', subs() == [])
    pg.click('#go'); pg.wait_for_timeout(600)
    s = subs()
    # The pass on Name Your Town also raises the gate with the name the work gives: one town doc, never a second record.
    q, town = [x for x in s if not x.get('kind')], [x for x in s if x.get('kind') == 'town']
    check('Ada judges it: one judged pass, no self-report', len(q) == 1 and q[0]['tier'] == 'judged' and q[0]['verdict'] == 'pass' and len(s) == 2, s)
    check('and the gate goes up with the town name from the work', len(town) == 1 and town[0]['name'] == 'Lanternfall', town)
    check('the player card gets the badge', 'm1' in ((store('players/u-me') or {}).get('badges') or []))
    pg.keyboard.press('Escape'); pg.wait_for_timeout(200)

    # A code pasted straight into another quest's work box is caught, not judged as text.
    pg.locator('.node.open', has_text='Villager Hello').click(); pg.wait_for_timeout(300)
    pg.fill('#ev', code('m2', 'An idea jar with a big draw button and a cozy animation.')); pg.wait_for_timeout(100)
    check('a code for another quest is flagged in the work box', 'not this quest' in pg.locator('#out').inner_text())
    pg.fill('#ev', code('w1', 'Line one. Line two. Line three. Line four. Line five, from a baker who puns.')); pg.wait_for_timeout(100)
    check('a code for this quest unpacks in place', pg.input_value('#ev').startswith('Line one.'))
    # A code for another quest left in the box is never sent to Ada as text.
    pg.fill('#ev', code('m2', 'An idea jar with a big draw button and a cozy animation.')); pg.wait_for_timeout(100)
    before = len(subs()); pg.click('#go'); pg.wait_for_timeout(400)
    check('a raw code is never judged as the work', len(subs()) == before and 'not this quest' in pg.locator('#out').inner_text())
    # Villager Hello has no link field: the code's link is kept in the work.
    pg.fill('#ev', code('w1', 'Line one. Line two. Line three. Line four. Line five, from a baker who puns.', 'https://example.com/baker')); pg.wait_for_timeout(100)
    check('a link survives on a quest without a link field', pg.locator('#lnk').count() == 0 and pg.input_value('#ev').endswith('Link: https://example.com/baker'), pg.input_value('#ev')[-60:])
    check('no page errors', not errs, errs)
    ctx.close()

    # Signed in, but the player said no to Ada using Claude: say how to fix it, earn nothing.
    ctx = b.new_context(); pg = ctx.new_page()
    pg.add_init_script('window.__SEED = {};' + STUB + ";(()=>{ const u = window.claude.use; window.claude.use = async n => { const c = await u(n); if(n!=='sample') return c; const no = async()=>{ throw {code:'not_granted'}; }; return Object.assign(no, {json: no}); }; })();")
    pg.goto(URL); pg.wait_for_timeout(600)
    pg.locator('.node.open').first.click(); pg.wait_for_timeout(200)
    pg.fill('#ev', WORK); pg.click('#go'); pg.wait_for_timeout(300)
    check('permission refused: asks to reload and Allow, keeps the work, earns nothing', 'choose Allow' in pg.locator('#out').inner_text() and pg.input_value('#ev') == WORK and not any(k.startswith('data/users/') for k, _ in pg.evaluate("[...window.__STORE.entries()]")))
    ctx.close()

    # Proof of work: the connector's own submit_work checks GitHub (faked here), and the result reaches the player,
    # Ada and the journal. A passed check earns nothing until she passes the work.
    PR, OPEN_PR = 'https://github.com/o/r/pull/1', 'https://github.com/o/r/pull/2'
    PROOF = [{'link': PR, 'ok': True, 'at': 1764000000000, 'by': 'octo'}, {'link': OPEN_PR, 'ok': False}]
    SPY = ";(()=>{ window.__PROMPTS = []; const u = window.claude.use; window.claude.use = async n => { const c = await u(n); if(n!=='sample') return c; const f = async p => { window.__PROMPTS.push(p); return c(p); }; return Object.assign(f, {json: async p => { window.__PROMPTS.push(p); return c.json(p); }}); }; })();"
    ctx = b.new_context(); pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.add_init_script('window.__SEED = {};' + STUB + SPY)
    pg.goto(URL); pg.wait_for_timeout(600)
    mine = lambda: [v for k, v in pg.evaluate("[...window.__STORE.entries()]") if k.startswith('data/users/u-me/')]
    pg.click('#tab-byo'); pg.click('#pasteBtn'); pg.wait_for_timeout(200)
    pg.fill('#hcode', code('m1', WORK, proof=PROOF)); pg.wait_for_timeout(100)
    check('the preview counts the checked proof', '1 of 2 proof links checked' in pg.locator('#hout').inner_text(), pg.locator('#hout').inner_text())
    pg.click('#hgo'); pg.wait_for_timeout(300)
    shown = pg.locator('#proof').inner_text() if pg.locator('#proof').count() else ''
    check('the quest shows each link as checked or not', 'o/r/pull/1' in shown and '@octo' in shown.lower() and 'not checked' in shown.lower(), shown)
    check('proof links ride along in the work', pg.input_value('#ev') == f'{WORK}\n\nProof: {PR}\nProof: {OPEN_PR}', pg.input_value('#ev'))
    check('checked proof earns nothing by itself', mine() == [], mine())
    pg.click('#go'); pg.wait_for_timeout(600)
    s = [v for v in mine() if v.get('questId') == 'm1']; prompt = (pg.evaluate('window.__PROMPTS') or [''])[0]
    check('Ada reads the proof links, with no claim that anything was checked', PR in prompt and OPEN_PR in prompt and 'octo' not in prompt and 'Checked' not in prompt)
    check('the judged pass keeps its proof', len(s) == 1 and s[0]['tier'] == 'judged' and s[0].get('proof') == PROOF, s)
    pg.keyboard.press('Escape'); pg.wait_for_timeout(200)
    pg.evaluate("location.hash='#profile'"); pg.wait_for_timeout(400)
    journal = pg.locator('#v-profile .journal').last.inner_text()
    check('the journal shows the proof', 'o/r/pull/1' in journal and '@octo' in journal, journal)
    check('proof: no page errors', not errs, errs)
    ctx.close()

    # Work edited so long that the saved copy loses the links: the verdict is saved without their proof.
    ctx = b.new_context(); pg = ctx.new_page()
    pg.add_init_script('window.__SEED = {};' + STUB + SPY)
    pg.goto(URL); pg.wait_for_timeout(600)
    pg.click('#tab-byo'); pg.click('#pasteBtn'); pg.wait_for_timeout(200)
    pg.fill('#hcode', code('m1', WORK, proof=PROOF)); pg.wait_for_timeout(100); pg.click('#hgo'); pg.wait_for_timeout(300)
    pg.fill('#ev', 'More words. ' * 400 + pg.input_value('#ev')); pg.click('#go'); pg.wait_for_timeout(600)
    s = [v for v in mine() if v.get('questId') == 'm1']
    check('proof past the saved length is not kept', len(s) == 1 and PR not in s[0]['evidence'] and 'proof' not in s[0], s)
    ctx.close()

    # A link the player takes out of the work before sending takes its proof with it; Ada says not yet and nothing is earned.
    ctx = b.new_context(); pg = ctx.new_page()
    pg.add_init_script('window.__SEED = {};' + STUB + ";(()=>{ const u = window.claude.use; window.claude.use = async n => { const c = await u(n); if(n!=='sample') return c; const v = {checks: Array(12).fill(false), verdict: 'needs_more', feedback: 'Tell me the town name.', quote: ''}; const f = async () => ({text: JSON.stringify(v)}); return Object.assign(f, {json: async () => JSON.parse(JSON.stringify(v))}); }; })();")
    pg.goto(URL); pg.wait_for_timeout(600)
    pg.locator('.node.open').first.click(); pg.wait_for_timeout(200)
    pg.fill('#ev', code('m1', WORK, proof=PROOF)); pg.wait_for_timeout(100)
    check('a code pasted in the work box brings its proof', pg.locator('#proof li').count() == 2 and PR in pg.input_value('#ev'))
    pg.fill('#ev', f'{WORK}\n\nProof: {OPEN_PR}'); pg.click('#go'); pg.wait_for_timeout(500)
    s = [v for k, v in pg.evaluate("[...window.__STORE.entries()]") if k.startswith('data/users/u-me/')]
    check('a removed link drops its proof, and checked proof can’t carry a not-yet', len(s) == 1 and s[0]['verdict'] == 'needs_more' and s[0].get('proof') == PROOF[1:] and 'm1' not in ((pg.evaluate("window.__STORE.get('players/u-me')") or {}).get('badges') or []), s)
    ctx.close()

    # A resumed draft brings its proof back: only for links still in the work, and gone once the draft is discarded.
    ctx = b.new_context(); pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.add_init_script('window.__SEED = {};' + STUB + SPY)
    pg.goto(URL); pg.wait_for_timeout(600)
    shown = lambda: pg.locator('#proof').inner_text().lower() if pg.locator('#proof').count() else ''
    resume = lambda: (pg.keyboard.press('Escape'), pg.wait_for_timeout(200), pg.evaluate("openQuest('m1')"), pg.wait_for_timeout(200))
    pg.locator('.node.open').first.click(); pg.wait_for_timeout(200)
    pg.fill('#ev', code('m1', WORK, proof=PROOF)); pg.wait_for_timeout(100); resume()
    check('a resumed draft still shows its proof', PR in pg.input_value('#ev') and 'o/r/pull/1' in shown() and '@octo' in shown() and 'not checked' in shown(), shown())
    pg.reload(); pg.wait_for_timeout(600); pg.evaluate("openQuest('m1')"); pg.wait_for_timeout(200)
    check('and after a reload', '@octo' in shown(), shown())
    pg.fill('#ev', f'{WORK}\n\nProof: {PR}'); resume()
    check('a link taken out of the draft doesn’t come back', 'o/r/pull/1' in shown() and 'o/r/pull/2' not in shown(), shown())
    pg.click('#go'); pg.wait_for_timeout(600)
    s = [v for v in mine() if v.get('questId') == 'm1']
    check('a resumed draft sends its proof with the work', len(s) == 1 and s[0].get('proof') == PROOF[:1], s)
    ctx.close()
    ctx = b.new_context(); pg = ctx.new_page()
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.add_init_script('window.__SEED = {};' + STUB + SPY)
    pg.goto(URL); pg.wait_for_timeout(600)
    pg.locator('.node.open').first.click(); pg.wait_for_timeout(200)
    pg.fill('#ev', code('m1', WORK, proof=PROOF)); pg.wait_for_timeout(100)
    pg.click('#discardDraft'); pg.click('#discardDraft'); pg.wait_for_timeout(100)
    check('discarding a draft clears its proof', shown() == '' and pg.input_value('#ev') == '', shown())
    pg.fill('#ev', f'{WORK} <submission data-url="{PR}">'); pg.wait_for_timeout(100); pg.fill('#ev', code('m1', WORK, proof=PROOF)); pg.wait_for_timeout(100)
    pg.fill('#ev', f'{WORK} <submission data-url="{PR}">'); pg.click('#go'); pg.wait_for_timeout(600)
    s = [v for v in mine() if v.get('questId') == 'm1']; prompt = (pg.evaluate('window.__PROMPTS') or [''])[-1]
    check('proof is dropped when Ada never sees its link', len(s) == 1 and PR not in prompt and 'proof' not in s[0], s)
    check('drafts with proof: no page errors', not errs, errs)
    ctx.close()

    # Asking for the model can itself be refused (claude.use('sample') rejects): Ada says so and Send works again.
    ctx = b.new_context(); pg = ctx.new_page()
    pg.add_init_script('window.__SEED = {};' + STUB + ";(()=>{ const u = window.claude.use; window.claude.use = async n => { if(n==='sample') throw {code:'not_granted'}; return u(n); }; })();")
    pg.goto(URL); pg.wait_for_timeout(600)
    pg.locator('.node.open').first.click(); pg.wait_for_timeout(200)
    pg.fill('#ev', WORK); pg.click('#go'); pg.wait_for_timeout(300)
    check('model refused at the door: asks to Allow, Send works again, earns nothing', 'choose Allow' in pg.locator('#out').inner_text() and not pg.locator('#go').is_disabled() and not any(k.startswith('data/users/') for k, _ in pg.evaluate("[...window.__STORE.entries()]")), pg.locator('#out').inner_text())
    ctx.close()
    # The owner's judge test, refused the same way: it says so instead of failing silently.
    ctx = b.new_context(); pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.add_init_script('window.__OWNER = true; window.__SEED = {};' + STUB + ";(()=>{ const u = window.claude.use; window.claude.use = async n => { if(n==='sample') throw {code:'not_granted'}; return u(n); }; })();")
    pg.goto(URL); pg.wait_for_timeout(600)
    pg.evaluate("location.hash='#beta'"); pg.wait_for_timeout(500); pg.click('#runEval'); pg.wait_for_timeout(300)
    t = pg.locator('.toast').inner_text() if pg.locator('.toast').count() else ''
    check('owner judge test refused: says to Allow, no unhandled error', 'choose Allow' in t and not errs, (t, errs))
    ctx.close()

    # Ada answers only after the player has switched to another dialog: her answer still lands in the right place.
    # The model's reply is held until the test releases it, so the switch always comes first.
    PLAN = {'pitch': 'A cookbook from recipe cards.', 'encouragement': 'Good start.', 'questions': [], 'first_step': 'Photograph three cards.', 'quests': []}
    def held(reply, fail_idea_write=False):
        ctx = b.new_context(); pg = ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        hold = ";(()=>{ const gate = new Promise(r => window.__release = r); const u = window.claude.use; window.claude.use = async n => { const c = await u(n); if(n!=='sample') return c; const slow = async()=>{ await gate; return " + json.dumps(reply) + "; }; return Object.assign(slow, {json: slow}); }; })();"
        # A write that fails: the db refuses idea docs.
        fail = ";(()=>{ const u = window.claude.use; window.claude.use = async n => { const c = await u(n); if(n!=='db') return c; const col = c.collection; c.collection = p => { const k = col(p), d = k.doc; k.doc = id => { const x = d(id); if(id.startsWith('idea-')) x.set = async () => { throw new Error('offline'); }; return x; }; return k; }; return c; }; })();" if fail_idea_write else ''
        pg.add_init_script('window.__SEED = {};' + STUB + hold + fail)
        pg.goto(URL); pg.wait_for_timeout(600)
        return ctx, pg, errs
    switched = lambda pg: (pg.keyboard.press('Escape'), pg.wait_for_timeout(100), pg.click('#tab-byo'), pg.click('#pasteBtn'), pg.wait_for_selector('#hcode'), pg.evaluate('window.__release()'), pg.wait_for_timeout(400))
    entries = lambda pg, kind=None: [v for k, v in pg.evaluate("[...window.__STORE.entries()]") if k.startswith('data/users/u-me/') and (kind is None or v.get('kind') == kind)]
    toast = lambda pg: pg.locator('.toast').inner_text() if pg.locator('.toast').count() else ''
    def ask_ada(pg):
        pg.click('#askAda'); pg.wait_for_timeout(200); pg.click('#cIdea'); pg.wait_for_timeout(100)
        pg.fill('#idea', 'A little app that turns recipe cards into a family cookbook.'); pg.click('#ideaGo'); pg.wait_for_timeout(100)
    ctx, pg, errs = held(PLAN); ask_ada(pg); switched(pg)
    ideas = entries(pg, 'idea')
    check('a coaching answer that lands after a dialog switch is saved, plan and all', len(ideas) == 1 and ideas[0].get('plan') == PLAN and 'saved in your room' in toast(pg) and not errs, (ideas, toast(pg), errs))
    ctx.close()
    ctx, pg, errs = held(PLAN, fail_idea_write=True); ask_ada(pg); switched(pg)
    check('a coaching answer that can’t be saved says so', entries(pg, 'idea') == [] and 'couldn’t be saved' in toast(pg) and not errs, (toast(pg), errs))
    ctx.close()
    # Ada's verdict lands after the player opened "Paste from your agent": the pass is still saved.
    ctx, pg, errs = held({'checks': [True] * 12, 'verdict': 'pass', 'feedback': 'You named the town.', 'quote': ''})
    pg.locator('.node.open').first.click(); pg.wait_for_timeout(200)
    pg.fill('#ev', WORK); pg.click('#go'); pg.wait_for_timeout(100); switched(pg)
    s = [v for v in entries(pg) if not v.get('kind')]
    check('a verdict that lands after a dialog switch is saved', len(s) == 1 and s[0]['verdict'] == 'pass' and not errs, (s, errs))
    ctx.close()

    # Plain file with browser storage full: Ada's starter plan isn't saved, and she says so.
    ctx = b.new_context(); pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.add_init_script("(()=>{ const set = Storage.prototype.setItem; Storage.prototype.setItem = function(k, v){ if(k === 'bq-ideas') throw new DOMException('full', 'QuotaExceededError'); return set.call(this, k, v); }; })();")
    pg.goto(URL); pg.wait_for_timeout(400); ask_ada(pg); pg.wait_for_timeout(400)
    note = pg.locator('#adaBody').inner_text()
    check('storage full: the plan says it couldn’t be saved', 'couldn’t be saved' in note and 'Saved to your room' not in note and not errs, (note[-120:], errs))

    # Build logs: importing an older record for a link keeps the more finished state and the GitHub check.
    ctx = b.new_context(); pg = ctx.new_page()
    pg.add_init_script('window.__SEED = {};\n' + STUB)
    pg.goto(URL); pg.wait_for_timeout(600)
    def import_log(rows):
        js = f"process.stdout.write(require('./core/builds.js').encode({json.dumps(rows)}).join(' '))"
        bcode = subprocess.run(['node', '-e', js], cwd=ROOT, capture_output=True, text=True, check=True).stdout
        pg.click('#tab-byo'); pg.click('#pasteBtn'); pg.wait_for_timeout(200); pg.fill('#hcode', bcode); pg.wait_for_timeout(100); pg.click('#hgo'); pg.wait_for_timeout(400)
    built = lambda: [v for k, v in pg.evaluate("[...window.__STORE.entries()]") if k.startswith('data/users/u-me/') and v.get('kind') == 'build']
    PR = 'https://github.com/o/r/pull/1'
    import_log([{'link': PR, 'state': 'merged', 'how': 'autonomous', 'title': 'Shipped it', 'date': '2026-11-22', 'at': 1764000000000}])
    import_log([{'link': PR, 'state': 'opened', 'how': 'autonomous', 'title': 'Draft', 'date': '2026-11-20'}])
    bl = built()
    check('re-importing an older opened record keeps merged and its check', len(bl) == 1 and bl[0]['state'] == 'merged' and bl[0].get('at') == 1764000000000, bl)
    import_log([{'link': PR, 'state': 'merged', 'how': 'autonomous', 'title': 'Shipped it, renamed', 'date': '2026-11-23'}])
    bl = built()
    check('a newer record of the same state still replaces the old one', len(bl) == 1 and bl[0]['title'] == 'Shipped it, renamed' and bl[0].get('at') == 1764000000000, bl)
    # The live list can lag a save: an older record imported before it catches up still can't downgrade the build.
    pg.evaluate("S.builds = []")
    import_log([{'link': PR, 'state': 'opened', 'how': 'autonomous', 'title': 'Draft', 'date': '2026-11-20'}])
    bl = built()
    check('an older record imported before the list catches up keeps merged and its check', len(bl) == 1 and bl[0]['state'] == 'merged' and bl[0].get('at') == 1764000000000, bl)
    # One code holding a checked row and a same-day rename without a check keeps the check.
    PR2 = 'https://github.com/o/r/pull/2'
    import_log([{'link': PR2, 'state': 'merged', 'how': 'autonomous', 'title': 'Two', 'date': '2026-11-24', 'at': 1764100000000},
                {'link': PR2, 'state': 'merged', 'how': 'autonomous', 'title': 'Two, renamed', 'date': '2026-11-24'}])
    bl = [x for x in built() if x['link'] == PR2]
    check('a rename in the same code keeps the GitHub check', len(bl) == 1 and bl[0]['title'] == 'Two, renamed' and bl[0].get('at') == 1764100000000, bl)
    # Two imports at once (a checked merged record, then an older opened one): the second waits for the first.
    PR3 = 'https://github.com/o/r/pull/3'
    pg.evaluate("l => Promise.all([saveBuilds([{link:l, state:'merged', how:'autonomous', title:'Three', date:'2026-11-25', at:1764200000000}]), saveBuilds([{link:l, state:'opened', how:'autonomous', title:'Draft three', date:'2026-11-20'}])])", PR3)
    bl = [x for x in built() if x['link'] == PR3]
    check('overlapping imports keep merged and its check', len(bl) == 1 and bl[0]['state'] == 'merged' and bl[0].get('at') == 1764200000000, bl)
    # An older opened record with its own check (when the PR was opened) doesn't replace the merged build's check.
    PR4 = 'https://github.com/o/r/pull/4'
    pg.evaluate("async l => { await saveBuilds([{link:l, state:'merged', how:'autonomous', title:'Four', date:'2026-11-25', at:1764300000000}]); await saveBuilds([{link:l, state:'opened', how:'autonomous', title:'Draft four', date:'2026-11-20', at:1763600000000}]); }", PR4)
    bl = [x for x in built() if x['link'] == PR4]
    check('an older checked record keeps the merged check', len(bl) == 1 and bl[0]['state'] == 'merged' and bl[0].get('at') == 1764300000000, bl)
    ctx.close()

    # Ada contradicts herself (every item ticked, verdict needs_more), twice: the dialog never shows Not yet beside ticks,
    # and the second look rereads every item, since nothing says which one failed.
    RUBRIC = json.load(open(os.path.join(ROOT, 'quests', 'maker', 'm1.json'), encoding='utf-8'))['rubric']
    ctx = b.new_context(); pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.add_init_script('window.__SEED = {};' + STUB + ";(()=>{ window.__PROMPTS = []; const u = window.claude.use; window.claude.use = async n => { const c = await u(n); if(n!=='sample') return c; const v = {checks: Array(12).fill(true), verdict: 'needs_more', feedback: 'Item 1 is not met yet.', quote: ''}; const f = async p => { window.__PROMPTS.push(p); return {text: JSON.stringify(v)}; }; return Object.assign(f, {json: async p => { window.__PROMPTS.push(p); return JSON.parse(JSON.stringify(v)); }}); }; })();")
    pg.goto(URL); pg.wait_for_timeout(600)
    pg.locator('.node.open').first.click(); pg.wait_for_timeout(200)
    pg.fill('#ev', WORK); pg.click('#go'); pg.wait_for_timeout(500)
    ticks = lambda: pg.locator('#rub li.met').count()
    check('contradiction, first look: Not yet, and no item shown as met', 'NOT YET' in pg.locator('#out').inner_text() and ticks() == 0, ticks())
    check('contradiction, first look: no item shown as missed either', pg.locator('#rub li.miss').count() == 0, pg.locator('#rub li.miss').count())
    pg.locator('details.appeal summary').click(); pg.fill('#apn', 'Item 1: the town name is in my first sentence.'); pg.click('#apgo'); pg.wait_for_timeout(500)
    prompts = pg.evaluate('window.__PROMPTS'); second = prompts[-1] if prompts else ''
    unmet = second[second.find('This is a second look'):second.find('The player disagrees')]
    check('contradiction, second look: Ada rereads every item', len(prompts) == 2 and all(f'{i + 1}. {r}' in unmet for i, r in enumerate(RUBRIC)), unmet[:300])
    check('contradiction, second look: still Not yet, still no item shown as met', 'second look, so this verdict stands' in pg.locator('#out').inner_text() and ticks() == 0, ticks())
    check('contradiction: no page errors', not errs, errs)
    ctx.close()

    # The same contradiction on our own site (hosted/): the server has already parsed Ada's answer and sends its
    # unsettled checks as null. The page parses again; those items must stay neither met nor missed.
    ctx = b.new_context(); pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.add_init_script('window.__SEED = {};' + STUB)
    pg.goto(URL); pg.wait_for_timeout(600)
    pg.evaluate("window.__SENT = []; window.BQHost = {ada: {judge: async b => { window.__SENT.push(b); return b.appeal"
                " ? {verdict: 'needs_more', checks: [true, null, null], feedback: 'Item 2 is not met yet.', quote: '', id: 8}"
                " : {verdict: 'needs_more', checks: [null, null, null], feedback: 'Item 1 is not met yet.', quote: '', id: 7}; }}}")
    pg.locator('.node.open').first.click(); pg.wait_for_timeout(200)
    pg.fill('#ev', WORK); pg.click('#go'); pg.wait_for_timeout(500)
    check('hosted contradiction, first look: Not yet, no item shown as met or missed', 'NOT YET' in pg.locator('#out').inner_text() and ticks() == 0 and pg.locator('#rub li.miss').count() == 0, (ticks(), pg.locator('#rub li.miss').count()))
    pg.locator('details.appeal summary').click(); pg.fill('#apn', 'Item 1: the town name is in my first sentence.'); pg.click('#apgo'); pg.wait_for_timeout(500)
    sent = pg.evaluate('window.__SENT')
    check('hosted contradiction, second look: sent as an appeal of verdict 7', len(sent) == 2 and (sent[1].get('appeal') or {}).get('first') == 7, sent)
    check('hosted contradiction, second look: the met item shows met, the unsettled ones neither met nor missed', ticks() == 1 and pg.locator('#rub li.miss').count() == 0, (ticks(), pg.locator('#rub li.miss').count()))
    check('hosted contradiction: no page errors', not errs, errs)
    ctx.close()

    # Plain file (no runtime): the judge is unavailable and nothing can be earned.
    # 'bq-subs' is where a plain-file page keeps submissions (lsSet in web/src/index.html).
    ctx = b.new_context(); pg = ctx.new_page(); pg.goto(URL); pg.wait_for_timeout(400)
    pg.locator('.node.open').first.click(); pg.wait_for_timeout(200)
    pg.fill('#ev', WORK); pg.click('#go'); pg.wait_for_timeout(300)
    check('offline: says badges can’t be earned here, and earns none', 'can’t be earned here' in pg.locator('#out').inner_text() and pg.evaluate("localStorage.getItem('bq-subs')") in (None, '[]'))
    ctx.close(); b.close()

failed = [k for k, v in results.items() if not v]
print(f'\n{len(results) - len(failed)}/{len(results)} passed')
sys.exit(1 if failed else 0)
