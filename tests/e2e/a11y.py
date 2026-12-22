"""Every screen, quest and studio on a touch phone: each button, menu and
form control is at least 44px each way, no text is under 12px and
nothing makes the page or a dialog scroll sideways.

Needs Python Playwright and Google Chrome. From the repo root, after `python3 scripts/build.py`:
    python3 tests/e2e/a11y.py

Links are checked in the navigation and when they're styled as buttons; a link in a sentence is allowed to be the size of its text.
A finished quest is checked with the same sample work everywhere, so a studio that needs its own saved format shows its
plain result here; that studio's own suite covers its keepsake.
A slider or a text box is measured itself; a tick box is measured with its label, which presses it too.

Text drawn inside an SVG is left out: it belongs to a picture (a poster, a map, a stamp) that scales with the picture.
"""
import json
import os
from pathlib import Path

from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
GAME = (HERE.parents[1] / "web/dist/index.html").read_text(encoding="utf-8")
STUB = (HERE / "stub.js").read_text(encoding="utf-8")
WORK = "My town is Lanternfall. Welcome, traveller: our streetlamps hum and the bakery never closes. https://example.com/town"

# What counts as showing: it has a box and nothing above it hides it. Closed <details> are opened first.
AUDIT = """() => {
  document.querySelectorAll('details').forEach(d => d.open = true);
  const root = [...document.querySelectorAll('dialog[open]')].pop() || document.body;
  const shows = e => e.checkVisibility({checkOpacity: false, checkVisibilityCSS: true}) && e.getClientRects().length;
  const name = e => (e.id ? '#' + e.id : e.tagName.toLowerCase() + '.' + [...e.classList].join('.')) + ' "' + (e.textContent.trim() || e.getAttribute('aria-label') || e.name || e.type || '').slice(0, 24) + '"';
  const controls = [...root.querySelectorAll('button,[role=button],[role=tab],summary,select,textarea,nav a,a.btn,input:not([type=hidden])')].filter(shows);
  const hit = e => { const boxes = [e, ...(/^(checkbox|radio)$/.test(e.type) ? e.labels : [])].map(x => x.getBoundingClientRect());
    return boxes.reduce((a, b) => b.width * b.height > a.width * a.height ? b : a); };
  const small = controls.map(e => [e, hit(e)]).filter(([, r]) => r.height < 43.9 || r.width < 43.9)
    .map(([e, r]) => name(e) + ' ' + r.width.toFixed(1) + 'x' + r.height.toFixed(1));
  const texts = [], walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) { const e = walk.currentNode.parentElement;
    if (walk.currentNode.data.trim() && !e.closest('svg,script,style,noscript,option') && shows(e)) texts.push(e); }
  const px = (e, p) => parseFloat(getComputedStyle(e, p).fontSize);
  const tiny = [...new Set(texts)].filter(e => px(e) < 11.99).map(e => name(e) + ' ' + px(e) + 'px');
  for (const e of controls) if (e.matches('input,textarea,select') && (px(e) < 11.99 || px(e, '::placeholder') < 11.99)) tiny.push(name(e) + ' field ' + px(e) + 'px');
  for (const e of root.querySelectorAll('*')) for (const p of ['::before', '::after']) {
    const c = getComputedStyle(e, p).content;
    if (/^"[^"]*[A-Za-z0-9]/.test(c) && px(e, p) < 11.99 && shows(e)) tiny.push(name(e) + p + ' ' + px(e, p) + 'px'); }
  const wide = [document.documentElement, ...document.querySelectorAll('dialog[open]')].filter(e => e.scrollWidth > e.clientWidth + 1)
    .map(e => name(e).split(' ')[0] + ' ' + (e.scrollWidth - e.clientWidth) + 'px too wide');
  return {wide, controls: controls.length, texts: texts.length, small, tiny: [...new Set(tiny)]};
}"""

bad = {}
seen = 0
opened = set()
crowd = {}


def look(page, where):
    global seen
    page.wait_for_timeout(120)
    got = page.evaluate(AUDIT)
    seen += 1
    assert got["controls"] and got["texts"], (where, "nothing to check", got)
    for kind in ("small", "tiny", "wide"):
        for item in got[kind]:
            bad.setdefault((kind, item), where)


def shut(page):
    page.evaluate("document.querySelectorAll('dialog[open]').forEach(d => d.close())")


