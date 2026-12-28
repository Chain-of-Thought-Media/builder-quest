"""Ada's illustrated study, expressions, motion control and static card export."""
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
    page = browser.new_page(viewport={"width": 1280, "height": 820}, reduced_motion="no-preference")
    page.route("**/*", lambda r: r.fulfill(content_type="text/html; charset=utf-8", body=GAME)
               if r.request.url == "https://game.test/" else r.abort())
    page.add_init_script(STUB)
    page.set_default_timeout(5000)
    errors = []
    page.on("pageerror", lambda err: errors.append(str(err)))
    page.goto("https://game.test/")
    page.wait_for_function("S.live")
    page.evaluate("openAda()")
    study = page.locator(".ada-study")
    face = study.locator(".ada-face")
    assert face.get_attribute("data-mood") == "welcome"
    assert study.evaluate("s => s.getAnimations({subtree:true}).length > 0")
    page.emulate_media(reduced_motion="reduce")
    assert not study.evaluate("s => s.getAnimations({subtree:true}).length")
    page.set_viewport_size({"width": 320, "height": 760})
    assert page.evaluate("dlg.scrollWidth <= dlg.clientWidth")
    assert page.locator(".speech").bounding_box()["width"] >= 210
    assert face.bounding_box()["width"] >= 70
    page.click("#cIdea")
    page.fill("#idea", "A letter from a village of cats.")
    page.evaluate("""() => {
      coach = () => new Promise(resolve => window.completePlan = resolve);
    }""")
    page.click("#ideaGo")
    assert face.get_attribute("data-mood") == "thinking"
    page.evaluate("completePlan({error:'Try again.'})")
    assert face.get_attribute("data-mood") == "encourage"
    # An answer with nothing in it saves nothing and says to try again, with the idea still in the box.
    ideas = "[...window.__STORE.values()].filter(v=>v && v.kind==='idea').length"
    page.click("#ideaGo")
    page.evaluate("completePlan({pitch:'', encouragement:'', questions:[], first_step:'', quests:[]})")
    page.wait_for_timeout(200)
    assert "without a plan" in page.inner_text("#ideaOut"), page.inner_text("#ideaOut")
    assert page.evaluate(ideas) == 0 and page.input_value("#idea") == "A letter from a village of cats."
    page.click("#ideaGo")
    page.evaluate("completePlan({pitch:'A village newsletter', quests:['w1']})")
    page.locator("#adaBody .plan").wait_for()
    assert face.get_attribute("data-mood") == "delight"
    assert page.evaluate("""async () => {
      const card = await badgeCard(qById('m1'), 'judged');
      return card.type==='image/png' && card.size > 0;
    }""")
    print("PASS responsive study, reduced motion, expressions and static PNG export")
    page.keyboard.press("Escape")
    page.evaluate("openQuest('w1')")
    page.fill("#ev", "A visiting baker who greets everyone with a pun.")
    page.evaluate("""() => {
      window.originalJudge = judge;
      judge = () => new Promise(resolve => window.completeReading = resolve);
    }""")
    page.click("#go")
    assert page.locator(".thinking .ada-face").get_attribute("data-mood") == "thinking"
    page.evaluate("completeReading({verdict:'needs_more', feedback:'Try again.', checks:[false]})")
    assert page.locator(".verdict.more .ada-face").get_attribute("data-mood") == "encourage"
    page.evaluate("() => { judge = window.originalJudge; }")
    page.click("#go")
    assert page.locator(".verdict.pass .ada-face").get_attribute("data-mood") == "delight"
    assert not errors, errors
    print("PASS reading, revision and pass expressions")
    browser.close()
