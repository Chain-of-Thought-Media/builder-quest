"""Villager Hello. Verify inspiration, drafts, private previews and comic exports."""
import os
from pathlib import Path

from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
GAME = (HERE.parents[1] / "web/dist/index.html").read_text(encoding="utf-8")
DIALOGUE = """Hello, stranger!
Have you met my cabbage?
She gives excellent advice.
What’s that, Sprout?
Yes, let’s invite our guest to tea."""

with sync_playwright() as p:
    browser = p.chromium.launch(
        executable_path=os.getenv("CHROME", "/usr/bin/chromium"),
        chromium_sandbox=os.getenv("CHROME_SANDBOX", "1") != "0",
    )
    page = browser.new_page(viewport={"width": 360, "height": 780})
    page.route("**/*", lambda r: r.fulfill(content_type="text/html; charset=utf-8", body=GAME)
               if r.request.url == "https://game.test/" else r.abort())
    page.add_init_script(path=HERE / "stub.js")
    page.set_default_timeout(5000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto("https://game.test/")
    page.wait_for_function("S.live")
    # On a phone the quest paths fold, with the recommended district (the Workshop) open: open the Library first.
    page.click('[data-region="writer"]')
    page.locator('.node[data-q="w1"]').click()
    habit = page.inner_text(".habit")
    page.click("#newHabit")
    assert page.inner_text(".habit") != habit
    page.get_by_role("button", name="Frog", exact=True).click()
    assert page.input_value("#ev") == ""
    assert page.is_disabled("#saveComic")
    assert not page.evaluate("readDraft(draftKey('w1'))")
    page.fill("#ev", "Hello\n\n<stranger>")
    assert page.inner_text("#comicCount") == "2 of 5 lines"
    assert page.get_attribute("#comicPreview", "aria-label").startswith("Frog comic. Hello <stranger>")
    assert page.locator(".comic stranger").count() == 0
    assert page.is_disabled("#saveComic")
    page.fill("#ev", DIALOGUE)
    assert page.evaluate("dlg.scrollWidth <= dlg.clientWidth")
    assert page.evaluate("readDraft(draftKey('w1')).work") == DIALOGUE
    assert page.is_enabled("#saveComic")
    assert page.evaluate("!derive(S.subs).done.w1")
    print("PASS ideas, blank lines, live preview, mobile fit and draft contents")

    page.reload()
    page.wait_for_function("S.live")
    page.evaluate("openQuest('w1')")
    assert page.input_value("#ev") == DIALOGUE
    assert page.is_visible("#comicPreview")
    before = page.evaluate("comicPreview.toDataURL()")
    page.get_by_role("button", name="Cat", exact=True).click()
    assert page.evaluate("comicPreview.toDataURL()") != before
    assert page.input_value("#ev") == DIALOGUE
    with page.expect_download() as download:
        page.click("#saveComic")
    image = download.value.path().read_bytes()
    assert image.startswith(b"\x89PNG") and int.from_bytes(image[16:20], "big") == 900
    assert not page.evaluate("derive(S.subs).done.w1")
    assert "cabbage" not in page.evaluate("JSON.stringify([...__STORE])")
    print("PASS restore, character switch, local PNG and no automatic submission")

    for invalid in [DIALOGUE + "\nExtra", DIALOGUE + "x" * 161]:
        page.fill("#ev", invalid)
        assert page.is_disabled("#saveComic")
        assert not page.is_visible("#comicPreview")
        assert page.input_value("#ev") == invalid
    page.fill("#ev", DIALOGUE)
    page.click("#discardDraft")
    page.click("#discardDraft")
    assert not page.is_visible("#comicPreview")
    assert page.is_disabled("#saveComic")
    page.fill("#ev", DIALOGUE)
    page.click("#go")
    page.wait_for_selector(".verdict.pass")
    assert page.is_enabled("#saveComic")
    page.wait_for_function("!!derive(S.subs).done.w1")
    page.click("#dlgX")
    page.evaluate("openQuest('w1')")
    assert page.locator("#ev").evaluate("el => el.readOnly")
    assert not page.is_visible("#newHabit")
    assert page.is_enabled("#saveComic")
    assert page.is_visible("#comicPreview")
    assert page.input_value("#ev") == DIALOGUE
    assert not errors, errors
    print("PASS export limits, discard and availability after judging")
    browser.close()
