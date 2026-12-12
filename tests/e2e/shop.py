"""Build, export, save and revisit a Shop Sign without contacting a host."""
import os
from pathlib import Path

from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
GAME = (HERE.parents[1] / "web/dist/index.html").read_text(encoding="utf-8")
NAME = 'Poppy & "Co." <b>Market</b>'
OFFER = "Petit Jo’s picnic basket with sourdough, jam & farm cheese."
ACTION = "Order <one> basket"
TARGET = "https://orders.example.org/picnic?size=1&fruit=pear"
PROOF = "https://my-shop.example.org/market"
DESCRIPTION = (f"Shop name: {NAME}\nWhat you sell: {OFFER}\nButton text: {ACTION}\n"
               f"Button destination: {TARGET}\nShopfront: Toadstool · Night")


def download_file(page, selector, filename):
    with page.expect_download() as event:
        page.click(selector)
    assert event.value.suggested_filename == filename
    return event.value.path().read_bytes()


with sync_playwright() as p:
    browser = p.chromium.launch(
        executable_path=os.getenv("CHROME", "/usr/bin/chromium"),
        chromium_sandbox=os.getenv("CHROME_SANDBOX", "1") != "0",
    )
    page = browser.new_page(viewport={"width": 1280, "height": 860}, reduced_motion="reduce")
    page.set_default_timeout(5000)
    page.route("**/*", lambda r: r.fulfill(content_type="text/html; charset=utf-8", body=GAME)
               if r.request.url == "https://game.test/" else r.abort())
    page.add_init_script(path=HERE / "stub.js")
    errors, requests = [], []
    page.on("pageerror", lambda err: errors.append(str(err)))
    page.on("request", lambda req: requests.append(req.url))
    page.goto("https://game.test/")
    page.wait_for_function("S.live")
    page.evaluate("openQuest('s1')")
    assert page.is_visible("#shopName")
    assert page.is_disabled("#shopPoster") and page.is_disabled("#insertShop")
    page.fill("#shopName", NAME)
    page.press("#shopName", "Enter")
    assert page.evaluate("document.activeElement.id") == "shopOffer"
    page.fill("#shopOffer", OFFER)
    assert page.is_enabled("#shopPoster") and page.is_disabled("#shopDownload")
    assert page.inner_text(".shop-sign strong") == NAME
    page.fill("#shopAction", ACTION)
    for target in ["orders.example.org", "http://orders.example.org", "https://me@orders.example.org",
                   "https://a b.example.org", "https://"]:
        page.fill("#shopTarget", target)
        assert page.get_attribute("#shopTarget", "aria-invalid") == "true"
        assert page.is_disabled("#shopCopy") and page.is_disabled("#insertShop")
        assert page.is_disabled("#shopDownload")
    page.fill("#shopTarget", TARGET)
    page.press("#shopTarget", "Enter")
    assert page.evaluate("document.activeElement.id") == "shopDownload"
    assert not page.input_value("#lnk") and not page.input_value("#ev")
    assert not page.evaluate("readDraft(draftKey('s1'))")
    assert TARGET not in page.evaluate("JSON.stringify([...__STORE])")
    assert not page.locator(".shop-preview a").count()
    print("PASS live preview, text entry, HTTPS validation and no automatic submission or save")

    designs = set()
    for front in range(3):
        page.check(f'[name=shopFront][value="{front}"]')
        for palette in range(4):
            page.check(f'[name=shopPalette][value="{palette}"]')
            designs.add(page.inner_html(".shop-art"))
    assert len(designs) == 12
    page.press("[name=shopPalette]:checked", "ArrowLeft")
    assert page.is_checked('[name=shopPalette][value="2"]')
    page.press("[name=shopPalette]:checked", "ArrowRight")
    for width in (320, 375, 600, 645, 1280):
        page.set_viewport_size({"width": width, "height": 800})
        assert page.evaluate("dlg.scrollWidth <= dlg.clientWidth")
        assert page.locator(".shop-preview").evaluate("el=>el.scrollWidth<=el.clientWidth")
    page.fill("#lnk", PROOF)
    page.fill("#ev", "My existing work stays private.")
    png = download_file(page, "#shopPoster", "builder-quest-shop.png")
    assert png.startswith(b"\x89PNG") and int.from_bytes(png[16:20], "big") == 1200
    html = download_file(page, "#shopDownload", "index.html").decode("utf-8")
    assert PROOF not in html and "existing work" not in html and "Test Player" not in html
    page.evaluate("""Object.defineProperty(navigator,'clipboard',{value:{
        writeText:async text=>{window.copied=text}
    }})""")
    page.click("#shopCopy")
    assert page.evaluate("window.copied") == html
    page.evaluate("()=>{ navigator.clipboard.writeText=async ()=>{ throw new Error('denied') } }")
    page.click("#shopCopy")
    assert page.input_value("#shopManual textarea") == html
    assert page.locator("#shopManual textarea").evaluate(
        "el=>el===document.activeElement && el.selectionEnd-el.selectionStart===el.value.length")
    assert not any("example.org" in url for url in requests)
    print("PASS 12 styles, keyboard controls, mobile widths, private PNG, HTML and manual copy")

    site = browser.new_page(viewport={"width": 320, "height": 740}, java_script_enabled=False)
    site.route("**/*", lambda r: r.abort())
    network = []
    site.on("request", lambda req: network.append(req.url))
    site.set_content(html)
    assert not site.locator("script").count() and site.locator("svg").count() == 1
    assert site.title() == NAME and site.inner_text("h1") == NAME and site.inner_text("p") == OFFER
    assert site.locator("a").count() == 1 and site.inner_text("a") == ACTION
    assert site.get_attribute("a", "href") == TARGET
    assert site.evaluate("document.documentElement.scrollWidth<=innerWidth")
    assert not network
    site.close()
    print("PASS downloaded page renders offline without JavaScript and has one working link")

    page.click("#insertShop")
    assert page.input_value("#ev") == "My existing work stays private."
    page.click("#keepShopWork")
    page.click("#insertShop")
    page.fill("#shopOffer", OFFER + " Today only.")
    page.click("#insertShop")
    assert page.input_value("#ev") == "My existing work stays private."
    page.fill("#shopOffer", OFFER)
    page.click("#insertShop")
    page.click("#insertShop")
    assert page.input_value("#ev") == DESCRIPTION and page.input_value("#lnk") == PROOF
    assert page.evaluate("readDraft(draftKey('s1')).work") == DESCRIPTION
    assert page.evaluate("!derive(S.subs).done.s1")
    page.reload()
    page.wait_for_function("S.live")
    page.evaluate("openQuest('s1')")
    assert page.input_value("#shopTarget") == TARGET and page.input_value("#lnk") == PROOF
    assert page.is_checked('[name=shopFront][value="2"]') and page.is_checked('[name=shopPalette][value="3"]')
    assert download_file(page, "#shopDownload", "index.html").decode("utf-8") == html
    page.click("#discardDraft")
    page.click("#discardDraft")
    assert not page.input_value("#shopName") and not page.input_value("#shopTarget")
    assert page.is_disabled("#shopDownload") and not page.input_value("#ev")
    print("PASS separate proof link, overwrite confirmation, browser recovery and full discard")

    page.fill("#ev", DESCRIPTION)
    page.fill("#lnk", PROOF)
    page.evaluate("openQuest('s1')")
    page.click("#go")
    page.wait_for_selector(".verdict.pass")
    assert page.is_enabled("#shopDownload")
    page.wait_for_function("!!derive(S.subs).done.s1")
    page.evaluate("openQuest('s1')")
    assert page.input_value("#ev") == DESCRIPTION and page.is_visible(".shop-preview")
    assert not page.locator("#shopName, #insertShop").count()
    assert download_file(page, "#shopDownload", "index.html").decode("utf-8") == html
    assert not errors, errors
    browser.close()
    print("PASS successful submissions can be exported again from the read-only quest")
