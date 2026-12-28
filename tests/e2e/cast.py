"""The comic stars the player's saved builder or an unlocked companion."""
import base64
import json
import os
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

HERE = Path(__file__).resolve().parent
GAME = (HERE.parents[1] / "web/dist/index.html").read_text(encoding="utf-8")
STUB = (HERE / "stub.js").read_text(encoding="utf-8")
WORDS = "Good day!\nI collect endings.\nHow does your story end?\nAnother chapter?\nI’ll wait."

with sync_playwright() as p:
    browser = p.chromium.launch(
        executable_path=os.getenv("CHROME", "/usr/bin/chromium"),
        chromium_sandbox=os.getenv("CHROME_SANDBOX", "1") != "0",
    )
    errors = []

    def start(width, passes):
        page = browser.new_page(viewport={"width": width, "height": 860}, reduced_motion="reduce")
        page.route("**/*", lambda r: r.fulfill(content_type="text/html; charset=utf-8", body=GAME)
                   if r.request.resource_type == "document" else r.abort())
        seed = {f"data/users/u-me/{q}": dict(questId=q, tier="judged", verdict="pass",
                evidence=WORDS if q == "w1" else "Another quest", at=1700000000000 + i)
                for i, q in enumerate(passes)}
        page.add_init_script("window.__SEED=" + json.dumps(seed) + ";\n" + STUB)
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.set_default_timeout(6000)
        page.goto("https://game.test/")
        page.wait_for_function("S.live")
        return page

    def choose(name):
        button = page.locator(".villagers").get_by_role("button", name=name, exact=True)
        button.press("Enter")
        expect(button).to_have_attribute("aria-pressed", "true")
        expect(page.locator("#saveComic")).to_be_enabled()
        assert page.get_attribute("#comicPreview", "aria-label").startswith(name + " comic.")
        return page.evaluate("comicPreview.toDataURL()")

    page = start(360, [])
    page.click("#wardrobeBtn")
    page.click('[data-slot=outfit][data-choice="1"]')
    page.click('[data-slot=dye][data-choice="2"]')
    page.click("#wear")
    outfit = page.inner_html("#model svg")
    page.press("#dlgX", "Enter")
    page.evaluate("openQuest('w1')")
    expect(page.locator(".villagers [data-cast-member]")).to_have_count(1)
    assert page.inner_html(".villagers .hero-doll") == outfit
    page.fill("#ev", WORDS)
    original = choose("Fox")
    builder = choose("You")
    assert original != builder
    assert page.evaluate("dlg.scrollWidth <= dlg.clientWidth")
    with page.expect_download() as download:
        page.click("#saveComic")
    assert download.value.path().read_bytes() == base64.b64decode(builder.split(",")[1])
    assert page.evaluate("readDraft(draftKey('w1')).work") == WORDS
    assert page.evaluate("!S.subs.length")
    page.keyboard.press("Escape")
    page.evaluate("enterSample('maya')")
    assert page.evaluate("Wardrobe.party().length === 0")
    page.locator('.node[data-q="w1"]').click()
    assert not page.is_visible("#dlg") and not page.is_visible(".villagers")
    page.close()
    print("PASS saved outfit, locked roster, private PNG, draft and sample privacy")

    page = start(1280, ["m1", "w1", "f1", "s1", "x1"])
    page.evaluate("openQuest('w1')")
    assert page.locator("#ev").evaluate("el => el.readOnly")
    expect(page.locator(".villagers [data-cast-member]")).to_have_count(6)
    images = {choose(name) for name in ["You", "Pip", "Nell", "Kai", "Rue", "Lumi"]}
    assert len(images) == 6
    page.set_viewport_size({"width": 320, "height": 740})
    assert page.evaluate("dlg.scrollWidth <= dlg.clientWidth")
    assert choose("Cat") not in images
    assert page.input_value("#ev") == WORDS
    assert not errors, errors
    print("PASS full cast, completed quest, mobile fit and animal fallback")
    browser.close()
