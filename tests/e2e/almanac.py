"""Illustrate a year, print an unfinished page, save a draft and export after a pass."""
import os
import struct
from pathlib import Path

from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
GAME = (HERE.parents[1] / "web/dist/index.html").read_text(encoding="utf-8")
SEASONS = ("Spring", "Summer", "Autumn", "Winter")
FAVORITES = ("Wild flowers", "Rain & rainbows", "稲の香り", "Midnight swims",
             "Cinnamon toast", "Picking apples", "Fluffy socks", "Sleds in the snow")
TITLE = 'My <b>year</b> in "small things"'
NOTE = "I hung this on my kitchen wall."
WORK = (f"Seasonal almanac — {TITLE}" +
        "".join(f"\n\n{s}\n• {FAVORITES[i*2]}\n• {FAVORITES[i*2+1]}" for i, s in enumerate(SEASONS))
        + "\n\nIllustration — Observatory · Moonlight · Rabbit\n\n")


def download(page):
    with page.expect_download() as event:
        page.click("#almanacSave")
    assert event.value.suggested_filename == "builder-quest-almanac.png"
    png = event.value.path().read_bytes()
    assert png.startswith(b"\x89PNG\r\n\x1a\n") and struct.unpack(">II", png[16:24]) == (2400, 3000)
    return png


