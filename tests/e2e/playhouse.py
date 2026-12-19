"""A playable story tree with a private, opt-in draft and an offline player."""
from pathlib import Path
import os
import json
from playwright.sync_api import sync_playwright, expect

HERE=Path(__file__).resolve().parent
GAME=(HERE.parents[1]/'web/dist/index.html').read_text(encoding='utf-8')
URL='https://game.test/practice.html'
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.getenv('CHROME','/usr/bin/chromium'),
                              chromium_sandbox=os.getenv('CHROME_SANDBOX','1')!='0')
    errors=[]
    pg=browser.new_page(viewport={'width':1280,'height':940})
    pg.set_default_timeout(6000)
    pg.on('pageerror',lambda e:errors.append(str(e)))
    pg.route('**/*',lambda r:r.fulfill(content_type='text/html; charset=utf-8',body=GAME)
             if r.request.url.startswith(URL) else r.abort())
    pg.goto(URL+'?play=1')
    action='.film-actions button'
    box=pg.locator('#playhouse')
    expect(box).to_be_visible()
    assert pg.url==URL
    box.screenshot(path='/tmp/bq-play.png')
    pg.get_by_role('button',name='Pause motion').filter(visible=True).last.click()
    assert pg.locator('.bq-film.still').count()==1
    choices=pg.locator(action)
    choices.first.click()
    choices.last.click()
    expect(pg.locator('.film-complete')).to_have_text('The end · 1 / 3')
    choices.last.click()
    choices.first.click()
    expect(pg.locator('.film-complete')).to_have_text('The end · 2 / 3')
    choices.first.click()
    choices.last.click()
    expect(pg.locator('.film-complete')).to_have_text('Every ending found! · 3 / 3')
    pg.click('#playEdit')
    box.screenshot(path='/tmp/bq-play-editor.png')
    print('PASS deep link, motion, replay and ending collection')
    pg.click('#playBlank')
    assert pg.is_disabled('#playTest')
    title='The <secret> of Moss & Sons'
    line='This is the game. </script> The road to “B” is hidden.'
    pg.fill('#playName',title)
    pg.fill('#playHero','Kai & Sol')
    pg.select_option('#playWho','0')
    pg.select_option('#playEmote','4')
    expect(pg.locator('.bubble')).to_have_count(1)
    pg.fill('#playLine',line)
    pg.fill('#picka','Fly away')
    pg.fill('#pickb','Fly away')
    pg.click('[data-follow=a]')
    pg.fill('#playLine','A nest above the hills.')
    pg.click('#playParent')
    pg.click('[data-follow=b]')
    pg.fill('#playLine','B is for books.')
    pg.click('#playFork')
    pg.fill('#picka','Open it')
    pg.fill('#pickb','Close it')
    pg.click('[data-follow=a]')
    pg.fill('#playLine','I am only a deleted line.')
    pg.click('#playParent')
    pg.once('dialog',lambda d:d.dismiss())
    pg.click('#playFork')
    expect(pg.locator('[data-scene=ba]')).to_have_count(1)
    pg.once('dialog',lambda d:d.accept())
    pg.click('#playFork')
    expect(pg.locator('[data-scene=ba]')).to_have_count(0)
    assert pg.is_disabled('#playSave')
    pg.click('#playParent')
    pg.fill('#pickb','Read a book')
    expect(pg.locator('#playSave')).to_be_enabled()
    assert pg.evaluate("!localStorage.getItem(draftKey('playhouse'))")
    pg.check('#playRemember')
    pg.reload()
    pg.click('[data-playhouse]')
    expect(pg.locator('#playLine')).to_have_value(line)
    pg.uncheck('#playRemember')
    assert pg.evaluate("!localStorage.getItem(draftKey('playhouse')) && !S.subs.length && !questDrafts().length")
    pg.click('.play-file summary')
    with pg.expect_download() as project:
        pg.click('#playProject')
    assert project.value.suggested_filename=='adventure.json'
    data=json.loads(project.value.path().read_bytes())
    assert data['book']['scenes']['']['line']==line
    assert data['book']['scenes']['']['emotion']==4
    assert 'sets' not in data and 'art' not in data
    def load(data):
        pg.set_input_files('#playFile',{'name':'adventure.json','mimeType':'application/json','buffer':json.dumps(data).encode()})
    load({'format':'wrong'})
    expect(pg.locator('#playNotice')).to_contain_text('hasn’t changed')
    pg.fill('#playName','A temporary name')
    data['book']['friend']=4
    data['book']['scenes'][''].update({'rogue':'unrecognized','place':'bad-scene'})
    # Wait for each confirm before going on: the file is read asynchronously, so the box can open late.
    pg.once('dialog',lambda d:d.dismiss())
    with pg.expect_event('dialog'): load(data)
    expect(pg.locator('#playName')).to_have_value('A temporary name')
    pg.once('dialog',lambda d:d.accept())
    with pg.expect_event('dialog'): load(data)
    expect(pg.locator('#playName')).to_have_value(title)
    expect(pg.locator('#playPlace')).to_have_value('forest')
    expect(pg.locator('#playGuest')).to_have_value('-1')
    expect(pg.locator('#playNotice')).to_contain_text('Miso')
    print('PASS project export, import, confirmation, validation and locked co-star fallback')
    print('PASS editing, branches, duplicate checks and opt-in local save')
    pg.set_viewport_size({'width':320,'height':660})
    assert box.evaluate('e=>e.scrollWidth<=e.clientWidth')
    box.screenshot(path='/tmp/bq-play-small.png')
    pg.evaluate("localStorage.setItem('bq-draft:offline:m1', JSON.stringify({work:'Other private note',link:'',updated:1}))")
    with pg.expect_download() as dl:
        pg.click('#playSave')
    assert dl.value.suggested_filename=='index.html'
    dest=Path('/tmp/bq-adventure.html')
    dl.value.save_as(dest)
    html=dest.read_text()
    assert 'unrecognized' not in html and 'Other private note' not in html and 'I am only a deleted line' not in html and 'bq-draft' not in html
    pg.click('#playTest')
    assert box.evaluate('e=>e.scrollWidth<=e.clientWidth')
    expect(pg.locator('.scene-text')).to_have_text(line)
    pg.keyboard.press('Escape')
    expect(pg.locator('#playLine')).to_be_visible()
    pg.keyboard.press('Escape')
    pg.close()
    story=browser.new_page(viewport={'width':340,'height':680},reduced_motion='reduce')
    story.set_default_timeout(5000)
    requests=[]
    story.on('pageerror',lambda e:errors.append(str(e)))
    story.on('request',lambda r:requests.append(r.url))
    isolated='https://offline.test/index.html'
    story.route('**/*',lambda r:r.fulfill(body=html,content_type='text/html;charset=utf-8')
                if r.request.url==isolated else r.abort())
    story.goto(isolated)
    expect(story.locator('.scene-text')).to_have_text(line)
    expect(story.locator('strong')).to_have_text(title)
    assert story.title()==title and story.evaluate('document.documentElement.scrollWidth<=innerWidth')
    assert not story.get_by_role('button',name='Pause motion').count()
    story.get_by_role('button',name='Read a book').press('Enter')
    expect(story.locator('.scene-text')).to_have_text('B is for books.')
    story.locator(action).first.click()
    story.locator(action).first.click()
    expect(story.locator('.film-complete')).to_have_text('Every ending found! · 2 / 2')
    assert requests==[isolated],requests
    assert not errors,errors
    print('PASS offline export, literal text, keyboard controls, reduced motion, zero external requests')
    browser.close()
