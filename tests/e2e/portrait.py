"""Town portrait in headless Chromium, using the game's local artifact stub."""
import json
import os
import struct
from pathlib import Path

from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
GAME = (HERE.parents[1] / 'web/dist/index.html').read_text(encoding='utf-8')
STUB = (HERE / 'stub.js').read_text(encoding='utf-8')
SHOTS = HERE / 'shots'
SHOTS.mkdir(exist_ok=True)
TOWN, TOOL = 'Maple & Moss', 'Pocket Loom'
SECRET = "Never print my submitted work"
SEED = {'data/users/u-me/town': {'kind': 'town', 'name': TOWN, 'tool': TOOL}}
for i, q in enumerate(['m1', 'm2', 'm3', 'w1', 'w2', 'f1', 's1', 'x1']):
    SEED[f'data/users/u-me/{q}'] = dict(questId=q, tier='judged', verdict='pass',
                                            evidence=SECRET, feedback=SECRET, at=1700000000000 + i)

with sync_playwright() as p:
    browser = p.chromium.launch(
        executable_path=os.getenv("CHROME", "/usr/bin/chromium"),
        chromium_sandbox=os.getenv("CHROME_SANDBOX", "1") != "0",
    )
    errors = []

    def visit(seed, width=375, motion='no-preference'):
        page = browser.new_page(viewport={'width': width, 'height': 810}, reduced_motion=motion)
        page.on('pageerror', lambda err: errors.append(str(err)))
        page.route('**/*', lambda r: r.fulfill(content_type='text/html; charset=utf-8', body=GAME)
                   if r.request.resource_type == 'document' else r.abort())
        page.add_init_script('window.__SEED=' + json.dumps(seed) + ';\n' + STUB)
        page.set_default_timeout(6000)
        page.goto('https://game.test/')
        page.wait_for_function('S.live')
        page.evaluate("""() => {
          window.printed = [];
          const draw = CanvasRenderingContext2D.prototype.fillText;
          CanvasRenderingContext2D.prototype.fillText = function(value,...args){
            if(this.canvas.id==='portraitPreview') printed.push(value);
            return draw.call(this, value,...args);
          };
        }""")
        page.click('#portraitBtn')
        page.wait_for_selector('#portraitPreview')
        return page

    def capture(page, size, filename):
        with page.expect_download() as download:
            page.click('#portraitSave')
        f = download.value
        assert f.suggested_filename == 'builder-quest-portrait.png'
        data = f.path().read_bytes()
        assert data.startswith(b'\x89PNG') and struct.unpack('>II', data[16:24]) == size
        f.save_as(SHOTS / filename)
        return data

    page = visit(SEED)
    assert not page.is_checked('#portraitNames')
    assert page.evaluate('dlg.scrollWidth <= dlg.clientWidth')
    assert all(s not in page.evaluate('printed') for s in (TOWN, TOOL, SECRET))
    assert SECRET not in page.inner_text('#dlgBody')
    private = capture(page, (2400, 1260), 'portrait-default.png')
    page.check('#portraitNames')
    assert all(s in page.evaluate('printed') for s in (TOWN, TOOL))
    assert SECRET not in page.evaluate('printed')
    page.locator('#dlg').screenshot(path=SHOTS / 'portrait-mobile.png')
    signed = capture(page, (2400, 1260), 'portrait-named.png')
    assert private != signed
    page.uncheck('#portraitNames')
    assert capture(page, (2400, 1260), 'portrait-hidden.png') == private
    print('PASS names opt-in and reversible, no submitted text, mobile layout and high-resolution PNG')

    page.check('[name="frame"][value="panorama"]')
    panorama = capture(page, (2400, 880), 'portrait-panorama.png')
    page.keyboard.press('Escape')
    page.click('#skyBtn')
    page.click('#portraitBtn')
    page.wait_for_selector('#portraitPreview')
    assert not page.is_checked('#portraitNames')
    page.check('[name="frame"][value="panorama"]')
    assert capture(page, (2400, 880), 'portrait-night.png') != panorama
    page.keyboard.press('Escape')
    page.wait_for_selector('#portraitPreview', state='detached')
    page.evaluate("enterSample('maya'); openPortrait()")
    assert not page.evaluate('dlg.open')
    assert page.is_hidden('#portraitBtn')
    page.close()
    print('PASS borderless panorama, moonlight and sample isolation')

    page = visit({}, width=1280, motion='reduce')
    assert not page.locator('#portraitNames').count()
    page.check('[name="frame"][value="panorama"]')
    assert capture(page, (2400, 880), 'portrait-settlers.png') != panorama
    page.evaluate("() => { saveStudioImage = async ()=>{ throw new Error('cancelled') }; }")
    page.click('#portraitSave')
    page.wait_for_function("document.querySelector('.portrait [role=status]').textContent.includes('Try again')")
    assert page.is_enabled('#portraitSave')
    assert not errors, errors
    print('PASS starter town, reduced motion and failed download recovery')
    browser.close()
