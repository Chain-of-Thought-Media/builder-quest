"""A practice handoff carries the exact work to a signed-in game for review."""
import os
from pathlib import Path
from playwright.sync_api import expect, sync_playwright

HERE = Path(__file__).resolve().parent
GAME = (HERE.parents[1] / 'web/dist/index.html').read_text(encoding='utf-8')
STUB = (HERE / 'stub.js').read_text(encoding='utf-8')
WORK = 'A song for Brookvale 🌊\nNear the wharf we sing and sway.\nThe lighthouse keeps the storm at bay.'
LINK = 'https://example.com/music?instrument=horn&track=1'
errors = []


def open_game(browser, signed_in=False):
    page = browser.new_page(viewport={'width': 320, 'height': 700})
    page.set_default_timeout(10000)
    page.on('pageerror', lambda err: errors.append(str(err)))
    if signed_in:
        page.add_init_script(STUB)
        url = 'https://signed.test/index.html'
    else:
        # Capture writes instead of reading or overwriting the system clipboard.
        page.add_init_script("""window.copies = [];
            Object.defineProperty(navigator, 'clipboard', {
                value: {writeText: async text => { window.copies.push(text); }}
            });""")
        url = 'https://practice.test/practice.html?quest=p-suno'
    page.route('**/*', lambda route: route.fulfill(content_type='text/html; charset=utf-8', body=GAME)
               if route.request.url == url else route.abort())
    page.goto(url)
    return page


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.getenv('CHROME', '/usr/bin/chromium'),
                                chromium_sandbox=os.getenv('CHROME_SANDBOX', '1') != '0')
    practice = open_game(browser)
    copy = practice.locator('#copyForAda')
    status = practice.locator('#transferStatus')
    steps = practice.locator('.transfer-steps')
    manual = practice.locator('#transferCode')
    expect(copy).to_be_visible()
    requests = []
    practice.on('request', lambda request: requests.append(request.url))
    practice.click('#copyPractice')
    expect(status).to_contain_text('Add your work')
    for work, link, reason in [('Hello', '', 'few sentences'), ('🌊' * 4001, '', '4,000'),
                               (WORK, 'http://example.com', 'https://'), (WORK, 'https://', 'complete'),
                               (WORK, LINK + 'x' * 300, 'shorter')]:
        practice.fill('#ev', work)
        practice.fill('#lnk', link)
        copy.click()
        expect(status).to_contain_text(reason)
        expect(steps).to_be_hidden()
        expect(practice.locator('#ev')).to_have_value(work)
        assert practice.evaluate('copies.length === 0')
    print('PASS short text, Unicode beyond the limit, malformed links and long URLs stay editable')

    practice.fill('#ev', WORK)
    practice.fill('#lnk', LINK)
    copy.click()
    expect(steps).to_be_visible()
    expect(steps).to_contain_text('Paste from your agent')
    code = practice.evaluate('copies[0]')
    assert code.startswith('BQ1.')
    assert practice.evaluate('S.subs.length === 0 && !JSON.stringify(localStorage).includes(copies[0])')
    assert practice.locator('.transfer').evaluate('el => el.scrollWidth <= el.clientWidth')
    assert practice.locator('.transfer a').get_attribute('href').startswith('https://claude.ai/artifact/')
    practice.click('#copyPractice')
    assert practice.evaluate('copies[1]') == WORK + '\n' + LINK
    expect(steps).to_be_hidden()
    print('PASS handoff and plain text both copy locally on narrow phones')

    practice.evaluate('() => { navigator.clipboard.writeText = async () => { throw Error("blocked"); }; }')
    practice.click('#copyPractice')
    expect(steps).to_be_hidden()
    expect(manual).to_have_value(WORK + '\n' + LINK)
    assert manual.evaluate('el => el.selectionStart === 0 && el.selectionEnd === el.value.length')
    copy.click()
    expect(manual).to_be_focused()
    expect(manual).to_have_value(code)
    assert manual.evaluate('el => el.selectionStart === 0 && el.selectionEnd === el.value.length')
    assert practice.locator('dialog[open]').evaluate('el => el.scrollWidth <= el.clientWidth')
    practice.fill('#ev', WORK + '!')
    expect(manual).to_be_hidden()
    expect(manual).to_have_value('')
    expect(steps).to_be_hidden()
    assert not requests, requests
    print('PASS denied clipboard selects the complete code, edits clear stale content, no requests')
    practice.goto('https://practice.test/practice.html?quest=p-suno')
    practice.fill('#ev', '🌊' * 4000)
    copy.click()
    expect(steps).to_be_visible()
    assert practice.evaluate("Handoff.decode(copies[0]).work === '🌊'.repeat(4000)")
    print('PASS an exact-limit Unicode draft survives without truncation')

    game = open_game(browser, signed_in=True)
    game.wait_for_function('S.live')
    assert game.locator('#quickPaste').bounding_box()['y'] < 600
    game.click('#quickPaste')
    game.fill('#hcode', code)
    expect(game.locator('#hout')).to_contain_text('Write Your Town an Anthem')
    expect(game.locator('#hout')).to_contain_text('practice mode')
    game.click('#hgo')
    expect(game.locator('#ev')).to_have_value(WORK)
    expect(game.locator('#lnk')).to_have_value(LINK)
    expect(game.locator('#go')).to_be_enabled()
    expect(game.locator('#copyForAda')).to_have_count(0)
    assert game.evaluate("""S.subs.length === 0 &&
        ![...__STORE.keys()].some(key => key.startsWith('data/users/u-me/'))""")
    print('PASS signed-in game previews the right quest and restores both fields without submitting')
    game.click('#go')
    game.wait_for_function("S.subs.some(s => s.verdict === 'pass')")
    assert game.evaluate('S.subs.length === 1')
    assert not errors, errors
    print('PASS one explicit submit earns one judged pass')
    browser.close()
