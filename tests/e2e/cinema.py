"""Public renderer, weather, camera controls and an offline reduced-motion fallback."""
import os
import sys
import tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[1] / "scripts"))
import website  # noqa: E402

with tempfile.TemporaryDirectory() as tmp, sync_playwright() as p:
    root = Path(tmp) / 'board'
    website.build('https://game.test/', root)
    browser = p.chromium.launch(executable_path=os.getenv('CHROME', '/usr/bin/chromium'),
                                chromium_sandbox=os.getenv('CHROME_SANDBOX', '1') != '0',
                                args=['--enable-unsafe-swiftshader'])
    errors = []
    for offline in (False, True):
        page = browser.new_page(viewport={'width': 375 if offline else 1320, 'height': 840},
                                reduced_motion='reduce' if offline else 'no-preference')
        page.on('pageerror', lambda error: errors.append(str(error)))

        requests = []

        def local(route):
            url = route.request.url
            requests.append(url)
            if url == 'https://game.test/practice.html':
                route.fulfill(path=root/'practice.html', content_type='text/html; charset=utf-8')
            elif not offline and url in ('https://game.test/valley-day.webp', 'https://game.test/valley-night.webp',
                                         'https://game.test/town.webp'):
                route.fulfill(path=root/url.rsplit('/', 1)[1], content_type='image/webp')
            elif not offline and url == 'https://game.test/vendor/pixi-8.23.0.min.js':
                route.fulfill(path=root/'vendor/pixi-8.23.0.min.js', content_type='application/javascript')
            else:
                route.abort()

        page.route('**/*', local)
        page.goto('https://game.test/practice.html')
        page.wait_for_selector('#world .atmosphere')
        page.wait_for_function("document.querySelector('#world .wsvg').naturalWidth===600")
        if not offline:
            assert page.get_attribute('#world .wsvg', 'src') == 'valley-day.webp'
            assert 'https://game.test/valley-night.webp' not in requests
            assert 'https://game.test/town.webp' not in requests
            assert page.evaluate("async()=> (await townPostcard('Welcome to Blossom!')).type") == 'image/png'
            assert 'https://game.test/town.webp' in requests
            page.click('#skyBtn')
            page.wait_for_function("document.querySelector('#world .wsvg').naturalWidth===600")
            assert page.get_attribute('#world .wsvg', 'src') == 'valley-night.webp'
            page.click('#skyBtn')
            print('PASS pre-rendered sky and postcard are fetched only on demand')
            page.wait_for_function('window.PIXI !== undefined')
            assert page.evaluate('PIXI.VERSION') == '8.23.0'
            if page.evaluate('PIXI.isWebGLSupported()'):
                page.wait_for_selector('#world [data-engine=pixi]', timeout=12000)
                print('PASS PixiJS WebGL rendering')
        else:
            assert page.get_attribute('#world .wsvg', 'src').startswith('data:image/png')
            assert not any('pixi-' in url for url in requests)
            assert page.evaluate('typeof PIXI') == 'undefined'
            assert page.evaluate("!!document.querySelector('.atmosphere').getContext('2d')")
        page.click('#weatherBtn')
        assert page.locator('.world-in').get_attribute('data-weather') == 'petals'
        page.click('#weatherBtn')
        page.reload()
        page.wait_for_selector('.world-in[data-weather=rain]')
        page.click('#cinemaBtn')
        page.click('#cinemaBar [aria-label="Next district"]')
        assert page.inner_text('#cinemaBar output') == 'The Library'
        page.get_by_role('button', name='Preview festival').click()
        assert page.locator('.district .future-art').count() == 5
        assert page.locator('.district.st0').count() == 5
        if offline:
            assert page.locator('#world animateMotion').count() == 0
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
            frame = "document.querySelector('.atmosphere').toDataURL()"
            still = page.evaluate(frame)
            page.wait_for_timeout(250)
            assert still == page.evaluate(frame)
        else:
            page.wait_for_function("document.querySelector('.life:not(.future-art)').animationsPaused() && "
                                   "!document.querySelector('.life.future-art').animationsPaused()")
            page.wait_for_timeout(2100)
            (HERE/'shots').mkdir(exist_ok=True)
            page.locator('#world').screenshot(path=HERE/'shots/festival-panorama.png')
        page.keyboard.press('Escape')
        assert page.locator('#cinemaBar').is_hidden()
        assert page.locator('#world .future-art').count() == 0
        assert page.locator('#world .lm').first.is_visible()
        if not offline:
            def wait_for_motion(running):
                page.wait_for_function("""paused=>{
                    const world=document.querySelector('#world');
                    return world.querySelector('svg.life').animationsPaused()===paused &&
                        getComputedStyle(world.querySelector('.birds')).animationPlayState===(paused?'paused':'running')
                }""", arg=not running)

            wait_for_motion(True)
            page.evaluate("openQuest('m1')")
            wait_for_motion(False)
            page.evaluate("dlg.close()")
            wait_for_motion(True)
            page.evaluate("window.scrollTo({top:document.body.scrollHeight,behavior:'instant'})")
            wait_for_motion(False)
            page.evaluate("window.scrollTo({top:0,behavior:'instant'})")
            wait_for_motion(True)
            page.evaluate("location.hash='profile'")
            wait_for_motion(False)
            page.evaluate("location.hash='map'")
            wait_for_motion(True)
            print('PASS CSS and SVG motion suspend under dialogs, offscreen and in other views')
        assert page.evaluate('mySubs().length') == 0
        page.close()
    browser.close()
    assert not errors, errors
    print('PASS weather, panorama, festival preview, mobile and Canvas fallback')
