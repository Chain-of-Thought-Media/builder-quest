"""Selected private draft files, read-only preview and no destructive restore."""
import json
import os
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

HERE = Path(__file__).resolve().parent
GAME = (HERE.parents[1] / "web/dist/index.html").read_text(encoding="utf-8")
TEXT = 'Welcome to the <b>valley</b>!\n' + '🍃' * 4001
URL = 'https://example.org/build?first=1&second=2'


def load(page, data):
    page.set_input_files('#backupFile', {'name': 'drafts.json', 'mimeType': 'application/json',
                                        'buffer': json.dumps(data).encode()})


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/chromium"),
                                chromium_sandbox=os.environ.get("CHROME_SANDBOX", "1") != "0")
    errors = []

    def visit(live=False):
        page = browser.new_page(viewport={'width': 320, 'height': 740})
        page.route('**/*', lambda route: route.fulfill(content_type='text/html; charset=utf-8', body=GAME)
                   if route.request.resource_type == 'document' else route.abort())
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.set_default_timeout(12000)
        if live:
            page.add_init_script(path=HERE / 'stub.js')
        page.goto('https://game.test/practice.html#profile')
        if live:
            page.wait_for_function('S.live')
        return page

    page = visit()
    page.evaluate("""([work,link])=>{
      for(const d of [{id:'m1',work,link:''},{id:'w1',work:'leave me out',link:''},
                      {id:'p-suno',work:'A few song lyrics',link}]){
        localStorage.setItem(draftKey(d.id),JSON.stringify({...d,updated:123,privateNote:'not selected'}));
      }
    }""", [TEXT, URL])
    page.click('#moveDrafts')
    expect(page.locator('#backupSave')).to_be_disabled()
    for title in ['Name Your Town', 'Write Your Town an Anthem']:
        page.locator('.backup-row', has_text=title).locator('input').check()
    with page.expect_download() as d:
        page.click('#backupSave')
    data = json.loads(d.value.path().read_bytes())
    assert set(data) == {'format', 'drafts'}
    items = {d['id']: d for d in data['drafts']}
    assert items == {'m1': dict(id='m1', work=TEXT, link=''),
                     'p-suno': dict(id='p-suno', work='A few song lyrics', link=URL)}
    page.close()
    print('PASS selected drafts only, including long Unicode text and link')

    page = visit(True)
    page.click('#moveDrafts')
    for entries in [[dict(id='unknown', work='bad file', link='')], [items['m1']] * 2, [None], []]:
        load(page, dict(data, drafts=entries))
        expect(page.locator('#backupStatus')).to_contain_text('Nothing changed')
        assert page.evaluate('!questDrafts().length')
    items['m1'].update(verdict='pass', tier='judged', xp=9999)
    load(page, data)
    expect(page.locator('.backup-row')).to_have_count(2)
    expect(page.locator('#backupSave')).to_be_disabled()
    assert page.evaluate('!questDrafts().length')
    assert not page.locator('.backup-row pre b').count()
    page.locator('.backup-row summary').first.click()
    assert page.evaluate('dlg.scrollWidth<=dlg.clientWidth')
    page.screenshot(path='/tmp/bq-backup.png')
    for box in page.locator('.backup-row input').all():
        box.check()
    page.evaluate("""localStorage.setItem(draftKey('p-suno'),JSON.stringify({work:'Newer draft',link:'',updated:222}))""")
    page.click('#backupSave')
    expect(page.locator('#backupStatus')).to_contain_text('Restored 1 draft. Skipped 1')
    assert page.evaluate("readDraft(draftKey('p-suno')).work") == 'Newer draft'
    stored = page.evaluate("readDraft(draftKey('m1'))")
    assert set(stored) == {'work', 'link', 'updated'} and stored['work'] == TEXT
    assert page.evaluate('S.subs.length===0 && questDrafts().length===2')
    page.click('#backupDone')
    page.click('#work-m1')
    page.click('#workOpen')
    expect(page.locator('#ev')).to_have_value(TEXT)
    assert not errors, errors
    print('PASS read-only preview, invalid files, no replacement, practice to account and no progress')
    browser.close()
