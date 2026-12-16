"""The public town scene stays keyboard-accessible, pausable and in frame."""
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
    page = browser.new_page(viewport={"width": 320, "height": 800}, reduced_motion="reduce")
    page.on("pageerror", lambda err: errors.append(str(err)))
    page.set_default_timeout(5000)
    page.goto(url)
    scene = page.locator(".village")

    def frame():
        return page.locator(".weather").evaluate("canvas => canvas.toDataURL()")

    def inside(selector):
        return scene.evaluate("""(el, selector) => {
          const parent = el.getBoundingClientRect();
          const child = el.querySelector(selector).getBoundingClientRect();
          return parent.left <= child.left && parent.right >= child.right &&
                 parent.top <= child.top && parent.bottom >= child.bottom;
        }""", selector)

    assert page.get_by_role("button", name="Play animation").is_visible()
    first = frame()
    page.wait_for_timeout(180)
    assert frame() == first
    page.get_by_role("button", name="Play animation").click()
    page.wait_for_function('value => document.querySelector(".weather").toDataURL() !== value', arg=first)
    page.get_by_role("button", name="Pause animation").click()
    paused = frame()
    page.wait_for_timeout(180)
    assert frame() == paused
    page.get_by_role("button", name="Show town at night").click()
    page.locator(".town").evaluate("img => img.decode()")
    assert page.locator(".town").get_attribute("src") == "moonrise.webp"
    assert frame() != paused
    assert page.locator("html").get_attribute("data-sky") == "night"
    assert inside(".cat") and inside(".cat-invite") and inside(".motion")
    cat = page.get_by_role("button", name="Ask Miso", exact=False)
    cat.press("Enter")
    assert inside("#cat-note")
    idea = page.locator(".cat-idea:visible a")
    first_link = idea.get_attribute("href")
    page.keyboard.press("Tab")
    assert page.evaluate('document.activeElement.matches(".another")')
    page.keyboard.press("Enter")
    assert idea.get_attribute("href") != first_link
    page.keyboard.press("Escape")
    assert cat.evaluate("el => el===document.activeElement")
    cat.click()
    idea.click()
    assert page.locator(".practice-link").is_visible()
    assert page.locator(".town").get_attribute("src") == "../moonrise.webp"
    assert page.get_by_role("button", name="Play animation").is_visible()
    assert inside(".cat") and inside(".cat-invite") and inside(".motion")
    assert page.locator("html").get_attribute("data-sky") == "night"
    page.get_by_role("button", name="Show town by day").click()
    cat.click()
    assert inside("#cat-note")
    assert not page.url.endswith(idea.get_attribute("href").removeprefix("../"))
    page.keyboard.press("Escape")
    page.set_viewport_size({"width": 1440, "height": 900})
    page.goto(url)
    assert page.locator(".town").get_attribute("src") == "town.webp"
    assert page.get_by_role("button", name="Play animation").is_visible()
    cat.click()
    assert inside("#cat-note")
    assert not errors, errors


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
    print("Harbor animation and cat checks passed")
