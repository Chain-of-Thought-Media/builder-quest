"""The recipe box produces private-by-default prints and an offline kitchen view."""
import os
from pathlib import Path
import struct

from playwright.sync_api import expect, sync_playwright

HERE = Path(__file__).resolve().parent
GAME = (HERE.parents[1] / 'web/dist/index.html').read_text(encoding='utf-8')
STUB = (HERE / 'stub.js').read_text(encoding='utf-8')
SHOTS = HERE / 'shots'
SHOTS.mkdir(exist_ok=True)
RECIPE = {
    'Title': 'Sunday tomato soup',
    'Source': 'Aunt Emmy',
    'Serves': '4–6',
    'Time': '40 minutes',
    'Story': 'We would count trains on the porch while the soup simmered.',
    'Ingredients': '1 kg ripe tomatoes\n1 onion\n2 tbsp olive oil\n2 cups vegetable stock\nBasil',
    'Method': 'Dice the onion and soften it in the oil.\nChop the tomatoes and add them with the stock.\n'
              'Simmer for 20 minutes. Blend and scatter basil on top.'
}
PROOF = 'https://example.org/family-recipes'
NOTE = 'Personal note for the judge only.'


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.getenv('CHROME', '/usr/bin/chromium'),
                                chromium_sandbox=os.getenv('CHROME_SANDBOX', '1') != '0')
    errors = []

    def visit():
        pg = browser.new_page(viewport={'width': 1160, 'height': 1740}, reduced_motion='reduce')
        pg.set_default_timeout(10000)
        pg.on('pageerror', lambda err: errors.append(str(err)))
        pg.route('**/*', lambda r: r.fulfill(content_type='text/html; charset=utf-8', body=GAME)
                 if r.request.resource_type == 'document' else r.abort())
        pg.add_init_script(STUB)
        pg.goto('https://game.test/')
        pg.wait_for_function('S.live')
        pg.evaluate("openQuest('sq-recipe')")
        pg.wait_for_selector('#recipeStudio')
        return pg

    def download(button):
        with page.expect_download(timeout=20000) as result:
            page.click(button)
        name = 'builder-quest-recipe.png' if button == '#recipeSave' else 'index.html'
        assert result.value.suggested_filename == name
        return result.value.path().read_bytes()

    page = visit()
    for button in ('#recipeSave', '#recipeHTML', '#recipeInsert'):
        assert page.is_disabled(button)
    page.fill('#recipeTitle', RECIPE['Title'])
    page.press('#recipeTitle', 'Enter')
    expect(page.locator('#recipeSource')).to_be_focused()
    assert page.is_enabled('#recipeInsert') and page.is_disabled('#recipeSave')
    for field, value in RECIPE.items():
        page.fill('#recipe' + field, value)
    assert page.input_value('#ev') == '' and page.input_value('#lnk') == ''
    assert 'your recipe' in page.evaluate('studioWarning()')
    assert not page.evaluate("readDraft(draftKey('sq-recipe'))")
    page.once('dialog', lambda d: d.dismiss())
    page.click('#dlgX')
    expect(page.locator('#recipeTitle')).to_be_visible()
    page.locator('#recipeStudio').screenshot(path=SHOTS / 'recipe-box.png')
    png = download('#recipeSave')
    assert png.startswith(b'\x89PNG') and struct.unpack('>II', png[16:24]) == (1600, 2000)
    (SHOTS / 'recipe-card.png').write_bytes(png)
    html = download('#recipeHTML')
    assert page.evaluate('S.subs.length') == 0
    page.fill('#lnk', PROOF)
    page.fill('#ev', NOTE)
    assert download('#recipeHTML') == html and download('#recipeSave') == png
    assert PROOF not in html.decode() and NOTE not in html.decode()
    print('PASS original illustrated card and no submission, publication or private notes in downloads')

    doc = browser.new_page(viewport={'width': 375, 'height': 1000})
    requests = []
    doc.on('pageerror', lambda err: errors.append(str(err)))
    doc.route('**/*', lambda r: (requests.append(r.request.url), r.abort()))
    doc.set_content(html.decode())
    assert doc.inner_text('h1') == RECIPE['Title']
    assert doc.locator('img').evaluate('img=>img.naturalWidth>0')
    assert doc.locator('#start').bounding_box()['y'] == doc.locator('#clear').bounding_box()['y']
    doc.screenshot(path=SHOTS / 'recipe-kitchen.png', full_page=True)
    # A recipient's viewer may block inline scripts. The entire recipe must
    # still be readable, without unresponsive controls.
    reader = browser.new_page(java_script_enabled=False)
    reader.set_content(html.decode())
    assert reader.locator('#directions li:visible').count() == 3
    assert reader.locator('#pantry li:visible').count() == 5
    assert not reader.locator('button:visible').count()
    reader.close()
    doc.evaluate("""() => {
      window.tones = 0;
      window.AudioContext = class extends AudioContext {
        createOscillator(){ window.tones++; return super.createOscillator(); }
      };
    }""")
    doc.check('#pantry input >> nth=0')
    expect(doc.locator('#ready')).to_have_text('1 of 5 ready')
    doc.click('#reset')
    assert doc.locator('#pantry :checked').count() == 0
    doc.click('#mode')
    assert doc.locator('#directions li:visible').count() == 1 and doc.is_disabled('#previous')
    doc.click('#next')
    assert doc.locator('#directions li:visible').inner_text() == RECIPE['Method'].splitlines()[1]
    doc.click('#previous')
    assert doc.is_disabled('#previous')
    doc.emulate_media(media='print')
    assert doc.locator('#directions li:visible').count() == 3 and not doc.is_visible('#start')
    doc.emulate_media(media='screen')
    doc.click('#mode')
    assert doc.locator('#directions li:visible').count() == 3
    doc.click('#start')
    expect(doc.locator('#start')).to_have_text('Pause')
    doc.click('#start')
    expect(doc.locator('#start')).to_have_text('Resume')
    doc.click('#clear')
    doc.fill('#minutes', '0')
    doc.fill('#seconds', '1')
    doc.click('#start')
    expect(doc.locator('#message')).to_have_text('Time’s up!')
    expect(doc.locator('#time')).to_have_text('00:00')
    assert not doc.is_checked('#chime') and doc.evaluate('tones') == 0
    doc.check('#chime')
    doc.click('#start')
    expect(doc.locator('#message')).to_have_text('Time’s up!')
    assert doc.evaluate('tones') == 4
    assert not requests
    print('PASS offline checklist, step navigation, print view and timer with opt-in chime')

    page.click('#recipeInsert')
    page.click('#recipeCancel')
    assert page.input_value('#ev') == NOTE
    page.click('#recipeInsert')
    page.fill('#recipeTitle', 'Changed')
    page.click('#recipeInsert')
    assert page.input_value('#ev') == NOTE
    page.fill('#recipeTitle', RECIPE['Title'])
    page.click('#recipeInsert')
    page.click('#recipeInsert')
    work = page.input_value('#ev')
    assert all(value in work for value in RECIPE.values())
    assert not page.evaluate('studioWarning()')
    assert page.evaluate("readDraft(draftKey('sq-recipe')).work") == work
    assert page.input_value('#lnk') == PROOF
    page.reload()
    page.wait_for_function('S.live')
    page.evaluate("openQuest('sq-recipe')")
    for field, value in RECIPE.items():
        assert page.input_value('#recipe' + field) == value
    page.click('#go')
    page.wait_for_selector('.verdict.pass')
    assert download('#recipeSave') == png
    page.wait_for_function("derive(S.subs).done['sq-recipe']")
    page.keyboard.press('Escape')
    page.evaluate("openQuest('sq-recipe')")
    assert page.locator('#ev').evaluate('el=>el.readOnly') and not page.locator('#recipeInsert').count()
    assert download('#recipeHTML') == html and download('#recipeSave') == png
    page.close()
    print('PASS replacement confirmation, draft round trip, pass and read-only card')

    page = visit()
    for field, value in RECIPE.items():
        page.fill('#recipe' + field, value)
    designs = set()
    for i in range(4):
        page.check(f'[name=recipeStyle][value="{i}"]')
        designs.add(page.evaluate('recipePreview.toDataURL()'))
    assert len(designs) == 4
    page.set_viewport_size({'width': 375, 'height': 1920})
    page.locator('#recipeStudio').screenshot(path=SHOTS / 'recipe-phone.png')
    page.fill('#recipeMethod', 'A\n' * 150)
    assert page.is_disabled('#recipeSave') and page.is_enabled('#recipeHTML')
    page.fill('#recipeMethod', 'W' * 430)
    assert page.evaluate('recipePreview.height > 1000')
    page.fill('#recipeTitle', '<script>Family</script>')
    page.fill('#recipeStory', '</p><img src=x> A drop of "magic" & a pinch of salt.')
    page.fill('#recipeIngredients', 'W' * 190)
    doc.set_content(download('#recipeHTML').decode())
    assert doc.inner_text('h1') == '<script>Family</script>'
    assert doc.locator('.story').text_content() == page.input_value('#recipeStory')
    assert doc.locator('img').count() == doc.locator('script').count() == 1
    assert not requests
    for width in (320, 375, 645, 652, 680, 980):
        page.set_viewport_size({'width': width, 'height': 790})
        doc.set_viewport_size({'width': width, 'height': 790})
        assert page.evaluate('dlg.scrollWidth <= dlg.clientWidth'), width
        assert doc.evaluate('document.documentElement.scrollWidth <= innerWidth'), width
    page.fill('#recipeMethod', 'Ingredients:')
    assert page.is_disabled('#recipeInsert')
    page.fill('#recipeMethod', RECIPE['Method'])
    page.click('#recipeInsert')
    page.fill('#ev', page.input_value('#ev') + '\n' + NOTE)
    page.evaluate("openQuest('sq-recipe')")
    assert not page.input_value('#recipeStory') and page.is_disabled('#recipeSave')
    page.click('#discardDraft')
    page.click('#discardDraft')
    assert not page.input_value('#ev') and not page.evaluate('studioWarning()')
    print('PASS illustration choices, long text, escaping, phone layout and free-form draft isolation')
    assert not errors, errors
    browser.close()
