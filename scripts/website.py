"""Build the public Builder Quest site: a home page and one page per quest, from quests/.

Plain static HTML, so search engines and link previews can read every page. The game
includes a local practice page. Official judging still runs in the Claude artifact.

    python scripts/website.py                                   # writes site/dist/
    python scripts/website.py --base-url https://example.com/   # absolute URLs for canonical links and sitemap.xml
"""
from __future__ import annotations

import argparse
import html
import shutil
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build import build as build_game, studio_cards  # noqa: E402
from quests import load_quests  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "site"
OUT = SRC / "dist"
NL = chr(10)
PLAY_URL = "https://claude.ai/artifact/GUJHGG4RTfEtcBK7Hs7WH3"
REPO_URL = "https://github.com/Chain-of-Thought-Media/builder-quest"
COT_URL = "https://chainofthought.show"
DEFAULT_BASE = "https://chain-of-thought-media.github.io/builder-quest/"

# Mirrors TRACKS in web/src/index.html.
TRACKS = [
    ("maker", "Maker", "The Workshop", "Build things that work."),
    ("writer", "Writer", "The Library", "Put words into the world."),
    ("founder", "Founder", "The Harbor", "Turn an idea into a business."),
    ("seller", "Seller", "The Market", "Get it into someone’s hands."),
    ("show", "Show-off", "The Stage", "Let people see what you made."),
]
TRACK_NAME = {t[0]: t[1] for t in TRACKS}

e = html.escape


def safe_url(url: object) -> str | None:
    """Only absolute https links leave the site."""
    if isinstance(url, str) and url.startswith("https://") and not any(c in url for c in '"<> '):
        return url
    return None


def page(title: str, description: str, body: str, *, depth: int, path: str, base: str) -> str:
    # 404.html is served at any missing path, so it links with absolute URLs.
    up = base if path == "404.html" else "../" * depth
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{e(title)}</title>
<meta name="description" content="{e(description)}">
<link rel="canonical" href="{e(base + path)}">
<meta property="og:title" content="{e(title)}">
<meta property="og:description" content="{e(description)}">
<meta property="og:type" content="website">
<meta property="og:url" content="{e(base + path)}">
<meta property="og:image" content="{e(base + 'town.webp')}">
<link rel="icon" href="{up}castle.svg">
<link rel="preload" href="{up}fonts/pixelify-sans.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="{up}style.css">
<script defer src="{up}site.js"></script>
</head>
<body>
{(SRC / "icons.svg").read_text(encoding="utf-8")}
<a href="#main" class="skip">Skip to content</a>
<header><div class="top wrap">
<a class="brand" href="{up}index.html"><img width="36" height="36" src="{up}castle.svg" alt="">Builder Quest</a>
<nav><a href="{up}index.html#quests">Quest board</a><a href="{up}index.html#how">How to play</a>
<a class="btn" href="{PLAY_URL}">Play on Claude <svg width="15" height="15" aria-hidden="true" viewBox="0 0 16 16"><path d="M3 13 13 3M3 3h10v10" fill="none" stroke="currentColor" stroke-width="2"/></svg></a></nav></div></header>
<main id="main">
{body}
</main>
<footer><div class="wrap">Builder Quest is made by <a href="{COT_URL}">Chain of Thought</a> and is in beta with friends of the show. <a href="{REPO_URL}">Source on GitHub</a></div></footer>
</body>
</html>
"""


def icon(name: str) -> str:
    return f'<svg class="icon" aria-hidden="true"><use href="#{e(name)}"/></svg>'


def quest_card(q: dict, quests: list[dict]) -> str:
    track = q["track"]
    if q.get("future"):
        kind, label = "future", "Season 1 preview"
    elif q.get("partner"):
        kind, label = "featured", f'With {q["partner"]}'
    elif q.get("side"):
        kind, label = "side", "Side quest"
    else:
        kind, label = "ladder", f'Tier {q["tier"]}'
    line = q.get("make") or q.get("future", "")
    # docs/partners.md: a tie is stated on the card itself, not only on the quest page.
    tie = f'<p class="note">{e(q["disclosure"])}</p>' if q.get("disclosure") else ""
    start = ' data-start' if not q.get('future') and not prerequisite(q, quests) else ''
    return f"""<li class="card t-{e(track)}" data-track="{e(track)}" data-kind="{kind}"{start}>
