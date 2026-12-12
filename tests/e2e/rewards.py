"""Wardrobe collection, previews, favorite presets and user isolation."""
import json
import os
from pathlib import Path
from playwright.sync_api import expect, sync_playwright

HERE = Path(__file__).resolve().parent
GAME = (HERE.parents[1] / 'web/dist/index.html').read_text(encoding='utf-8')
STUB = (HERE / 'stub.js').read_text(encoding='utf-8')
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.getenv('CHROME','/usr/bin/chromium'),
                                chromium_sandbox=os.getenv('CHROME_SANDBOX','1') != '0')
    errors = []

    def visit(width, quests=None):
        page = browser.new_page(viewport={'width':width,'height':850},reduced_motion='reduce')
        page.set_default_timeout(10000)
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.route('**/*', lambda r:r.fulfill(content_type='text/html; charset=utf-8',body=GAME))
        if quests is not None:
            records = {'data/users/u-me/'+q:dict(questId=q,tier='judged',verdict='pass',at=1750000000000+i)
                       for i,q in enumerate(quests)}
            page.add_init_script('window.__SEED='+json.dumps(records)+';\n'+STUB)
        page.goto('https://game.test/practice.html#profile')
        if quests is not None:
            page.wait_for_function('S.live')
        page.click('#journalBtn')
        page.click('[data-book=gear]')
        return page

    page=visit(320)
    page.select_option('#gearFilter','got')
    expect(page.locator('[data-gear]')).to_have_count(0)
    page.select_option('#gearFilter','hat')
    page.locator('[data-gear]',has_text='Miso hood').click()
    expect(page.locator('#rewardDetails')).to_contain_text('Make Someone a Gift')
    assert page.evaluate('dlg.scrollWidth <= dlg.clientWidth')
    page.click('[data-try]')
    assert page.is_disabled('#wear')
    page.click('.rack summary')
    assert page.is_disabled('#pinLook')
    page.click('#undoLook')
    page.click('#surpriseLook')
    assert page.is_enabled('#wear')
    page.click('#pinLook')
    expect(page.locator('[data-look]')).to_have_count(1)
    assert page.evaluate("Wardrobe.party()[0].look.outfit===0")
    assert page.evaluate('S.subs.length===0')
    page.reload()
    page.click('.room-tailor')
    page.click('.rack summary')
    page.click('[data-look]')
    assert page.get_attribute('[data-choice="1"][data-slot=outfit]','aria-pressed')=='true'
    page.click('[data-forget]')
    assert not page.evaluate("localStorage.getItem('bq-rack:local')")
    print('PASS locked preview, shuffle, local favorites, reload and removal')
    page.close()

    page=visit(1024,['m1','sq-map','sq-almanac','sq-garden','sq-recipe','sq-thanks','sq-gift'])
    xp=page.evaluate('derive(S.subs).xp')
    page.select_option('#gearFilter','got')
    expect(page.locator('[data-gear]')).to_have_count(7)
    page.locator('[data-gear]',has_text='Four Seasons').click()
    page.locator('#dlg').screenshot(path='/tmp/bq-unlocks.png')
    page.click('[data-try]')
    page.click('[data-tailor=hat]')
    page.click('[data-slot=hat][data-choice="9"]')
    page.click('.rack summary')
    page.click('#pinLook')
    page.click('[data-slot=member][data-choice="1"]')
    page.click('[data-look]')
    page.click('#wear')
    expect(page.locator('#fitNote')).to_contain_text('Saved')
    look=page.evaluate('Wardrobe.party()[1].look')
    assert look['outfit']==9 and look['hat']==9
    assert page.evaluate('Wardrobe.party()[0].look.outfit===0')
    assert page.evaluate('derive(S.subs).xp')==xp
    assert page.evaluate("JSON.parse(localStorage.getItem('bq-rack:user:u-me')).every(s=>/^BQ1-/.test(s))")
    page.evaluate("S.uid='other'; Wardrobe.receive('other',[]); Wardrobe.open()")
    assert not page.locator('[data-look]').count()
    assert not errors,errors
    print('PASS journal catalog, side-quest looks, character and account isolation')
    browser.close()
