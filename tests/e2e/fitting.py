"""Untrusted style codes, personal undo history, and restored wardrobe v1 looks."""
import os
import json
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

HERE=Path(__file__).resolve().parent
GAME=(HERE.parents[1]/'web/dist/index.html').read_text()
STUB=(HERE/'stub.js').read_text()
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.getenv('CHROME','/usr/bin/chromium'),
                              chromium_sandbox=os.getenv('CHROME_SANDBOX','1')!='0')
    errors=[]
    def visit(quests):
        pg=browser.new_page(viewport={'width':1160 if quests else 320,'height':910})
        pg.set_default_timeout(15000)
        pg.on('pageerror',lambda e:errors.append(str(e)))
        pg.route('**/*',lambda r:r.fulfill(content_type='text/html;charset=utf-8',body=GAME)
                 if r.request.resource_type=='document' else r.abort())
        docs={f'data/users/u-me/{q}':dict(questId=q,tier='judged',verdict='pass',at=1750000000000+i) for i,q in enumerate(quests)}
        docs['data/users/u-me/wardrobe-0']=dict(kind='wardrobe',look=dict(skin=1,hair=4,dye=1,style=5,outfit=1,hat=0))
        pg.add_init_script('window.__SEED='+json.dumps(docs)+';\n'+STUB)
        pg.goto('https://game.test/')
        pg.wait_for_function('S.live')
        pg.click('#wardrobeBtn')
        return pg

    def pick(slot,n):
        page.click(f'[data-slot={slot}][data-choice="{n}"]')

    def tab(slot):
        page.click('[data-tailor='+slot+']')

    def code():
        return page.locator('#lookCode').text_content()

    page=visit(['m1','w1','sq-taste','p-elevenlabs'])
    original=code()
    assert original.startswith('BQ1-141510-')
    tab('detail')
    expect(page.locator('[data-slot=detail]')).to_have_count(10)
    assert len(set(page.locator('[data-slot=detail] svg').evaluate_all('all=>all.map(el=>el.innerHTML)')))==10
    assert len(set(page.locator('[data-slot=mood] svg').evaluate_all('all=>all.map(el=>el.innerHTML)')))==6
    pick('detail',2)
    first=code()
    pick('mood',2)
    second=code()
    assert first!=second and second.startswith('BQ2-')
    page.click('#lookUndo')
    assert code()==first
    page.click('#lookRedo')
    assert code()==second
    pick('member',1)
    assert page.is_disabled('#lookUndo')
    pick('detail',8)
    page.keyboard.press('Control+z')
    assert page.is_enabled('#lookRedo')
    pick('member',0)
    assert code()==second
    page.keyboard.press('Control+z')
    assert code()==first
    page.keyboard.press('Control+Shift+z')
    assert code()==second
    tab('style')
    pick('style',7)
    pick('skin',4)
    tab('outfit')
    pick('outfit',12)
    tab('hat')
    pick('hat',12)
    full=code()
    assert full.startswith('BQ2-') and 'CC' in full
    tab('detail')
    page.locator('#dlg').screenshot(path='/tmp/bq-tailor-face.png')
    page.click('#wear')
    expect(page.locator('#fitNote')).to_contain_text('Saved')
    look=page.evaluate("Wardrobe.party()[0].look")
    assert look['style']==7 and look['mood']==2 and look['detail']==2
    assert look['outfit']==12 and look['hat']==12
    assert page.evaluate("Wardrobe.party()[1].look.detail===0")
    page.click('.rack summary')
    page.click('#pinLook')
    page.click('#undoLook')
    page.click('.style-code summary')
    page.fill('#tryCode input',original)
    page.locator('#tryCode input').press('Enter')
    assert code()==original
    page.click('#outfitRack [data-look]')
    assert code()==full
    with page.expect_download() as dl:
        page.click('#styleCard')
    dl.value.save_as('/tmp/bq-style-extended.png')
    page.close()
    print('PASS style v1 to v2, face details, per-member history, private saves, favorites and PNG')

    page=visit([])
    page.click('#showOwned')
    expect(page.locator('[data-slot=outfit]')).to_have_count(2)
    page.click('#showOwned')
    page.click('#rackMore')
    page.wait_for_function("document.querySelector('.pieces').scrollLeft>0")
    page.click('.style-code summary')
    page.fill('#tryCode input',full.lower())
    page.locator('#tryCode input').press('Enter')
    assert code()==full and page.is_disabled('#wear') and page.is_disabled('#emoteBtn')
    page.fill('#tryCode input',full[:-1]+('Z' if full[-1]!='Z' else 'A'))
    page.locator('#tryCode input').press('Enter')
    expect(page.locator('#codeStatus')).to_contain_text('Check the code')
    page.click('#undoLook')
    assert code()==original
    for slot in ['hat','style','detail','outfit']:
        tab(slot)
        assert page.evaluate('dlg.scrollWidth<=dlg.clientWidth')
    assert not errors,errors
    print('PASS narrow phone, owned filter, swipe arrows, locked gear and checksum')
    browser.close()
