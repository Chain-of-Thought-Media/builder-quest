"""Build and export a local-day garden. No live host, model or system clipboard."""
import os
from datetime import datetime, timezone
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

HERE = Path(__file__).resolve().parent
GAME = (HERE.parents[1] / 'web/dist/index.html').read_text(encoding='utf-8')
STUB = (HERE / 'stub.js').read_text(encoding='utf-8')
PLANTS = ['Rosemary & Thyme', 'Mint </script> 🌱']
LIST = 'Tiny Garden Tracker\n1. Gold pot: ' + PLANTS[0] + '\n2. Gold pot: ' + PLANTS[1]
PRIVATE = 'Notes about yesterday’s garden.'
USE = 'After breakfast I watered the mint and checked it off. My tick was still there after lunch.'
LINK = 'https://example.org/my-garden'
NAMES = '.garden-plant input[type=text]'
TICKS = '.garden-plant input[type=checkbox]'


def save(page, selector, filename):
    with page.expect_download() as event:
        page.click(selector)
    assert event.value.suggested_filename == filename
    return event.value.path().read_bytes()


with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.getenv('CHROME', '/usr/bin/chromium'),
                          chromium_sandbox=os.getenv('CHROME_SANDBOX', '1') != '0')
    errors = []
    page = b.new_page(viewport={'width': 1280, 'height': 970}, reduced_motion='reduce')
    page.set_default_timeout(10000)
    page.on('pageerror', lambda err: errors.append(str(err)))
    page.route('**/*', lambda r: r.fulfill(body=GAME, content_type='text/html; charset=utf-8')
               if r.request.resource_type == 'document' else r.abort())
    page.add_init_script(STUB)
    page.goto('https://game.test/')
    page.wait_for_function('S.live')
    page.evaluate("openQuest('sq-garden')")
    names, ticks = page.locator(NAMES), page.locator(TICKS)
    assert page.is_disabled('#gardenSave') and page.is_disabled('#gardenDownload')
    assert page.is_disabled('#insertGarden') and ticks.first.is_disabled()
    names.first.fill(PLANTS[0])
    names.first.press('Enter')
    expect(names.last).to_be_focused()
    names.last.fill(PLANTS[1])
    page.locator('.flower').first.click()
    expect(page.locator('.flower').first).to_have_accessible_name('Gold flower for ' + PLANTS[0] + '. Change color')
    ticks.first.check()
    expect(page.locator('#gardenCount')).to_have_text('1 / 2 watered')
    assert page.locator('.garden-bloom').count() == 1
    assert page.evaluate("!document.querySelector('#gardenPlay').getAnimations({subtree:true}).length")
    assert not page.input_value('#ev') and not page.input_value('#lnk')
    assert page.evaluate("!readDraft(draftKey('sq-garden')) && !derive(S.subs).done['sq-garden']")
    assert PLANTS[0] not in page.evaluate('JSON.stringify(localStorage)+JSON.stringify([...__STORE])')
    for _ in range(3):
        page.click('#gardenAdd')
    assert page.is_disabled('#gardenAdd')
    for w in [320, 375, 430, 640, 1280]:
        page.set_viewport_size({'width': w, 'height': 850})
        assert page.evaluate("""[dlg, document.querySelector('#gardenPlay')].every(el =>
            el.scrollWidth <= el.clientWidth)""")
    print('PASS keyboard editing, mobile widths, reduced motion, five pots and no automatic proof')

    page.fill('#ev', PRIVATE)
    page.fill('#lnk', LINK)
    png = save(page, '#gardenSave', 'builder-quest-garden.png')
    assert png.startswith(b'\x89PNG') and int.from_bytes(png[16:20], 'big') == 1200
    expect(page.locator('#gardenStudio .pin-print')).to_be_visible()
    html = save(page, '#gardenDownload', 'index.html').decode('utf-8')
    assert all(text not in html for text in [PRIVATE, LINK, 'u-me', 'Test Player'])
    page.click('#gardenReset')
    assert not ticks.first.is_checked()
    assert save(page, '#gardenSave', 'builder-quest-garden.png') == png
    assert save(page, '#gardenDownload', 'index.html').decode('utf-8') == html
    page.click('#gardenUndo')
    assert ticks.first.is_checked()
    page.evaluate("""Object.defineProperty(navigator,'clipboard',{value:{
        writeText:async text=>{window.copied=text}
    }})""")
    page.click('#gardenCopy')
    assert page.evaluate('window.copied') == html
    page.evaluate("() => { navigator.clipboard.writeText = async () => { throw Error('blocked'); }; }")
    page.click('#gardenCopy')
    manual = page.locator('#gardenManual textarea')
    expect(manual).to_have_value(html)
    assert manual.evaluate('e=>e===document.activeElement && e.selectionEnd-e.selectionStart===e.value.length')
    print('PASS identical files before and after watering, gallery offer and manual HTML fallback')

    def offline():
        site = b.new_page(viewport={'width': 320, 'height': 700}, timezone_id='America/Los_Angeles')
        site.set_default_timeout(8000)
        site.on('pageerror', lambda err: errors.append(str(err)))
        site.route('**/*', lambda r: r.fulfill(body=html, content_type='text/html; charset=utf-8')
                   if r.request.resource_type == 'document' else r.abort())
        site.on('request', lambda r: requests.append(r.url) if r.resource_type != 'document' else None)
        return site

    requests = []
    tracker = offline()
    # It is already the 18th UTC. Only a local-day tracker resets when Los Angeles crosses midnight.
    tracker.clock.install(time=datetime(2026, 12, 18, 7, 30, tzinfo=timezone.utc))
    tracker.goto('https://tracker.test/index.html')
    checks = tracker.locator(TICKS)
    assert tracker.evaluate('document.documentElement.scrollWidth <= innerWidth')
    assert tracker.locator(NAMES).evaluate_all('els=>els.map(el=>el.value)') == PLANTS
    assert not checks.first.is_checked() and checks.count() == 2
    checks.last.check()
    tracker.reload()
    assert checks.last.is_checked() and not checks.first.is_checked()
    tracker.click('#gardenReset')
    assert not checks.last.is_checked()
    tracker.click('#gardenUndo')
    assert checks.last.is_checked()
    tracker.locator('.remove').last.click()
    assert checks.count() == 1
    tracker.click('#gardenUndo')
    assert checks.last.is_checked()
    tracker.clock.fast_forward('00:35:00')
    assert not checks.last.is_checked() and tracker.is_disabled('#gardenUndo')
    tracker.reload()
    assert not checks.last.is_checked() and tracker.locator(NAMES).last.input_value() == PLANTS[1]
    tracker.locator(NAMES).last.fill('Balcony basil')
    tracker.reload()
    expect(tracker.locator(NAMES).last).to_have_value('Balcony basil')
    tracker.close()
    print('PASS offline export, saved edits, same-day reload, clear, removal, undo and local midnight')

    blocked = offline()
    blocked.add_init_script("Object.defineProperty(window,'localStorage',{get(){throw Error('blocked')}})")
    blocked.goto('https://tracker.test/index.html')
    blocked.locator(TICKS).first.check()
    expect(blocked.locator('#gardenStorage')).to_contain_text('unavailable')
    assert blocked.locator(TICKS).first.is_checked()
    blocked.close()
    assert not requests, requests
    print('PASS storage failure leaves the tracker usable without network requests')

    page.click('#insertGarden')
    assert page.input_value('#ev') == PRIVATE
    page.click('#keepGardenWork')
    assert page.input_value('#ev') == PRIVATE
    page.click('#insertGarden')
    page.click('#insertGarden')
    assert page.input_value('#ev').strip() == LIST and page.input_value('#lnk') == LINK
    assert page.evaluate("readDraft(draftKey('sq-garden')).work.trim()") == LIST
    assert page.evaluate("!derive(S.subs).done['sq-garden']")
    page.fill('#ev', LIST + '\n\n' + USE)
    page.reload()
    page.wait_for_function('S.live')
    page.evaluate("openQuest('sq-garden')")
    assert names.count() == 2 and not ticks.first.is_checked()
    names.first.fill('Dill')
    page.click('#insertGarden')
    page.click('#insertGarden')
    assert page.input_value('#ev') == LIST.replace(PLANTS[0], 'Dill') + '\n\n' + USE
    page.click('#discardDraft')
    page.click('#discardDraft')
    assert names.first.input_value() == '' and page.is_disabled('#gardenSave')
    assert not page.input_value('#lnk') and not page.input_value('#ev')
    print('PASS explicit plant list, cancellation, player-written use, restored notes and discard')

    page.fill('#ev', LIST + '\n\n' + USE)
    page.fill('#lnk', LINK)
    page.evaluate("openQuest('sq-garden')")
    page.click('#go')
    page.wait_for_function("!!derive(S.subs).done['sq-garden']")
    page.evaluate("openQuest('sq-garden')")
    assert names.first.evaluate('e=>e.readOnly') and ticks.first.is_hidden()
    assert page.locator('#insertGarden').count() == 0
    assert save(page, '#gardenDownload', 'index.html').decode('utf-8') == html
    assert not errors, errors
    b.close()
    print('PASS explicit judged submission and read-only re-export without private notes')
