"""Gallery consent, account boundaries, download fidelity and storage failures."""
import os
from pathlib import Path
from playwright.sync_api import expect, sync_playwright

HERE = Path(__file__).resolve().parent
GAME = (HERE.parents[1] / 'web/dist/index.html').read_text(encoding='utf-8')
URL = 'https://game.test/practice.html'
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.getenv('CHROME','/usr/bin/chromium'),
                                chromium_sandbox=os.getenv('CHROME_SANDBOX','1') != '0')
    page = browser.new_page(viewport={'width': 360, 'height': 760})
    page.set_default_timeout(15000)
    errors = []
    page.on('pageerror', lambda err: errors.append(str(err)))
    page.route('**/*', lambda r: r.fulfill(content_type='text/html; charset=utf-8', body=GAME)
               if r.request.url.startswith(URL) else r.abort())
    page.goto(URL)
    page.click('#nextCard [data-q]')
    sign = 'Welcome to Windlight. Our roofs glow when the bakery opens.'
    page.fill('#ev', sign)
    with page.expect_download() as dl:
        page.click('#savePostcard')
    png = dl.value.path().read_bytes()
    assert not page.evaluate("localStorage.getItem('bq-gallery:local')")
    pin = page.locator('.pin-print button')
    pin.click()
    expect(pin).to_have_text('View gallery')
    pin.click()
    tile = page.locator('[data-print]')
    expect(tile).to_have_count(1)
    assert page.evaluate("document.querySelector('#gallery').scrollWidth <= document.querySelector('#gallery').clientWidth")
    page.screenshot(path='/tmp/bq-gallery.png')
    page.click('#composePoster')
    save = page.locator('#savePoster')
    assert save.is_disabled()
    page.click('.poster-picks button')
    page.fill('#posterTitle','Evenings at Windlight')
    page.select_option('#posterPaper',label='Midnight')
    expect(save).to_be_enabled()
    assert page.evaluate("document.querySelector('#gallery').scrollWidth <= document.querySelector('#gallery').clientWidth")
    with page.expect_download() as poster:
        save.click()
    poster.value.save_as('/tmp/bq-poster.png')
    result = poster.value.path().read_bytes()
    assert int.from_bytes(result[16:20],'big') == 1600
    page.click('.poster-picks button')
    assert save.is_disabled()
    page.click('#leavePoster')
    assert page.evaluate("document.activeElement.id==='composePoster'")
    print('PASS opt-in collection, paper choice, title and poster PNG')
    tile.click()
    page.get_by_role('button', name='Zoom', exact=True).click()
    page.get_by_role('button', name='Zoom in').click()
    expect(page.locator('#loupe output')).to_have_text('150%')
    page.keyboard.press('Escape')
    expect(page.locator('.print-large')).to_be_visible()
    with page.expect_download() as copy:
        page.get_by_role('button', name='Save PNG', exact=True).click()
    assert copy.value.path().read_bytes() == png
    page.keyboard.press('Escape')
    expect(page.locator('#ev')).to_have_value(sign)
    assert page.evaluate("S.subs.length===0")
    page.keyboard.press('Escape')
    page.goto(URL+'?studio=1')
    expect(tile).to_have_count(1)
    assert page.url == URL
    print('PASS explicit pin, gallery link, original download, editor focus and no rewards')
    page.keyboard.press('Escape')
    page.click('#samplePreview')
    assert not page.locator('[data-gallery]:visible').count()
    page.evaluate("exitSample(); S.uid='second'; S.live=true; render()")
    page.click('#desks [data-gallery]')
    expect(page.locator('#gallery .empty')).to_be_visible()
    page.keyboard.press('Escape')
    page.goto(URL+'?revisit=1#profile')
    page.click('#v-profile [data-gallery]')
    tile.click()
    page.once('dialog',lambda dialog: dialog.dismiss())
    page.get_by_role('button', name='Remove', exact=True).click()
    expect(page.locator('.print-large')).to_be_visible()
    page.once('dialog',lambda dialog: dialog.accept())
    page.get_by_role('button', name='Remove', exact=True).click()
    expect(page.locator('#gallery .empty')).to_be_visible()
    assert not page.evaluate("localStorage.getItem('bq-gallery:local')")
    assert page.evaluate("readDraft(draftKey('m1')).work") == sign
    print('PASS sample and account isolation, cancel, delete, retained draft')
    page.keyboard.press('Escape')
    page.evaluate("Object.defineProperty(window,'indexedDB',{get(){throw Error()}}); openQuest('m1')")
    page.click('#savePostcard')
    pin.click()
    expect(page.locator('.pin-print')).to_contain_text('unavailable')
    assert not errors, errors
    print('PASS storage blocked')
    browser.close()
