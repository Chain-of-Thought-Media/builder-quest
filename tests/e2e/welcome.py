"""First visit, practice postcard, draft recovery and a checked first win."""
import os
from pathlib import Path
from playwright.sync_api import expect, sync_playwright

HERE = Path(__file__).resolve().parent
GAME = (HERE.parents[1] / 'web/dist/index.html').read_text(encoding='utf-8')
URL = 'https://game.test/practice.html'
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/chromium'),
                                chromium_sandbox=os.environ.get('CHROME_SANDBOX', '1') != '0')
    for practice in [True, False]:
        page = browser.new_page(viewport={'width': 360, 'height': 760})
        page.set_default_timeout(5000)
        errors = []
        page.on('pageerror', lambda err: errors.append(str(err)))
        page.route('**/*', lambda r: r.fulfill(content_type='text/html; charset=utf-8', body=GAME)
                   if r.request.url == URL else r.abort())
        if not practice:
            page.add_init_script(path=HERE / 'stub.js')
        page.goto(URL)
        if not practice:
            page.wait_for_function('S.live')
        start = page.locator('#nextCard [data-q]')
        expect(start).to_have_text('Start first quest →')
        page.click('#ideaToggle')
        expect(page.locator('#todayIn')).to_be_focused()
        page.click('#ideaToggle')
        start.click()
        page.click('#moreNames')
        page.locator('#townPicks button').first.click()
        ev = page.locator('#ev')
        assert ev.input_value().startswith('Welcome to ')
        text = ev.input_value() + 'Our <bells> ring only when somebody bakes a pie.'
        ev.fill(text)
        expect(page.locator('#signPreview')).to_have_text(text)
        assert not page.locator('#signPreview bells').count()
        with page.expect_download() as dl:
            page.click('#savePostcard')
        png = dl.value.path().read_bytes()
        assert png.startswith(b'\x89PNG') and int.from_bytes(png[16:20], 'big') == 1200
        assert page.evaluate("dlg.scrollWidth <= dlg.clientWidth")
        page.reload()
        if not practice:
            page.wait_for_function('S.live')
        expect(start).to_have_text('Resume draft →')
        start.click()
        expect(ev).to_have_value(text)
        if practice:
            expect(page.locator('#go')).to_have_count(0)
            expect(page.locator('#hdrXp')).to_contain_text('0 XP')
            page.locator('.desk-footer button').first.click()
            expect(page.locator('#dlgTitle')).to_have_text('Villager Hello')
            page.fill('#ev', 'First line for my villager.')
            page.locator('.desk-footer button').last.click()
            expect(page.locator('#workHeading')).to_be_in_viewport()
            expect(page.locator('[data-work]')).to_have_count(2)
            page.click('#work-m1')
            page.click('#workOpen')
            expect(ev).to_have_value(text)
            page.evaluate("Storage.prototype.setItem = () => {throw Error('Storage full')}; true")
            ev.fill('I cannot save this version.')
            page.locator('.desk-footer button').first.click()
            expect(page.locator('.desk-footer [role=status]')).to_contain_text('aren’t saved')
            expect(ev).to_have_value('I cannot save this version.')
        else:
            page.click('#go')
            # Act one opens every district before anything harder: the next step and the map card name the same quest,
            # and the harder quest this pass unlocked gets one line, not the main button.
            expect(page.locator('.next-step h3')).to_have_text('Villager Hello')
            expect(page.locator('.next-step .also')).to_have_text('Also unlocked: Idea Jar')
            expect(page.locator('.next-step button')).to_have_count(1)
            page.click('#backToTown')
            expect(start).to_have_attribute('data-q', 'w1')
            expect(page.locator('#nextCard .act-line')).to_have_text('Act one: open all five districts and meet your party, 1 of 5')
            expect(page.locator('#world .district.st1')).to_have_count(1)
        assert not errors, errors
        print('PASS', 'practice' if practice else 'checked first win')
        page.close()
    browser.close()
