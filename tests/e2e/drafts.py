"""Exercise browser-local drafts against the same game and artifact stub as handoff.py."""
import os
from pathlib import Path

from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
GAME = (HERE.parents[1] / "web/dist/index.html").read_text(encoding="utf-8")
STUB = (HERE / "stub.js").read_text(encoding="utf-8")
WORK = 'The town of Lanternfall says “hello” to <b>all weary travellers</b>.'
URL = "https://example.org/lanternfall"

with sync_playwright() as p:
    browser = p.chromium.launch(
        executable_path=os.environ.get("CHROME", "/usr/bin/chromium"),
        chromium_sandbox=os.environ.get("CHROME_SANDBOX", "1") != "0",
    )
    ctx = browser.new_context(viewport={"width": 375, "height": 820})
    ctx.route("**/*", lambda route: route.fulfill(content_type="text/html; charset=utf-8", body=GAME)
              if route.request.url == "https://game.test/" else route.abort())
    ctx.add_init_script(STUB)
    page = ctx.new_page()
    page.set_default_timeout(5000)
    errors = []
    page.on("pageerror", lambda err: errors.append(str(err)))
    page.goto("https://game.test/")
    page.wait_for_function("S.live")
    page.evaluate("openQuest('m1')")
    page.fill("#ev", WORK)
    page.keyboard.press("Escape")
    page.evaluate("openQuest('p-suno')")
    page.fill("#lnk", URL)
    page.fill("#ev", "Some lyrics")
    page.reload()
    page.wait_for_function("S.live")
    assert page.evaluate("questDrafts().map(d=>d.id)") == ["p-suno", "m1"]
    assert page.evaluate("questDrafts().every(d=>Object.keys(d).length===2)")
    page.evaluate("openQuest('p-suno')")
    assert page.input_value("#lnk") == URL and page.input_value("#ev") == "Some lyrics"
    page.click("#discardDraft")
    assert page.input_value("#ev") == "Some lyrics"
    page.click("#discardDraft")
    assert page.input_value("#ev") == page.input_value("#lnk") == ""
    assert page.evaluate("questDrafts().map(d=>d.id)") == ["m1"]
    print("PASS reload, ordering, work and link, confirmed discard")

    assert WORK not in page.evaluate("JSON.stringify([...__STORE])")
    page.evaluate("S.sample='sample'")
    assert page.evaluate("questDrafts()") == []
    page.evaluate("S.sample=null; S.uid='u-ann'; openQuest('m1')")
    assert page.input_value("#ev") == "" and page.evaluate("questDrafts()") == []
    page.evaluate("S.uid=null; openQuest('m1')")
    page.fill("#ev", "No player yet")
    assert "unavailable" in page.inner_text("#draftBar")
    page.evaluate("S.uid='u-me'; openQuest('m1',{work:'Other work from my agent'})")
    page.click("#restoreDraft")
    assert page.input_value("#ev") == WORK
    assert page.evaluate("dlg.scrollWidth <= dlg.clientWidth")
    print("PASS sample, account and handoff isolation, mobile layout")

    page.evaluate("""() => { window.passJudge = judge;
        judge = async ()=>({verdict:'needs_more', checks:[false], feedback:'Try again.'}); }""")
    page.click("#go")
    page.wait_for_selector(".verdict.more")
    page.keyboard.press("Escape")
    page.evaluate("openQuest('m1')")
    assert page.input_value("#ev") == WORK
    page.evaluate("() => { judge = window.passJudge; }")
    page.click("#go")
    page.wait_for_selector(".verdict.pass")
    page.wait_for_function("!readDraft(draftKey('m1'))")
    print("PASS retry keeps work and pass clears it")

    page.evaluate("openQuest('p-suno')")
    page.fill("#ev", WORK)
    page.evaluate("openQuest('p-suno', {work:'A different submission from my agent.'})")
    page.click("#go")
    page.wait_for_function("derive(S.subs).done['p-suno']")
    page.evaluate("openQuest('p-suno')")
    page.click("#leftoverDraft summary")
    assert page.input_value("#leftoverDraft textarea") == WORK
    page.click("#leftoverDraft button")
    page.click("#leftoverDraft button")
    assert page.evaluate("readDraft(draftKey('p-suno'))") is None
    print("PASS recover an alternate draft after a different version passes")

    page.evaluate("""() => { openQuest('w1');
        Storage.prototype.setItem = ()=>{ throw new DOMException('Full', 'QuotaExceededError') }; }""")
    page.fill("#ev", WORK)
    assert "Couldn’t save" in page.inner_text("#draftBar")
    assert page.input_value("#ev") == WORK and not page.is_disabled("#go")
    assert not errors, errors
    print("PASS storage full, work remains editable")
    browser.close()
