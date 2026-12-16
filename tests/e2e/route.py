"""A tracked costume or companion on the map is a goal, never proof."""
import json
import os
from pathlib import Path
from playwright.sync_api import expect, sync_playwright

HERE=Path(__file__).resolve().parent
GAME=(HERE.parents[1]/'web/dist/index.html').read_text(encoding='utf-8')
STUB=(HERE/'stub.js').read_text(encoding='utf-8')
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.getenv('CHROME','/usr/bin/chromium'),
                              chromium_sandbox=os.getenv('CHROME_SANDBOX','1')!='0')
    errors=[]
    def visit(seed=None):
        page=browser.new_page(viewport={'width':360,'height':820})
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.set_default_timeout(7000)
        page.route('**/*',lambda r:r.fulfill(content_type='text/html;charset=utf-8',body=GAME))
        if seed is not None:
            page.add_init_script('window.__SEED='+json.dumps(seed)+';\n'+STUB)
        page.goto('https://game.test/practice.html')
        if seed is not None:
            page.wait_for_function('S.live')
        return page

    def track(name):
        page.click('[data-rewards]')
        page.locator('[data-gear]',has_text=name).click()
        page.click('#rewardDetails [data-track-reward]')
        page.keyboard.press('Escape')
        expect(page.locator('#rewardRoute')).to_contain_text(name)
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')

    page=visit()
    track('Chef’s hat')
    expect(page.locator('#nextCard [data-q]')).to_have_attribute('data-q','sq-recipe')
    assert page.evaluate('!S.subs.length && !questDrafts().length')
    page.reload()
    expect(page.locator('#rewardRoute')).to_contain_text('Recipe Card')
    page.click('#samplePreview')
    expect(page.locator('#rewardRoute')).to_be_hidden()
    page.click('#sampleBar [data-sample-exit]')
    page.click('#dropGoal')
    expect(page.locator('#rewardRoute')).to_be_hidden()
    expect(page.locator('#nextCard [data-q]')).to_have_attribute('data-q','m1')
    page.close()
    print('PASS practice, reload, sample separation, stop tracking and no fabricated progress')
    page=visit({})
    track('Quill beret')
    expect(page.locator('#rewardRoute')).to_contain_text('0 / 3')
    expect(page.locator('#nextCard [data-q]')).to_have_attribute('data-q','w1')
    page.click('#nextCard [data-q]')
    page.fill('#ev','The river has a secret. I know it does. Ask the fish. They never answer. That is the secret.')
    page.click('#go')
    expect(page.locator('.next-step')).to_contain_text('Next for Quill beret')
    page.keyboard.press('Escape')
    expect(page.locator('#rewardRoute')).to_contain_text('1 / 3')
    expect(page.locator('#nextCard [data-q]')).to_have_attribute('data-q','w2')
    page.screenshot(path='/tmp/bq-route.png')
    page.evaluate("""() => {
      for(const id of ['w2','w3'])__STORE.set('data/users/u-me/'+id,{questId:id,verdict:'pass',tier:'judged',at:Date.now()});
      __FIRE();
    }""")
    expect(page.locator('#rewardRoute')).to_contain_text('3 / 3')
    page.click('#rewardRoute .cta')
    expect(page.locator('#wear')).to_be_enabled()
    page.keyboard.press('Escape')
    page.evaluate("S.uid='second';render()")
    expect(page.locator('#rewardRoute')).to_be_hidden()
    page.close()
    print('PASS multi-step goal, next action, live progress, unlock and player isolation')
    page=visit({'data/users/u-me/legacy':dict(questId='m1',verdict='claimed',tier='claimed',at=1795000000000)})
    track('Pip')
    xp=page.evaluate('derive(S.subs).xp')
    page.click('#nextCard [data-q]')
    assert not page.locator('#sqBtn').count()
    page.click('#checkClaim')
    page.fill('#ev','Our town is Sunflower Creek. Pick a flower when you get here.')
    page.click('#go')
    expect(page.locator('.verdict.pass')).to_contain_text('Quest XP already counted')
    page.keyboard.press('Escape')
    expect(page.locator('#rewardRoute')).to_contain_text('1 / 1')
    assert page.evaluate('derive(S.subs).xp')==xp
    assert not errors,errors
    print('PASS old badge recheck, no duplicate XP, unlock requires a checked result')
    browser.close()
