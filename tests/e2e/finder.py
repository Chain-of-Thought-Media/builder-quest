"""Quest discovery, bookmarks and account isolation against the artifact stub."""
import functools
import http.server
import os
import threading
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

HERE = Path(__file__).resolve().parent
DIST = HERE.parents[1] / 'web' / 'dist'
CHROME = os.environ.get('CHROME', '/usr/bin/chromium')


class Quiet(http.server.SimpleHTTPRequestHandler):
    extensions_map = {'.html': 'text/html; charset=utf-8'}

    def log_message(self, *args):
        pass


with http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=DIST)) as server, sync_playwright() as p:
    threading.Thread(target=server.serve_forever, daemon=True).start()
    browser = p.chromium.launch(executable_path=CHROME, chromium_sandbox=os.environ.get('CHROME_SANDBOX', '1') != '0')
    page = browser.new_page(viewport={'width': 360, 'height': 740})
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.add_init_script(path=HERE / 'stub.js')
    page.goto(f'http://127.0.0.1:{server.server_port}/index.html')
    page.wait_for_function("S.live")
    page.locator("[data-finder=all]").click()
    search = page.locator('#findText')
    status = page.locator('#findMode')
    group = page.locator('#findGroup')
    matches = page.locator('[data-find-quest]')
    save = page.locator('[data-bookmark=w1]')
    expect(search).to_be_focused()
    assert page.evaluate("dlg.scrollWidth <= dlg.clientWidth && findResults.scrollWidth <= findResults.clientWidth")
    assert 'Idea Jar' not in page.locator('#findResults').inner_text()
    group.select_option('featured')
    search.fill('suno')
    expect(matches).to_have_count(1)
    expect(matches).to_have_attribute('data-find-quest', 'p-suno')
    status.select_option('quick')
    expect(matches).to_have_count(0)
    page.click('#findReset')
    group.select_option('writer')
    search.fill('STORYTELLER odd')
    expect(matches).to_have_count(1)
    search.press('Enter')
    expect(matches).to_be_focused()
    matches.press('Enter')
    expect(page.locator('#dlgTitle')).to_have_text('Villager Hello')
    save.press('Space')
    expect(save).to_have_attribute('aria-pressed', 'true')
    page.get_by_text('Back to results', exact=False).click()
    expect(matches).to_be_focused()
    expect(search).to_have_value('STORYTELLER odd')
    expect(group).to_have_value('writer')
    expect(save).to_have_attribute('aria-pressed', 'true')
    page.keyboard.press('Escape')
    expect(page.locator('#dlg')).not_to_be_visible()
    print('PASS phone layout, quest visibility, combined filters, keyboard and return to results')

    page.reload()
    page.wait_for_function('S.live')
    expect(page.locator('#savedBtn')).to_contain_text('(1)')
    page.locator('[data-finder=saved]').click()
    expect(matches).to_have_count(1)
    expect(save).to_have_attribute('aria-pressed', 'true')
    page.evaluate("S.uid = 'u-other'; openFinder('saved')")
    expect(matches).to_have_count(0)
    page.evaluate("S.uid = 'u-me'; openFinder('saved')")
    save.click()
    expect(matches).to_have_count(0)
    expect(status).to_be_focused()
    page.click('#findReset')
    page.evaluate("Storage.prototype.setItem = () => { throw Error('Storage unavailable') }; true")
    save.click()
    expect(save).to_have_attribute('aria-pressed', 'false')
    expect(page.locator('#findCount')).to_contain_text('browser storage')
    print('PASS saved quests persist per account and storage failures are visible')

    page.evaluate("""S.subs = [{questId:'m1', verdict:'pass', tier:'judged', at:Date.now()}]; openFinder('done')""")
    expect(matches).to_have_attribute('data-find-quest', 'm1')
    status.select_option('ready')
    expect(page.locator('[data-find-quest=m1]')).to_have_count(0)
    expect(page.locator('[data-find-quest=m2]')).to_have_count(1)
    assert not errors, errors
    print('PASS completed quests move out of Ready and reveal their successor')
    browser.close()
    server.shutdown()
