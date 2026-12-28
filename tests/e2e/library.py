"""Private work library in My Room. Build the web game first."""
import json
import os
from pathlib import Path

from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
GAME = (HERE.parents[1] / "web/dist/index.html").read_text(encoding="utf-8")
STUB = (HERE / "stub.js").read_text(encoding="utf-8")
WORK = 'Private lyrics with <b>markup</b>.\nA second line.'
LINK = 'https://example.org/music?mix=one&sound=two'
DRAFT = "I changed the second verse while you were reading."


def entry(quest, work, at, **fields):
    return dict(questId=quest, tier='judged', evidence=work, at=at,
                verdict='needs_more', feedback='Try a new verse.', **fields)


seed = {
    'data/users/u-me/one': entry('p-suno', WORK, 1, link=LINK),
    'data/users/u-me/two': entry('p-suno', 'Different words', 2, appeal=True, link='javascript:alert(1)'),
    'data/users/u-me/three': dict(entry('m1', 'My welcome sign', 3), verdict='pass'),
    'data/users/u-ann/other': entry('w1', 'Someone else’s private work', 4),
}

with sync_playwright() as p:
    browser = p.chromium.launch(
        executable_path=os.environ.get("CHROME", "/usr/bin/chromium"),
        chromium_sandbox=os.environ.get("CHROME_SANDBOX", "1") != "0",
    )
    errors = []

    def visit(path, stub=''):
        page = browser.new_page(viewport={'width': 375, 'height': 810})
        page.route('**/*', lambda route: route.fulfill(content_type='text/html; charset=utf-8', body=GAME)
                   if route.request.resource_type == 'document' else route.abort())
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.set_default_timeout(5000)
        if stub:
            page.add_init_script(stub)
        page.goto('https://game.test/' + path + '#profile')
        page.wait_for_selector('#workHeading')
        return page

    page = visit('', 'window.__SEED=' + json.dumps(seed) + ';\n' + STUB)
    assert page.locator('[data-work]').count() == 2
    assert WORK not in page.inner_text("#library")
    for width, skin in [(320, 'classical'), (820, 'neon'), (1280, 'night'), (375, 'parchment')]:
        page.set_viewport_size({'width': width, 'height': 810})
        page.evaluate("skin=>{document.documentElement.dataset.skin=skin; render()}", skin)
        assert page.locator('#library').evaluate('el=>el.scrollWidth <= el.clientWidth')
    page.select_option('#workFilter', 'revise')
    assert page.locator('[data-work]').count() == 1
    page.fill('#workSearch', 'no match')
    page.click('#workReset')
    page.fill('#workSearch', 'SunO')
    page.evaluate("document.querySelector('#workSearch').setSelectionRange(1,3); render()")
    assert page.evaluate("[document.activeElement.id,document.activeElement.selectionStart,document.activeElement.selectionEnd]") == ['workSearch', 1, 3]
    assert page.locator('[data-work]').count() == 1
    assert page.locator('#library').evaluate('el => el.scrollWidth <= el.clientWidth')
    page.click('#work-p-suno')
    assert 'Second look' in page.inner_text('#workVersion')
    assert not page.locator('#workDetail a').count()
    assert 'Try a new verse.' in page.inner_text('.work-notes')
    page.select_option('#workVersion', '1')
    assert page.inner_text('.work-page .work-prose') == WORK
    assert not page.locator('.work-page b').count()
    assert page.get_attribute('.work-page a', 'href') == LINK
    assert page.evaluate('dlg.scrollWidth <= dlg.clientWidth')
    print('PASS private history, search, focus, filters, mobile and safe links')

    page.evaluate("""Object.defineProperty(navigator, 'clipboard', {value: {
        writeText: async value=>{window.copied=value}
    }})""")
    page.click('#workCopy')
    assert page.evaluate('window.copied') == WORK + '\n\n' + LINK
    page.evaluate("() => {navigator.clipboard.writeText = async()=>{throw Error('denied')}}")
    page.click('#workCopy')
    assert page.input_value('#workDetail textarea') == WORK + '\n\n' + LINK
    page.click('#workOpen')
    assert page.input_value('#ev') == WORK and page.input_value('#lnk') == LINK
    assert page.evaluate("readDraft(draftKey('p-suno')).work") == WORK
    assert page.evaluate('S.subs.length') == 3
    print('PASS clipboard fallback and private revision without submitting')

    page.keyboard.press('Escape')
    page.click('#work-p-suno')
    page.select_option('#workVersion', '2')
    assert 'Resume draft' in page.inner_text('#workOpen')
    page.evaluate("""work=>localStorage.setItem(draftKey('p-suno'),
        JSON.stringify({work,link:'',updated:Date.now()+1}))""", DRAFT)
    page.click('#workOpen')
    assert 'draft changed' in page.inner_text('#workDetail')
    page.keyboard.press('Escape')
    page.click('#work-p-suno')
    page.select_option('#workVersion', '2')
    page.click('#workOpen')
    assert page.input_value('#ev') == DRAFT
    page.keyboard.press('Escape')
    page.fill('#workSearch', '')
    page.click('#work-m1')
    page.click('#workOpen')
    assert page.locator('.verdict.pass').count() == 1
    assert not page.evaluate("readDraft(draftKey('m1'))")
    page.keyboard.press('Escape')
    page.evaluate("S.sample='maya'; render()")
    assert page.locator('#library').is_hidden() and not page.locator('[data-work]').count()
    print('PASS preserve newer drafts, completed quests and sample isolation')

    page = visit('practice.html')
    assert 'first draft' in page.inner_text('#library')
    page.evaluate("openQuest('m1')")
    page.fill('#ev', DRAFT)
    page.keyboard.press('Escape')
    page.wait_for_selector('#work-m1')
    page.reload()
    page.click('#work-m1')
    assert page.inner_text('.work-page .work-prose') == DRAFT
    page.click('#workOpen')
    assert page.input_value('#ev') == DRAFT and not page.locator('#go').count()
    assert not errors, errors
    print('PASS practice draft after reload, no judge and no page errors')
    browser.close()
