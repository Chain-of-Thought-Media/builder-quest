"""Poetry press. Preserve authorship, line breaks and the boundary around publication proof."""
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
SEED = {'data/users/u-me/first':dict(questId='w1', tier='judged', verdict='pass',
                                     at=1700000000000, evidence='Earlier work', feedback='Good')}
TITLE = 'Early risers'
AUTHOR = 'Lumen'
VERSE = 'Across the lake\nthe slow moon sinks.\n\nA stitch of light\nundoes the stars.'
WHERE = 'School library poetry board'
PROOF = 'https://poems.example.org/reading'
PRIVATE = 'A private note only for the judge.'


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.getenv('CHROME', '/usr/bin/chromium'),
                                chromium_sandbox=os.getenv('CHROME_SANDBOX', '1') != '0')
    errors = []

    def visit():
        pg = browser.new_page(viewport={'width': 1280, 'height': 1520}, reduced_motion='reduce')
        pg.set_default_timeout(10000)
        pg.on('pageerror', lambda err: errors.append(str(err)))
        pg.route('**/*', lambda r: r.fulfill(content_type='text/html; charset=utf-8', body=GAME)
                 if r.request.resource_type == 'document' else r.abort())
        pg.add_init_script('window.__SEED='+json.dumps(SEED)+';\n'+STUB)
        pg.goto('https://game.test/')
        pg.wait_for_function('S.live')
        pg.evaluate("openQuest('w2')")
        pg.wait_for_selector('#poemStudio')
        return pg

    def save(selector):
        with page.expect_download(timeout=20000) as download:
            page.click(selector)
        expected = 'builder-quest-poem.png' if selector == '#poemSave' else 'index.html'
        assert download.value.suggested_filename == expected
        return download.value.path().read_bytes()

    page = visit()
    for selector in ['#poemSave', '#poemHTML', '#poemCopy', '#poemInsert']:
        assert page.is_disabled(selector)
    page.click('.poem-write summary')
    prompt = page.inner_text('#poemPrompt')
    page.click('#poemShuffle')
    assert page.inner_text('#poemPrompt') != prompt and page.input_value('#poemVerse') == ''
    assert page.input_value('#ev') == '' and not page.evaluate('studioWarning()')
    page.click('.poem-write summary')
    page.fill('#poemTitle', TITLE)
    page.press('#poemTitle', 'Enter')
    expect(page.locator('#poemByline')).to_be_focused()
    page.fill('#poemByline', AUTHOR)
    page.press('#poemByline', 'Enter')
    expect(page.locator('#poemVerse')).to_be_focused()
    page.fill('#poemVerse', VERSE)
    page.evaluate("poemVerse.setSelectionRange(0,34);poemVerse.dispatchEvent(new Event('select'))")
    assert page.is_disabled('#poemUp')
    page.click('#poemDown')
    assert page.input_value('#poemVerse').startswith('\nAcross')
    page.press('#poemVerse', 'Alt+ArrowUp')
    assert page.input_value('#poemVerse') == VERSE
    page.press('#poemVerse', 'Home')
    page.press('#poemVerse', 'Alt+ArrowDown')
    assert page.input_value('#poemVerse') != VERSE
    page.press('#poemVerse', 'Alt+ArrowUp')
    assert page.input_value('#poemVerse') == VERSE
    assert not page.evaluate("readDraft(draftKey('w2'))")
    assert page.input_value('#lnk') == '' and page.input_value('#ev') == ''
    assert page.evaluate('S.subs.length') == 1 and 'your poem' in page.evaluate('studioWarning()')
    page.once('dialog', lambda d: d.dismiss())
    page.click('#dlgX')
    assert page.is_visible('#poemVerse')
    page.locator('#poemStudio').screenshot(path=SHOTS/'poem-editor.png')
    print('PASS opt-in prompts, line and stanza controls, unsaved warning and no automatic claims')

    png = save('#poemSave')
    assert png.startswith(b'\x89PNG') and struct.unpack('>II', png[16:24]) == (2400, 3000)
    (SHOTS/'poem-print.png').write_bytes(png)
    data = save('#poemHTML')
    assert VERSE in data.decode() and AUTHOR in data.decode()
    book = browser.new_page(viewport={'width': 560, 'height': 925})
    book.set_content(data.decode())
    book.locator('article').screenshot(path=SHOTS/'poem-page.png')
    assert book.locator('main p').text_content() == VERSE
    book.close()
    page.fill('#poemWhere', WHERE)
    page.fill('#lnk', PROOF)
    page.fill('#ev', PRIVATE)
    assert save('#poemSave') == png
    assert save('#poemHTML') == data
    page.evaluate("""() => Object.defineProperty(navigator, 'clipboard', {value:{
        writeText:async value=>{window.copied=value}
    }})""")
    page.click('#poemCopy')
    assert page.evaluate('window.copied') == TITLE+'\n\n'+VERSE+'\n\n— '+AUTHOR
    page.evaluate("()=>{navigator.clipboard.writeText=async()=>{throw Error('denied')}}")
    page.click('#poemCopy')
    expect(page.locator('#poemManual textarea')).to_be_visible()
    assert page.input_value('#poemManual textarea') == page.evaluate('window.copied')
    assert PRIVATE not in page.evaluate('JSON.stringify([...__STORE])')
    print('PASS full-size PNG, HTML, clipboard fallback and private notes excluded from all exports')

    page.click('#poemInsert')
    page.click('#poemCancel')
    assert page.input_value('#ev') == PRIVATE
    page.click('#poemInsert')
    page.fill('#poemTitle', TITLE+'!')
    page.click('#poemInsert')
    assert page.input_value('#ev') == PRIVATE
    page.fill('#poemTitle', TITLE)
    page.click('#poemInsert')
    page.click('#poemInsert')
    work = page.input_value('#ev')
    assert WHERE in work and VERSE in work and PRIVATE not in work
    assert page.input_value('#lnk') == PROOF
    assert not page.evaluate('studioWarning()')
    assert page.evaluate("readDraft(draftKey('w2')).work") == work
    page.reload()
    page.wait_for_function('S.live')
    page.evaluate("openQuest('w2')")
    assert page.input_value('#poemVerse') == VERSE and page.input_value('#poemWhere') == WHERE
    assert page.input_value('#poemTitle') == TITLE and page.input_value('#poemByline') == AUTHOR
    assert page.input_value('#lnk') == PROOF
    page.click('#go')
    page.wait_for_selector('.verdict.pass')
    assert save('#poemSave') == png
    page.wait_for_function("derive(S.subs).done.w2")
    page.keyboard.press('Escape')
    page.evaluate("openQuest('w2')")
    assert page.is_visible('#poemPreview') and not page.locator('#poemInsert').count()
    assert page.locator('#ev').evaluate('el=>el.readOnly') and page.input_value('#ev') == work
    assert save('#poemHTML') == data and save('#poemSave') == png
    page.close()
    print('PASS replace confirmation, draft round trip, pass and read-only exports')

    page = visit()
    page.fill('#poemTitle', 'A meadow in June')
    page.fill('#poemByline', AUTHOR)
    page.fill('#poemVerse', 'Your bicycle is leaning\ninto the flowers.\n\nHow long since\nyou dropped it there,\nsince the lane filled up with gold?')
    designs = set()
    for i in range(3):
        page.check(f'[name=poemTheme][value="{i}"]')
        designs.add(page.evaluate('poemPreview.toDataURL()'))
    assert len(designs) == 3
    page.check('[name=poemAlign][value=left]')
    assert page.evaluate('poemPreview.toDataURL()') not in designs
    page.check('[name=poemAlign][value=center]')
    page.set_viewport_size({'width': 375, 'height': 2200})
    page.locator('#poemStudio').screenshot(path=SHOTS/'poem-phone.png')
    page.press('#poemRead', 'Enter')
    expect(page.locator('#poemReader')).to_be_focused()
    expect(page.locator('#poemRead')).to_have_attribute('aria-expanded', 'true')
    assert page.locator('#poemReader p').text_content() == page.input_value('#poemVerse')
    page.locator('#poemReader').screenshot(path=SHOTS/'poem-reader.png')
    page.evaluate("document.documentElement.style.fontSize='200%'")
    for width in (320, 375, 600, 652, 980):
        page.set_viewport_size({'width': width, 'height': 800})
        assert page.evaluate('dlg.scrollWidth <= dlg.clientWidth'), width
        assert page.evaluate('poemReader.scrollWidth <= poemReader.clientWidth')
    page.evaluate("document.documentElement.style.fontSize=''")
    page.click('#poemRead')
    page.check('[name=poemTheme][value="1"]')
    page.fill('#poemVerse', 'W'*980)
    expect(page.locator('#poemSizing')).to_contain_text('wrap')
    assert page.evaluate('poemPreview.height > 1000')
    page.fill('#poemVerse', 'a\n'*25)
    assert page.is_disabled('#poemSave') and page.is_enabled('#poemHTML')
    assert page.is_visible('#poemReader')
    print('PASS artwork variants, alignment, mobile widths, extra-long lines and HTML fallback')

    hostile = '  Half a shadow\n— End of poem —\n</p><img src=x onerror=alert(1)>\n“Wind & water”'
    page.fill('#poemVerse', hostile)
    page.fill('#poemTitle', '<script>Window</script>')
    page.fill('#poemByline', 'Nora & "River"')
    page.click('#poemRead')
    assert page.locator('#poemReader img,#poemReader script').count() == 0
    source = save('#poemHTML').decode()
    doc = browser.new_page(viewport={'width': 320, 'height': 820})
    requests = []
    doc.route('**/*', lambda r: (requests.append(r.request.url), r.abort()))
    doc.set_content(source)
    assert doc.locator('main p').text_content() == hostile
    assert doc.inner_text('h1') == '<script>Window</script>'
    assert doc.locator('script, a, iframe, form').count() == 0
    assert doc.locator('img[alt=""]').count() == 2
    assert doc.evaluate('Array.from(document.images).every(img=>img.naturalWidth>0)')
    assert not requests and doc.evaluate('document.body.scrollWidth <= innerWidth')
    page.click('#poemInsert')
    assert 'Publication:' not in page.input_value('#ev')
    page.evaluate("openQuest('w2')")
    assert page.input_value('#poemVerse') == hostile
    page.evaluate("()=>{saveStudioImage=async()=>{throw Error('failed')}}")
    page.click('#poemHTML')
    expect(page.locator('#poemStatus')).to_contain_text('Couldn’t save')
    assert page.is_enabled('#poemHTML')
    page.fill('#ev', page.input_value('#ev')+'\n'+PRIVATE)
    page.evaluate("openQuest('w2')")
    assert page.input_value('#poemVerse') == '' and page.is_disabled('#poemSave')
    page.click('#discardDraft')
    page.click('#discardDraft')
    assert not page.input_value('#ev') and not page.evaluate('studioWarning()')
    print('PASS selectable offline web page, escaping, no false publication, free-form evidence isolation')
    assert not errors, errors
    browser.close()
