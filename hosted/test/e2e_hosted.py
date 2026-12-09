"""End-to-end check of the hosted game against a real local Worker (workerd), not the in-memory stub.

Start the Worker first, with hosted/.dev.vars holding DEV_LOGIN=1, ADA_FAKE=1 and OWNERS=dev:boss:
    cd hosted && npm run dev        # serves http://127.0.0.1:8787 by default
    BQ_URL=http://127.0.0.1:8787 python3 hosted/test/e2e_hosted.py
Asserts values, not shapes. ADA_FAKE passes every submission, so this checks the plumbing, not Ada.
"""
import os, sys, uuid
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

    def player(who, name):
        ctx = b.new_context(viewport={'width': 1280, 'height': 900}); pg = ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.on('console', lambda m: errs.append('CSP: ' + m.text) if 'Content Security Policy' in m.text else None)
        pg.goto(f'{URL}/auth/dev?as={who}-{RUN}&name={name}'); pg.wait_for_timeout(2500)
        return pg, errs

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

    bob.get_by_role('button', name='Sign out').click(); bob.wait_for_timeout(1500)
    check('the Sign out button signs out (same-origin form post)', bob.locator('#world').count() == 0 and 'Builder Quest' in bob.content())
    cat, cat_errs = player('cat', 'Cat%20Example')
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
    check('no page errors and no blocked content (CSP)', not ann_errs and not bob_errs and not cat_errs and not dan_errs, (ann_errs + bob_errs + cat_errs + dan_errs)[:3])
    b.close()

failed = [k for k, v in results.items() if not v]
print(f'{len(results) - len(failed)}/{len(results)} passed')
sys.exit(1 if failed else 0)
