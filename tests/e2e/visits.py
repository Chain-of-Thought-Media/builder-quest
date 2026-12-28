"""A town visit uses only the public cohort and moderated feed already on the page."""
import json
import os
from pathlib import Path

from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
GAME = (HERE.parents[1] / 'web/dist/index.html').read_text(encoding='utf-8')
STUB = (HERE / 'stub.js').read_text(encoding='utf-8')
SHOTS = HERE / 'shots'
SHOTS.mkdir(exist_ok=True)
SECRET = 'NEVER_SHARED'
SEED = {
    'data/users/u-me/town': dict(kind='town', name=SECRET, tool=SECRET),
    'data/users/u-ann/town': dict(kind='town', name=SECRET, tool=SECRET),
    'players/u-me': dict(badges=['m1']),
    'players/u-ann': dict(id='u-me', badges=['m1','w1','w2','w1','w4','bogus',None],
                          level=4, town=SECRET, tool=SECRET, journal=SECRET),
    'players/u-bob': dict(badges=None),
    'square/u-ann': dict(items=[
        dict(id='one', questId='w1', at=3, caption='<i>My villager</i>', link='https://example.com/first'),
        dict(id='two', questId='w1', at=2, caption='Another post', link='javascript:alert(0)'),
        dict(id='three', questId='w1', at=1, caption=SECRET),
        dict(id='four', questId='w3', at=4, caption=SECRET),
    ]),
    'hidden/square': dict(keys=['u-ann:three']),
}
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.getenv('CHROME','/usr/bin/chromium'),
                                chromium_sandbox=os.getenv('CHROME_SANDBOX','1') != '0')
    errors = []
    page = browser.new_page(viewport={'width': 1300, 'height': 910}, reduced_motion='reduce')
    page.on('pageerror', lambda err: errors.append(str(err)))
    page.route('**/*', lambda r: r.fulfill(content_type='text/html; charset=utf-8', body=GAME)
               if r.request.resource_type == 'document' else r.abort())
    page.add_init_script('window.__SEED=' + json.dumps(SEED) + '; window.__HOLD_SNAP="hidden/square";' + STUB)
    page.set_default_timeout(6000)
    page.goto('https://game.test/#players')
    page.wait_for_function('S.live && S.names["u-ann"] && S.squareDocs.length')
    page.wait_for_timeout(300)
    # Make new data access visible even if a feature catches errors or does not change the data.
    page.evaluate("""() => {
      window.calls = [];
      for(const k of ['db','user']){
        S[k]=new Proxy(S[k],{get(target,prop){calls.push(String(prop)); return target[prop]}});
      }
    }""")
    assert not page.locator('[data-visit="u-me"], .sample [data-visit]').count()
    trigger = page.locator('[data-visit="u-ann"]')
    trigger.click()
    visit = page.locator('.visit-town')
    assert 'Ann Example' in visit.inner_text()
    assert '3 badges' in visit.inner_text().lower()
    assert visit.locator('.district[data-t=writer].st2').count() == 1
    assert visit.locator('.district[data-t=maker].st1').count() == 1
    assert visit.locator('.visit-badge').count() == 2
    assert not visit.locator('[data-q],[data-go],.gate-sign,.tool-sign,textarea,animateMotion').count()
    assert SECRET not in visit.inner_html()
    assert not visit.locator('.visit-share').count()
    page.evaluate('__FIRE("hidden/square")')
    visit.locator('.visit-share').first.wait_for()
    assert '<i>My villager</i>' in visit.inner_text() and not visit.locator('.visit-share i').count()
    assert SECRET not in visit.inner_html()
    assert visit.locator('a').count() == 1
    assert visit.locator('a').get_attribute('href') == 'https://example.com/first'
    visit.screenshot(path=SHOTS / 'visit.png')
    page.evaluate('__STORE.set("hidden/square",{keys:["u-ann:three","u-ann:one"]}); __FIRE("hidden/square")')
    visit.locator('a').wait_for(state='detached')
    assert 'Another post' in visit.inner_text()
    page.evaluate('__FAIL_SNAP("hidden/square")')
    visit.locator('.visit-share').first.wait_for(state='detached')
    visit.locator('[data-visit-track=maker]').click()
    assert 'Town Founder' in visit.inner_text()
    page.set_viewport_size({'width': 360, 'height': 740})
    page.wait_for_timeout(400)  # let the game finish its debounced resize render
    visit.get_by_role('button',name='Previous district').click()
    assert 'The Stage' in visit.locator('.visit-nav').inner_text()
    assert visit.evaluate('(el)=>el.scrollWidth<=el.clientWidth')
    assert visit.locator('.world').evaluate('el=>el.scrollLeft>0')
    visit.get_by_role('button',name='Next district').click()
    visit.screenshot(path=SHOTS / 'visit-phone.png')
    page.keyboard.press('Escape')
    visit.wait_for(state='detached')
    page.wait_for_function('document.activeElement.dataset.visit==="u-ann"')
    assert page.evaluate('!S.sample && location.hash==="#players" && calls.length===0'), page.evaluate('calls')
    page.locator('[data-visit="u-bob"]').click()
    assert 'under construction' in visit.inner_text()
    page.evaluate('__STORE.delete("players/u-bob"); __FIRE("players")')
    visit.wait_for(state='detached')
    assert not errors, errors
    browser.close()
    print('PASS public town visits, read-only navigation, moderation, privacy, and phone layout')
