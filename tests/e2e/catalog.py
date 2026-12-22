"""Check the public site under a Pages-style subdirectory, with and without JS."""
import functools
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path
import sys
import tempfile
from threading import Thread

from playwright.sync_api import sync_playwright

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "scripts"))
import website  # noqa: E402


def check(browser, url):
    errors = []
    page = browser.new_page(viewport={"width": 390, "height": 844})
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.set_default_timeout(10000)
    page.add_init_script("""if (!location.pathname.endsWith('practice.html')) {
      const get = Storage.prototype.getItem;
      Storage.prototype.getItem = function(key) {
        if (!['bq-saved:local','bq-sky','bq-motion'].includes(key)) {
          setTimeout(() => {throw new Error('Unexpected catalog storage read: ' + key)});
        }
        return get.call(this, key);
      };
    }""")
    page.goto(url)
    # A first-time visitor reads how to play before the studio and the quest board.
    how = page.locator('#how')
    assert how.locator('li').count() == 3
    assert how.evaluate("el => el.getBoundingClientRect().top < document.querySelector('#studio').getBoundingClientRect().top")
    assert 'AI judge' in how.inner_text()
    menu = page.get_by_role('button', name='Menu', exact=True)
    menu.click()
    assert page.get_by_role('link', name='Practice game').is_visible()
    page.keyboard.press('Escape')
    assert menu.get_attribute('aria-expanded') == 'false'
    assert page.locator('.hero .btn[href]').get_attribute('href') == 'practice.html?quest=m1'
    assert page.locator('.desk-heading a').get_attribute('href') == 'practice.html?studio=1'
    assert page.locator(".town").evaluate("img => img.naturalWidth > 0")
    assert page.evaluate("document.documentElement.scrollWidth === innerWidth")
    cards = page.locator(".card:visible")
    total = cards.count()
    kind = page.get_by_role("combobox")
    kind.select_option("studio")
    assert cards.count() == len(website.studio_cards())
    search = page.get_by_role("searchbox")
    search.fill("pixel comic")
    assert cards.count() == 1
    search.press("Enter")
    assert page.evaluate("document.activeElement.getAttribute('href')") == "quests/w1.html"
    search.fill("")
    kind.select_option("future")
    assert cards.count() and cards.locator('[data-save]').count() == 0
    kind.select_option("start")
    assert cards.count() == cards.locator('[data-save]').count() > 0
    kind.select_option("")
    saved = page.locator('.saved')
    saved.click()
    assert cards.count() == 0 and page.get_by_text("No saved quests yet").is_visible()
    saved.click()
    page.locator('[data-save=m1]').click()
    saved.click()
    assert cards.count() == 1
    cards.locator('a').click()
    assert page.locator('[data-save=m1]').get_attribute('aria-pressed') == 'true'
    page.go_back()
    assert cards.count() == 1 and saved.get_attribute('aria-pressed') == 'true'
    saved.click()
    page.get_by_role("button", name="Writer", exact=True).click()
    search.fill("town founder")
    assert cards.count() == 0
    page.get_by_role("button", name="Clear filters").click()
    assert cards.count() == total
    kind.select_option("featured")
    search.fill("suno")
    assert cards.count() == 1
    cards.locator("a").click()
    assert page.locator(".panel a.btn").get_attribute("href") == website.PLAY_URL
    page.get_by_role("button", name="Copy prompt").click()
    page.locator('.prompt [role="status"]:not(:empty)').wait_for()
    page.go_back()
    assert search.input_value() == "suno" and cards.count() == 1
    page.set_viewport_size({"width": 1280, "height": 800})
    page.get_by_role("button", name="Surprise me").click()
    assert page.locator("blockquote").count() == 1
    assert "opens after you pass" not in page.locator("aside").inner_text()
    page.goto(url + 'quests/m1.html')
    page.locator('.rubric input').first.check()
    page.reload()
    assert page.locator('.check-heading span').inner_text().startswith('1 of ')
    page.evaluate("Object.defineProperty(navigator, 'clipboard', {value:null})")
    page.locator('.copy-link').click()
    assert page.locator('.detail-head input').input_value() == url + 'quests/m1.html'
    page.set_viewport_size({"width": 320, "height": 800})
    assert page.evaluate("document.documentElement.scrollWidth === innerWidth")
    page.locator('.practice-link').click()
    page.wait_for_selector('#townDesk')
    assert page.locator('#dlgTitle').inner_text() == 'Name Your Town'
    assert page.locator('#go').count() == 0
    assert page.evaluate("document.compatMode === 'CSS1Compat' && document.documentElement.scrollWidth === innerWidth")
    assert page.locator('#dlg [data-bookmark=m1]').get_attribute('aria-pressed') == 'true'
    page.locator('#dlg [data-bookmark=m1]').click()
    page.keyboard.press('Escape')
    page.locator('#practiceInfo a').first.click()
    assert page.locator('#quests').is_visible()
    assert page.locator('[data-save=m1]').get_attribute('aria-pressed') == 'false'
    assert page.locator('#studio a[href*="practice.html?quest="]').count() == len(website.studio_cards())
    assert page.locator('.story-link:not(.play-link)').get_attribute('href') == 'practice.html?walk=1'
    assert page.locator('.play-link').get_attribute('href') == 'practice.html?play=1'
    page.locator('.desk-choices a').nth(1).click()
    page.wait_for_selector('.villagers')
    assert page.locator('#dlgTitle').inner_text() == 'Villager Hello'
    assert 'quest=' not in page.url
    page.reload()
    assert not page.locator('#dlg').is_visible()
    page.goto(url)
    page.locator('.desk-heading a').click()
    gallery = page.get_by_role('dialog', name='Your gallery')
    gallery.locator('.print-stamps').wait_for()
    assert gallery.locator('[data-make]').count() == len(website.studio_cards())
    assert 'studio=' not in page.url
    assert gallery.evaluate('el => el.scrollWidth <= el.clientWidth')
    page.reload()
    assert not gallery.is_visible()
    page.goto(url)
    page.evaluate("localStorage.setItem('bq-saved:local', 'invalid')")
    page.locator('[data-save=m1]').click()
    assert 'Check your browser storage' in page.locator('.notice').inner_text()
    assert page.evaluate("localStorage.getItem('bq-saved:local')") == 'invalid'
    assert not errors, errors
    # Every stand-alone control on the public pages is a 44px tap target, at phone and desktop widths.
    # Only a link inside a sentence is exempt: one with text of its own beside it. A link whose
    # ::after stretches over its card is measured as the card.
    small = """() => [...document.querySelectorAll('a, button, input:not([type=checkbox]), select, summary')]
      .filter(el => el.offsetParent && !(el.matches('a')
        && [...el.parentElement.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())))
      .map(el => [el.textContent.trim().slice(0, 30) || el.getAttribute('aria-label') || el.tagName,
        (el.matches('a') && getComputedStyle(el, '::after').position === 'absolute' ? el.offsetParent : el).getBoundingClientRect()])
      .filter(([, r]) => r.width < 44 || r.height < 44).map(([name, r]) => `${name} ${r.width}x${r.height}`)"""
    for width in (390, 1280):
        page.set_viewport_size({"width": width, "height": 844})
        # 404.html links its stylesheet to the live site, so it can't be checked against a local build.
        for path in ('', 'quests/m1.html', 'quests/w2.html'):
            page.goto(url + path)
            assert page.evaluate(small) == [], (width, path, page.evaluate(small))
        page.goto(url)
        page.locator('.cat').click()
        assert page.evaluate(small) == [], (width, 'cat note', page.evaluate(small))
        # The taller link still fits: the note doesn't scroll and stays inside the town picture.
        assert page.evaluate("""() => { const n = document.querySelector('#cat-note'), r = n.getBoundingClientRect(),
          v = document.querySelector('.village').getBoundingClientRect();
          return n.scrollHeight <= n.clientHeight && r.top >= v.top && r.bottom <= v.bottom }"""), width
    page.goto(url + 'quests/w2.html')
    start = page.locator('.track-start')
    assert start.get_attribute('href') == '../practice.html?quest=w1'
    start.click()
    page.wait_for_selector('#dlgTitle')
    assert page.locator('#dlgTitle').inner_text() == 'Villager Hello'
    assert page.title() == 'Practice · Builder Quest'
    assert not errors, errors
    static = browser.new_page(java_script_enabled=False)
    static.goto(url)
    assert static.locator(".card:visible").count() == total
    assert not static.locator(".controls").is_visible()


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as root, sync_playwright() as p:
        website.build(out=Path(root) / "builder-quest")
        handler = functools.partial(SimpleHTTPRequestHandler, directory=root)
        with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server:
            Thread(target=server.serve_forever, daemon=True).start()
            browser = p.chromium.launch(executable_path=os.getenv("CHROME", "/usr/bin/google-chrome"),
                                        chromium_sandbox=os.getenv("CHROME_SANDBOX") != "0")
            try:
                check(browser, f"http://127.0.0.1:{server.server_port}/builder-quest/")
            finally:
                browser.close()
                server.shutdown()
    print("Catalog checks passed")