<div class="meta">{icon(track)}{e(TRACK_NAME[track])}<span>{e(label)}</span></div>
<h3><a href="quests/{e(q["id"])}.html">{e(q["title"])}</a></h3>
<p>{e(line)}</p>{tie}
<div class="badge">{icon("badge")} {e(q["badge"])} <span aria-hidden="true">→</span></div></li>"""


def town_scene(quests: list[dict], current: str = '') -> str:
    """Keep links relative to the page and choose only live entry quests in this build."""
    up = '../' if current else ''
    suggestions = {
        'sq-map': 'I hid a sardine on this island. Draw me a map before I forget where?',
        'w1': 'The baker only speaks in rhymes. What would they say to a new neighbor?',
        'sq-garden': 'My catnip keeps wilting. Can you help me remember when to water it?',
        'm1': 'The sign at the gate is blank. What should we call this place?',
        'sq-gift': 'The ferryman works all night. What could you make to keep him company?',
        'sq-postcard': 'I owe a letter to every cat across the sea. Help me write a few?',
        'sq-recipe': 'My grandmother made the best fish stew. Which family recipe would you save?',
        'f1': 'I need a boat for cats who hate getting wet. What would you build, and for whom?',
    }
    live = {q["id"]: q for q in quests if q["id"] in suggestions and q["id"] != current
            and not q.get("future") and not prerequisite(q, quests)}
    notes = ''.join(f'<div class="cat-idea" hidden><p>{e(message)}</p>'
                    f'<a href="{up}quests/{qid}.html">{e(live[qid]["title"])} →</a></div>'
                    for qid, message in suggestions.items() if qid in live)
    night = f' data-night="{up}moonrise.webp"' if (SRC / 'moonrise.webp').is_file() else ''
    return f"""<div class="village"{night}>
<img class="town" src="{up}town.webp" width="1200" height="675" alt="A seaside town with a workshop, a harbor and a hilltop windmill" fetchpriority="high">
<canvas class="weather" width="480" height="270" aria-hidden="true"></canvas>
<div class="sky-tools" hidden>
<button class="clock" hidden aria-label="Show town at night"><svg width="20" height="20" aria-hidden="true" viewBox="0 0 20 20" fill="currentColor">
<path class="moon" d="M8 1h4v2h-2v2H8v6h2v2h2v1h5v-2h2v3h-2v2h-3v2H7v-2H4v-2H2v-3H1V8h1V5h2V3h4zM15 4h1v2h2v1h-2v2h-1V7h-2V6h2z"/>
<path class="sun" d="M7 5h6v2h2v6h-2v2H7v-2H5V7h2zm2-5h2v3H9zm0 17h2v3H9zM0 9h3v2H0zm17 0h3v2h-3zM2 2h3v3H2zm13 0h3v3h-3zM2 15h3v3H2zm13 0h3v3h-3z"/></svg></button>
<button class="motion" aria-label="Pause animation"><svg width="16" height="16" aria-hidden="true" viewBox="0 0 16 16" fill="currentColor">
<path class="pause" d="M2 1h4v14H2zm8 0h4v14h-4z"/>
<path class="resume" d="M2 1h3v2h3v2h3v2h3v2h-3v2H8v2H5v2H2z"/></svg></button>
</div>
<button class="cat" hidden aria-label="Ask Miso the harbor cat for a quest" aria-expanded="false" aria-controls="cat-note">
<canvas width="26" height="30" aria-hidden="true"></canvas></button>
<div id="cat-note" role="region" aria-label="Miso’s quest idea" tabindex="-1" hidden>
<div class="cat-top"><strong>Miso</strong><button class="another">Another idea</button><button class="dismiss" aria-label="Close Miso’s note">×</button></div>
<div aria-live="polite">{notes}</div></div></div>"""


def home(quests: list[dict], base: str) -> str:
    def order(q):
        # Lead with one starter per track, then one-off projects, deeper tiers and previews.
        if q.get("future"):
            return 5
        if q.get("side"):
            return 1
        if q.get("partner"):
            return 2
        return 0 if q["tier"] == 1 else 3

    tabs = ''.join(f'<button data-track="{key}" aria-pressed="false">{icon(key)} {name}</button>'
                   for key, name, _, _ in TRACKS)
    live = {q["id"] for q in quests if not q.get("future") and not prerequisite(q, quests)}
    desks = "".join(
        f'<a href="practice.html?quest={e(card["id"])}"><img src="{card["image"]}" width="66" height="58" alt="">'
        f'<span><b>{e(card["name"])}</b>{e(card["action"])}</span><span aria-hidden="true">→</span></a>'
        for card in studio_cards() if card["id"] in live)
    body = f"""<section class="hero">