def tour(page, size):
    """Every view, then every dialog reachable from the map and My room."""
    here = lambda name: f"{size} {name}"
    for v in ["map", "square", "guilds", "profile", "players", "beta"]:
        page.evaluate(f"location.hash='#{v}'")
        look(page, here(v))
    # In My room's picture the player, a guest and Miso stand side by side: each must get its own taps.
    page.evaluate("location.hash='#profile'")
    page.wait_for_timeout(200)
    page.evaluate("""() => { const m = document.querySelector('[data-room=guest]'); if (m?.options.length > 1) { m.value = m.options[1].value; m.dispatchEvent(new Event('change', {bubbles: true})); } }""")
    people = page.evaluate("""() => ['homePlayer', 'homeFriend', 'homeCat'].map(id => document.getElementById(id)).filter(e => e && !e.hidden)
      .map(e => { const r = e.getBoundingClientRect(), s = e.parentElement.getBoundingClientRect(); return {id: e.id, l: r.left, r: r.right, inside: r.bottom <= s.bottom + 1}; })""")
    crowd[size] = len(people)
    for a, b in zip(people, people[1:]):
        if a["r"] > b["l"] + 1:
            bad.setdefault(("overlap", f"{a['id']} {b['id']} {a['r'] - b['l']:.0f}px"), here("My room"))
    assert all(x["inside"] for x in people), (here("My room"), people)
    page.evaluate("location.hash='#map'")
    page.wait_for_timeout(100)
    for tab in ["side", "featured", "byo"]:
        page.evaluate(f"showMore('{tab}')")
        look(page, here("more tab " + tab))
    page.evaluate("document.querySelector('#ideaToggle').click()")
    look(page, here("match my idea"))
    page.evaluate("document.querySelector('[data-world=battle]').click()")
    look(page, here("battle map"))
    page.evaluate("document.querySelector('[data-world=town]').click()")
    page.evaluate("document.querySelector('#cinemaBtn').click()")
    look(page, here("panorama"))
    page.evaluate("document.querySelector('#cinemaBtn').click()")
    for call in ["openSkins()", "openAda()", "openToday('', 'new')", "openFinder('all')", "openPaste()", "openSuggest()", "openPortrait()", "openJournal()"]:
        page.evaluate(call)
        look(page, here(call))
        for tab in page.locator("dialog[open] [data-book]").all():
            tab.click()
            look(page, here(f"{call} {tab.inner_text()}"))
        shut(page)
    for name in ["sound", "skin"]:
        page.evaluate(f"document.querySelector('#{name}Btn').click()")
        look(page, here(name))
        shut(page)
    # Dialogs opened from My room and Players; each opens from its own button, and the ones a new game lacks are skipped.
    for view, button in [("profile", "[data-gallery]"), ("profile", "[data-bestiary]"), ("profile", "#workList button"),
                         ("profile", "#moveDrafts"), ("players", "[data-visit=u-ann]")]:
        page.evaluate(f"location.hash='#{view}'")
        page.wait_for_timeout(100)
        if page.evaluate(f"!!document.querySelector('{button}')"):
            page.evaluate(f"document.querySelector('{button}').click()")
            page.wait_for_function("document.querySelector('dialog[open]')")
            look(page, here(f"{view} {button}"))
            opened.add(button)
        shut(page)
    page.evaluate("location.hash='#map'")
    page.wait_for_timeout(100)
    page.evaluate("document.querySelector('#wardrobeBtn').click()")
    for tab in page.locator(".tailor-tabs button").all():
        tab.click()
        look(page, here("wardrobe " + tab.inner_text()))
    for name in ["emote", "party"]:
        page.evaluate(f"document.querySelector('#{name}Btn').click()")
        look(page, here(name))
        page.evaluate("[...document.querySelectorAll('dialog[open]')].pop().close()")
    shut(page)


def quests(page, size):
    for q in page.evaluate("Q.filter(q => !q.future).map(q => q.id)"):
        page.evaluate(f"openQuest('{q}')")
        look(page, f"{size} quest {q}")
        shut(page)


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.getenv("CHROME", "/usr/bin/chromium"),
                                chromium_sandbox=os.getenv("CHROME_SANDBOX", "1") != "0")
    errors = []

    def phone(width, height, path="", seed=None):
        page = browser.new_context(viewport={"width": width, "height": height}, has_touch=True, is_mobile=True, reduced_motion="reduce").new_page()
        page.set_default_timeout(6000)
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.route("**/*", lambda r: r.fulfill(content_type="text/html; charset=utf-8", body=GAME)
                   if r.request.resource_type == "document" else r.abort())
        if seed is not None:
            page.add_init_script("window.__SEED=" + json.dumps(seed) + ";\n" + STUB)
        page.goto("https://game.test/" + path)
        if seed is not None:
            page.wait_for_function("S.live")
        page.wait_for_timeout(300)
        return page

    SEED = {}
    for size in ((390, 844), (320, 640)):
        name = f"{size[0]}px new game"
        page = phone(*size, seed={})
        tour(page, name)
        quests(page, name)
        page.context.close()
        # A finished game: every quest shows its result and its keepsake, and My room, the wardrobe and the journal are full.
        if not SEED:
            ids = json.loads(phone(*size, seed={}).evaluate("JSON.stringify(Q.filter(q => !q.future).map(q => q.id))"))
            SEED = {f"data/users/u-me/{q}": dict(questId=q, tier="judged", at=1700000000000 + i * 1000, verdict="pass", evidence=WORK,
                                                 feedback="Lovely work.", quote="our streetlamps hum") for i, q in enumerate(ids)}
            SEED["players/u-ann"] = dict(badges=["m1", "w1", "s1"], level=3)
            SEED["square/u-ann"] = dict(items=[dict(id="one", questId="w1", at=3, caption="My villager", link="https://example.com/first")])
        name = f"{size[0]}px finished game"
        page = phone(*size, seed=SEED)
        tour(page, name)
        quests(page, name)
        page.context.close()
        for studio in ["walk", "play"]:
            page = phone(*size, path=f"?{studio}=1")
            look(page, f"{size[0]}px {studio}")
            page.context.close()
    for (kind, item), where in bad.items():
        print("FAIL", kind, item, "|", where)
    assert not bad, f"{len(bad)} controls or lines of text are too small, or screens too wide"
    assert not errors, errors
    assert all(n == 3 for size, n in crowd.items() if "finished" in size) and len(crowd) == 4, ("a guest in My room", crowd)
    assert opened == {"[data-gallery]", "[data-bestiary]", "#workList button", "#moveDrafts", "[data-visit=u-ann]"}, opened
    print(f"PASS every control is 44px each way and no text is under 12px on {seen} screens")
    browser.close()
