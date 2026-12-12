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
    page.goto(url)
    assert page.locator(".town").evaluate("img => img.naturalWidth > 0")
    assert page.evaluate("document.documentElement.scrollWidth === innerWidth")
    cards = page.locator(".card:visible")
    total = cards.count()
    page.get_by_role("button", name="Writer", exact=True).click()
    search = page.get_by_role("searchbox")
    search.fill("town founder")
    assert cards.count() == 0
    page.get_by_role("button", name="Clear filters").click()
    assert cards.count() == total
    page.get_by_role("combobox").select_option("featured")
    search.fill("suno")
    assert cards.count() == 1
    cards.locator("a").click()
    assert page.locator(".panel a.btn").get_attribute("href") == website.PLAY_URL
    page.get_by_role("button", name="Copy prompt").click()
    page.locator('[role="status"]:not(:empty)').wait_for()
    page.go_back()
    assert search.input_value() == "suno" and cards.count() == 1
    page.set_viewport_size({"width": 1280, "height": 800})
    page.get_by_role("button", name="Surprise me").click()
    assert page.locator("blockquote").count() == 1
    assert "opens after you pass" not in page.locator("aside").inner_text()
    page.goto(url + 'quests/m1.html')
    page.locator('.practice-link').click()
    page.wait_for_selector('#townDesk')
    assert page.locator('#dlgTitle').inner_text() == 'Name Your Town'
    assert page.locator('#go').count() == 0
    page.keyboard.press('Escape')
    page.locator('#practiceInfo a').first.click()
    assert page.locator('#quests').is_visible()
    assert page.locator('.desk-choices a').count() == 3
    page.locator('.desk-choices a').nth(1).click()
    page.wait_for_selector('.villagers')
    assert page.locator('#dlgTitle').inner_text() == 'Villager Hello'
    assert 'quest=' not in page.url
    page.reload()
    assert not page.locator('#dlg').is_visible()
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
