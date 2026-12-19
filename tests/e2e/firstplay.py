"""First action fits on a phone and background snapshots preserve keyboard focus."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

GAME = (Path(__file__).resolve().parents[2] / 'web/dist/index.html').read_text()
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.getenv("CHROME", "/usr/bin/chromium"),
                                chromium_sandbox=os.getenv("CHROME_SANDBOX", "1") != "0")
    page = browser.new_page(viewport={"width": 375, "height": 812})
    page.route("**/*", lambda r: r.fulfill(content_type="text/html; charset=utf-8", body=GAME))
    page.set_default_timeout(5000)
    errors = []
    page.on("pageerror", lambda err: errors.append(str(err)))
    page.goto("https://game.test/practice.html")
    start = page.locator('#nextCard [data-q]')
    print(start.bounding_box())
    assert start.bounding_box()['y'] < 500
    page.screenshot(path='/tmp/bq-start.png')
    # Practice earns no XP, so the quest paths and the quest board don't promise any.
    assert page.locator('#map .node.open .s').first.inner_text().strip() == 'Start', page.locator('#map .node.open .s').first.inner_text()
    assert 'XP' not in page.locator('#board').inner_text(), page.locator('#board').inner_text()[:200]
    start.click()
    field = page.locator('#ev')
    print(field.bounding_box())
    page.screenshot(path='/tmp/bq-quest.png')
    assert field.bounding_box()['y'] < 670
    # iPhone Safari's 100vh is the height with its toolbar hidden: the dialog's cap must use the dynamic viewport.
    cap = page.evaluate("[...document.styleSheets].flatMap(s=>[...s.cssRules]).find(r=>r.selectorText==='dialog').style.maxHeight")
    assert 'dvh' in cap, cap
    assert page.evaluate("dlg.getBoundingClientRect().bottom <= innerHeight")
    assert not page.locator('.ward-promise').count()
    page.keyboard.press('Escape')
    for width, height in [(768,1024),(1024,680),(1280,720),(1440,800)]:
        page.set_viewport_size({'width':width, 'height':height})
        page.wait_for_function("document.querySelector('.hero').nextElementSibling.classList.contains('panorama-head')")
        box = start.bounding_box()
        assert box['y'] + box['height'] < height, (width, box)
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    page.set_viewport_size({'width': 1280, 'height': 900})
    page.wait_for_function("document.querySelector('.hero').nextElementSibling.id==='desks'")
    node = page.locator('#map .node.open').first
    node.focus()
    node.press('Enter')
    page.wait_for_selector('#dlg[open]')
    page.keyboard.press('Escape')
    page.evaluate('for(let i=0;i<10;i++) render()')
    assert node.evaluate('el => document.activeElement===el')
    assert not errors, errors
    print("PASS small screen start, quest, rotation and keyboard focus under live updates")
    browser.close()
