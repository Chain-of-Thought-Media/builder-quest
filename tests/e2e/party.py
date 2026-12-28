"""Party portraits use the saved crew, never a locked or pending outfit."""
import json
import os
import struct
from pathlib import Path
from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
GAME = (HERE.parents[1] / "web/dist/index.html").read_text(encoding="utf-8")
STUB = (HERE / "stub.js").read_text(encoding="utf-8")


def portrait(page):
    with page.expect_download() as event:
        page.click("#partySave")
    data = event.value.path().read_bytes()
    assert event.value.suggested_filename == "builder-quest-party.png"
    assert data.startswith(b"\x89PNG") and struct.unpack(">II", data[16:24]) == (1920, 1200)
    return data


with sync_playwright() as p:
    browser = p.chromium.launch(
        executable_path=os.getenv("CHROME", "/usr/bin/chromium"),
        chromium_sandbox=os.getenv("CHROME_SANDBOX", "1") != "0",
    )
    errors = []

    def visit(width, practice=False):
        tab = browser.new_page(viewport={"width": width, "height": 800}, reduced_motion="reduce")
        tab.set_default_timeout(6000)
        tab.on("pageerror", lambda err: errors.append(str(err)))
        tab.route("**/*", lambda r: r.fulfill(content_type="text/html; charset=utf-8", body=GAME)
                  if r.request.resource_type == "document" else r.abort())
        if not practice:
            quests = ["m1", "w1", "f1", "s1", "x1", "x3"]
            seed = {f"data/users/u-me/{q}": dict(questId=q, tier="judged", at=1700000000000+i,
                    verdict="pass", evidence="Private work", feedback="OK") for i, q in enumerate(quests)}
            seed["data/users/u-me/wardrobe-2"] = dict(
                kind="wardrobe", look=dict(skin=2, hair=3, style=2, hat=5, outfit=7, dye=4))
            tab.add_init_script("window.__SEED=" + json.dumps(seed) + ";\n" + STUB)
        tab.goto("https://game.test/" + ("practice.html" if practice else ""))
        if not practice:
            tab.wait_for_function("S.live && Wardrobe.party().length===6")
        tab.click("#wardrobeBtn")
        return tab

    page = visit(320, practice=True)
    page.click('[data-slot="dye"][data-choice="4"]')
    page.click("#wear")
    page.click('[data-slot="member"][data-choice="2"]')
    page.click("#partyBtn")
    assert page.locator("[data-party-member]").count() == 1
    assert page.evaluate("Wardrobe.party()[0].look.dye===4")
    assert "#844ac7" in page.inner_html('[data-party-member="0"]')
    assert page.locator("#partyDialog").evaluate("el=>el.scrollWidth<=el.clientWidth")
    assert not page.is_visible("#partyMotion")
    assert not page.locator("#partyArt").evaluate("el=>el.getAnimations({subtree:true}).length")
    first = portrait(page)
    assert page.is_visible("#partyDialog .pin-print")
    page.click('[data-sky="2"]')
    assert page.get_attribute('[data-sky="2"]', "aria-pressed") == "true"
    assert not page.locator("#partyDialog .pin-print").count()
    assert first != portrait(page)
    page.keyboard.press("Escape")
    page.wait_for_selector("#partyDialog", state="detached")
    assert page.evaluate("dlg.open && document.activeElement.id==='partyBtn'")
    page.click("#dlgX")
    page.click("#samplePreview")
    page.evaluate("openParty()")
    assert not page.locator("#partyDialog").count()
    page.close()
    print("PASS solo portrait, mobile, saved look, gallery offer, PNGs, keyboard and sample privacy")

    page = visit(1280)
    page.emulate_media(reduced_motion="no-preference")
    page.click("#partyBtn")
    assert page.locator("[data-party-member]").count() == 6
    assert "Private work" not in page.inner_html("#partyDialog")
    assert page.evaluate("Wardrobe.party()[2].look.hat===5")
    assert "#844ac7" in page.inner_html('[data-party-member="2"]')
    page.click('[data-sky="1"]')
    moving = "document.querySelector('#partyArt').getAnimations({subtree:true}).length"
    assert page.evaluate(moving)
    page.click("#partyMotion")
    assert not page.evaluate(moving)
    page.click("#partyMotion")
    assert page.evaluate(moving)
    page.evaluate("document.documentElement.classList.add('quiet-town')")
    assert not page.evaluate(moving)
    assert not page.is_visible("#partyMotion")
    portrait(page)
    page.click("#partyClose")
    page.wait_for_selector("#partyDialog", state="detached")
    assert page.is_visible("#wardrobeBtn") and page.is_visible(".wardrobe")
    assert not errors, errors
    browser.close()
    print("PASS full expedition with saved companions, pause, quiet town and independent modal")
