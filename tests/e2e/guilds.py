"""End-to-end check of guilds against the in-memory runtime stub (stub.js). Asserts values, not shapes.

Needs Python Playwright and Google Chrome. From the repo root, after `python3 scripts/build.py`:
    python3 tests/e2e/guilds.py            # screenshots go to tests/e2e/shots/ (ignored)
Set CHROME to another Chrome binary if yours isn't at the Windows default path.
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

ANN_AT = 1795400000000
def b36(n):
    d = '0123456789abcdefghijklmnopqrstuvwxyz'; s = ''
    while n: n, r = divmod(n, 36); s = d[r] + s
    return s or '0'
import unicodedata
import urllib.parse
def gidof(founder, at, name, line=''):  # Rules.guildId: founder, founding time, then the cleaned name and line, encoded
    enc = lambda t: urllib.parse.quote(' '.join(t.split()), safe="-_.!~*'()").replace('.', '%2E').replace('-', '%2D')
    return founder + '.' + b36(at) + '-' + enc(name) + '-' + enc(line)
ANN_GID = gidof('u-ann', ANN_AT, 'Night Shippers', 'Parents who build after bedtime.')
seed = {
    # Ann forged her XP: standing must come from her one badge (m1 = 100), not this number.
    'players/u-ann': {'xp': 999999, 'level': 9, 'badges': ['m1'], 'secret': []},
    'players/u-bob': {'xp': 0, 'level': 1, 'badges': [], 'secret': []},
    'guilds/u-ann': {'name': 'Night Shippers', 'line': 'Parents who build after bedtime.', 'at': ANN_AT},
    'guilds/u-bob': {'name': 'chain of THOUGHT', 'line': 'Impostor', 'at': ANN_AT - 1},  # hosted name: never listed
    'members/u-bob': {'items': ['@chain-of-thought', ANN_GID]},
    'square/u-ann': {'items': [{'id': 'a1', 'questId': 'm1', 'caption': 'Welcome to Marrowmere, where the fog is friendly.', 'at': ANN_AT}]},
}
# The stub enforces the published access rules, read from the real declaration, so a broadened rule fails here.
RULES = json.load(open(os.path.join(HERE, '..', '..', 'web', 'capabilities.json'), encoding='utf-8'))['db']['rules']
STUB = 'window.__RULES = ' + json.dumps(RULES) + ';\n' + open(os.path.join(HERE, 'stub.js'), encoding='utf-8').read()
# Try a write or read as this page's viewer (u-me); returns 'ok' or the error code.
TRY_SET = "(async([p,v])=>{ try{ const c = await claude.use('db'); await c.doc(p).set(v); return 'ok'; }catch(e){ return e.code||String(e); } })"
TRY_GET = "(async(p)=>{ try{ const c = await claude.use('db'); await c.doc(p).get(); return 'ok'; }catch(e){ return e.code||String(e); } })"
TRY_COL = "(p=>new Promise(async r=>{ const c = await claude.use('db'); c.collection(p).onSnapshot(()=>r('ok'), e=>r(e.code||String(e))); }))"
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
    pg.goto(URL + '#guilds'); pg.wait_for_timeout(700)
    store = lambda k: pg.evaluate(f"(()=>{{const v=window.__STORE.get({json.dumps(k)}); return v?JSON.parse(JSON.stringify(v)):null}})()")
    cards = pg.locator('#v-guilds article.guild')
    check('Guilds tab is in the nav', pg.locator('nav.tabs a[href="#guilds"]').count() == 1)
    check('two guilds listed: hosted first, impostor dropped', cards.count() == 2 and 'Chain of Thought' in cards.nth(0).inner_text() and 'Night Shippers' in cards.nth(1).inner_text(), cards.count())
    check('impostor name never shows', 'Impostor' not in pg.locator('#v-guilds').inner_text())
    cot = pg.locator('#v-guilds article.guild[data-guild="@chain-of-thought"]')
    check('Chain of Thought is marked hosted', 'hosted guild' in cot.inner_text().lower())
    ns = pg.locator(f'#v-guilds article.guild[data-guild="{ANN_GID}"]')
    t = ns.inner_text()
    check('player guild: founder is a member, joiner counted', '2 members' in t and 'Founded by Ann Example' in t, t[:200])
    check('XP shown from the badge, not the forged number, and labelled as members’ records', '100 XP' in t and 'own records' in t and 'checked work' not in t and '999999' not in t, t[:200])
    check('member level comes from checked XP, not the forged level', re.search(r'Ann Example #\w+ Lv 2', t) and 'Lv 9' not in t, t[:300])
    check('hosted avatar shows CT', cot.locator('.avatar').inner_text().strip() == 'CT')
    check('members\u2019 Square posts show on the guild', 'fog is friendly' in t)
    # The owner hides the post while I'm on Guilds: only the hide list's snapshot arrives, and the post must leave.
    pg.evaluate("window.__STORE.set('hidden/square', {keys:['u-ann:a1']}); window.__FIRE('hidden/square')"); pg.wait_for_timeout(300)
    check('a post the owner hides leaves the guild with no other update', 'fog is friendly' not in ns.inner_text())
    pg.evaluate("window.__STORE.delete('hidden/square'); window.__FIRE('hidden/square')"); pg.wait_for_timeout(300)
    check('no Hide button for a non-owner', pg.locator('#v-guilds [data-ghide]').count() == 0)
    pg.screenshot(path=os.path.join(SHOTS, 'guilds.png'))

    cot.locator('[data-gjoin]').click(); pg.wait_for_timeout(300)
    check('join saves to my own membership doc', store('members/u-me') == {'items': ['@chain-of-thought']}, store('members/u-me'))
    cot = pg.locator('#v-guilds article.guild[data-guild="@chain-of-thought"]')
    check('hosted guild now shows me and two members', '2 members' in cot.inner_text() and re.search(r'Test Player #\w+ \(you\)', cot.inner_text()), cot.inner_text()[:200])
    cot.locator('[data-gjoin]').click(); pg.wait_for_timeout(300)
    check('leave removes it', store('members/u-me') == {'items': []}, store('members/u-me'))
    # Opus review of d28fe9c: guard() trusts the expiry the host reports. A renewal the host says ends within the safety
    # margin (it kept the earlier grant's expiry) must not be written under.
    pg.evaluate("window.__LEASE_EXPIRES_IN = 3000"); pg.locator('#v-guilds article.guild[data-guild="@chain-of-thought"] [data-gjoin]').click(); pg.wait_for_timeout(300)
    check('no write under a lease the host says is about to end', store('members/u-me') == {'items': []}, store('members/u-me'))
    pg.evaluate("window.__LEASE_EXPIRES_IN = 0"); pg.wait_for_timeout(100)
    # A join from another tab that this page hasn't seen yet survives a join here.
    pg.evaluate(f"window.__STORE.set('members/u-me', {{items:['{ANN_GID}']}})")
    pg.locator('#v-guilds article.guild[data-guild="@chain-of-thought"] [data-gjoin]').click(); pg.wait_for_timeout(300)
    check('membership reads fresh before writing', store('members/u-me') == {'items': [ANN_GID, '@chain-of-thought']}, store('members/u-me'))

    pg.fill('#gName', 'Half typed'); pg.focus('#gName')
    pg.evaluate("window.__STORE.set('members/u-bob', {items:['@chain-of-thought']}); window.__FIRE()"); pg.wait_for_timeout(300)
    check('typed guild name survives a redraw from another player', pg.input_value('#gName') == 'Half typed' and pg.evaluate("document.activeElement.id") == 'gName')
    pg.fill('#gName', 'night shippers'); pg.click('#gGo'); pg.wait_for_timeout(200)
    check('a taken name is refused', store('guilds/u-me') is None and 'taken' in pg.locator('.toast').inner_text())
    pg.fill('#gName', '<b>Dawn</b> Patrol'); pg.fill('#gLine', 'Builders before breakfast.'); pg.click('#gGo'); pg.wait_for_timeout(300)
    mine = store('guilds/u-me') or {}
    check('founding saves name, line and time to my own guild doc', mine.get('name') == '<b>Dawn</b> Patrol' and mine.get('line') == 'Builders before breakfast.' and isinstance(mine.get('at'), (int, float)), mine)
    dp = pg.locator('#v-guilds article.guild', has_text='Patrol')
    check('my guild is listed, with markup shown as text', dp.count() == 1 and dp.locator('h3 b').count() == 0 and '<b>Dawn</b>' in dp.locator('h3').inner_text())
    check('founding form is gone once I have a guild', pg.locator('#gName').count() == 0)
    check('I am a member of my own guild', '1 member' in dp.inner_text() and re.search(r'Test Player #\w+ \(you\)', dp.inner_text()), dp.inner_text()[:200])
    pg.evaluate("location.hash='#profile'"); pg.wait_for_timeout(300)
    idc = pg.locator('#v-profile .idcard').inner_text()
    check('my room lists my guilds', 'Guilds:' in idc and '<b>Dawn</b> Patrol' in idc and 'Chain of Thought' in idc, idc[-200:])
    pg.evaluate("location.hash='#guilds'"); pg.wait_for_timeout(300)
    dp = pg.locator('#v-guilds article.guild', has_text='Patrol')
    # Holding Enter on Disband: the key repeats, and the repeat must not confirm.
    dp.locator('[data-gdisband]').focus(); pg.keyboard.down('Enter'); pg.wait_for_timeout(80)
    for _ in range(6): pg.keyboard.down('Enter'); pg.wait_for_timeout(40)
    pg.keyboard.up('Enter'); pg.wait_for_timeout(200)
    check('holding Enter on Disband never confirms it', (store('guilds/u-me') or {}).get('name') == '<b>Dawn</b> Patrol', store('guilds/u-me'))
    pg.wait_for_timeout(5200)  # let that arming lapse
    dp.locator('[data-gdisband]').click(); pg.wait_for_timeout(200)
    check('disband needs a second press', (store('guilds/u-me') or {}).get('name') == '<b>Dawn</b> Patrol')
    pg.locator('#v-guilds article.guild', has_text='Patrol').locator('[data-gdisband]').click(); pg.wait_for_timeout(300)
    check('second press disbands', store('guilds/u-me') == {} and pg.locator('#v-guilds article.guild', has_text='Patrol').count() == 0, store('guilds/u-me'))
    check('founding form is back', pg.locator('#gName').count() == 1)
    # Permission boundary, as the published rules say the host enforces them (a model of the host, not the host).
    before = {k: store(k) for k in ['guilds/u-ann', 'members/u-ann', 'members/u-bob', 'players/u-ann', 'hidden/guilds']}
    for path, val in [('guilds/u-ann', {}), ('members/u-bob', {'items': []}), ('members/u-ann', {'items': ['x']}), ('players/u-ann', {'badges': []}), ('hidden/guilds', {'keys': [ANN_GID]})]:
        r = pg.evaluate(TRY_SET, [path, val])
        check(f'cross-player write refused: {path}', r == 'permission_denied' and store(path) == before.get(path), r)
    # Not even the page owner can write another player's guild or membership: those rules are write:"self".
    pg.evaluate("window.__OWNER = true")
    for path, val in [('guilds/u-ann', {}), ('members/u-ann', {'items': ['x']})]:
        r = pg.evaluate(TRY_SET, [path, val])
        check(f'owner cross-player write refused: {path}', r == 'permission_denied' and store(path) == before.get(path), r)
    pg.evaluate("window.__OWNER = false")
    check('my own guild and membership docs are writable', pg.evaluate(TRY_SET, ['members/u-me', {'items': []}]) == 'ok' and pg.evaluate(TRY_SET, ['guilds/u-me', {}]) == 'ok')
    check('another player’s private beta doc is unreadable', pg.evaluate(TRY_GET, 'beta/u-ann') == 'permission_denied')
    check('the suggestions box is unreadable to a player', pg.evaluate(TRY_COL, 'suggestions') == 'permission_denied')
    check('another player’s journal is unreadable', pg.evaluate(TRY_GET, 'data/users/u-ann/subs/m1') == 'permission_denied')
    check('guilds and memberships are readable by everyone', pg.evaluate(TRY_COL, 'guilds') == 'ok' and pg.evaluate(TRY_COL, 'members') == 'ok')
    # The same checks catch a broadened declaration: each mutation lets an attack through that the real rules refuse.
    mutations = {
        'guilds writable by contributors': ([{**r, 'write': 'interact'} if r['path'] == 'guilds' else r for r in RULES], 'write', 'guilds/u-ann'),
        'members {self} rule widened to any id': ([{**r, 'path': 'members/u-ann'} if r['path'] == 'members/{self}' else r for r in RULES], 'write', 'members/u-ann'),
        'members writable by the owner': ([{**r, 'write': 'owner'} if r['path'] == 'members' else r for r in RULES], 'write', 'members/u-ann', True),
        'hidden writable by contributors': ([{**r, 'write': 'interact'} if r['path'] == 'hidden' else r for r in RULES], 'write', 'hidden/guilds'),
        'beta readable by everyone': ([{**r, 'read': 'view'} if r['path'] == 'beta' else r for r in RULES], 'read', 'beta'),
        'guilds rule removed': ([r for r in RULES if r['path'] != 'guilds'], 'write', 'guilds/u-ann'),
    }
    for name, (rules, op, path, *as_owner) in mutations.items():
        pg.evaluate("o=>{ window.__OWNER = o }", bool(as_owner))
        real = pg.evaluate("([op,p])=>window.__ALLOWED(op,p)", [op, path])
        broad = pg.evaluate("([rules,op,p])=>{ const keep = window.__RULES; window.__RULES = rules; try{ return window.__ALLOWED(op,p); } finally { window.__RULES = keep; } }", [rules, op, path])
        check(f'a broadened rule is caught: {name}', real is False and broad is True, (real, broad))
    pg.evaluate("window.__OWNER = false")
    check('no page errors or dialogs', not errs and not dialogs, (errs, dialogs))
    ctx.close()

    # Opus review of d28fe9c: a guild the owner hid must not show while the hide list is still loading, or if it fails.
    held = dict(seed); held['hidden/guilds'] = {'keys': ['u-ann']}
    for label, how in [('loading', 'window.__HOLD_SNAP = "hidden/guilds";'), ('failed', 'window.__ERR_SNAP = "hidden/guilds";')]:
        ctx = b.new_context(viewport={'width': 1280, 'height': 900}); pg = ctx.new_page()
        pg.add_init_script(how + ' window.__SEED = ' + json.dumps(held) + ';' + chr(10) + STUB)
        pg.goto(URL + '#guilds'); pg.wait_for_timeout(700)
        t = pg.locator('#v-guilds').inner_text()
        check(f'hide list {label}: the hidden guild never shows, hosted ones do', 'Night Shippers' not in t and 'Chain of Thought' in t, t[:300])
        check(f'hide list {label}: says so', ('Loading player guilds' if label == 'loading' else 'couldn’t load') in t, t[:300])
        if label == 'loading':
            pg.evaluate("window.__FIRE('hidden/guilds')"); pg.wait_for_timeout(300)
            t = pg.locator('#v-guilds').inner_text()
            check('once it loads, the hidden guild stays hidden and the note goes', 'Night Shippers' not in t and 'Loading player guilds' not in t, t[:300])
        ctx.close()

    # Codex on e546187: a device clock 15 s fast must not make every join fail; the host's expiry is read as time left.
    ctx = b.new_context(viewport={'width': 1280, 'height': 900}); pg = ctx.new_page()
    pg.add_init_script('window.__HOST_SKEW = -15000; window.__SEED = ' + json.dumps(seed) + ';' + chr(10) + STUB)
    pg.goto(URL + '#guilds'); pg.wait_for_timeout(700)
    store = lambda k: pg.evaluate(f"(()=>{{const v=window.__STORE.get({json.dumps(k)}); return v?JSON.parse(JSON.stringify(v)):null}})()")
    pg.locator('#v-guilds article.guild[data-guild="@chain-of-thought"] [data-gjoin]').click(); pg.wait_for_timeout(300)
    check('a device clock 15 s fast can still join', store('members/u-me') == {'items': ['@chain-of-thought']}, store('members/u-me'))
    pg.locator('#v-guilds article.guild[data-guild="@chain-of-thought"] [data-gjoin]').click(); pg.wait_for_timeout(300)
    check('and leave again', store('members/u-me') == {'items': []}, store('members/u-me'))
    ctx.close()

    # Codex on e546187: my room doesn't name a player guild while the hide list is loading or has failed, and a hide list
    # that errors after loading falls back to hosted guilds only.
    mine_held = dict(held); mine_held['members/u-me'] = {'items': ['@chain-of-thought', ANN_GID]}
    for label, how in [('loading', 'window.__HOLD_SNAP = "hidden/guilds";'), ('failed', 'window.__ERR_SNAP = "hidden/guilds";')]:
        ctx = b.new_context(viewport={'width': 1280, 'height': 900}); pg = ctx.new_page()
        pg.add_init_script(how + ' window.__SEED = ' + json.dumps(mine_held) + ';' + chr(10) + STUB)
        pg.goto(URL + '#profile'); pg.wait_for_timeout(700)
        idc = pg.locator('#v-profile .idcard').inner_text()
        check(f'my room, hide list {label}: no player guild named, and says why', 'Night Shippers' not in idc and '1 player guild' in idc and 'Chain of Thought' in idc, idc[-300:])
        ctx.close()
    shown_seed = dict(seed); shown_seed['members/u-me'] = {'items': [ANN_GID]}
    ctx = b.new_context(viewport={'width': 1280, 'height': 900}); pg = ctx.new_page()
    pg.add_init_script('window.__SEED = ' + json.dumps(shown_seed) + ';' + chr(10) + STUB)
    pg.goto(URL + '#guilds'); pg.wait_for_timeout(700)
    check('hide list loaded: the player guild shows', 'Night Shippers' in pg.locator('#v-guilds').inner_text())
    pg.evaluate("window.__FAIL_SNAP('hidden/guilds')"); pg.wait_for_timeout(300)
    t = pg.locator('#v-guilds').inner_text()
    check('a hide list that errors later falls back to hosted guilds only', 'Night Shippers' not in t and 'Chain of Thought' in t, t[:300])
    ctx.close()

    # The cap: five guilds at most.
    many = dict(seed)
    ids = []
    for i, k in enumerate(['c', 'd', 'e', 'f', 'g']):
        at = ANN_AT + 1000 * (i + 1); many[f'guilds/u-{k}'] = {'name': f'Guild {k}', 'line': '', 'at': at}; ids.append(gidof(f'u-{k}', at, f'Guild {k}'))
    many['members/u-me'] = {'items': ['@chain-of-thought'] + ids[:4]}
    ctx = b.new_context(viewport={'width': 1280, 'height': 900}); pg = ctx.new_page()
    pg.add_init_script('window.__SEED = ' + json.dumps(many) + ';\n' + STUB)
    pg.goto(URL + '#guilds'); pg.wait_for_timeout(700)
    store = lambda k: pg.evaluate(f"(()=>{{const v=window.__STORE.get({json.dumps(k)}); return v?JSON.parse(JSON.stringify(v)):null}})()")
    pg.locator(f'#v-guilds article.guild[data-guild="{ids[4]}"] [data-gjoin]').click(); pg.wait_for_timeout(300)
    check('a sixth guild is refused', len(store('members/u-me')['items']) == 5 and 'Leave one' in pg.locator('.toast').inner_text(), store('members/u-me'))
    pg.fill('#gName', 'One Too Many'); pg.click('#gGo'); pg.wait_for_timeout(300)
    check('in five guilds: founding a sixth is refused', store('guilds/u-me') is None and 'Leave one' in pg.locator('.toast').inner_text(), store('guilds/u-me'))
    ctx.close()

    # Founded one, joined four: the guild you founded takes the fifth place.
    own = dict(many); own['members/u-me'] = {'items': ['@chain-of-thought'] + ids[:3]}
    own['guilds/u-me'] = {'name': 'My Own', 'line': '', 'at': ANN_AT + 9000}
    ctx = b.new_context(viewport={'width': 1280, 'height': 900}); pg = ctx.new_page()
    pg.add_init_script('window.__SEED = ' + json.dumps(own) + ';\n' + STUB)
    pg.goto(URL + '#guilds'); pg.wait_for_timeout(700)
    store = lambda k: pg.evaluate(f"(()=>{{const v=window.__STORE.get({json.dumps(k)}); return v?JSON.parse(JSON.stringify(v)):null}})()")
    check('founder of one, in four: shows five of five', 'in 5 of 5' in pg.locator('#v-guilds .lede').inner_text(), pg.locator('#v-guilds .lede').inner_text())
    pg.locator(f'#v-guilds article.guild[data-guild="{ids[4]}"] [data-gjoin]').click(); pg.wait_for_timeout(300)
    check('founder: a join past five is refused', len(store('members/u-me')['items']) == 4 and 'Leave one' in pg.locator('.toast').inner_text(), store('members/u-me'))
    ctx.close()

    # The owner can hide a player guild and put it back; the hosted guild has no Hide.
    ctx = b.new_context(viewport={'width': 390, 'height': 844}); pg = ctx.new_page()
    pg.add_init_script('window.__OWNER = true; window.__SEED = ' + json.dumps(seed) + ';\n' + STUB)
    pg.goto(URL + '#guilds'); pg.wait_for_timeout(700)
    store = lambda k: pg.evaluate(f"(()=>{{const v=window.__STORE.get({json.dumps(k)}); return v?JSON.parse(JSON.stringify(v)):null}})()")
    check('owner: Hide on the player guild only', pg.locator('#v-guilds [data-ghide]').count() == 1 and pg.locator('#v-guilds article.guild[data-guild="@chain-of-thought"] [data-ghide]').count() == 0)
    check('phone: no sideways scroll', pg.evaluate('document.documentElement.scrollWidth - innerWidth') == 0)
    pg.screenshot(path=os.path.join(SHOTS, 'guilds-phone.png'))
    pg.locator('#v-guilds [data-ghide]').click(); pg.wait_for_timeout(300)
    check('hide is recorded, by founder, where only the owner writes', store('hidden/guilds') == {'keys': ['u-ann']}, store('hidden/guilds'))
    pg.evaluate(f"window.__STORE.set('guilds/u-ann', {{name:'Night Shippers', line:'', at:{ANN_AT + 5000}}}); window.__FIRE()"); pg.wait_for_timeout(300)
    check('a founder who re-dates a hidden guild stays hidden', pg.locator('#v-guilds article.guild', has_text='Night Shippers').count() == 0)
    pg.evaluate(f"window.__STORE.set('guilds/u-ann', {{name:'Night Shippers', line:'Parents who build after bedtime.', at:{ANN_AT}}}); window.__FIRE()"); pg.wait_for_timeout(300)
    check('hidden list names the guild', 'Night Shippers' in pg.locator('#v-guilds').inner_text())
    check('hidden guild leaves the list; its doc stays', pg.locator(f'#v-guilds article.guild[data-guild="{ANN_GID}"]').count() == 0 and (store('guilds/u-ann') or {}).get('name') == 'Night Shippers')
    pg.locator('[data-gunhide="u-ann"]').click(); pg.wait_for_timeout(300)
    check('Unhide puts it back', pg.locator(f'#v-guilds article.guild[data-guild="{ANN_GID}"]').count() == 1 and store('hidden/guilds') == {'keys': []})
    pg.set_viewport_size({'width': 320, 'height': 700}); pg.wait_for_timeout(300)
    check('320px phone: no sideways scroll', pg.evaluate('document.documentElement.scrollWidth - innerWidth') == 0, pg.evaluate('document.documentElement.scrollWidth - innerWidth'))
    ctx.close()

    # A hidden guild still takes one of my five places, so Unhide can't push me past the cap.
    for label, extra in [('a membership in a hidden guild', {'hidden/guilds': {'keys': ['u-c']}, 'members/u-me': {'items': ['@chain-of-thought'] + ids[:4]}}),
                         ('my own hidden guild', {'hidden/guilds': {'keys': ['u-me']}, 'guilds/u-me': {'name': 'My Own', 'line': '', 'at': ANN_AT + 9000}, 'members/u-me': {'items': ['@chain-of-thought'] + ids[1:4]}})]:
        cap = dict(many); cap.update(extra)
        ctx = b.new_context(viewport={'width': 1280, 'height': 900}); pg = ctx.new_page()
        pg.add_init_script('window.__SEED = ' + json.dumps(cap) + ';' + chr(10) + STUB)
        pg.goto(URL + '#guilds'); pg.wait_for_timeout(700)
        store = lambda k: pg.evaluate(f"(()=>{{const v=window.__STORE.get({json.dumps(k)}); return v?JSON.parse(JSON.stringify(v)):None}})()".replace('None', 'null'))
        before = store('members/u-me')
        pg.locator(f'#v-guilds article.guild[data-guild="{ids[4]}"] [data-gjoin]').click(); pg.wait_for_timeout(300)
        check(f'{label} counts toward the cap: join refused', store('members/u-me') == before and 'Leave one' in pg.locator('.toast').inner_text(), store('members/u-me'))
        if pg.locator('#gName').count():
            pg.fill('#gName', 'One Too Many'); pg.click('#gGo'); pg.wait_for_timeout(300)
            check(f'{label} counts toward the cap: founding refused', store('guilds/u-me') is None and 'Leave one' in pg.locator('.toast').inner_text(), store('guilds/u-me'))
        ctx.close()

    # Another tab: writes land in the store, but no snapshot has reached this page yet.
    ctx = b.new_context(viewport={'width': 1280, 'height': 900}); pg = ctx.new_page()
    pg.add_init_script('window.__SEED = ' + json.dumps(seed) + ';' + chr(10) + STUB)
    pg.goto(URL + '#guilds'); pg.wait_for_timeout(700)
    store = lambda k: pg.evaluate(f"(()=>{{const v=window.__STORE.get({json.dumps(k)}); return v?JSON.parse(JSON.stringify(v)):null}})()")
    new_at = ANN_AT + 77000; new_gid = gidof('u-new', new_at, 'Fresh Guild')
    pg.evaluate(f"window.__STORE.set('guilds/u-new', {{name:'Fresh Guild', line:'', at:{new_at}}}); window.__STORE.set('members/u-me', {{items:['{new_gid}']}})")
    pg.locator('#v-guilds article.guild[data-guild="@chain-of-thought"] [data-gjoin]').click(); pg.wait_for_timeout(300)
    check('a join keeps a membership another tab just made in a guild this tab hasn’t seen', store('members/u-me') == {'items': [new_gid, '@chain-of-thought']}, store('members/u-me'))
    ctx.close()
    four = dict(many); four['members/u-me'] = {'items': ['@chain-of-thought'] + ids[:3]}
    ctx = b.new_context(viewport={'width': 1280, 'height': 900}); pg = ctx.new_page()
    pg.add_init_script('window.__SEED = ' + json.dumps(four) + ';' + chr(10) + STUB)
    pg.goto(URL + '#guilds'); pg.wait_for_timeout(700)
    store = lambda k: pg.evaluate(f"(()=>{{const v=window.__STORE.get({json.dumps(k)}); return v?JSON.parse(JSON.stringify(v)):null}})()")
    pg.evaluate(f"window.__STORE.set('members/u-me', {{items:{json.dumps(['@chain-of-thought'] + ids[:4])}}})")
    pg.fill('#gName', 'One Too Many'); pg.click('#gGo'); pg.wait_for_timeout(300)
    check('founding reads my memberships fresh: a fifth joined in another tab blocks it', store('guilds/u-me') is None and 'Leave one' in pg.locator('.toast').inner_text(), store('guilds/u-me'))
    ctx.close()

    ctx = b.new_context(viewport={'width': 1280, 'height': 900}); pg = ctx.new_page()
    pg.add_init_script('window.__SEED = ' + json.dumps(seed) + ';' + chr(10) + STUB)
    pg.goto(URL + '#guilds'); pg.wait_for_timeout(700)
    store = lambda k: pg.evaluate(f"(()=>{{const v=window.__STORE.get({json.dumps(k)}); return v?JSON.parse(JSON.stringify(v)):null}})()")
    pg.evaluate(f"window.__STORE.set('guilds/u-me', {{name:'From The Other Tab', line:'', at:{ANN_AT + 5}}})")
    pg.fill('#gName', 'Second Guild'); pg.click('#gGo'); pg.wait_for_timeout(300)
    check('founding never replaces a guild founded in another tab', (store('guilds/u-me') or {}).get('name') == 'From The Other Tab' and 'already' in pg.locator('.toast').inner_text(), store('guilds/u-me'))
    ctx.close()

    stale = dict(seed); stale['guilds/u-me'] = {'name': 'Old Guild', 'line': '', 'at': ANN_AT + 10}
    ctx = b.new_context(viewport={'width': 1280, 'height': 900}); pg = ctx.new_page()
    pg.add_init_script('window.__SEED = ' + json.dumps(stale) + ';' + chr(10) + STUB)
    pg.goto(URL + '#guilds'); pg.wait_for_timeout(700)
    store = lambda k: pg.evaluate(f"(()=>{{const v=window.__STORE.get({json.dumps(k)}); return v?JSON.parse(JSON.stringify(v)):null}})()")
    pg.evaluate(f"window.__STORE.set('guilds/u-me', {{name:'New Guild', line:'', at:{ANN_AT + 20}}})")  # disbanded and refounded in another tab
    for _ in range(2): pg.locator('#v-guilds article.guild', has_text='Old Guild').locator('[data-gdisband]').click(); pg.wait_for_timeout(300)
    check('a stale tab can’t disband a guild refounded in another tab', (store('guilds/u-me') or {}).get('name') == 'New Guild' and 'changed' in pg.locator('.toast').inner_text(), store('guilds/u-me'))
    ctx.close()

    ctx = b.new_context(viewport={'width': 1280, 'height': 900}); pg = ctx.new_page()
    pg.add_init_script('window.__SEED = ' + json.dumps(stale) + ';' + chr(10) + STUB)
    pg.goto(URL + '#guilds'); pg.wait_for_timeout(700)
    store = lambda k: pg.evaluate(f"(()=>{{const v=window.__STORE.get({json.dumps(k)}); return v?JSON.parse(JSON.stringify(v)):null}})()")
    pg.locator('#v-guilds article.guild', has_text='Old Guild').locator('[data-gdisband]').click(); pg.wait_for_timeout(200)
    pg.evaluate(f"window.__STORE.set('guilds/u-me', {{name:'New Guild', line:'', at:{ANN_AT + 20}}}); window.__FIRE()"); pg.wait_for_timeout(300)
    pg.locator('#v-guilds article.guild', has_text='New Guild').locator('[data-gdisband]').click(); pg.wait_for_timeout(300)
    check('a press armed for one guild never disbands its replacement', (store('guilds/u-me') or {}).get('name') == 'New Guild', store('guilds/u-me'))
    ctx.close()
    ctx = b.new_context(viewport={'width': 1280, 'height': 900}); pg = ctx.new_page()
    pg.add_init_script('window.__SEED = ' + json.dumps(seed) + ';' + chr(10) + STUB)
    pg.goto(URL + '#guilds'); pg.wait_for_timeout(700)
    store = lambda k: pg.evaluate(f"(()=>{{const v=window.__STORE.get({json.dumps(k)}); return v?JSON.parse(JSON.stringify(v)):null}})()")
    pg.evaluate(f"window.__STORE.set('guilds/u-ann', {{name:'Night Shippers', line:'', at:{ANN_AT + 99}}})")  # refounded; not seen here yet
    pg.locator(f'#v-guilds article.guild[data-guild="{ANN_GID}"] [data-gjoin]').click(); pg.wait_for_timeout(300)
    check('joining a guild that was refounded elsewhere is refused, not saved', ANN_GID not in (store('members/u-me') or {}).get('items', []) and 'changed' in pg.locator('.toast').inner_text(), (store('members/u-me'), pg.locator('.toast').inner_text()))
    ctx.close()

    gone = dict(many); gone['members/u-me'] = {'items': ['@chain-of-thought', ANN_GID] + ids[:3]}
    ctx = b.new_context(viewport={'width': 1280, 'height': 900}); pg = ctx.new_page()
    pg.add_init_script('window.__SEED = ' + json.dumps(gone) + ';' + chr(10) + STUB)
    pg.goto(URL + '#guilds'); pg.wait_for_timeout(700)
    store = lambda k: pg.evaluate(f"(()=>{{const v=window.__STORE.get({json.dumps(k)}); return v?JSON.parse(JSON.stringify(v)):null}})()")
    pg.evaluate("window.__STORE.set('guilds/u-ann', {})")  # disbanded; this tab hasn't heard yet
    pg.locator(f'#v-guilds article.guild[data-guild="{ids[3]}"] [data-gjoin]').click(); pg.wait_for_timeout(300)
    check('a guild disbanded elsewhere frees its place at once', store('members/u-me') == {'items': ['@chain-of-thought'] + ids[:4]}, store('members/u-me'))
    ctx.close()

    # Rounds 19-20: founding makes exactly one write, and never while a changed guild holds the place it needs;
    # the player sees that guild under "Guilds that changed" and can leave it there.
    ctx = b.new_context(viewport={'width': 1280, 'height': 900}); pg = ctx.new_page()
    pg.add_init_script('window.__SEED = ' + json.dumps(gone) + ';' + chr(10) + STUB)
    pg.goto(URL + '#guilds'); pg.wait_for_timeout(700)
    store = lambda k: pg.evaluate(f"(()=>{{const v=window.__STORE.get({json.dumps(k)}); return v?JSON.parse(JSON.stringify(v)):null}})()")
    pg.evaluate("window.__STORE.set('guilds/u-ann', {name:'Changed For Now', line:'', at:%d}); window.__FIRE()" % ANN_AT); pg.wait_for_timeout(300)
    w0 = pg.evaluate("window.__WRITES || 0")
    pg.fill('#gName', 'Brand New'); pg.click('#gGo'); pg.wait_for_timeout(300)
    check('founding is refused while a changed guild holds the place, and writes nothing', store('guilds/u-me') is None and store('members/u-me') == gone['members/u-me'] and pg.evaluate("window.__WRITES || 0") == w0 and 'changed' in pg.locator('.toast').inner_text(), (store('guilds/u-me'), store('members/u-me'), pg.locator('.toast').inner_text()))
    ch = pg.locator('#v-guilds [data-gchanged]')
    check('the changed guild is listed with its founder, and can be left', ch.count() == 1 and 'Ann Example' in ch.inner_text(), ch.all_inner_texts())
    check('a changed guild shows the name and line it had when joined', 'Night Shippers' in ch.inner_text() and 'Parents who build after bedtime.' in ch.inner_text(), ch.all_inner_texts())
    ch.locator('[data-gjoin]').click(); pg.wait_for_timeout(300)
    check('Leave on a changed guild drops only that entry', store('members/u-me') == {'items': ['@chain-of-thought'] + ids[:3]}, store('members/u-me'))
    w1 = pg.evaluate("window.__WRITES || 0")
    pg.fill('#gName', 'Brand New'); pg.click('#gGo'); pg.wait_for_timeout(300)
    check('then founding succeeds with a single write', (store('guilds/u-me') or {}).get('name') == 'Brand New' and pg.evaluate("window.__WRITES || 0") == w1 + 1 and store('members/u-me') == {'items': ['@chain-of-thought'] + ids[:3]}, (store('guilds/u-me'), store('members/u-me')))
    ctx.close()

    # Round 10: another tab holding the player's lease; a refounded guild under Hide; names checked fresh; idempotent join.
    ctx = b.new_context(viewport={'width': 1280, 'height': 900}); pg = ctx.new_page()
    pg.add_init_script('window.__SEED = ' + json.dumps(seed) + ';' + chr(10) + STUB)
    pg.goto(URL + '#guilds'); pg.wait_for_timeout(700)
    store = lambda k: pg.evaluate(f"(()=>{{const v=window.__STORE.get({json.dumps(k)}); return v?JSON.parse(JSON.stringify(v)):null}})()")
    # The other tab holds the lease and finishes its join while this tab waits.
    pg.evaluate(f"window.__LEASES = new Map([['members/u-me', {{holder:'other-tab', until:Date.now()+900}}]]); setTimeout(()=>window.__STORE.set('members/u-me', {{items:['{ANN_GID}']}}), 400)")
    pg.locator('#v-guilds article.guild[data-guild="@chain-of-thought"] [data-gjoin]').click(); pg.wait_for_timeout(1800)
    check('two tabs: a join waits for the other tab’s write, so neither is lost', store('members/u-me') == {'items': [ANN_GID, '@chain-of-thought']}, store('members/u-me'))
    pg.locator('#v-guilds article.guild[data-guild="@chain-of-thought"] [data-gjoin]').click(); pg.wait_for_timeout(300)  # leave
    pg.evaluate("window.__STORE.set('members/u-me', {items:['@chain-of-thought']})")  # joined in another tab, unseen here
    w = pg.evaluate('window.__WRITES')
    pg.locator('#v-guilds article.guild[data-guild="@chain-of-thought"] [data-gjoin]').click(); pg.wait_for_timeout(300)
    check('a join that is already there writes nothing', store('members/u-me') == {'items': ['@chain-of-thought']} and pg.evaluate('window.__WRITES') == w, (store('members/u-me'), w, pg.evaluate('window.__WRITES')))
    pg.evaluate(f"window.__STORE.set('guilds/u-new', {{name:'Dawn Patrol', line:'', at:{ANN_AT + 3}}})")  # another player, unseen
    pg.fill('#gName', 'dawn patrol'); pg.click('#gGo'); pg.wait_for_timeout(300)
    check('founding checks names fresh: a name another player just took is refused', store('guilds/u-me') is None and 'taken' in pg.locator('.toast').inner_text(), store('guilds/u-me'))
    ctx.close()

    hidn = dict(seed); hidn['hidden/guilds'] = {'keys': ['u-ann']}
    ctx = b.new_context(viewport={'width': 1280, 'height': 900}); pg = ctx.new_page()
    pg.add_init_script('window.__SEED = ' + json.dumps(hidn) + ';' + chr(10) + STUB)
    pg.goto(URL + '#guilds'); pg.wait_for_timeout(700)
    store = lambda k: pg.evaluate(f"(()=>{{const v=window.__STORE.get({json.dumps(k)}); return v?JSON.parse(JSON.stringify(v)):null}})()")
    pg.fill('#gName', 'NIGHT SHIPPERS'); pg.click('#gGo'); pg.wait_for_timeout(300)
    check('a hidden guild’s name is still taken', store('guilds/u-me') is None and 'taken' in pg.locator('.toast').inner_text(), store('guilds/u-me'))
    ctx.close()

    ctx = b.new_context(viewport={'width': 1280, 'height': 900}); pg = ctx.new_page()
    pg.add_init_script('window.__OWNER = true; window.__SEED = ' + json.dumps(seed) + ';' + chr(10) + STUB)
    pg.goto(URL + '#guilds'); pg.wait_for_timeout(700)
    store = lambda k: pg.evaluate(f"(()=>{{const v=window.__STORE.get({json.dumps(k)}); return v?JSON.parse(JSON.stringify(v)):null}})()")
    pg.evaluate(f"window.__STORE.set('guilds/u-ann', {{name:'Different Guild', line:'', at:{ANN_AT + 50}}})")  # refounded, unseen
    pg.locator(f'#v-guilds article.guild[data-guild="{ANN_GID}"] [data-ghide]').click(); pg.wait_for_timeout(300)
    check('owner: Hide on a guild refounded elsewhere is refused', store('hidden/guilds') is None and 'changed' in pg.locator('.toast').inner_text(), store('hidden/guilds'))
    ctx.close()

    onlyhid = dict(seed); onlyhid['hidden/guilds'] = {'keys': ['u-ann']}; onlyhid['members/u-me'] = {'items': [ANN_GID]}
    ctx = b.new_context(viewport={'width': 1280, 'height': 900}); pg = ctx.new_page()
    pg.add_init_script('window.__SEED = ' + json.dumps(onlyhid) + ';' + chr(10) + STUB)
    pg.goto(URL + '#profile'); pg.wait_for_timeout(700)
    idc = pg.locator('#v-profile .idcard').inner_text()
    check('my room counts a membership in a hidden guild', 'no guild yet' not in idc and 'Night Shippers' in idc and 'hidden' in idc.lower(), idc[-200:])
    ctx.close()

    # Round 11: Join re-reads the hide list; a failed lease fails closed; names are judged only on a fresh read.
    r11 = dict(seed); r11['guilds/u-z'] = {'name': 'Old Name', 'line': '', 'at': ANN_AT + 7}
    ctx = b.new_context(viewport={'width': 1280, 'height': 900}); pg = ctx.new_page()
    pg.add_init_script('window.__SEED = ' + json.dumps(r11) + ';' + chr(10) + STUB)
    pg.goto(URL + '#guilds'); pg.wait_for_timeout(700)
    store = lambda k: pg.evaluate(f"(()=>{{const v=window.__STORE.get({json.dumps(k)}); return v?JSON.parse(JSON.stringify(v)):null}})()")
    pg.evaluate("window.__STORE.set('hidden/guilds', {keys:['u-ann']})")  # the owner just hid it; not seen here yet
    pg.locator(f'#v-guilds article.guild[data-guild="{ANN_GID}"] [data-gjoin]').click(); pg.wait_for_timeout(300)
    check('joining a guild the owner just hid is refused', store('members/u-me') is None and 'hidden' in pg.locator('.toast').inner_text(), (store('members/u-me'), pg.locator('.toast').inner_text()))
    pg.evaluate("window.__ACQUIRE_FAIL = true")
    pg.locator('#v-guilds article.guild[data-guild="@chain-of-thought"] [data-gjoin]').click(); pg.wait_for_timeout(300)
    check('if the lease can’t be taken, nothing is written', store('members/u-me') is None and 'Try again' in pg.locator('.toast').inner_text(), store('members/u-me'))
    pg.evaluate("window.__ACQUIRE_FAIL = false; window.__STORE.set('guilds/u-z', {})")  # disbanded; not seen here yet
    pg.fill('#gName', 'Old Name'); pg.click('#gGo'); pg.wait_for_timeout(300)
    check('a name freed elsewhere can be taken, judged on a fresh read', (store('guilds/u-me') or {}).get('name') == 'Old Name', store('guilds/u-me'))
    ctx.close()

    # Round 12: a lease that runs out mid-change never writes; the hosted guild is said to come first.
    ctx = b.new_context(viewport={'width': 1280, 'height': 900}); pg = ctx.new_page()
    pg.add_init_script('window.__LEASE_MS = 6000; window.__SEED = ' + json.dumps(seed) + ';' + chr(10) + STUB)
    pg.goto(URL + '#guilds'); pg.wait_for_timeout(700)
    store = lambda k: pg.evaluate(f"(()=>{{const v=window.__STORE.get({json.dumps(k)}); return v?JSON.parse(JSON.stringify(v)):null}})()")
    check('the page says the hosted guild comes first', 'hosted guild comes first' in pg.locator('#v-guilds .lede').inner_text().lower(), pg.locator('#v-guilds .lede').inner_text())
    pg.evaluate("window.__SLOW_GET = 700")  # reads slow enough that a 6 s lease, less its 5 s margin, runs out
    pg.locator('#v-guilds article.guild[data-guild="@chain-of-thought"] [data-gjoin]').click(); pg.wait_for_timeout(4500)
    check('a lease that ran out mid-change writes nothing (slow reads)', store('members/u-me') is None and 'Try again' in pg.locator('.toast').inner_text(), (store('members/u-me'), pg.locator('.toast').inner_text()))
    pg.evaluate("window.__SLOW_GET = 0; window.__SLOW_ACQUIRE = 1500; window.__LEASES = new Map()")  # the grant reaches us late
    pg.locator('#v-guilds article.guild[data-guild="@chain-of-thought"] [data-gjoin]').click(); pg.wait_for_timeout(3000)
    check('a lease that ran out before its grant arrived writes nothing', store('members/u-me') is None, store('members/u-me'))
    ctx.close()

    # Round 14: Disband is bound to the whole guild id (time and name); hidden lists name each founder.
    ctx = b.new_context(viewport={'width': 1280, 'height': 900}); pg = ctx.new_page()
    pg.add_init_script('window.__SEED = ' + json.dumps(stale) + ';' + chr(10) + STUB)
    pg.goto(URL + '#guilds'); pg.wait_for_timeout(700)
    store = lambda k: pg.evaluate(f"(()=>{{const v=window.__STORE.get({json.dumps(k)}); return v?JSON.parse(JSON.stringify(v)):null}})()")
    pg.locator('#v-guilds article.guild', has_text='Old Guild').locator('[data-gdisband]').click(); pg.wait_for_timeout(200)
    pg.evaluate(f"window.__STORE.set('guilds/u-me', {{name:'Renamed Guild', line:'', at:{ANN_AT + 10}}})")  # same time, new name, unseen
    pg.locator('#v-guilds article.guild', has_text='Old Guild').locator('[data-gdisband]').click(); pg.wait_for_timeout(300)
    check('a stale Disband never empties a guild renamed at the same time', (store('guilds/u-me') or {}).get('name') == 'Renamed Guild' and 'changed' in pg.locator('.toast').inner_text(), store('guilds/u-me'))
    ctx.close()
    twin = dict(seed); twin['guilds/u-bob'] = {'name': 'Night Shippers', 'line': '', 'at': ANN_AT + 1}
    twin['guilds/u-bob']['name'] = 'Night\u202eShippers'  # a direction override, hand-written
    twin['hidden/guilds'] = {'keys': ['u-ann', 'u-bob']}; twin['members/u-me'] = {'items': [ANN_GID, gidof('u-bob', ANN_AT + 1, 'NightShippers')]}
    ctx = b.new_context(viewport={'width': 1280, 'height': 900}); pg = ctx.new_page()
    pg.add_init_script('window.__OWNER = true; window.__SEED = ' + json.dumps(twin) + ';' + chr(10) + STUB)
    pg.goto(URL + '#guilds'); pg.wait_for_timeout(700)
    mine_t = pg.locator('#v-guilds [data-ghidden-mine]').all_inner_texts()
    unhide_t = [li.inner_text() for li in pg.locator('#v-guilds li', has=pg.locator('[data-gunhide]')).all()]
    check('the owner\u2019s Unhide list shows the cleaned name, never hidden characters', all('\u202e' not in t for t in unhide_t) and any('NightShippers' in t for t in unhide_t), unhide_t)
    check('hidden lists show when each guild was founded', all('founded' in t and ('2026' in t or '2027' in t) for t in mine_t + unhide_t), (mine_t, unhide_t))
    check('hidden lists name each founder, so same-named guilds can be told apart', any('Ann Example' in t for t in mine_t) and any('Bob Example' in t for t in mine_t) and any('Ann Example' in t for t in unhide_t) and any('Bob Example' in t for t in unhide_t), (mine_t, unhide_t))
    pg.evaluate("location.hash='#profile'"); pg.wait_for_timeout(300)
    idc = pg.locator('#v-profile .idcard').inner_text()
    check('my room names the founder of each player guild', 'Ann Example' in idc and 'Bob Example' in idc, idc[-250:])
    ctx.close()

    # Round 16: two founders with the same display name found same-named guilds in the same minute.
    same = dict(seed); same['guilds/u-bob'] = {'name': 'Night Shippers', 'line': 'Parents who build after bedtime.', 'at': ANN_AT + 1}
    same['hidden/guilds'] = {'keys': ['u-ann', 'u-bob']}
    same['members/u-me'] = {'items': [ANN_GID, gidof('u-bob', ANN_AT + 1, 'Night Shippers', 'Parents who build after bedtime.')]}
    ctx = b.new_context(viewport={'width': 1280, 'height': 900}); pg = ctx.new_page()
    pg.add_init_script('window.__OWNER = true; window.__NAMES = {"u-bob": "Ann Example"}; window.__SEED = ' + json.dumps(same) + ';' + chr(10) + STUB)
    pg.goto(URL + '#guilds'); pg.wait_for_timeout(700)
    mine_t = pg.locator('#v-guilds [data-ghidden-mine]').all_inner_texts()
    unhide_t = [li.inner_text() for li in pg.locator('#v-guilds li', has=pg.locator('[data-gunhide]')).all()]
    tags = pg.evaluate("(t => [t['u-ann'], t['u-bob']])(Rules.founderTags(['u-ann', 'u-bob']))")
    check('same-named founders of same-named guilds can still be told apart in the hidden lists',
          len(mine_t) == 2 and len(set(mine_t)) == 2 and len(unhide_t) == 2 and len(set(unhide_t)) == 2
          and all(any(t in x for x in mine_t) and any(t in x for x in unhide_t) for t in tags), (mine_t, unhide_t, tags))
    pg.evaluate("location.hash='#profile'"); pg.wait_for_timeout(300)
    idc = pg.locator('#v-profile .idcard').inner_text()
    check('and in my room', all(t in idc for t in tags), idc[-300:])
    ctx.close()

    # A second account named "Ann Example" joins Ann's guild: the roster and the build byline tell them apart.
    ctx = b.new_context(viewport={'width': 1280, 'height': 900}); pg = ctx.new_page()
    pg.add_init_script('window.__NAMES = {"u-bob": "Ann Example"}; window.__SEED = ' + json.dumps(seed) + ';' + chr(10) + STUB)
    pg.goto(URL + '#guilds'); pg.wait_for_timeout(700)
    g = pg.locator(f'#v-guilds article.guild[data-guild="{ANN_GID}"]')
    roster = g.locator('ul.gmem li').all_inner_texts(); byline = g.locator('ul.gbuilds li b').all_inner_texts()
    ann_tag = pg.evaluate("Rules.founderTag('u-ann')")
    check('twin names: each roster entry carries its own tag', len(roster) == 2 and len({r.split(' Lv')[0] for r in roster}) == 2, roster)
    check('twin names: the build byline names the real author', len(byline) == 1 and ann_tag in byline[0], (byline, ann_tag))
    ctx.close()

    # Round 17: two founders whose short tags clash still get different labels.
    clash = dict(seed); clash.pop('guilds/u-ann'); clash.pop('members/u-bob'); clash.pop('guilds/u-bob')
    for f in ('u-1wezm37', 'u-1doevrq'):
        clash['guilds/' + f] = {'name': 'Night Shippers', 'line': '', 'at': ANN_AT}
    clash['hidden/guilds'] = {'keys': ['u-1wezm37', 'u-1doevrq']}
    clash['members/u-me'] = {'items': [gidof('u-1wezm37', ANN_AT, 'Night Shippers'), gidof('u-1doevrq', ANN_AT, 'Night Shippers')]}
    ctx = b.new_context(viewport={'width': 1280, 'height': 900}); pg = ctx.new_page()
    pg.add_init_script('window.__OWNER = true; window.__SEED = ' + json.dumps(clash) + ';' + chr(10) + STUB)
    pg.goto(URL + '#guilds'); pg.wait_for_timeout(700)
    mine_t = pg.locator('#v-guilds [data-ghidden-mine]').all_inner_texts()
    unhide_t = [li.inner_text() for li in pg.locator('#v-guilds li', has=pg.locator('[data-gunhide]')).all()]
    check('founders whose short tags clash are still told apart', len(mine_t) == 2 and len(set(mine_t)) == 2 and len(unhide_t) == 2 and len(set(unhide_t)) == 2, (mine_t, unhide_t))
    ctx.close()

    # Round 18: a founder who changes their guild for a moment can't cost a member their place by it.
    ann2 = dict(seed); ann2['members/u-me'] = {'items': [ANN_GID]}
    ctx = b.new_context(viewport={'width': 1280, 'height': 900}); pg = ctx.new_page()
    pg.add_init_script('window.__SEED = ' + json.dumps(ann2) + ';' + chr(10) + STUB)
    pg.goto(URL + '#guilds'); pg.wait_for_timeout(700)
    store = lambda k: pg.evaluate(f"(()=>{{const v=window.__STORE.get({json.dumps(k)}); return v?JSON.parse(JSON.stringify(v)):null}})()")
    orig = json.dumps(seed['guilds/u-ann'])
    pg.evaluate("window.__STORE.set('guilds/u-ann', {name:'Something Else', line:'', at:%d})" % ANN_AT)  # changed, unseen here
    pg.locator('#v-guilds article.guild[data-guild="@chain-of-thought"] [data-gjoin]').click(); pg.wait_for_timeout(300)
    pg.evaluate(f"window.__STORE.set('guilds/u-ann', {orig}); window.__FIRE()"); pg.wait_for_timeout(300)  # and changed back
    check('a guild changed for a moment and back keeps its member', store('members/u-me') == {'items': [ANN_GID, '@chain-of-thought']}, store('members/u-me'))
    pg.evaluate("window.__STORE.set('guilds/u-ann', {name:'Something Else', line:'', at:%d})" % ANN_AT)
    pg.locator('#v-guilds article.guild[data-guild="@chain-of-thought"] [data-gjoin]').click(); pg.wait_for_timeout(300)
    check('and a Leave elsewhere keeps it too', store('members/u-me') == {'items': [ANN_GID]}, store('members/u-me'))
    ctx.close()

    # Round 21: two changed entries from one founder are told apart by what each guild was.
    two = dict(seed); two['guilds/u-ann'] = {'name': 'Third Try', 'line': '', 'at': ANN_AT + 50}
    two['members/u-me'] = {'items': [ANN_GID, gidof('u-ann', ANN_AT + 9, 'Night Shippers', 'Second purpose.')]}
    ctx = b.new_context(viewport={'width': 1280, 'height': 900}); pg = ctx.new_page()
    pg.add_init_script('window.__SEED = ' + json.dumps(two) + ';' + chr(10) + STUB)
    pg.goto(URL + '#guilds'); pg.wait_for_timeout(700)
    ct = pg.locator('#v-guilds [data-gchanged]').all_inner_texts()
    check('changed entries from one founder can be told apart', len(ct) == 2 and len(set(ct)) == 2 and any('Second purpose.' in t for t in ct), ct)
    ctx.close()
    # Round 22: same founder, name and line, refounded within the minute: numbered oldest first.
    same2 = dict(two); same2['members/u-me'] = {'items': [gidof('u-ann', ANN_AT + 7, 'Night Shippers', 'Same.'), gidof('u-ann', ANN_AT + 3, 'Night Shippers', 'Same.')]}
    ctx = b.new_context(viewport={'width': 1280, 'height': 900}); pg = ctx.new_page()
    pg.add_init_script('window.__SEED = ' + json.dumps(same2) + ';' + chr(10) + STUB)
    pg.goto(URL + '#guilds'); pg.wait_for_timeout(700)
    ct = pg.locator('#v-guilds [data-gchanged]').all_inner_texts()
    check('identical-looking changed entries are numbered oldest first', len(ct) == 2 and len(set(ct)) == 2 and '2 of 2' in ct[0] and '1 of 2' in ct[1], ct)
    ctx.close()

    # A membership in a hidden guild survives a join elsewhere, so Unhide puts the member back.
    hid = dict(seed); hid['hidden/guilds'] = {'keys': ['u-ann']}; hid['members/u-me'] = {'items': [ANN_GID]}
    ctx = b.new_context(viewport={'width': 1280, 'height': 900}); pg = ctx.new_page()
    pg.add_init_script('window.__SEED = ' + json.dumps(hid) + ';\n' + STUB)
    pg.goto(URL + '#guilds'); pg.wait_for_timeout(700)
    store = lambda k: pg.evaluate(f"(()=>{{const v=window.__STORE.get({json.dumps(k)}); return v?JSON.parse(JSON.stringify(v)):null}})()")
    pg.locator('#v-guilds article.guild[data-guild="@chain-of-thought"] [data-gjoin]').click(); pg.wait_for_timeout(300)
    check('joining keeps my membership in a hidden guild', store('members/u-me') == {'items': [ANN_GID, '@chain-of-thought']}, store('members/u-me'))
    hl = pg.locator('#v-guilds [data-ghidden-mine]')
    check('a member sees the hidden guild they are in, with Leave', hl.count() == 1 and 'Night Shippers' in hl.inner_text() and hl.locator('[data-gjoin][data-on="0"]').count() == 1, hl.count())
    hl.locator('[data-gjoin]').click(); pg.wait_for_timeout(300)
    check('leaving a hidden guild frees its place', store('members/u-me') == {'items': ['@chain-of-thought']}, store('members/u-me'))
    ctx.close()

    # Signed out: the hosted guild shows, nothing can be joined.
    ctx = b.new_context(viewport={'width': 1280, 'height': 900}); pg = ctx.new_page()
    pg.goto(URL + '#guilds'); pg.wait_for_timeout(400)
    check('signed out: hosted guild shown, no join or found', pg.locator('#v-guilds article.guild').count() == 1 and pg.locator('#v-guilds [data-gjoin]').count() == 0 and pg.locator('#gName').count() == 0 and 'signed in' in pg.locator('#v-guilds').inner_text())
    ctx.close(); b.close()

failed = [k for k, v in results.items() if not v]
print(f'\n{len(results) - len(failed)}/{len(results)} passed')
sys.exit(1 if failed else 0)
