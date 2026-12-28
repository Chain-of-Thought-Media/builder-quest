"""Exercise the private Founder scratchpad, explicit insert, saved draft and card."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
GAME = (HERE.parents[1] / "web/dist/index.html").read_text(encoding="utf-8")
STUB = (HERE / "stub.js").read_text(encoding="utf-8")
EXPECTED = "For night nurses who miss the bus, I’m building a ride board."

with sync_playwright() as p:
    browser = p.chromium.launch(
        executable_path=os.getenv("CHROME", "/usr/bin/chromium"),
        chromium_sandbox=os.getenv("CHROME_SANDBOX", "1") != "0",
    )
    page = browser.new_page(viewport={"width": 375, "height": 820})
    page.route("**/*", lambda r: r.fulfill(content_type="text/html; charset=utf-8", body=GAME)
               if r.request.url == "https://game.test/" else r.abort())
    page.add_init_script(STUB)
    page.set_default_timeout(5000)
    errors = []
    page.on("pageerror", lambda err: errors.append(str(err)))
    page.goto("https://game.test/")
    page.wait_for_function("S.live")
    page.evaluate("openQuest('f1')")
    page.fill("#pitchWho", "night nurses")
    page.press("#pitchWho", "Enter")
    assert page.evaluate("document.activeElement.id") == "pitchProblem"
    page.fill("#pitchProblem", "miss the bus")
    page.fill("#pitchWhat", "a ride board.")
    assert page.inner_text("#pitchStudio output") == EXPECTED
    assert page.input_value("#ev") == ""
    assert not page.evaluate("readDraft(draftKey('f1'))")
    assert page.evaluate("dlg.scrollWidth <= dlg.clientWidth")
    page.click("#insertPitch")
    assert page.input_value("#ev") == EXPECTED
    assert page.evaluate("readDraft(draftKey('f1')).work") == EXPECTED
    assert page.evaluate("!derive(S.subs).done.f1")
    print("PASS guided phrases, keyboard, explicit insertion, autosave and mobile layout")

    page.reload()
    page.wait_for_function("S.live")
    page.evaluate("openQuest('f1')")
    assert page.input_value("#ev") == EXPECTED
    assert page.is_visible("#pitchCard canvas")
    page.click("#pitchStudio summary")
    page.fill("#pitchWho", "bakers")
    page.fill("#pitchProblem", "waste dough")
    page.fill("#pitchWhat", "a batch planner")
    page.click("#insertPitch")
    assert page.input_value("#ev") == EXPECTED
    page.get_by_role("button", name="Keep my work").click()
    page.click("#insertPitch")
    page.fill("#pitchWhat", "a recipe planner")
    page.click("#insertPitch")
    assert page.input_value("#ev") == EXPECTED
    page.click("#insertPitch")
    assert page.input_value("#ev").endswith("a recipe planner.")
    page.fill("#ev", "x" * 401)
    assert not page.is_visible("#pitchCard canvas")
    page.fill("#ev", EXPECTED)
    with page.expect_download() as download:
        page.click("#pitchCard button")
    assert download.value.path().read_bytes().startswith(b"\x89PNG")
    assert not page.evaluate("derive(S.subs).done.f1")
    assert EXPECTED not in page.evaluate("JSON.stringify([...__STORE])")
    print("PASS restore, cancel, reconfirm after an edit and download a private PNG")

    page.click("#discardDraft")
    page.click("#discardDraft")
    assert not page.is_visible("#pitchCard")
    assert page.input_value("#pitchWho") == ""
    page.fill("#ev", EXPECTED)
    page.click("#go")
    page.wait_for_selector(".verdict.pass")
    assert page.is_enabled("#pitchCard button")
    assert not errors, errors
    browser.close()
    print("PASS discard clears card and the export remains available after judging")
