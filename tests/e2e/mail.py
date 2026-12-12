"""Create a portable postcard generator, a gift and a thank-you. No automatic sharing."""
from pathlib import Path
import os
from playwright.sync_api import expect, sync_playwright

HERE = Path(__file__).resolve().parent
GAME = (HERE.parents[1]/'web/dist/index.html').read_text(encoding='utf-8')
STUB = (HERE/'stub.js').read_text(encoding='utf-8')
MESSAGES = ['Meet me at the lighthouse 💌', 'The first snow tastes like mint.', 'I saved you a seat.']
PRIVATE = 'These words belong only in my work box.'
LINK = 'https://example.org/private-proof'


def save(page, selector):
    with page.expect_download() as event:
        page.click(selector)
    return event.value.path().read_bytes()


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.getenv('CHROME', '/usr/bin/chromium'),
                                chromium_sandbox=os.getenv('CHROME_SANDBOX', '1') != '0')
    errors = []

    def visit(q, live=False):
        page = browser.new_page(viewport={'width': 360, 'height': 812})
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.route('**/*', lambda r: r.fulfill(content_type='text/html;charset=utf-8', body=GAME)
                   if r.request.resource_type=='document' else r.abort())
        page.set_default_timeout(12000)
        if live:
            page.add_init_script("""window.__SEED={'data/users/u-me/m1':{questId:'m1',tier:'judged',
                                  verdict:'pass',at:100,evidence:'Private town proof'}};""" + STUB)
        page.goto('https://game.test/practice.html?quest='+q)
        if live:
            page.wait_for_function('S.live')
            page.evaluate('id=>openQuest(id)', q)
        return page

    def play(content, messages):
        page = browser.new_page(viewport={'width': 320, 'height': 640}, reduced_motion='reduce')
        page.on('pageerror', lambda error: errors.append(str(error)))
        calls = []
        page.on('request', lambda r: calls.append(r.url))
        page.route('**/*', lambda r: r.abort())
        page.set_content(content.decode())
        assert page.locator('img:visible').count()==0
        page.locator('button').focus()
        for message in messages:
            page.keyboard.press('Enter')
            expect(page.locator('img:visible')).to_have_attribute('alt', message)
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        page.click('button')
        if len(messages)==1:
            expect(page.locator('button')).to_have_text('Open envelope')
            page.click('.letter')
        expect(page.locator('img:visible')).to_have_attribute('alt', messages[0])
        assert not calls, calls
        page.close()

    page = visit('sq-postcard')
    assert page.locator('#mailActor option').count() == 3
    page.fill('#ev', PRIVATE)
    page.fill('#lnk', LINK)
    for text in ['One\nTwo', 'One\nTwo\nOne', 'x'*181, '1\n2\n3\n4\n5\n6\n7']:
        page.fill('#mailText', text)
        expect(page.locator('#mailPage')).to_be_disabled()
    page.select_option('#mailActor', '0')
    page.fill('#mailText', '\n'.join(MESSAGES))
    expect(page.locator('#mailPage')).to_be_enabled()
    assert page.evaluate('!!studioWarning()')
    page.locator('#mailProof').scroll_into_view_if_needed()
    page.screenshot(path='/tmp/bq-mail.png')
    assert page.evaluate('dlg.scrollWidth<=dlg.clientWidth')
    content = save(page, '#mailPage')
    assert PRIVATE.encode() not in content and LINK.encode() not in content
    assert not page.evaluate('studioWarning()')
    Path('/tmp/bq-post-office.html').write_bytes(content)
    play(content, MESSAGES)
    first = save(page, '#mailPng')
    expect(page.locator('.pin-print')).to_be_visible()
    page.click('[aria-label="Next postcard"]')
    expect(page.locator('.pin-print')).to_have_count(0)
    assert save(page, '#mailPng') != first
    page.click('#mailQuote')
    assert page.input_value('#ev')==PRIVATE
    page.click('#mailQuote')
    assert page.input_value('#ev')=='Postcard messages\n'+'\n'.join(MESSAGES)
    assert page.input_value('#lnk')==LINK and not page.evaluate('S.subs.length')
    page.close()
    print('PASS generator, offline envelope, preview, pinning and explicit insertion')

    for q in ['sq-thanks', 'sq-gift']:
        page=visit(q, True)
        page.fill('#ev',PRIVATE)
        assert page.locator('#mailActor option').count()==4
        page.select_option('#mailActor', '1')
        message='The note says "thank you" & <stars> </script>'
        page.fill('#mailText', message)
        content=save(page,'#mailPage')
        assert PRIVATE.encode() not in content and b'Private town proof' not in content
        play(content,[message])
        assert page.input_value('#ev')==PRIVATE and page.evaluate('S.subs.length')==1
        assert not page.locator('#mailQuote').count()
        page.close()
    assert not errors, errors
    print('PASS thank-you, gift, earned companion, literal text and private evidence')
    browser.close()