<div class="intro"><div class="season"><i></i>Season 0 · Beta</div>
<h1>Make things.<br><em>Grow a town.</em></h1>
<p>Build a tiny app, write a poem, or land your first sale. Each quest you pass earns a badge and brings your town to life.</p>
<div class="actions"><a class="btn big" href="practice.html">Open the game <span aria-hidden="true">→</span></a>
<button class="btn light big random" hidden><svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
<path fill="currentColor" fill-rule="evenodd" d="M0 2h2V0h16v2h2v16h-2v2H2v-2H0zm2 0v16h16V2zM4 4h3v3H4zm9 0h3v3h-3zM8.5 8.5h3v3h-3zM4 13h3v3H4zm9 0h3v3h-3z"/></svg>Surprise me</button></div>
</div>{town_scene(quests)}
</section>
<section class="desks wrap" aria-label="Creative studio">
<div class="desk-heading"><h2>Creative studio</h2><span>Make a PNG to keep · No sign-in needed</span></div>
<div class="desk-choices">{desks}</div>
</section>
<section class="wrap" id="quests">
<div class="toolbar"><h2>Quest board</h2><a class="guide" href="#how">How to play</a>
<div class="controls" hidden><label><svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="8" cy="8" r="6"/><path d="m12 12 6 6"/></svg>
<input type="search" aria-label="Search quests" placeholder="Search quests…" maxlength="100"></label>
<select aria-label="Quest type"><option value="">All quests</option><option value="start">Open from day one</option>
<option value="ladder">Main quests</option><option value="side">Side quests</option>
<option value="featured">Featured</option><option value="future">Season 1 previews</option></select></div></div>
<div class="filters" role="group" aria-label="Filter by track" hidden><button data-track="" aria-pressed="true">All tracks</button>{tabs}</div>
<p id="results" role="status"></p>
<div class="empty" hidden><h3>No matching quests</h3><p>Try a different track or search term.</p><button class="btn">Clear filters</button></div>
<ul class="grid">{"".join(quest_card(q, quests) for q in sorted(quests, key=order))}</ul>
</section>
<section id="how" class="wrap"><h2>How to play</h2><ol class="steps">
<li><b>Pick a quest</b>Try naming your town or writing a welcome for a new neighbor. You can browse every quest here for free.</li>
<li><b>Make something</b>Copy a starter prompt into your favorite AI or make the thing by hand. Check your work against the list on the quest page.</li>
<li><b>Show Ada</b>Open the game in Claude with your Claude account. Find your quest and submit your work. Ada checks it and awards a badge or tells you what to try next.</li>
</ol>
<p class="note">Badges are a public journal of what you made. <a href="{REPO_URL}#what-the-game-can-and-cant-vouch-for">What the game can and can’t vouch for</a>.</p>
<details><summary>Can I play from my own AI assistant?</summary>
<p>Yes. Add the Builder Quest MCP connector to Claude, Cursor or another MCP client that runs local servers. Ask “What should I build today?”, make the thing there, and hand it to Ada in the game. <a href="{REPO_URL}#play-from-your-own-agent">Set it up</a>.</p></details>
</section>"""
    return page("Builder Quest: the game that rewards what you make",
                "Pick a quest, make the thing with any AI, and show the judge. A free game for people with ideas, from Chain of Thought.",
                body, depth=0, path="", base=base)


def prerequisite(q: dict, quests: list[dict]) -> dict | None:
    """The quest that unlocks q in the game, mirroring isOpen in core/rules.js."""
    if q.get("partner") or q.get("side") or q["tier"] == 1:
        return None
    return next((o for o in quests if o["track"] == q["track"] and not o.get("partner")
                 and not o.get("side") and o["tier"] == q["tier"] - 1), None)


def quest_page(q: dict, base: str, quests: list[dict] = ()) -> str:
    track = TRACK_NAME.get(q["track"], q["track"])
    kind = "Featured quest" if q.get("partner") else "Side quest" if q.get("side") else f"{track} quest, tier {q['tier']}"
    body = [f'<div class="wrap detail"><a class="crumb" href="../index.html#quests">← Quest board</a>',
            f'<article class="quest t-{e(q["track"])}"><div><div class="meta">{icon(q["track"])}{e(kind)}</div>',
            f'<h1>{e(q["title"])}</h1>']
    if q.get("future"):
        body.append(f'<p>This quest opens in Season 1. {e(q["future"])}.</p>')
        desc = f'{q["title"]}: a Builder Quest quest that opens in Season 1.'
    else:
        body.append(f'<p class="make">{e(q["make"])}</p>')
        if q.get("partner"):
            site = safe_url(q.get("website"))
            tool = f'<a href="{e(site)}" rel="noopener">{e(q["partner"])}</a>' if site else e(q["partner"])
            body.append(f'<p class="note">Made with {tool}.</p>')
        if q.get("disclosure"):
            body.append(f'<p class="note">{e(q["disclosure"])}</p>')
        body.append(f'<h2>Starter prompt</h2><div class="prompt"><blockquote>{e(q["prompt"])}</blockquote>'
                    '<button hidden class="copy btn light">Copy prompt</button><span role="status"></span></div>')
        body.append('<h2>What Ada checks</h2><ul class="rubric">'
                    + "".join(f'<li><label><input type="checkbox">{e(r)}</label></li>' for r in q["rubric"]) + "</ul>"
                    '<p class="note">Use this list to review your work. Only Ada can award your badge in the game.</p>')
        desc = f'{q["title"]}: {q["make"]}'

    body.append(f'</div><aside>{town_scene(quests, q["id"])}<div class="panel">'
                f'<div class="badge">{icon("badge")} Badge: {e(q["badge"])}</div>')
    if not q.get("future"):
        # The artifact URL can't carry a quest, so the button opens the game and says where to look.
        prev = prerequisite(q, list(quests))
        place = next((t[2] for t in TRACKS if t[0] == q["track"]), "")
        if not prev:
            body.append(f'<p><a class="practice-link" href="../practice.html?quest={e(q["id"])}">Try this quest without signing in →</a></p>')
        if prev:
            body.append(f'<p>In the game, this quest opens after you pass '
                        f'<a href="{e(prev["id"])}.html">{e(prev["title"])}</a> in {e(place)}.</p>')
        body.append(f'<p>Find “{e(q["title"])}” in Builder Quest and show Ada your work.</p>'
                    f'<a class="btn big" href="{PLAY_URL}">Play on Claude <svg width="15" height="15" aria-hidden="true" viewBox="0 0 16 16"><path d="M3 13 13 3M3 3h10v10" fill="none" stroke="currentColor" stroke-width="2"/></svg></a>'
                    '<p class="note">Free to play with a Claude account.</p>')
    body.append("</div></aside></article></div>")
    return page(f'{q["title"]} · Builder Quest', desc[:300], NL.join(body),
                depth=1, path=f'quests/{q["id"]}.html', base=base)


def build(base: str = DEFAULT_BASE, out: Path = OUT) -> list[Path]:
    quests, errs = load_quests()
    if errs:
        raise SystemExit("quest errors:" + NL + NL.join(errs))
    if out.exists():
        shutil.rmtree(out)
    (out / "quests").mkdir(parents=True)
    written: list[Path] = []

    def write(rel: str, text: str) -> None:
        p = out / rel
        p.write_text(text, encoding="utf-8", newline=NL)
        written.append(p)

    write("index.html", home(quests, base))
    # The same quest UI and rules run without account capabilities on the public site.
    practice = build_game(out=out / "practice.html")
    # Only the public site can fetch a sibling renderer. Offline games use Canvas.
    write("practice.html", practice.read_text(encoding="utf-8").replace("<title>", '<script defer src="vendor/pixi-8.23.0.min.js"></script><title>', 1))
    shutil.copytree(SRC / "vendor", out / "vendor")
    for q in quests:
        write(f'quests/{q["id"]}.html', quest_page(q, base, quests))
    for asset in ("style.css", "site.js", "castle.svg", "town.webp"):
        shutil.copy(SRC / asset, out / asset)
    if (SRC / "moonrise.webp").is_file():
        shutil.copy(SRC / "moonrise.webp", out / "moonrise.webp")
    shutil.copytree(SRC / "fonts", out / "fonts")
    write("404.html", page("Not found · Builder Quest", "Page not found.",
                           f'<div class="wrap detail"><h1>Not here.</h1><p><a href="{base}index.html">Back to the quests</a></p></div>',
                           depth=0, path="404.html", base=base))
    urls = [base] + [f'{base}quests/{q["id"]}.html' for q in quests]
    write("sitemap.xml", '<?xml version="1.0" encoding="UTF-8"?>' + NL
          + '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' + NL
          + "".join(f"  <url><loc>{e(u)}</loc></url>" + NL for u in urls) + "</urlset>" + NL)
    # No robots.txt: crawlers read it only at the host root, which a project Pages site doesn't own.
    # Submit sitemap.xml to search engines directly; add robots.txt once the site has its own domain.
    return written


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--base-url", default=DEFAULT_BASE)
    args = ap.parse_args()
    base = args.base_url if args.base_url.endswith("/") else args.base_url + "/"
    written = build(base)
    print(f"built {len(written)} files in {OUT.relative_to(ROOT).as_posix()}")


if __name__ == "__main__":
    main()
