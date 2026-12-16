"""A failed save cannot award a badge. Retry writes the same review without a second judge call."""
from pathlib import Path
import os
from playwright.sync_api import expect,sync_playwright

HERE=Path(__file__).resolve().parent
GAME=(HERE.parents[1]/'web/dist/index.html').read_text(encoding='utf-8')
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.getenv('CHROME','/usr/bin/chromium'),
                              chromium_sandbox=os.getenv('CHROME_SANDBOX','1') != '0')
    page=browser.new_page(viewport={'width':360,'height':760},reduced_motion='reduce')
    page.set_default_timeout(12000)
    page.add_init_script(path=HERE/'stub.js')
    page.route('**/*',lambda r:r.fulfill(content_type='text/html;charset=utf-8',body=GAME))
    errors=[]
    page.on('pageerror',lambda error:errors.append(str(error)))
    page.goto('https://game.test/')
    page.wait_for_function('S.live')
    page.evaluate("""() => {
      const first=judge, persist=saveSub;
      window.attempts=0; window.records=[];
      judge=async(...args)=>{attempts++;return first(...args)};
      saveSub=async(sub)=>{records.push(sub.id);if(records.length===1) throw Error('disconnected'); return persist(sub)};
      openQuest('m1',{agent:'practice mode',work:'Welcome to Lantern Vale. We make our own starlight.'});
    }""")
    page.click('#go')
    expect(page.locator('#retryReview')).to_be_visible()
    assert not page.locator('.verdict.pass,.new-thread,.next-step').count()
    assert page.evaluate('S.grew.length===0 && S.subs.length===0 && questDrafts().length===1')
    page.click('#retryReview')
    expect(page.locator('#backToTown')).to_be_visible()
    assert page.evaluate('attempts===1 && records.length===2 && records[0]===records[1]')
    assert page.evaluate('S.grew.length===1 && questDrafts().length===0')
    assert 'practice mode' not in page.inner_text('.agent-notes')
    assert page.locator('.next-step button').bounding_box()['y'] < 720
    expect(page.locator('.new-thread canvas')).to_be_hidden()
    expect(page.locator('.new-thread')).to_contain_text('Dress Pip')
    page.screenshot(path='/tmp/bq-review.png')
    page.click('.next-step button')
    expect(page.locator('#dlgTitle')).to_have_text('Idea Jar')
    page.emulate_media(reduced_motion='no-preference')
    page.evaluate("openQuest('w1')")
    page.fill('#ev','“Good morning! Did you bring the books?” “Only the ones that can fly.”')
    page.click('#go')
    expect(page.locator('.new-thread')).to_contain_text('Dress Nell')
    expect(page.locator('.new-thread canvas')).to_be_visible()
    expect(page.locator('.room-prize')).to_contain_text('Open tome')
    page.screenshot(path='/tmp/bq-greet.png')
    page.emulate_media(reduced_motion='reduce')
    expect(page.locator('.new-thread canvas')).to_be_hidden()
    page.click('.room-prize')
    expect(page.locator('#homeRoom')).to_be_visible()
    page.evaluate("openQuest('s1')")
    page.fill('#ev','The finest seeds in town. Visit our market every Sunday.')
    page.click('#go')
    expect(page.locator('.new-thread')).to_have_count(2)
    expect(page.locator('.new-thread').last).to_contain_text('Daisy')
    assert page.evaluate('dlg.scrollWidth<=dlg.clientWidth')
    page.screenshot(path='/tmp/bq-gifts.png')
    page.locator('.new-thread').last.click()
    expect(page.locator('[data-slot=hat][data-choice="1"]')).to_have_attribute('aria-pressed','true')
    assert not errors,errors
    print('PASS retry, draft preservation, reward timing, mobile next quest and practice language')
    browser.close()
