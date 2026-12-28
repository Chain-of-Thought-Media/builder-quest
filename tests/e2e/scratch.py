"""Protect unsaved studio inputs and prevent pinning an older postcard."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

GAME=(Path(__file__).resolve().parents[2]/'web/dist/index.html').read_text(encoding='utf-8')
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.getenv('CHROME','/usr/bin/chromium'),
                              chromium_sandbox=os.getenv('CHROME_SANDBOX','1')!='0')
    pg=browser.new_page(viewport={'width':320,'height':700},reduced_motion='reduce')
    pg.set_default_timeout(12000)
    errors=[]
    pg.on('pageerror',lambda err:errors.append(str(err)))
    pg.route('**/*',lambda r:r.fulfill(content_type='text/html;charset=utf-8',body=GAME))
    pg.goto('https://game.test/practice.html?quest=s1')
    prompts=[]
    def dismiss(d):
        prompts.append(d.message)
        d.dismiss()
    pg.on('dialog',dismiss)
    for field,value in [('Name','Pocket Bakery'),('Offer','Bread you can carry'),('Action','Visit us'),('Target','https://example.com')]:
        pg.fill('#shop'+field,value)
    expect(pg.locator('#draftBar')).to_contain_text('Only the work box')
    for attempt in ['.desk-footer button:first-child','.desk-footer button:last-child','#dlgX','Escape']:
        if attempt=='Escape':
            pg.keyboard.press(attempt)
        else:
            pg.click(attempt)
        expect(pg.locator('#shopName')).to_have_value('Pocket Bakery')
        assert pg.is_visible('#dlg') and not pg.evaluate('questDrafts().length')
    assert len(prompts)==4 and all('shop design' in message for message in prompts),prompts
    pg.click('#insertShop')
    pg.locator('.desk-footer button').first.click()
    expect(pg.locator('#demoTitle')).to_be_visible()
    assert len(prompts)==4
    pg.fill('#demoTitle','Good morning')
    pg.keyboard.press('Escape')
    expect(pg.locator('#demoTitle')).to_have_value('Good morning')
    pg.check('#demoRemember')
    pg.keyboard.press('Escape')
    expect(pg.locator('#dlg')).to_be_hidden()
    assert len(prompts)==5
    print('PASS unsaved design, navigation, close, Escape and remembered invite')
    pg.click('#desks [data-q=m1]')
    pg.fill('#ev','Welcome to the Old Town.')
    with pg.expect_download():
        pg.click('#savePostcard')
    expect(pg.locator('.pin-print img')).to_be_visible()
    pg.fill('#ev','Welcome to Foxglove.')
    expect(pg.locator('.pin-print')).to_have_count(0)
    pg.keyboard.press('Escape')
    assert not errors,errors
    print('PASS pin offer clears after changing the postcard')
    browser.close()