with sync_playwright() as p:
    browser = p.chromium.launch(
        executable_path=os.getenv("CHROME", "/usr/bin/chromium"),
        chromium_sandbox=os.getenv("CHROME_SANDBOX", "1") != "0",
    )
    page = browser.new_page(viewport={"width": 1280, "height": 860}, reduced_motion="reduce")
    page.set_default_timeout(8000)
    page.route("**/*", lambda r: r.fulfill(content_type="text/html; charset=utf-8", body=GAME)
               if r.request.url == "https://game.test/" else r.abort())
    page.add_init_script(path=HERE / "stub.js")
    errors = []
    page.on("pageerror", lambda err: errors.append(str(err)))
    page.goto("https://game.test/")
    page.wait_for_function("S.live")
    page.evaluate("openQuest('sq-almanac')")
    assert page.is_visible("#almanacSpring1") and not page.is_visible(".alm-motes")
    assert page.locator(".alm-layers canvas").evaluate_all(
        "layers=>layers.length>0 && layers.every(el=>getComputedStyle(el).animationName==='none')")
    assert page.is_disabled("#insertAlmanac")
    page.evaluate("""()=>{
        window.defaultUse = claude.use
        claude.use = async cap => cap === 'downloads'
            ? {save: async ()=>{throw {code:'cancelled'}}} : window.defaultUse(cap)
    }""")
    page.click("#almanacSave")
    page.wait_for_function("document.querySelector('#almanacStatus').textContent==='Save canceled.'")
    assert page.is_enabled("#almanacSave") and not page.locator("#almanacStudio .pin-print").count()
    page.evaluate("()=>{claude.use=window.defaultUse}")
    blank = download(page)
    page.wait_for_selector("#almanacStudio .pin-print")
    page.fill("#almanacSpring1", FAVORITES[0])
    assert "hand" in page.inner_text("#almanacStatus")
    assert not page.locator("#almanacStudio .pin-print").count()
    partial = download(page)
    assert blank != partial and page.is_disabled("#insertAlmanac")
    assert not page.input_value("#ev") and not page.evaluate("readDraft(draftKey('sq-almanac'))")
    assert not page.evaluate("S.subs.length")
    print("PASS blank and partial prints, no incidental draft or submission")

    spring = 'button[data-season="0"]'
    page.press(spring, "ArrowLeft")
    assert page.is_visible("#almanacWinter1")
    page.keyboard.press("Home")
    assert page.is_visible("#almanacSpring1")
    scenes = set()
    for s in range(4):
        page.click(f'button[data-season="{s}"]')
        scenes.add(page.locator("#almanacScene canvas").evaluate("el=>el.toDataURL()"))
    assert len(scenes) == 4
    page.click(spring)
    designs = set()
    for landmark in range(3):
        page.check(f'[name=almanac-landmark][value="{landmark}"]')
        for light in range(3):
            page.check(f'[name=almanac-light][value="{light}"]')
            for visitor in range(3):
                page.check(f'[name=almanac-visitor][value="{visitor}"]')
                designs.add(page.locator("#almanacScene canvas").evaluate("el=>el.toDataURL()"))
    assert len(designs) == 27
    page.press("[name=almanac-visitor]:checked", "ArrowLeft")
    assert page.is_checked('[name=almanac-visitor][value="1"]')
    for width in (320, 360, 390, 620, 640, 1280):
        page.set_viewport_size({"width": width, "height": 850})
        assert page.evaluate("dlg.scrollWidth<=dlg.clientWidth")
        assert page.locator("#almanacStudio").evaluate("el=>el.scrollWidth<=el.clientWidth")
        assert page.locator(".alm-style fieldset").evaluate_all("""groups=>groups.every(group=>
            new Set([...group.querySelectorAll('label')].map(el=>el.offsetTop)).size===1)""")
    print("PASS keyboard navigation, reduced motion, four seasons, 27 designs and mobile sizing")

    page.focus("#almanacSpring1")
    for i, favorite in enumerate(FAVORITES):
        field = f"almanac{SEASONS[i//2]}{1+i%2}"
        assert page.evaluate("document.activeElement.id") == field
        page.fill("#" + field, favorite)
        page.keyboard.press("Enter")
    assert page.evaluate("document.activeElement.id") == "almanacTitle"
    page.fill("#almanacTitle", TITLE)
    page.press("#almanacTitle", "Enter")
    page.keyboard.press("Enter")
    assert page.is_visible("#almanacSheet") and page.is_hidden("#almanacEditor")
    alt = page.get_attribute("#almanacSheet", "aria-label")
    assert TITLE in alt and all(item in alt for item in FAVORITES)
    assert not page.evaluate("S.subs.length") and not page.input_value("#ev")
    finished = download(page)
    assert finished != partial
    page.fill("#ev", "Unrelated notes")
    page.click("#insertAlmanac")
    page.click("#keepAlmanac")
    assert page.input_value("#ev") == "Unrelated notes"
    page.click("#insertAlmanac")
    page.fill("#ev", "Revised notes")
    page.click("#insertAlmanac")
    assert page.input_value("#ev") == "Revised notes"
    page.click("#insertAlmanac")
    assert page.input_value("#ev") == WORK
    assert page.evaluate("readDraft(draftKey('sq-almanac')).work") == WORK
    assert page.is_disabled("#insertAlmanac") and not page.evaluate("S.subs.length")
    print("PASS accessible preview, explicit insertion, no claims of sharing, safe replacement")

    page.fill("#ev", WORK + NOTE)
    page.reload()
    page.wait_for_function("S.live")
    page.evaluate("openQuest('sq-almanac')")
    assert page.input_value("#almanacTitle") == TITLE
    assert page.is_checked('[name=almanac-visitor][value="1"]')
    assert download(page) == finished
    page.fill("#almanacTitle", "New title")
    page.click("#insertAlmanac")
    assert "keep the note" in page.inner_text("#almanacDraft")
    page.click("#insertAlmanac")
    assert page.input_value("#ev") == WORK.replace(TITLE, "New title") + NOTE
    page.click("#discardDraft")
    page.click("#discardDraft")
    assert not page.input_value("#ev") and not page.input_value("#almanacSpring1")
    assert not page.input_value("#almanacTitle") and page.is_disabled("#insertAlmanac")
    print("PASS draft restoration, note preservation and discard")

    page.fill("#ev", WORK + NOTE)
    page.evaluate("openQuest('sq-almanac')")
    page.click("#go")
    page.wait_for_selector(".verdict.pass")
    assert page.is_enabled("#almanacSave")
    page.wait_for_function("!!derive(S.subs).done['sq-almanac']")
    page.evaluate("openQuest('sq-almanac')")
    assert not page.locator("#almanacEditor,#insertAlmanac").count()
    assert page.is_visible("#almanacSheet")
    assert NOTE not in page.get_attribute("#almanacSheet", "aria-label")
    assert download(page) == finished
    assert not errors, errors
    browser.close()
    print("PASS identical read-only reprint after a pass, with private proof excluded")
