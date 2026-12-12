"""Talk to each district companion, recruit honestly, and visit the tailor."""
import os
from pathlib import Path

from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
GAME = (HERE.parents[1] / "web/dist/index.html").read_text(encoding="utf-8")
STUB = (HERE / "stub.js").read_text(encoding="utf-8")

with sync_playwright() as p:
    browser = p.chromium.launch(
        executable_path=os.getenv("CHROME", "/usr/bin/chromium"),
        chromium_sandbox=os.getenv("CHROME_SANDBOX", "1") != "0",
    )
    page = browser.new_page(viewport={"width": 320, "height": 830}, reduced_motion="reduce")
    page.set_default_timeout(5000)
    errors = []
    page.on("pageerror", lambda err: errors.append(str(err)))
    page.route("**/*", lambda r: r.fulfill(content_type="text/html; charset=utf-8", body=GAME)
               if r.request.url == "https://game.test/" else r.abort())
    page.add_init_script(STUB)
    page.goto("https://game.test/")
    page.wait_for_function("S.live")
    hints = set()
    for district, member in zip(("maker","writer","founder","seller","show"), ("Pip","Nell","Kai","Rue","Lumi")):
        page.evaluate("id => visitDistrict(id)", district)
        assert page.inner_text("#guideName") == member
        assert page.locator(".guide-picture .hero-doll").is_visible()
        assert page.locator(".edit-guide").count() == 0
        title = page.evaluate("qById(body.querySelector('button[data-q]').dataset.q).title")
        assert title in page.inner_text(".guide-party")
        hints.add(page.inner_text("#guideLine"))
        page.locator(".guide-topics button").nth(1).press("Enter")
        hints.add(page.inner_text("#guideLine"))
        page.locator(".guide-topics button").last.click()
        story = page.inner_text("#guideLine")
        hints.add(story)
        page.locator("#tourStage").press("End")
        page.click("#insideBtn")
        assert story == page.inner_text("#guideLine")
        assert page.locator(".edit-guide").count() == 0
        assert page.evaluate("dlg.scrollWidth<=dlg.clientWidth")
    assert len(hints) == 15
    assert page.evaluate("Wardrobe.party().length===1 && !S.subs.length")
    print("PASS distinct guidance, keyboard, mobile layout and preview never recruits")

    page.set_viewport_size({"width": 1280, "height": 900})
    page.evaluate("visitDistrict('maker')")
    page.locator('#dlg button[data-q="m1"]').click()
    page.fill("#ev", "Welcome to Coastport! The boats leave at the first sound of a gull.")
    page.click("#go")
    page.wait_for_function("Wardrobe.party().some(p=>p.i===1)")
    page.keyboard.press("Escape")
    page.evaluate("visitDistrict('maker')")
    assert page.inner_text("#guideLine") not in hints
    assert page.locator('#dlg button[data-q="m2"]').is_visible()
    page.click(".edit-guide")
    assert page.locator('.cast button[aria-pressed="true"]').get_attribute("aria-label") == "Pip"
    page.keyboard.press("Escape")
    page.emulate_media(color_scheme="dark")
    page.set_viewport_size({"width": 320, "height": 830})
    # Preview the complete path using local fixtures, without persisting them.
    page.evaluate("""() => {
      S.subs = Q.filter(q=>!q.future && !q.partner && !q.side).map(q=>({
        questId:q.id, tier:'judged', verdict:'pass', at:Date.now()
      }));
    }""")
    for district in ("maker","writer","founder","seller","show"):
        page.evaluate("id => visitDistrict(id)", district)
        assert page.locator("#tourPath").is_visible()
        assert page.locator(".guide-topics button").first.inner_text() == "What’s next?"
        assert page.evaluate("dlg.scrollWidth<=dlg.clientWidth")
    page.evaluate("enterSample('dev')")
    page.evaluate("visitDistrict('maker')")
    assert page.locator(".district-guide").count() == 0
    assert not errors, errors
    print("PASS next quest, unlocked tailor and sample isolation")
    browser.close()
