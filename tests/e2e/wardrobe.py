"""Town tailor. Editable party, preview restrictions, unlocks and private storage."""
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
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.getenv('CHROME', '/usr/bin/chromium'),
                                chromium_sandbox=os.getenv('CHROME_SANDBOX', '1') != '0')
    errors = []

    def visit(width, quests=None):
        pg = browser.new_page(viewport={'width': width, 'height': 840}, reduced_motion='reduce')
        pg.set_default_timeout(8000)
        pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.route('**/*', lambda r: r.fulfill(content_type='text/html; charset=utf-8', body=GAME)
                 if r.request.resource_type == 'document' else r.abort())
        if quests is not None:
            seed = {f'data/users/u-me/{q}':dict(questId=q, tier='judged', at=1700000000000+i,
                    verdict='pass', evidence='Private draft', feedback='OK') for i,q in enumerate(quests)}
            pg.add_init_script('window.__SEED=' + json.dumps(seed) + ';\n' + STUB)
        pg.goto('https://game.test/'+('practice.html' if quests is None else ''))
        if quests is not None:
            pg.wait_for_function('S.live')
        pg.click('#wardrobeBtn')
        return pg

    def pick(slot, value):
        page.click(f'[data-slot={slot}][data-choice="{value}"]')

    page = visit(360)
    page.locator('#dlg').screenshot(path=SHOTS/'tailor-phone.png')
    assert page.evaluate('dlg.scrollWidth <= dlg.clientWidth')
    pick('member',1)
    assert page.is_disabled('#wear') and page.is_disabled('#sticker')
    assert 'Name Your Town' in page.inner_text('#fitNote')
    pick('member',0)
    pick('outfit',7)
    assert page.is_disabled('#wear')
    pick('outfit',1)
    pick('dye',2)
    page.click('[data-tailor=style]')
    pick('skin',5)
    pick('style',3)
    pick('hair',6)
    page.click('#wear')
    assert 'Saved' in page.inner_text('#fitNote')
    with page.expect_download() as saved:
        page.click('#sticker')
    data = saved.value.path().read_bytes()
    assert struct.unpack('>II',data[16:24]) == (768,896)
    page.reload()
    assert page.evaluate('Wardrobe.party()[0].look') == dict(skin=5, style=3, hair=6, outfit=1, hat=0, dye=2, detail=0, mood=0)
    assert page.locator('#world [data-character]').count() == 1
    page.evaluate("""localStorage.setItem('bq-wardrobe:local',JSON.stringify([{outfit:7,hat:5,dye:100,skin:'bad'}]))""")
    assert page.evaluate('Wardrobe.party()[0].look.outfit===0 && Wardrobe.party()[0].look.hat===0')
    page.click('#samplePreview')
    assert page.is_hidden('#wardrobeBtn') and not page.locator('#world [data-character]').count()
    page.close()
    print('PASS practice, locked previews, local saves, PNG, invalid data and sample privacy')

    page = visit(1300,['m1','m2','w1','f1','x1','s1','x3'])
    before = page.evaluate('derive(S.subs).xp')
    pick('member',1)
    pick('outfit',7)
    pick('dye',4)
    page.click('[data-tailor=hat]')
    pick('hat',5)
    page.click('#wear')
    page.wait_for_function("fitNote.textContent.includes('Saved to your account')")
    page.click('[data-tailor=outfit]')
    page.locator('#dlg').screenshot(path=SHOTS/'tailor.png')
    page.click('.style-code summary')
    recipe = page.inner_text('#lookCode')
    with page.expect_download() as card:
        page.click('#styleCard')
    art = card.value.path().read_bytes()
    assert struct.unpack('>II',art[16:24]) == (1080,1350)
    (SHOTS/'style-card.png').write_bytes(art)
    page.keyboard.press('Escape')
    assert page.locator('#world [data-character]').count() == 6
    page.click('#portraitBtn')
    page.check('[value=party]')
    page.locator('#portraitPreview').screenshot(path=SHOTS/'party.png')
    assert 'Saved looks' in page.inner_text('.portrait [role=status]')
    with page.expect_download() as photo:
        page.click('#portraitSave')
    assert struct.unpack('>II',photo.value.path().read_bytes()[16:24]) == (2400,1260)
    page.keyboard.press('Escape')
    assert page.evaluate('derive(S.subs).xp') == before
    assert 'Private draft' not in page.evaluate("localStorage.getItem('bq-wardrobe:user:u-me')")
    # Restore the same account in a fresh context without the local mirror.
    stored = page.evaluate('Object.fromEntries(__STORE)')
    assert set(stored['data/users/u-me/wardrobe-1']) == {'kind','look'}
    page.close()
    page = visit(980,[])
    page.evaluate('docs=>{window.__STORE.clear(); for(const [key,val] of Object.entries(docs)) window.__STORE.set(key,val); __FIRE()}', stored)
    page.wait_for_function('Wardrobe.party().length===6')
    page.keyboard.press('Escape')
    assert page.evaluate('Wardrobe.party()[1].look.outfit===7 && Wardrobe.party()[1].look.hat===5')
    assert page.evaluate('Wardrobe.party()[0].look.outfit===0')
    page.click('#wardrobeBtn')
    page.evaluate("S.uid='u-another'")
    page.click('#wear')
    assert not page.evaluate("localStorage.getItem('bq-wardrobe:user:u-another')")
    page.close()
    print('PASS returning players, independent companion looks, account separation and XP')

    page = visit(340)
    page.click('.style-code summary')
    page.fill('#tryCode input', recipe.lower())
    page.click('#tryCode button')
    assert page.is_disabled('#wear') and page.is_disabled('#sticker')
    assert page.inner_text('#lookCode') == recipe and page.is_disabled('#styleCard')
    page.fill('#tryCode input', 'BQ1-000000-7')
    page.click('#tryCode button')
    assert 'Check the code' in page.inner_text('#codeStatus')
    assert page.evaluate('dlg.scrollWidth <= dlg.clientWidth')
    page.click('#undoLook')
    assert page.is_enabled('#wear')
    page.close()
    print('PASS cross-account style preview, checksum, lock enforcement and mobile layout')

    page = visit(800,[])
    page.evaluate("window.__FAIL_SET='data/users/u-me/wardrobe-0'")
    pick('dye',5)
    page.click('#wear')
    page.wait_for_function("fitNote.textContent.includes('Could not save')")
    assert page.evaluate('Wardrobe.party()[0].look.dye===0')
    page.evaluate("window.__FAIL_SET=null")
    page.click('#wear')
    page.wait_for_function("fitNote.textContent.includes('Saved to your account')")
    page.evaluate("() => {__STORE.get('data/users/u-me/wardrobe-0').look.dye=3; __FIRE()}")
    page.wait_for_function("Wardrobe.party()[0].look.dye===3")
    page.click('#wear')
    assert 'changed elsewhere' in page.inner_text('#fitNote')
    page.click('#undoLook')
    assert page.get_attribute('[data-slot=dye][data-choice="3"]','aria-pressed') == 'true'
    page.close()
    print('PASS failed saves, explicit retry, live updates and conflict protection')

    page = visit(800,[])
    pick('member',1)
    page.click('#fitNote [data-q=m1]')
    page.fill('#ev','Our town is Cedar Cove. Come visit the fishing docks.')
    page.click('#go')
    page.locator('.new-thread').wait_for()
    assert 'Pip' in page.inner_text('.new-thread')
    page.click('.new-thread')
    assert 'Pip' in page.inner_text('.tailor-caption')
    assert page.is_enabled('#wear')
    page.evaluate("() => {Storage.prototype.setItem=()=>{throw Error('full')}}")
    page.click('#wear')
    page.wait_for_function("fitNote.textContent.includes('Browser storage unavailable')")
    assert page.evaluate("__STORE.get('data/users/u-me/wardrobe-1').kind") == 'wardrobe'
    assert not errors, errors
    browser.close()
    print('PASS live quest unlock, try-on and storage error')
