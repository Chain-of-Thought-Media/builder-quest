"""Travel by keyboard and touch, collect, illustrate, save a page and return."""
from pathlib import Path
import json
import os
from playwright.sync_api import sync_playwright, expect

HERE=Path(__file__).resolve().parent
GAME=(HERE.parents[1]/'web/dist/index.html').read_text(encoding='utf-8')
STUB=(HERE/'stub.js').read_text(encoding='utf-8')
URL='https://game.test/practice.html'
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.getenv('CHROME','/usr/bin/chromium'),
                              chromium_sandbox=os.getenv('CHROME_SANDBOX','1') != '0')
    errors=[]

    def play(small):
        pg=browser.new_page(viewport={'width':320 if small else 1320,'height':760 if small else 920},
                            has_touch=small,reduced_motion='reduce' if small else 'no-preference')
        pg.set_default_timeout(10000)
        pg.on('pageerror',lambda e:errors.append(str(e)))
        pg.route('**/*',lambda r:r.fulfill(content_type='text/html;charset=utf-8',body=GAME)
                 if r.request.url.startswith(URL) else r.abort())
        if not small:
            records={'data/users/u-me/m1':dict(questId='m1',verdict='pass',tier='judged',at=1750000000000)}
            pg.add_init_script('window.__SEED='+json.dumps(records)+';\n'+STUB)
        pg.goto(URL+('?walk=1' if small else ''))
        if not small:
            pg.wait_for_function('S.live')
            pg.click('[data-walk]')
            pg.select_option('#walkCompanion','1')
            expect(pg.locator('.walk-actor')).to_have_count(2)
        expect(pg.locator('#storyWalk')).to_be_visible()
        assert pg.url == URL
        assert pg.evaluate("document.querySelector('#storyWalk').scrollWidth <= document.querySelector('#storyWalk').clientWidth")
        return pg

    pg=play(False)
    pg.click('[data-find=key]')
    pg.click('[data-find=lantern]')
    expect(pg.locator('[data-drop]')).to_have_count(1)
    pg.locator('.walk-scene').press('ArrowRight')
    pg.wait_for_selector('[data-find=quill]')
    pg.click('[data-find=quill]')
    pg.click('[data-stop="4"]')
    pg.wait_for_selector('[data-find=star]')
    pg.click('[data-find=star]')
    pg.locator('#storyWalk').screenshot(path='/tmp/bq-walk.png')
    assert pg.is_enabled('#writeStory')
    assert pg.evaluate("localStorage.getItem(draftKey('story-walk'))===null")
    pg.keyboard.press('Escape')
    pg.click('[data-walk]')
    expect(pg.locator('[data-drop]')).to_have_count(3)
    pg.reload()
    pg.wait_for_function('S.live')
    pg.click('[data-walk]')
    expect(pg.locator('[data-drop]')).to_have_count(0)
    print('PASS companions, keyboard travel, collectible swap and tab-only state')
    pg.close()

    pg=play(True)
    pg.select_option('#walkCompanion','-1')
    expect(pg.locator('.walk-cat')).to_be_visible()
    expect(pg.locator(".walk-cat .miso-art")).to_have_attribute("data-coat","ginger")
    pg.tap('[data-find=clock]')
    pg.tap('[data-stop="2"]')
    pg.tap('[data-find=compass]')
    pg.tap('[data-stop="3"]')
    pg.tap('[data-find=seed]')
    pg.locator('#storyWalk').screenshot(path='/tmp/bq-walk-small.png')
    pg.tap('#writeStory')
    pg.fill('#storyName','A garden in the sky')
    story='Every night our clock ran backward. My compass led us to a moon seed beside the river. We planted it just in time to watch the first star bloom.'
    pg.fill('#storyText',story)
    pg.check('#rememberWalk')
    pg.reload()
    pg.tap('[data-walk]')
    expect(pg.locator('#storyText')).to_have_value(story)
    assert not pg.evaluate('questDrafts().length')
    print('PASS mobile collection, reduced motion, explicit restore and no quest draft')
    pg.tap('#storyPreview')
    expect(pg.locator('#storySave')).to_be_enabled()
    pg.tap('#zoomStory')
    pg.keyboard.press('+')
    expect(pg.locator('#loupe output')).to_have_text('150%')
    pg.tap('#loupe .x')
    with pg.expect_download() as dl:
        pg.tap('#storySave')
    assert dl.value.suggested_filename=='builder-quest-story.png'
    dl.value.save_as('/tmp/bq-tale.png')
    pg.tap('#storyWalk .pin-print button')
    expect(pg.locator('#storyWalk .pin-print')).to_contain_text('View gallery')
    pg.tap('#storyWalk .pin-print button')
    expect(pg.locator('#gallery [data-print]')).to_have_count(1)
    pg.keyboard.press('Escape')
    pg.fill('#storyText','A new beginning')
    assert pg.is_disabled('#storySave')
    pg.tap('[data-drop="1"]')
    assert pg.is_disabled('#writeStory')
    pg.once('dialog',lambda d:d.accept())
    pg.tap('#resetWalk')
    assert pg.evaluate("!localStorage.getItem(draftKey('story-walk')) && !S.subs.length")
    assert not errors,errors
    print('PASS illustrated PNG, gallery, edit, reset, zero XP')
    browser.close()
