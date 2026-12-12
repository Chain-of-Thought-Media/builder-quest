"""Cartographer studio. Real map controls, private draft round trips and PNG exports."""
import os
import struct
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

HERE = Path(__file__).resolve().parent
GAME = (HERE.parents[1] / 'web/dist/index.html').read_text(encoding='utf-8')
STUB = (HERE / 'stub.js').read_text(encoding='utf-8')
SHOTS = HERE / 'shots'
SHOTS.mkdir(exist_ok=True)
TITLE = "The Isle of Borrowed Time"
PLACES = ['Midnight Ferry', 'Clockmaker’s Keep', 'The Vanishing Wood', 'Lantern Point', 'Forgotten Hours']
STORY = 'Every year the tide steals a minute from the clock.\nOn midsummer’s eve the boats bring it back.'


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.getenv('CHROME', '/usr/bin/chromium'),
                                chromium_sandbox=os.getenv('CHROME_SANDBOX', '1') != '0')
    errors = []

    def visit(width=1280, practice=False):
        pg = browser.new_page(viewport={'width': width, 'height': 844 if width < 600 else 1600},
                              reduced_motion='reduce', has_touch=width < 600)
        pg.set_default_timeout(10000)
        pg.on('pageerror', lambda err: errors.append(str(err)))
        pg.route('**/*', lambda r: r.fulfill(content_type='text/html; charset=utf-8', body=GAME)
                 if r.request.resource_type == 'document' else r.abort())
        if practice:
            pg.goto('https://game.test/practice.html?quest=sq-map')
        else:
            pg.add_init_script(STUB)
            pg.goto('https://game.test/')
            pg.wait_for_function('S.live')
            pg.evaluate("openQuest('sq-map')")
        pg.wait_for_selector('#islandStudio')
        pg.evaluate("document.fonts.ready")
        return pg

    def place(pg, column, row, touch=False):
        board = pg.locator('#islandPlot')
        box = board.bounding_box()
        action = board.tap if touch else board.click
        action(position={'x': box['width'] * (column + .5) / 16, 'y': box['height'] * (row + .5) / 10})
        assert pg.input_value('#islandCell') == str(16 * row + column)

    def download(pg, filename):
        with pg.expect_download(timeout=20000) as download:
            pg.click('#islandSave')
        assert download.value.suggested_filename == 'builder-quest-island.png'
        data = download.value.path().read_bytes()
        assert data.startswith(b'\x89PNG')
        width, height = struct.unpack('>II', data[16:24])
        assert width == 1728 and height > 1400
        (SHOTS / filename).write_bytes(data)
        return data

    page = visit()
    assert page.is_disabled('#islandInsert') and page.is_disabled('#islandSave')
    page.fill('#islandTitle', TITLE)
    place(page, 8, 8)
    page.fill('#islandName', PLACES[0])
    page.press('#islandName', 'Enter')
    expect(page.locator('#islandPlot')).to_be_focused()
    page.keyboard.press('End')
    for _ in range(6):
        page.keyboard.press('ArrowUp')
    for _ in range(3):
        page.keyboard.press('ArrowLeft')
    expect(page.locator('#islandSpot')).to_contain_text('M4')
    page.keyboard.press('Enter')
    assert page.input_value('#islandCell') == '60'
    page.fill('#islandName', PLACES[1])
    page.click('#islandNext')
    place(page, 3, 5)
    page.fill('#islandName', PLACES[2])
    place(page, 15, 9)
    page.click('#islandUndo')
    assert page.input_value('#islandCell') == '83'
    page.click('#islandNext')
    page.select_option('#islandCell', '117')
    page.fill('#islandName', PLACES[3])
    page.click('#islandNext')
    place(page, 13, 7)
    page.fill('#islandName', PLACES[4])
    page.select_option('#islandSubject', '1')
    expect(page.locator('#islandCount')).to_have_text('5 labeled places')
    assert page.input_value('#ev') == '' and not page.evaluate("readDraft(draftKey('sq-map'))")
    assert TITLE not in page.evaluate("JSON.stringify(localStorage)+JSON.stringify([...__STORE])")
    print('PASS mouse, keyboard, coordinate selector, undo, five pins and no implicit write')

    plain = download(page, 'island-map.png')
    page.fill('#islandStory', STORY)
    assert download(page, 'island-private.png') == plain
    page.check('#islandInclude')
    illustrated = download(page, 'island-story.png')
    assert illustrated != plain
    page.uncheck('#islandInclude')
    page.locator('#islandStudio').screenshot(path=SHOTS / 'island-desktop.png')
    assert not page.evaluate("S.subs.length")
    print('PASS PNG signature, name, dimensions and opt-in story')

    page.fill('#ev', 'I do not want my notes replaced.')
    page.click('#islandInsert')
    page.click('#islandCancel')
    assert page.input_value('#ev') == 'I do not want my notes replaced.'
    page.click('#islandInsert')
    page.fill('#ev', 'Newer draft')
    page.click('#islandInsert')
    assert page.input_value('#ev') == 'Newer draft'
    page.click('#islandInsert')
    description = page.input_value('#ev')
    assert TITLE in description and all(name in description for name in PLACES)
    assert '2. M4 (keep)' in description and 'Story for place 2: '+STORY in description
    assert page.evaluate("readDraft(draftKey('sq-map')).work") == description
    assert not page.evaluate("S.subs.length")
    page.reload()
    page.wait_for_function('S.live')
    page.evaluate("openQuest('sq-map')")
    expect(page.locator('#islandTitle')).to_have_value(TITLE)
    assert page.input_value('#islandStory') == STORY
    assert page.input_value('#islandSubject') == '1'
    assert not page.is_checked('#islandInclude')
    assert download(page, 'island-restored.png') == plain
    page.click('#go')
    page.wait_for_selector('.verdict.pass')
    expect(page.locator('#islandInsert')).to_be_hidden()
    page.wait_for_function("derive(S.subs).done['sq-map']")
    page.keyboard.press('Escape')
    page.evaluate("openQuest('sq-map')")
    assert page.locator('#ev').evaluate('el=>el.readOnly')
    assert page.is_hidden('#islandInsert')
    assert download(page, 'island-completed.png') == plain
    page.fill('#islandTitle', 'A new edition')
    assert page.input_value('#ev') == description and page.evaluate('S.subs.length') == 1
    page.close()
    print('PASS safe replace, draft restore, explicit submission and read-only chart export')

    page = visit(375, practice=True)
    assert not page.locator('#go').count()
    page.fill('#islandTitle', 'Frost & Fire')
    page.select_option('#islandStyle', '1')
    page.click('#islandStudio [data-coast="1"]')
    place(page, 4, 2, touch=True)
    page.fill('#islandName', 'Ice Cave')
    page.locator('.isle-board').screenshot(path=SHOTS / 'island-frost.png')
    page.select_option('#islandStyle', '2')
    page.click('#islandStudio [data-coast="2"]')
    page.click('#islandAdd')
    place(page, 8, 2, touch=True)
    page.fill('#islandName', 'The Ember Eye')
    page.locator('#islandPlot').screenshot(path=SHOTS / 'island-ember.png')
    page.check('#islandGrid')
    place(page, 7, 4, touch=True)
    page.tap('#islandUndo')
    assert page.input_value('#islandCell') == '40'
    page.check('#islandZoom')
    page.press('#islandPlot', 'End')
    assert page.evaluate('islandWindow.scrollLeft > 0')
    page.keyboard.press('Space')
    assert page.input_value('#islandCell') == '159'
    page.tap('#islandUndo')
    page.press('#islandPlot', 'Home')
    assert page.evaluate('islandWindow.scrollLeft === 0')
    page.locator('.isle-board').screenshot(path=SHOTS / 'island-zoom.png')
    assert page.evaluate('dlg.scrollWidth <= dlg.clientWidth')
    page.click('#islandInsert')
    page.reload()
    page.evaluate("openQuest('sq-map')")
    assert page.input_value('#islandStyle') == '2'
    expect(page.locator('[data-coast="2"]')).to_have_attribute('aria-pressed', 'true')
    page.click('[data-pin="5"]')
    assert page.input_value('#islandName') == 'The Ember Eye'
    assert page.input_value('#islandCell') == '40'
    page.set_viewport_size({'width': 375, 'height': 1650})
    page.evaluate("applySkin('night')")
    page.check('#islandGrid')
    page.locator('#islandStudio').screenshot(path=SHOTS / 'island-phone.png')
    page.set_viewport_size({'width': 320, 'height': 760})
    page.fill('#islandName', '<img src=x onerror=alert(1)>')
    assert not page.locator('#islandStudio img').count()
    for skin in ('night', 'parchment', 'classical', 'neon'):
        page.evaluate('skin=>applySkin(skin)', skin)
        assert page.evaluate('dlg.scrollWidth <= dlg.clientWidth'), skin
    page.click('#discardDraft')
    page.click('#discardDraft')
    assert page.input_value('#ev') == '' and page.input_value('#islandTitle') == ''
    assert page.is_disabled('#islandSave')
    print('PASS phone taps, landscape variants, partial draft, extra pins, safe rendering and discard')

    page.fill('#ev', 'An unrelated private draft')
    page.evaluate("openQuest('sq-map')")
    assert not page.locator('#islandStudio').evaluate('el=>el.open')
    page.click('#islandStudio > summary')
    assert page.input_value('#islandTitle') == '' and page.input_value('#islandStory') == ''
    assert page.is_disabled('#islandSave')
    page.fill('#islandTitle', 'T' * 42)
    page.select_option('#islandCell', '159')
    page.fill('#islandName', 'W' * 32)
    page.fill('#islandStory', 'N' * 480)
    page.check('#islandInclude')
    download(page, 'island-long.png')
    page.evaluate("()=>{saveStudioImage=async()=>{throw Error('unavailable')}}")
    page.click('#islandSave')
    expect(page.locator('#islandSave')).to_be_enabled(timeout=20000)
    expect(page.locator('#islandStatus')).to_contain_text('Couldn’t save')
    assert page.input_value('#ev') == 'An unrelated private draft'
    print('PASS free-form work isolation, unbroken text and failed download retry')
    assert not errors, errors
    browser.close()
