"""The Show a Friend studio. Its outgoing invitation and private evidence stay separate."""
import json
import os
import struct
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

HERE = Path(__file__).resolve().parent
GAME = (HERE.parents[1] / 'web/dist/index.html').read_text(encoding='utf-8')
STUB = (HERE / 'stub.js').read_text(encoding='utf-8')
SHOTS = HERE / 'shots'
SHOTS.mkdir(exist_ok=True)
TITLE = 'A game about messages in bottles'
ASK = 'Which island would you visit first, and why?'
WHO = 'Someone in my writing group'
REPLY = 'I thought the lighthouse was the start button.'
EVIDENCE = f'What I showed: {TITLE}\nWho saw it: {WHO}\nTheir feedback: {REPLY}'


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.getenv('CHROME', '/usr/bin/chromium'),
                                chromium_sandbox=os.getenv('CHROME_SANDBOX', '1') != '0')
    errors = []

    def visit(seed=None, width=375):
        pg = browser.new_page(viewport={'width': width, 'height': 844 if width < 768 else 1200},
                              reduced_motion='reduce')
        pg.set_default_timeout(7000)
        pg.on('pageerror', lambda err: errors.append(str(err)))
        pg.route('**/*', lambda r: r.fulfill(content_type='text/html; charset=utf-8', body=GAME)
                 if r.request.resource_type == 'document' else r.abort())
        if seed is not None:
            pg.add_init_script('window.__SEED=' + json.dumps(seed) + ';\n' + STUB)
        pg.goto('https://game.test/' + ('' if seed is not None else 'practice.html?quest=x1'))
        if seed is not None:
            pg.wait_for_function('S.live')
            pg.click('#desks [data-q=x1]')
        pg.wait_for_selector('#showcaseStudio')
        return pg

    def download(pg, filename):
        with pg.expect_download() as download:
            pg.click('#demoSave')
        assert download.value.suggested_filename == 'builder-quest-demo.png'
        data = download.value.path().read_bytes()
        assert data.startswith(b'\x89PNG')
        width, height = struct.unpack('>II', data[16:24])
        assert width == 1800 and height >= 1000
        (SHOTS / filename).write_bytes(data)
        return data

    page = visit({})
    assert page.is_disabled('#demoSave') and page.is_disabled('#demoCopy')
    page.fill('#demoTitle', TITLE)
    page.press('#demoTitle', 'Enter')
    expect(page.locator('#demoQuestion')).to_be_focused()
    page.click('#showcaseStudio [data-prompt="1"]')
    assert 'explanation' in page.input_value('#demoQuestion')
    page.fill('#demoQuestion', ASK)
    page.click('#showcaseStudio [data-prompt="2"]')
    page.click('#demoUndo')
    assert page.input_value('#demoQuestion') == ASK
    expect(page.locator('#demoQuestion')).to_be_focused()
    expect(page.locator('#demoSave')).to_be_enabled()
    assert page.evaluate("dlg.scrollWidth <= dlg.clientWidth")
    assert page.evaluate('demoTitle.scrollHeight <= demoTitle.clientHeight')
    assert page.locator('#showcaseStudio [aria-pressed=true][data-prompt]').count() == 0
    page.locator('#demoQuestion').blur()
    page.locator('#showcaseStudio').screenshot(path=SHOTS / 'demo-phone.png')
    png = download(page, 'demo-invite.png')
    page.evaluate("window.preview = demoCard.toDataURL(); true")
    page.click('#showcaseStudio [data-curtain="1"]')
    assert page.evaluate("demoCard.toDataURL() !== preview")
    page.click('#showcaseStudio [data-curtain="0"]')
    assert page.evaluate("demoCard.toDataURL() === preview")
    assert page.input_value('#ev') == ''
    assert page.evaluate("!readDraft(draftKey('x1')) && !derive(S.subs).done.x1")
    assert TITLE not in page.evaluate("JSON.stringify([...__STORE])")
    print('PASS mobile preview, keyboard, invitation themes, PNG and no automatic submission')

    page.check('#demoRemember')
    page.click('#demoNotes summary')
    page.click('#demoUseTitle')
    expect(page.locator('#demoWho')).to_be_focused()
    page.fill('#demoWho', WHO)
    page.press('#demoWho', 'Enter')
    expect(page.locator('#demoReply')).to_be_focused()
    assert page.is_disabled('#demoInsert')
    page.fill('#demoReply', page.evaluate("Handoff.encode({questId:'x1', work:'A separate submission.'})"))
    assert page.is_disabled('#demoInsert')
    page.fill('#demoReply', REPLY)
    assert page.input_value('#ev') == ''
    page.fill('#ev', 'Keep my original work.')
    page.click('#demoInsert')
    page.click('#demoCancel')
    assert page.input_value('#ev') == 'Keep my original work.'
    page.click('#demoInsert')
    page.fill('#demoReply', REPLY + ' ')
    page.click('#demoInsert')
    assert page.input_value('#ev') == 'Keep my original work.'
    page.click('#demoInsert')
    assert page.input_value('#ev') == EVIDENCE
    assert page.evaluate("readDraft(draftKey('x1')).work") == EVIDENCE
    assert page.evaluate("demoCard.toDataURL() === preview")
    assert download(page, 'demo-after-feedback.png') == png
    page.evaluate("""() => Object.defineProperty(navigator, 'clipboard', {value:{
        writeText:async value=>{window.copied=value}
    }})""")
    page.click('#demoCopy')
    copied = page.evaluate('window.copied')
    assert TITLE in copied and ASK in copied and WHO not in copied and REPLY not in copied
    page.evaluate("()=>{navigator.clipboard.writeText=async()=>{throw Error('denied')}}")
    page.click('#demoCopy')
    expect(page.locator('#demoManual')).to_be_visible()
    assert page.input_value('#demoManual') == copied
    local_invite = page.evaluate("localStorage.getItem(draftKey('x1')+':invite')")
    assert TITLE in local_invite and REPLY not in local_invite
    assert REPLY not in page.evaluate("JSON.stringify([...__STORE])")
    print('PASS explicit insert, replace and cancel, unchanged image and private copy fallback')

    page.reload()
    page.wait_for_function('S.live')
    page.evaluate("openQuest('x1')")
    assert page.input_value('#demoTitle') == TITLE
    assert page.input_value('#demoReply') == REPLY
    page.click('#showcaseStudio summary')
    page.uncheck('#demoRemember')
    page.click('#go')
    page.wait_for_selector('.verdict.pass')
    expect(page.locator('#demoSave')).to_be_enabled()
    assert page.evaluate("!localStorage.getItem(draftKey('x1')+':invite')")
    page.wait_for_function('derive(S.subs).done.x1')
    page.keyboard.press('Escape')
    page.evaluate("openQuest('x1')")
    assert not page.locator('#demoNotes').count()
    assert page.input_value('#ev') == EVIDENCE
    assert page.input_value('#demoTitle') == '' and page.is_disabled('#demoCopy')
    page.fill('#demoTitle', 'Second showing')
    expect(page.locator('#demoSave')).to_be_enabled()
    assert page.input_value('#ev') == EVIDENCE
    assert page.evaluate('S.subs.length') == 1
    print('PASS opt-in restore, forget and make a new invite after a pass without reusing private evidence')
    page.close()

    look = dict(skin=5, style=3, hair=6, outfit=1, hat=0, dye=5)
    page = visit({'data/users/u-me/wardrobe-0':dict(kind='wardrobe', look=look)}, width=1280)
    page.fill('#demoTitle', TITLE)
    page.fill('#demoQuestion', ASK)
    assert page.evaluate('Wardrobe.guide(0).look') == dict(look, detail=0, mood=0)
    assert download(page, 'demo-builder.png') != png
    page.click('#showcaseStudio [data-curtain="2"]')
    page.locator('#showcaseStudio').screenshot(path=SHOTS / 'demo-desktop.png')
    page.check('#demoRemember')
    page.evaluate("localStorage.setItem(draftKey('x1')+':invite', 'newer')")
    page.fill('#demoTitle', 'Stale changes')
    assert page.is_disabled('#demoRemember')
    assert page.evaluate("localStorage.getItem(draftKey('x1')+':invite')") == 'newer'
    page.evaluate("openQuest('x1')")
    expect(page.locator('#demoStorage')).to_contain_text('Couldn’t read')
    page.fill('#demoTitle', TITLE)
    page.check('#demoRemember')
    page.evaluate("S.uid='u-friend'; openQuest('x1')")
    assert page.input_value('#demoTitle') == '' and not page.is_checked('#demoRemember')
    print('PASS personal builder, conflicting tabs, malformed storage and account separation')
    page.close()

    page = visit(width=320)
    assert not page.locator('#go').count()
    page.fill('#demoTitle', '林' * 72)
    page.fill('#demoQuestion', 'M' * 120)
    expect(page.locator('#demoSave')).to_be_enabled()
    assert page.evaluate('dlg.scrollWidth <= dlg.clientWidth')
    assert page.evaluate('demoCard.height > 1104')
    page.evaluate("()=>{Storage.prototype.setItem=()=>{throw Error('storage full')}}")
    page.click('#demoRemember')
    assert not page.is_checked('#demoRemember')
    expect(page.locator('#demoStorage')).to_contain_text('Couldn’t update')
    page.evaluate("()=>{saveStudioImage=async()=>{throw Error('unavailable')}}")
    page.click('#demoSave')
    expect(page.locator('#demoStatus')).to_contain_text('Couldn’t save')
    assert page.is_enabled('#demoSave')
    assert not errors, errors
    print('PASS unbroken text, browser-only practice, full storage and download retry')
    browser.close()
