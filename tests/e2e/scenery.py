"""Exercise the district tour, mobile navigation and motion preferences offline."""
import os
from pathlib import Path

from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
GAME = (HERE.parents[1] / 'web/dist/index.html').read_text(encoding='utf-8')
SHOTS = HERE / 'shots'
SHOTS.mkdir(exist_ok=True)

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.getenv('CHROME', '/usr/bin/chromium'),
                                chromium_sandbox=os.getenv('CHROME_SANDBOX', '1') != '0')
    page = browser.new_page(viewport={'width': 360, 'height': 800}, reduced_motion='no-preference')
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.route('**/*', lambda r: r.fulfill(content_type='text/html', body=GAME)
               if r.request.resource_type == 'document' else r.abort())
    page.goto('https://game.test/practice.html')
    page.wait_for_selector('#world .life animateMotion', state='attached')
    page.click('#motionBtn')
    page.click('#skyBtn')
    page.reload()
    page.wait_for_selector('#world .lm')
    assert page.inner_text('#skyBtn') == 'Daylight'
    assert page.inner_text('#motionBtn') == 'Play motion'
    assert not page.locator('#world animateMotion').count()
    assert page.evaluate('world.scrollWidth === world.firstChild.clientWidth')
    page.click('[data-pan=show]')
    page.wait_for_function('world.scrollLeft > 300')
    box = page.locator('.district[data-t=show]').bounding_box()
    page.mouse.click(box['x']+box['width']/2, box['y']+box['height']*.7)
    page.wait_for_selector('#tourStage', timeout=5000)
    assert page.inner_text('#dlgTitle') == 'The Stage'
    page.press('#tourStage', 'End')
    assert 'Festival' in page.inner_text('#tourCaption')
    page.wait_for_timeout(350)
    page.screenshot(path=SHOTS/'festival-tour.png')
    page.click('#dlg [data-go=maker]')
    assert page.input_value('#tourStage') == '0'
    assert 'Current' in page.inner_text('#tourCaption')
    page.click('#dlg [data-q=m1]')
    page.wait_for_selector('#ev')
    page.keyboard.press('Escape')
    assert page.inner_text('[data-go=show] .plate').endswith('0/4')
    page.click('#samplePreview')
    page.click('#sampleBar [data-sample=rosa]')
    page.click('#world [data-go=writer]')
    assert page.input_value('#tourStage') == '2'
    assert not page.locator('#dlg [data-q]').count()
    page.keyboard.press('Escape')
    page.click('#sampleBar [data-sample-exit]')
    page.click('#motionBtn')
    page.wait_for_selector('#world animateMotion', state='attached')
    page.emulate_media(reduced_motion='reduce')
    page.wait_for_selector('#motionBtn', state='hidden')
    assert not page.locator('#world animateMotion').count()
    assert not errors, errors
    browser.close()
    print('PASS mobile map, building visits, preview, samples and motion controls')
