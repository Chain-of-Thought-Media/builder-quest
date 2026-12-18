"""First-quest prints match the proof, with an opt-in cast and no private profile data."""
import base64
import os
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

HERE = Path(__file__).resolve().parent
GAME = (HERE.parents[1] / 'web/dist/index.html').read_text(encoding='utf-8')
URL = 'https://game.test/practice.html'
SIGN = "Welcome to Thistle Bay!\nOur lanterns light up when the tide turns. 🌊"


def proof(page):
    expect(page.locator('#postZoom')).to_be_enabled()
    return base64.b64decode(page.eval_on_selector('#postZoom canvas', 'c=>c.toDataURL().split(",")[1]'))


def download(page):
    with page.expect_download() as file:
        page.click('#savePostcard')
    return file.value.path().read_bytes()


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/chromium'),
                                chromium_sandbox=os.environ.get('CHROME_SANDBOX', '1') != '0')
    for width in [360, 1280]:
        page = browser.new_page(viewport={'width': width, 'height': 800})
        page.set_default_timeout(10000)
        errors = []
        page.on('pageerror', lambda err: errors.append(str(err)))
        page.route('**/*', lambda r: r.fulfill(content_type='text/html; charset=utf-8', body=GAME)
                   if r.request.url == URL else r.abort())
        if width == 1280:
            page.add_init_script(path=HERE / 'stub.js')
        page.goto(URL)
        if width == 1280:
            page.wait_for_function('S.live')
        page.click('#nextCard [data-q]')
        page.fill('#ev', SIGN)
        if width == 1280:
            expect(page.locator('#postStudio')).to_be_hidden()
            page.click('#go')
            page.click('#backToTown')
            page.evaluate("openQuest('m1')")
            page.click('#postDesign')
            expect(page.locator('#signPreview')).to_have_text(SIGN)
        assert page.input_value('#postCast') == 'land'
        if width == 360:  # iPhone Safari zooms the page into a focused field under 16px.
            for menu in ['#postView', '#postStamp', '#postCast']:
                expect(page.locator(menu)).to_be_visible()
            small = page.evaluate("""[...document.querySelectorAll('input,select,textarea')].filter(e=>e.offsetParent && !['checkbox','radio','range'].includes(e.type))
              .filter(e=>parseFloat(getComputedStyle(e).fontSize)<16).map(e=>e.id||e.className)""")
            assert not small, small
        scenic = proof(page)
        assert scenic == download(page)
        seen = {scenic}
        for cast in ['cat', 'builder', 'pair']:
            page.select_option('#postCast', cast)
            seen.add(proof(page))
        assert len(seen) == 4
        for index in range(6):
            page.select_option('#postView', str(index))
            page.select_option('#postStamp', index=index)
            png = proof(page)
            assert int.from_bytes(png[16:20], 'big') == 1200
            assert png == download(page)
            if index:
                assert png not in seen
                seen.add(png)
            assert page.evaluate("dlg.scrollWidth <= dlg.clientWidth")
            if index == 3:
                Path('/tmp/bq-postcard.png').write_bytes(png)
                page.locator('#postZoom').scroll_into_view_if_needed()
                page.screenshot(path=f'/tmp/bq-welcome-{width}.png')
        page.click('#postZoom')
        expect(page.locator('#loupe canvas')).to_be_visible()
        page.keyboard.press('Escape')
        if width == 360:
            page.fill('#ev', 'x\n' * 13 + 'y')
            expect(page.locator('#savePostcard')).to_be_disabled()
            expect(page.locator('#postState')).to_contain_text('12 lines')
            page.fill('#ev', '🍀' * 201)
            expect(page.locator('#savePostcard')).to_be_disabled()
            page.fill('#ev', 'أهلاً \n' + 'Á' * 180)
            latest = download(page)
            assert proof(page) == latest and latest not in seen
            page.fill('#ev', '')
            expect(page.locator('#postcard')).to_be_hidden()
            expect(page.locator('#hdrXp')).to_contain_text('0 XP')
        assert not errors, errors
        print('PASS', width, 'six scenes and stamps, cast, PNG, zoom and sign integrity')
        page.close()
    browser.close()
