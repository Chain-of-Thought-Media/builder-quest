"""Take the district tour in headless Chrome and verify growth previews stay local."""
import os
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

HERE = Path(__file__).resolve().parent
GAME = (HERE.parents[1] / "web/dist/index.html").read_text(encoding="utf-8")

with sync_playwright() as p:
    browser = p.chromium.launch(
        executable_path=os.getenv("CHROME", "/usr/bin/chromium"),
        chromium_sandbox=os.getenv("CHROME_SANDBOX", "1") != "0",
    )
    page = browser.new_page(viewport={"width": 1280, "height": 920}, reduced_motion="no-preference")
    page.route("**/*", lambda r: r.fulfill(content_type="text/html; charset=utf-8", body=GAME)
               if r.request.url == "https://game.test/" else r.abort())
    page.add_init_script(path=HERE / "stub.js")
    page.set_default_timeout(6000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto("https://game.test/")
    page.wait_for_function("S.live")
    door = page.locator("#insideBtn")
    slider = page.locator("#tourStage")
    art = page.locator("#tourArt .room-art")
    motion = "() => [...document.querySelectorAll('.room-art *')].some(el => getComputedStyle(el).animationName !== 'none')"
    page.locator('#world [data-go="maker"]').click()
    for i, name in enumerate(["Workshop", "Library", "Harbor", "Market", "Stage"]):
        expect(door).to_be_visible()
        door.press("Enter")
        expect(art).to_be_visible()
        assert name in art.get_attribute("aria-label")
        assert page.evaluate(motion)
        scenes = set()
        for stage in range(5):
            if stage:
                slider.press("ArrowRight")
            assert slider.input_value() == str(stage)
            assert f"{stage} " in art.get_attribute("aria-label")
            scenes.add(art.inner_html())
        assert len(scenes) == 5
        assert page.evaluate("dlg.scrollWidth <= dlg.clientWidth")
        door.click()
        expect(art).to_have_count(0)
        assert slider.input_value() == "4"
        if i < 4:
            page.locator(".tour-nav button").last.click()
    assert page.evaluate("S.subs.length === 0 && derive(S.subs).xp === 0")
    print("PASS five interiors, keyboard preview, outside switch and unchanged progress")

    page.click("#dlgX")
    page.click("#motionBtn")
    page.set_viewport_size({"width": 360, "height": 780})
    page.locator('#world [data-go="maker"]').click()
    door.click()
    expect(art).to_be_visible()
    assert not page.evaluate(motion)
    assert page.evaluate("dlg.scrollWidth <= dlg.clientWidth")
    size = art.bounding_box()
    assert abs(size["width"] - 2 * size["height"]) < 2
    page.click("#dlgX")
    page.click("#motionBtn")
    page.emulate_media(reduced_motion="reduce")
    page.locator('#world [data-go="maker"]').click()
    door.click()
    expect(art).to_be_visible()
    assert not page.evaluate(motion)
    assert not errors, errors
    print("PASS mobile panorama, pause switch and reduced motion")
    browser.close()
