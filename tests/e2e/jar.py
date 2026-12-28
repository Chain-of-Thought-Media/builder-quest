"""Build an Idea Jar, play the offline export and return to a judged jar."""
import os
from pathlib import Path
from playwright.sync_api import expect, sync_playwright

HERE = Path(__file__).resolve().parent
GAME = (HERE.parents[1] / 'web/dist/index.html').read_text(encoding='utf-8')
STUB = (HERE / 'stub.js').read_text(encoding='utf-8')
TITLE = 'Mint & "Cocoa" <club>'
IDEAS = ['Build a tiny kite', 'Write about </script> tags', 'Sketch the café 🧁']
LINK = 'https://example.org/private-proof'
PRIVATE = 'Please keep this earlier work out of my exported jar.'
DESCRIPTION = (f'Idea Jar: {TITLE}\nStyle: Dusk\nMy ideas:\n1. {IDEAS[0]}\n'
               f'2. {IDEAS[1]}\n3. {IDEAS[2]}\nI drew: {IDEAS[2]}')


def save(page, selector, expected):
    with page.expect_download() as event:
        page.click(selector)
    assert event.value.suggested_filename == expected
    return event.value.path().read_bytes()


def draw(page, fraction):
    # Force specific positions in the random interval to check both endpoints
    # without ever making the test depend on drawing a different slip twice.
    return page.evaluate("""f => {
        const before = Math.random;
        Math.random = () => f;
        try {
            document.getElementById('jarDraw').click();
            return document.getElementById('jarResult').textContent;
        } finally { Math.random = before; }
    }""", fraction)


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.getenv('CHROME', '/usr/bin/chromium'),
                                chromium_sandbox=os.getenv('CHROME_SANDBOX', '1') != '0')
    page = browser.new_page(viewport={'width': 1280, 'height': 860}, reduced_motion='reduce')
    page.set_default_timeout(10000)
    errors = []
    page.on('pageerror', lambda err: errors.append(str(err)))
    page.route('**/*', lambda r: r.fulfill(content_type='text/html; charset=utf-8', body=GAME)
               if r.request.url == 'https://game.test/' else r.abort())
    page.add_init_script("""window.__SEED={'data/users/u-me/town-1':{
        questId:'m1', tier:'judged', verdict:'pass', at:Date.now()
    }};""" + STUB)
    page.goto('https://game.test/')
    page.wait_for_function('S.live')
    page.evaluate("openQuest('m2')")
    assert page.is_disabled('#jarDraw') and page.is_disabled('#jarDownload')
    page.fill('#jarName', TITLE)
    page.press('#jarName', 'Enter')
    expect(page.locator('#jarIdea')).to_be_focused()
    page.press('#jarIdea', 'Enter')
    expect(page.locator('#jarMessage')).to_contain_text('Write an idea')
    for idea in [IDEAS[0], IDEAS[0].upper()]:
        page.fill('#jarIdea', idea)
        page.press('#jarIdea', 'Enter')
    expect(page.locator('#jarMessage')).to_contain_text('already')
    assert page.is_disabled('#jarDraw') and page.locator('#jarList li').count() == 1
    for idea in IDEAS[1:]:
        page.fill('#jarIdea', idea)
        page.click('#jarAdd')
    assert page.locator('#jarList li span').all_text_contents() == IDEAS
    assert page.is_enabled('#jarDownload') and page.is_disabled('#jarSave')
    assert page.is_disabled('#insertJar')
    assert not page.input_value('#ev') and not page.input_value('#lnk')
    assert page.evaluate("!readDraft(draftKey('m2')) && !derive(S.subs).done.m2")
    print('PASS blank, duplicate, Enter, explicit additions and no draft side effects')

    styles = set()
    for i in range(3):
        page.check(f'[name=jarTheme][value="{i}"]')
        styles.add(page.inner_html('#jarArt'))
    assert len(styles) == 3
    assert draw(page, 0) == IDEAS[0]
    assert draw(page, .5) == IDEAS[1]
    assert draw(page, .9999) == IDEAS[2]
    assert page.evaluate("!document.querySelector('#jarPlay').getAnimations({subtree:true}).length")
    for w in [320, 375, 480, 600, 645, 1280]:
        page.set_viewport_size({'width': w, 'height': 810})
        assert page.evaluate("""[dlg, document.querySelector('#jarPlay')].every(el =>
            el.scrollWidth <= el.clientWidth)""")
    print('PASS three palettes, random choice across the list, reduced motion and mobile layout')

    page.fill('#lnk', LINK)
    page.fill('#ev', PRIVATE)
    png = save(page, '#jarSave', 'builder-quest-jar.png')
    assert png.startswith(b'\x89PNG') and int.from_bytes(png[16:20], 'big') == 1124
    expect(page.locator('#jarStudio .pin-print')).to_be_visible()
    assert not page.evaluate("localStorage.getItem('bq-gallery:user:u-me')")
    html = save(page, '#jarDownload', 'index.html').decode('utf-8')
    assert all(text not in html for text in [PRIVATE, LINK, 'Test Player', 'u-me'])
    page.evaluate("""Object.defineProperty(navigator, 'clipboard', {value:{
        writeText: async text => {window.copied = text}
    }})""")
    page.click('#jarCopy')
    assert page.evaluate('window.copied') == html
    page.evaluate("() => { navigator.clipboard.writeText = async () => { throw Error('denied'); }; }")
    page.click('#jarCopy')
    source = page.locator('#jarManual textarea')
    expect(source).to_have_value(html)
    assert source.evaluate('e=>e===document.activeElement && e.selectionEnd-e.selectionStart===e.value.length')
    print('PASS PNG, optional gallery, private HTML, clipboard and manual fallback')

    offline = browser.new_page(viewport={'width': 320, 'height': 740}, reduced_motion='no-preference')
    offline.on('pageerror', lambda err: errors.append(str(err)))
    requests = []
    offline.on('request', lambda req: requests.append(req.url))
    offline.route('**/*', lambda r: r.abort())
    offline.set_content(html)
    assert offline.title() == TITLE and offline.inner_text('#jarTitle') == TITLE
    assert offline.locator('#jarList li span').all_text_contents() == IDEAS
    assert offline.inner_text('#jarResult') == 'Ready to draw'
    assert offline.evaluate("document.documentElement.scrollWidth <= innerWidth")
    offline.fill('#jarIdea', 'Throw a paper plane')
    offline.press('#jarIdea', 'Enter')
    assert draw(offline, .99) == 'Throw a paper plane'
    offline.get_by_role('button', name='Remove Throw a paper plane').click()
    assert offline.inner_text('#jarResult') == 'Ready to draw'
    for i in range(9):
        offline.fill('#jarIdea', f'Paper plane {i}')
        offline.click('#jarAdd')
    assert offline.is_disabled('#jarIdea') and offline.locator('#jarList li').count() == 12
    assert draw(offline, .9999) == 'Paper plane 8'
    assert not requests, requests
    offline.close()
    print('PASS portable interactive HTML runs offline, preserves literal text and handles 12 slips')

    page.click('#insertJar')
    assert page.input_value('#ev') == PRIVATE
    page.click('#keepJarWork')
    assert page.input_value('#ev') == PRIVATE
    page.click('#insertJar')
    page.fill('#jarName', 'A new name')
    expect(page.locator('#keepJarWork')).to_be_hidden()
    expect(source).to_be_hidden()
    page.fill('#jarName', TITLE)
    page.click('#insertJar')
    page.click('#insertJar')
    assert page.input_value('#ev') == DESCRIPTION and page.input_value('#lnk') == LINK
    assert page.evaluate("readDraft(draftKey('m2')).work") == DESCRIPTION
    assert page.evaluate("!derive(S.subs).done.m2")
    page.reload()
    page.wait_for_function('S.live')
    page.evaluate("openQuest('m2')")
    assert page.input_value('#jarName') == TITLE and page.input_value('#lnk') == LINK
    assert page.inner_text('#jarResult') == IDEAS[2]
    assert save(page, '#jarDownload', 'index.html').decode('utf-8') == html
    page.click('#discardDraft')
    page.click('#discardDraft')
    assert page.is_disabled('#jarDownload') and not page.input_value('#jarName')
    assert not page.locator('#jarList li').count() and not page.input_value('#ev')
    print('PASS confirmation, cancellation, private URL, restore and full discard')

    page.fill('#ev', DESCRIPTION)
    page.fill('#lnk', LINK)
    page.evaluate("openQuest('m2')")
    page.click('#go')
    page.wait_for_function('!!derive(S.subs).done.m2')
    page.evaluate("openQuest('m2')")
    assert page.input_value('#ev') == DESCRIPTION
    assert page.inner_text('#jarResult') == IDEAS[2]
    assert page.is_hidden('#jarDraw') and page.is_hidden('#jarIdea')
    assert not page.locator('#jarList button, #jarName, #insertJar').count()
    assert save(page, '#jarDownload', 'index.html').decode('utf-8') == html
    assert not errors, errors
    browser.close()
    print('PASS only a judged submission completes the quest and the read-only jar stays exportable')
