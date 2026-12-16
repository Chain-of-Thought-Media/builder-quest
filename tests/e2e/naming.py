"""Shortlists, pair selection, undo, artwork and separate proof."""
from pathlib import Path
import os
from playwright.sync_api import expect, sync_playwright

HERE = Path(__file__).resolve().parent
GAME = (HERE.parents[1]/'web/dist/index.html').read_text(encoding='utf-8')
NAMES = ['Glint', 'Kite Club', 'Dash & Dot', 'Little Bell', 'Curio', 'Moonberry',
         'Honeywell Bay', 'Tern', 'Nightshade', 'Milky Way', '飛ぶ', '💌', 'Z' * 36, 'Opal', 'Berry', '<b>Co</b>']


def download(page):
    with page.expect_download() as file:
        page.click('#namingPng')
    return file.value.path().read_bytes()


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.getenv('CHROME', '/usr/bin/chromium'),
                                chromium_sandbox=os.getenv('CHROME_SANDBOX', '1') != '0')
    for width, size in [(320, 11), (1280, 16)]:
        page = browser.new_page(viewport={'width': width, 'height': 760}, reduced_motion='reduce')
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.set_default_timeout(10000)
        page.route('**/*', lambda r: r.fulfill(content_type='text/html;charset=utf-8', body=GAME)
                   if r.request.resource_type=='document' else r.abort())
        page.goto('https://game.test/practice.html?quest=sq-name')
        for bad in [NAMES[:9], NAMES+['one too many'], NAMES[:10]+[' GLINT '], NAMES[:10]+['x'*37]]:
            page.fill('#namingList', '\n'.join(bad))
            expect(page.locator('#namingStart')).to_be_disabled()
        text = '\n'.join(NAMES[:size])
        page.fill('#ev', 'Earlier work')
        page.fill('#namingList', text)
        page.click('#namingStart')
        pair = page.locator('#namingPair button')
        original = pair.all_text_contents()
        pair.last.click()
        page.click('#namingUndo')
        assert pair.all_text_contents() == original
        seen = set()
        for n in range(size-1):
            current = pair.all_text_contents()
            assert len(set(current)) == 2
            seen.update(current)
            assert page.evaluate('dlg.scrollWidth<=dlg.clientWidth')
            pair.nth(1 if current[1]=='Moonberry' else 0).click()
        assert seen == set(NAMES[:size])
        expect(page.locator('#namingWin h3')).to_have_text('Moonberry')
        expect(page.locator('#namingPng')).to_be_enabled()
        assert page.input_value('#ev')=='Earlier work'
        png = download(page)
        assert png.startswith(b'\x89PNG') and int.from_bytes(png[16:20],'big')==1536
        Path('/tmp/bq-project.png').write_bytes(png)
        page.select_option('#namingPlace','library')
        expect(page.locator('.pin-print')).to_have_count(0)
        assert download(page)!=png
        page.click('#namingZoom')
        expect(page.locator('#loupe')).to_be_visible()
        page.keyboard.press('Escape')
        page.click('#namingInsert')
        assert page.input_value('#ev')=='Earlier work'
        page.click('#namingInsert')
        assert page.input_value('#ev')=='Shortlist\n'+text+'\nMy pick: Moonberry'
        assert page.evaluate('!studioWarning() && !S.subs.length')
        assert download(page) != png
        page.select_option('#namingPlace','market')
        assert download(page) == png
        page.click('#namingUndo')
        expect(page.locator('#namingPair')).to_be_visible()
        page.click('#namingEdit')
        expect(page.locator('#namingList')).to_have_value(text)
        assert not errors, errors
        page.close()
        print('PASS', width, 'tournament, undo, private sign, gallery and explicit insertion')
    browser.close()
