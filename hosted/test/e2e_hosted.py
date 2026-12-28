"""End-to-end check of the hosted game against a real local Worker (workerd), not the in-memory stub.

Start the Worker first, with hosted/.dev.vars holding DEV_LOGIN=1, ADA_FAKE=1 and OWNERS=dev:boss, and its console
going to a file (the email sign-in check reads the link the Worker prints there):
    cd hosted && npm run dev > .dev.log 2>&1      # serves http://127.0.0.1:8787 by default
    BQ_URL=http://127.0.0.1:8787 BQ_DEV_LOG=hosted/.dev.log python3 hosted/test/e2e_hosted.py
Asserts values, not shapes. ADA_FAKE passes every submission, so this checks the plumbing, not Ada.
"""
import os, re, sys, time, uuid
from playwright.sync_api import sync_playwright

URL = os.environ.get('BQ_URL', 'http://127.0.0.1:8787').rstrip('/')
CHROME = os.environ.get('CHROME', r"C:\Program Files\Google\Chrome\Application\chrome.exe")
RUN = uuid.uuid4().hex[:6]
results = {}
def check(name, cond, detail=''):
    results[name] = bool(cond)
    print(('PASS ' if cond else 'FAIL ') + name + (f'  [{detail}]' if detail and not cond else ''))

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CHROME, headless=True, chromium_sandbox=os.environ.get('CHROME_SANDBOX', '1') != '0')

    # Signed out: the landing page, not the game.
    anon = b.new_context().new_page()
    anon.goto(URL + '/')
    check('signed out, / is the landing page with a sign-in button', anon.locator('a.btn, button.btn').count() >= 1 and 'Builder Quest' in anon.content())
    check('signed out, the game is not served', anon.locator('#world').count() == 0)

    anon.evaluate("document.fonts.ready")
    check('the town illustration and local display face load', anon.evaluate('''() =>
        document.querySelector('.landscape img').naturalWidth > 0 &&
        [...document.fonts].some(f => f.family === 'Pixelify' && f.status === 'loaded')'''))
    anon.set_viewport_size({'width': 320, 'height': 640})
    check('the sign-in screen fits narrow phones', anon.evaluate('document.documentElement.scrollWidth <= innerWidth'))

    def player(who, name, pending_identity=None):
        ctx = b.new_context(viewport={'width': 1280, 'height': 900}); pg = ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.on('console', lambda m: errs.append('CSP: ' + m.text) if 'Content Security Policy' in m.text else None)
        if pending_identity is not None:
            pg.route('**/api/me', lambda route: pending_identity.append(route), times=1)
        pg.goto(f'{URL}/auth/dev?as={who}-{RUN}&name={name}'); pg.wait_for_timeout(2500)
        return pg, errs

    def save_wardrobe(pg, who):
        pg.click('#wardrobeBtn')
        pg.click('[data-tailor=detail]')
        pg.click('[data-slot=detail][data-choice="2"]')
        pg.click('[data-slot=mood][data-choice="1"]')
        pg.click('[data-tailor=outfit]')
        pg.click('[data-slot="dye"][data-choice="2"]')
        pg.click('.rack summary')
        pg.click('#pinLook')
        pg.locator('#outfitRack [data-look]').wait_for()
        pg.click('#wear')
        pg.locator('#fitNote').filter(has_text='Saved to your account').wait_for()
        key = pg.evaluate("async () => 'bq-wardrobe:user:' + await (await claude.use('user')).id()")
        check(f"{who} saves a character look under their own account",
              pg.evaluate("key => JSON.parse(localStorage.getItem(key))?.[0]?.dye === 2", key))
        pg.click('#dlgX')
        return key

    # Download a real sticker and explicitly keep it without saving any wardrobe changes.
    def seed_gallery(pg):
        pg.click('#wardrobeBtn')
        with pg.expect_download() as export:
            pg.click('#sticker')
        assert export.value.suggested_filename == 'builder-quest-character.png'
        pin = pg.locator('.pin-print button')
        pin.click()
        pin.filter(has_text='View gallery').click()
        pg.locator('[data-print]').wait_for()
        pg.locator('#gallery .x').click()
        pg.click('#dlgX')
        return pg.evaluate("'bq-gallery:user:' + S.uid")

    def decorate_room(pg):
        pg.evaluate("location.hash='profile'")
        pg.click('#homeEdit')
        pg.select_option('[data-room=theme]', '2')
        pg.click('#homeKeep')
        pg.locator('#homeStatus').filter(has_text='Room saved').wait_for()
        key = pg.evaluate("'bq-room:user:' + S.uid")
        assert pg.evaluate('key => JSON.parse(localStorage.getItem(key)).theme === 2', key)
        pg.evaluate("location.hash='map'")
        pg.locator('#homeRoom').wait_for(state='hidden')
        return key

    def has_gallery(pg, key):
        return pg.evaluate('''async key => [
            localStorage.getItem(key) !== null,
            (await indexedDB.databases()).some(db => db.name === key)
        ]''', key)

    ann, ann_errs = player('ann', 'Ann%20Example')
    check('signed in, the game loads', ann.locator('#world').count() == 1)
    check('the runtime is ours (no sample capability)', ann.evaluate("(async()=>await claude.use('sample'))()") is None)

    # Pass Name Your Town through the server judge.
    ann.locator('.node.open', has_text='Name Your Town').click(); ann.wait_for_timeout(400)
    ann.fill('#ev', 'My town is Lanternfall. Welcome, traveller: our streetlamps hum and the bakery never closes.')
    ann.click('#go'); ann.wait_for_timeout(2500)
    body = ann.locator('body').inner_text()
    check('the server judge answered with a pass', 'Local test judge' in body, body[:300])

    # Reload: progress came back from the server, not the page.
    ann.reload(); ann.wait_for_timeout(3000)
    check('after a reload the badge is still earned', ann.evaluate("(async()=>{const db=await claude.use('db');const id=await (await claude.use('user')).id();return (await db.doc('players/'+id).get()).data()?.badges||[]})()") == ['m1'])

    ann_look = save_wardrobe(ann, 'Ann')

    # Another player sees Ann on the Players list, by name.
    bob, bob_errs = player('bob', 'Bob%20Example')
    bob.wait_for_timeout(1500)
    names = bob.evaluate("(async()=>{const db=await claude.use('db');return await Promise.race([new Promise(r=>db.collection('players').onSnapshot(s=>r(s.docs.map(d=>d.id)))), new Promise(r=>setTimeout(()=>r(['TIMEOUT']),10000))])})()")
    profiles = bob.evaluate("(async(ids)=>await (await claude.use('user')).profiles(ids))(arguments[0])".replace('arguments[0]', repr(names)))
    check("Bob sees Ann's player record and her name", any(v.get('name') == 'Ann Example' for v in profiles.values()), str(profiles)[:200])
    me_bob = bob.evaluate("(async()=>await (await claude.use('user')).id())()")
    target = [n for n in names if n != me_bob]
    forged = bob.evaluate("(async(t)=>{const db=await claude.use('db');try{await db.doc('players/'+t).set({xp:9999});return 'written'}catch(e){return e.code}})(%r)" % target[0]) if target else 'no target'
    check("Bob cannot overwrite Ann's player record", forged == 'not_granted', forged)

    bob_look = save_wardrobe(bob, 'Bob')
    bob.locator('.node.open', has_text='Name Your Town').click()
    bob.fill('#ev', 'A work in progress')
    bob.keyboard.press('Escape')
    bob.once('dialog', lambda dialog: dialog.dismiss())
    bob.get_by_role('button', name='Sign out').click()
    check('sign-out can be cancelled to keep a draft', bob.evaluate('questDrafts().length') == 1)
    check('cancelling sign-out keeps the wardrobe', bob.evaluate('key => !!localStorage.getItem(key)', bob_look))
    bob.once('dialog', lambda dialog: dialog.accept())
    bob.get_by_role('button', name='Sign out').click(); bob.wait_for_timeout(1500)
    check('the Sign out button signs out (same-origin form post)', bob.locator('#world').count() == 0 and 'Builder Quest' in bob.content())
    check('sign-out clears the wardrobe cache', bob.evaluate('key => localStorage.getItem(key) === null', bob_look))
    # A new browser has no local copy. The builder's look must arrive with Bob's private journal.
    pending = []
    fresh, fresh_errs = player('bob', 'Bob%20Example', pending)
    fresh.locator('#nextCard [data-q]').click()
    check('a slow sign-in cannot open an editor before draft saving is ready',
          fresh.locator('dialog[open]').count() == 0 and
          fresh.locator('.toast', has_text='Loading your progress').is_visible())
    warnings = []
    fresh.once('dialog', lambda dialog: (warnings.append(dialog.message), dialog.dismiss()))
    fresh.get_by_role('button', name='Sign out').click()
    check('sign-out warns about local work even while identity is loading',
          warnings and 'drafts' in warnings[0])
    pending.pop().continue_()
    # With routing enabled, wait_for_function's eval conflicts with the Worker's CSP.
    deadline = time.monotonic() + 20
    while not fresh.evaluate('S.live') and time.monotonic() < deadline:
        fresh.wait_for_timeout(100)
    check('a fresh browser restores the builder from the private wardrobe-0 document',
          fresh.evaluate('''async uid => {
            if (S.uid !== uid || localStorage.getItem('bq-wardrobe:user:' + uid) !== null) return false;
            const doc = await S.db.doc('data/users/' + uid + '/wardrobe-0').get();
            return doc.exists && doc.data().kind === 'wardrobe' && doc.data().look.dye === 2
                && Wardrobe.party()[0].look.dye === doc.data().look.dye
                && Wardrobe.party()[0].look.detail === 2 && Wardrobe.party()[0].look.mood === 1;
          }''', me_bob))
    # Small screens keep account actions in a keyboard-accessible header dialog.
    fresh.set_viewport_size({'width': 320, 'height': 640})
    account = fresh.get_by_role('button', name='Account', exact=True)
    account.wait_for()
    sign_out = fresh.get_by_role('button', name='Sign out')
    check('no floating account controls cover the game on phones', not sign_out.is_visible()
          and fresh.evaluate('document.documentElement.scrollWidth <= innerWidth'))
    account.press('Enter')
    check('account dialog identifies the signed-in player',
          'Bob Example' in fresh.get_by_role('dialog', name='Account').inner_text())
    fresh.get_by_role('button', name='My data').click()
    check('My data opens on its own', fresh.locator('dialog[open]').count() == 1 and
          fresh.get_by_role('button', name='Download my data').is_visible())
    fresh.keyboard.press('Escape')
    check('Escape returns focus to the account button', account.evaluate('b => document.activeElement === b'))
    account.click()
    fresh.set_viewport_size({'width': 1280, 'height': 900})
    account.wait_for(state='hidden')
    check('resizing back to desktop restores the actions once', sign_out.count() == 1 and
          sign_out.is_visible() and fresh.locator('dialog[open]').count() == 0)
    fresh.set_viewport_size({'width': 390, 'height': 844})
    gallery = seed_gallery(fresh)
    account.click()
    prompts = []
    fresh.once('dialog', lambda dialog: (prompts.append(dialog.message), dialog.dismiss()))
    sign_out.click()
    check('a gallery alone triggers a sign-out warning and cancelling keeps it', prompts and
          'gallery' in prompts[0] and has_gallery(fresh, gallery) == [True, True])
    fresh.keyboard.press("Escape")
    room_key = decorate_room(fresh)
    account.click()
    fresh.once('dialog', lambda dialog: dialog.accept())
    sign_out.click()
    fresh.locator('body.landing').wait_for()
    check('mobile sign-out clears gallery and marker', has_gallery(fresh, gallery) == [False, False])
    check('mobile sign-out clears the decorated room', fresh.evaluate('key => localStorage.getItem(key) === null', room_key))
    fresh.context.close()
    bob_errs.extend(fresh_errs)

    cat, cat_errs = player('cat', 'Cat%20Example')
    cat_look = save_wardrobe(cat, 'Cat')
    cat.locator('.node.open', has_text='Name Your Town').click()
    cat.fill('#ev', 'A local draft')
    cat.locator('dialog[open] [data-bookmark="m1"]').click()
    cat.keyboard.press('Escape')
    check('there is local work to remove', cat.evaluate("questDrafts().length === 1 && savedQuests().has('m1')"))
    cat_gallery = seed_gallery(cat)
    cat_room = decorate_room(cat)
    cat.get_by_role('button', name='My data').click(); cat.wait_for_timeout(300)
    with cat.expect_download() as dl:
        cat.get_by_role('button', name='Download my data').click()
    import json as _json
    got = _json.loads(open(dl.value.path(), encoding='utf-8').read())
    check('My data downloads my account as JSON', got.get('account', {}).get('name') == 'Cat Example', str(got)[:200])
    cat.get_by_role('button', name='Delete my account').click(); cat.wait_for_timeout(300)
    check('deleting asks for the typed confirmation first', cat.locator('#world').count() == 1 and 'Type' in cat.locator('dialog[open]').inner_text())
    cat.locator('dialog[open] input').fill('delete my account')
    cat.get_by_role('button', name='Delete my account').click(); cat.wait_for_timeout(2000)
    check('deleting the account signs out to the landing page', cat.locator('#world').count() == 0 and 'Builder Quest' in cat.content())
    check('account deletion clears drafts and bookmarks', cat.evaluate('''() =>
        !Object.keys(localStorage).some(k => k.startsWith('bq-draft:') || k.startsWith('bq-saved:'))'''))
    check('deletion clears the room', cat.evaluate('key => localStorage.getItem(key) === null', cat_room))
    check('deletion clears gallery and marker', has_gallery(cat, cat_gallery) == [False, False])
    check('deletion clears favorite looks', cat.evaluate("key => localStorage.getItem(key) === null", cat_look.replace('bq-wardrobe:','bq-rack:')))
    check('deletion clears the wardrobe', cat.evaluate('key => localStorage.getItem(key) === null', cat_look))
    check("other players' sign-out and deletion preserve Ann's wardrobe on her browser",
          ann.evaluate("key => JSON.parse(localStorage.getItem(key))?.[0]?.dye === 2", ann_look))

    # The hosted connector: a token made in the game plays as this player at /mcp, and the game shows the verdict.
    import urllib.request, urllib.error
    def mcp(token, msg):
        req = urllib.request.Request(URL + '/mcp', data=_json.dumps(msg).encode(), method='POST', headers={'content-type': 'application/json', 'accept': 'application/json, text/event-stream', 'mcp-protocol-version': '2025-11-25', 'authorization': 'Bearer ' + token})
        try:
            with urllib.request.urlopen(req) as r: return r.status, _json.loads(r.read() or b'null')
        except urllib.error.HTTPError as e: return e.code, None
    dan, dan_errs = player('dan', 'Dan%20Example')
    dan.get_by_role('button', name='AI assistant').click(); dan.wait_for_timeout(500)
    dan.get_by_role('button', name='Make a token').click(); dan.wait_for_timeout(800)
    setup = dan.locator('dialog[open] textarea').input_value()
    import re as _re
    tok = (_re.search(r'Bearer (bqc_[A-Za-z0-9_-]{43})', setup) or [None, ''])[1]
    check('AI assistant shows a new token once, with the /mcp URL', bool(tok) and URL + '/mcp' in setup, setup[:120])
    st, init = mcp(tok, {'jsonrpc': '2.0', 'id': 1, 'method': 'initialize', 'params': {'protocolVersion': '2025-11-25', 'capabilities': {}, 'clientInfo': {'name': 'e2e', 'version': '0'}}})
    check('the real Worker answers initialize at /mcp', st == 200 and init['result']['protocolVersion'] == '2025-11-25', str(init)[:200])
    st, sub = mcp(tok, {'jsonrpc': '2.0', 'id': 2, 'method': 'tools/call', 'params': {'name': 'submit_work', 'arguments': {'quest_id': 'm1', 'what_you_made': 'My town is Dunmore, and its sign says welcome to every traveller.'}}})
    check('submit_work through the connector passes (fake judge)', st == 200 and 'PASSED' in sub['result']['content'][0]['text'], str(sub)[:200])
    dan.get_by_role('button', name='Close').click(); dan.reload(); dan.wait_for_timeout(3000)
    check("the game shows the connector's pass on the player's own map", dan.locator('.node.done', has_text='Name Your Town').count() == 1)
    dan.get_by_role('button', name='AI assistant').click(); dan.wait_for_timeout(500)
    dan.get_by_role('button', name='Revoke token').click(); dan.wait_for_timeout(800)
    check('a revoked token is refused at /mcp', mcp(tok, {'jsonrpc': '2.0', 'id': 3, 'method': 'tools/list'})[0] == 401)

    # Email sign-in in a real browser: ask for a link, open the link the Worker printed, press Sign in.
    # Chrome's own Origin header has to pass the server's check, which no unit test can show.
    log_path = os.environ.get('BQ_DEV_LOG', '')
    check("BQ_DEV_LOG names the dev server's console log", os.path.isfile(log_path), log_path)
    em_ctx = b.new_context(); em = em_ctx.new_page(); em_errs = []
    em.on('pageerror', lambda e: em_errs.append(str(e)))
    em.on('console', lambda m: em_errs.append('CSP: ' + m.text) if 'Content Security Policy' in m.text else None)
    seen = os.path.getsize(log_path) if os.path.isfile(log_path) else 0
    em.goto(URL + '/'); em.fill('#email', f'e2e-{RUN}@example.com')
    em.get_by_role('button', name='Email me a sign-in link').click(); em.wait_for_load_state()
    check('asking for a link answers "Check your email"', 'Check your email' in em.content())
    link = None
    for _ in range(40):
        if os.path.isfile(log_path):
            with open(log_path, 'rb') as f:
                f.seek(seen); found = re.findall(r'(https?://\S+/auth/email/link#t=[A-Za-z0-9_-]{43})', f.read().decode('utf-8', 'replace'))
            if found: link = found[-1]; break
        time.sleep(0.25)
    check('the dev server printed the sign-in link', link, log_path)
    if link:
        em.goto(link); em.wait_for_timeout(300)
        check('the link page drops the token from the address bar', '#t=' not in em.url, em.url)
        em.fill('#name', 'Email Tester')
        em.get_by_role('button', name='Sign in').click(); em.wait_for_timeout(2500)
        check('Sign in on the link page signs in (Chrome sends our Origin)', em.locator('#world').count() == 1, em.content()[:300])
        who = em.evaluate("(async()=>await (await fetch('/api/me')).json())()")
        check('the chosen name, with a tag', re.fullmatch(r'Email Tester #[0-9a-f]{6}', str(who.get('name'))), str(who))
        em2 = em_ctx.new_page(); em2.goto(link); em2.wait_for_timeout(300)
        em2.get_by_role('button', name='Sign in').click(); em2.wait_for_timeout(800)
        check('the same link does not work twice', 'expired' in em2.content())

    # Suspension: the owner suspends Eve from the Beta view; Eve sees a plain notice and can't save; Ann no longer
    # sees Eve's Square post; Unsuspend in the Beta view puts it all back.
    eve, eve_errs = player('eve', 'Eve%20Example')
    eve_id = eve.evaluate("(async()=>await (await claude.use('user')).id())()")
    eve.evaluate("(async(id)=>{const db=await claude.use('db');await db.doc('square/'+id).set({items:[{id:'p1',caption:'eve post'}]})})(%r)" % eve_id)
    boss_ctx = b.new_context(viewport={'width': 1280, 'height': 900}); boss = boss_ctx.new_page(); boss_errs = []
    boss.on('pageerror', lambda e: boss_errs.append(str(e)))
    boss.goto(f'{URL}/auth/dev?as=boss&name=Boss'); boss.wait_for_timeout(2500)
    boss.goto(URL + '/#beta'); boss.wait_for_timeout(2500)
    check('the Beta view has the suspension list', boss.locator('#betaSuspend').count() == 1 and 'Nobody is suspended' in boss.locator('#betaSuspend').inner_text(), boss.locator('#v-beta').inner_text()[:300])
    boss.select_option('#suspendWho', eve_id); boss.fill('#suspendWhy', 'e2e <b>test</b>')
    boss.locator('#betaSuspend [data-suspend]').click(); boss.wait_for_timeout(1500)
    listed = boss.locator('#betaSuspend').inner_text()
    check('the suspended player is listed with the reason, as text', 'Eve Example' in listed and 'e2e <b>test</b>' in listed, listed[:300])
    eve.reload(); eve.wait_for_timeout(2500)
    note = eve.locator('#bqSuspended')
    check('a suspended player sees a plain notice with the reason', note.count() == 1 and 'suspended' in note.inner_text() and 'e2e <b>test</b>' in note.inner_text())
    refused = eve.evaluate("(async(id)=>{const db=await claude.use('db');try{await db.doc('square/'+id).set({items:[]});return 'written'}catch(e){return e.code}})(%r)" % eve_id)
    check("a suspended player's save is refused", refused == 'suspended', refused)
    seen = ann.evaluate("(async()=>{const db=await claude.use('db');return (await db.collection('square').get()).docs.map(d=>d.id)})()")
    check("others no longer see a suspended player's post", eve_id not in seen, str(seen))
    boss.locator('#betaSuspend [data-unsuspend]').first.click(); boss.wait_for_timeout(1500)
    check('Unsuspend empties the list', 'Nobody is suspended' in boss.locator('#betaSuspend').inner_text())
    seen = ann.evaluate("(async()=>{const db=await claude.use('db');return (await db.collection('square').get()).docs.map(d=>d.id)})()")
    check("after Unsuspend the post is back", eve_id in seen, str(seen))
    eve.reload(); eve.wait_for_timeout(2500)
    check('after Unsuspend the notice is gone', eve.locator('#bqSuspended').count() == 0)

    check('no page errors and no blocked content (CSP)', not ann_errs and not bob_errs and not cat_errs and not em_errs and not dan_errs and not eve_errs and not boss_errs, (ann_errs + bob_errs + cat_errs + dan_errs + em_errs + eve_errs + boss_errs)[:3])
    b.close()

failed = [k for k, v in results.items() if not v]
print(f'{len(results) - len(failed)}/{len(results)} passed')
sys.exit(1 if failed else 0)
