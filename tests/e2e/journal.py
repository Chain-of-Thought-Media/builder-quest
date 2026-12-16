"""Collectible journal, favorites and personal town colors."""
import json
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
GAME = (HERE.parents[1] / 'web/dist/index.html').read_text(encoding='utf-8')
STUB = (HERE / 'stub.js').read_text(encoding='utf-8')
SHOTS = HERE / 'shots'
SHOTS.mkdir(exist_ok=True)
SEED = {f'data/users/u-me/{q}': dict(questId=q, tier='judged', at=1700000000000+i,
                                     verdict='needs_more' if q=='s1' else 'pass',
                                     evidence='Original work', feedback='Read the notes')
        for i, q in enumerate(['m1', 'w1', 'f1', 'x1', 's1'])}

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.getenv('CHROME', '/usr/bin/chromium'),
                          chromium_sandbox=os.getenv('CHROME_SANDBOX', '1') != '0')
    pg = b.new_page(viewport={'width': 375, 'height': 820})
    pg.set_default_timeout(5000)
    errors = []
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.route('**/*', lambda r: r.fulfill(content_type='text/html; charset=utf-8', body=GAME)
             if r.request.resource_type == 'document' else r.abort())
    pg.add_init_script('window.__SEED=' + json.dumps(SEED) + ';\n' + STUB)
    pg.goto('https://game.test/#profile')
    pg.wait_for_function('S.live')
    before = pg.evaluate('derive(S.subs).xp')
    pg.click('#journalBtn')
    assert pg.locator('[data-fave]').count() == 4
    pg.click('[data-fave=m1]')
    assert pg.locator('.trophy-rack .enamel').count() == 1
    pg.reload()
    pg.wait_for_function('S.live')
    pg.click('#journalBtn')
    assert pg.get_attribute('[data-fave=m1]', 'aria-pressed') == 'true'
    for quest in ['w1', 'f1', 'x1']:
        pg.click(f'[data-fave={quest}]')
    assert 'full' in pg.inner_text('#bookNote')
    assert pg.evaluate('dlg.scrollWidth <= dlg.clientWidth')
    pg.locator('#dlg').screenshot(path=SHOTS/'trophies.png')
    pg.click('[data-inspect=m1]')
    assert 'Town Founder' in pg.inner_text('#albumInfo')
    assert pg.locator('#albumGrid .enamel').first.bounding_box()['height'] >= 60
    pg.locator('#dlg').screenshot(path=SHOTS/'journal-album.png')
    pg.select_option('#albumTrack', 'got')
    assert not pg.locator('[data-pin=s1]').count()
    pg.select_option('#albumTrack', 'seller')
    pg.click('[data-pin=s1]')
    assert 'Ready to try' in pg.text_content('#albumInfo')
    print('PASS earned projects, favorite slots, persistence, pin details and filtering')

    pg.click('[data-book=colors]')
    original = pg.evaluate("districtArt('maker',1)")
    pg.click('[data-paint=roof][data-color="3"]')
    pg.click('[data-paint=flag][data-color="2"]')
    assert pg.evaluate("districtArt('maker',1)") == original
    assert pg.evaluate('dlg.scrollWidth <= dlg.clientWidth')
    pg.locator('#dlg').screenshot(path=SHOTS/'journal-colors.png')
    pg.click('#paintSave')
    assert pg.evaluate("districtArt('maker',1)") != original
    assert pg.evaluate("roofPaint('writer', ['default'])[0]") == 'default'
    assert pg.evaluate("flagPaint([])[1]") == '#fe6542'
    assert pg.evaluate('derive(S.subs).xp') == before
    assert 'Original work' not in pg.evaluate("localStorage.getItem('bq-journal:user:u-me')")
    assert 'roofs' not in pg.evaluate('JSON.stringify([...__STORE])')
    pg.click('#paintVisit')
    pg.wait_for_selector('#world .district[data-t=maker] img')
    colored = pg.get_attribute('#world .district[data-t=maker] img', 'src')
    pg.evaluate("enterSample('maya'); openJournal()")
    pg.wait_for_selector('#world .district[data-t=maker] img')
    assert pg.get_attribute('#world .district[data-t=maker] img', 'src') != colored
    pg.evaluate("location.hash='#profile'")
    pg.wait_for_selector('#v-profile')
    assert not pg.evaluate('dlg.open')
    assert pg.evaluate("districtArt('maker',1)") == original
    pg.evaluate("S.sample=null; S.uid='u-ann'; S.subs=[]; render(); openJournal()")
    assert not pg.locator('[data-fave]').count()
    assert pg.evaluate("districtArt('maker',1)") == original
    print('PASS private preview, per-district roof, flag, sample and account isolation')

    pg.reload()
    pg.wait_for_function('S.live')
    assert pg.evaluate("districtArt('maker',1)") != original
    pg.click('#journalBtn')
    pg.click('[data-book=colors]')
    pg.click('#paintReset')
    pg.click('#paintSave')
    assert pg.evaluate("districtArt('maker',1)") == original
    assert not errors, errors
    print('PASS reload and restore original colors')
    b.close()
