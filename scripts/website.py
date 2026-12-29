"""Build the public Builder Quest site: a home page and one page per quest, from quests/.

Plain static HTML, so search engines and link previews can read every page. The game
includes a local practice page. Official judging still runs in the Claude artifact.

    python scripts/website.py                                   # writes site/dist/
    python scripts/website.py --base-url https://example.com/   # absolute URLs for canonical links and sitemap.xml
"""
from __future__ import annotations

import argparse
import html
import re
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
PLAY_URL = "https://claude.ai/artifact/2FzSy39SjHHrr7QsgpBXqD"
REPO_URL = "https://github.com/Chain-of-Thought-Media/builder-quest"
COT_URL = "https://chainofthought.show"
DEFAULT_BASE = "https://chain-of-thought-media.github.io/builder-quest/"
# Link previews use a JPEG copy of town.webp, because not every preview scraper reads WebP.
OG_IMAGE = "og-town.jpg"

# Mirrors TRACKS in web/src/index.html.
TRACKS = [
    ("maker", "Maker", "The Workshop", "Build things that work."),
    ("writer", "Writer", "The Library", "Put words into the world."),
    ("founder", "Founder", "The Harbor", "Turn an idea into a business."),
    ("seller", "Seller", "The Market", "Get it into someone’s hands."),
    ("show", "Show-off", "The Stage", "Let people see what you made."),
]
TRACK_NAME = {t[0]: t[1] for t in TRACKS}
TRACK_PLACE = {t[0]: t[2] for t in TRACKS}

BOOKMARK = ('<svg width="18" height="20" aria-hidden="true" viewBox="0 0 18 20">'
            '<path d="M3 2h12v16l-6-4-6 4z" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>')
EXTERNAL = ('<svg width="15" height="15" aria-hidden="true" viewBox="0 0 16 16">'
            '<path d="M3 13 13 3M3 3h10v10" fill="none" stroke="currentColor" stroke-width="2"/></svg>')

e = html.escape


def safe_url(url: object) -> str | None:
    """Only absolute https links leave the site."""
    if isinstance(url, str) and url.startswith("https://") and not any(c in url for c in '"<> '):
        return url
    return None


def page(title: str, description: str, body: str, *, depth: int, path: str, base: str) -> str:
    # A missing page should never show up in search results.
    robots = '<meta name="robots" content="noindex">' + NL if path == "404.html" else ""
    # 404.html is served at any missing path, so it links with absolute URLs.
    up = e(base) if path == "404.html" else "../" * depth
    home = f"{up}index.html" if path else ""
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{e(title)}</title>
{robots}<meta name="description" content="{e(description)}">
<link rel="canonical" href="{e(base + path)}">
<meta property="og:title" content="{e(title)}">
<meta property="og:description" content="{e(description)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Builder Quest">
<meta property="og:image:alt" content="The Builder Quest harbor, a pixel village with a workshop, windmill and lighthouse">
<meta name="twitter:card" content="summary_large_image">
<meta property="og:url" content="{e(base + path)}">
<meta property="og:image" content="{e(base + OG_IMAGE)}">
<meta property="og:image:type" content="image/jpeg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="675">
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
<button class="menu" aria-expanded="false" aria-controls="nav" hidden>Menu
<svg aria-hidden="true" viewBox="0 0 16 16" width="16" height="16" fill="currentColor"><path d="M0 2h16v2H0zm0 5h16v2H0zm0 5h16v2H0z"/></svg></button>
<nav id="nav"><a href="{home}#quests">Quest board</a><a href="{up}practice.html">Practice game</a><a href="{home}#how">How to play</a>
<a class="btn" href="{PLAY_URL}">Play on Claude {EXTERNAL}</a></nav></div></header>
<main id="main">
{body}
</main>
<div class="notice" role="status"></div>
<footer><div class="wrap">Builder Quest is made by <a href="{COT_URL}">Chain of Thought</a> and is in beta with friends of the show. <a href="{REPO_URL}">Source on GitHub</a></div></footer>
</body>
</html>
"""


def icon(name: str) -> str:
    return f'<svg class="icon" aria-hidden="true"><use href="#{e(name)}"/></svg>'


def bookmark(q: dict, *, small: bool = False) -> str:
    label = '' if small else '<span>Save quest</span>'
    return (f'<button hidden class="bookmark" data-save="{e(q["id"])}" aria-pressed="false" '
            f'aria-label="Save quest in this browser · {e(q["title"])}">{BOOKMARK}{label}</button>')


def quest_card(q: dict, quests: list[dict], desks: dict) -> str:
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
    prev = prerequisite(q, quests)
    start = not q.get('future') and not prev
    lock = f'<small>After {e(prev["title"])}</small>' if prev and not q.get("future") else ""
    studio = desks.get(q["id"])
    extra = TRACK_PLACE[track]
    if studio:
        extra += f' {studio["name"]} {studio["action"]}'
    return f"""<li class="card t-{e(track)}" data-track="{e(track)}" data-kind="{kind}"
    data-extra="{e(extra)}"{" data-start" if start else ""}{" data-studio" if q["id"] in desks else ""}>
<div class="meta">{icon(track)}{e(TRACK_NAME[track])}<span>{e(label)}</span>{bookmark(q, small=True) if start else ""}</div>
<h3><a href="quests/{e(q["id"])}.html">{e(q["title"])}</a></h3>
<p>{e(line)}</p>{tie}
{lock}<div class="badge">{icon("badge")} {e(q["badge"])} <span aria-hidden="true">→</span></div></li>"""


def town_scene(quests: list[dict], current: str = '') -> str:
    """Keep links relative to the page and choose only live entry quests in this build."""
    up = '../' if current else ''
    suggestions = {
        's1': 'I have three fish and a very small stall. What would you sell next door?',
        'x1': 'The gulls came to see my puppet show. Who could you invite to see your work?',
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
<button class="cat" hidden aria-label="Ask Miso the harbor cat for a quest" aria-expanded="false" aria-controls="cat-note" title="Ask Miso for a quest">
<span class="cat-invite" aria-hidden="true">Need an idea?</span>
<canvas width="26" height="30" aria-hidden="true"></canvas></button>
<div id="cat-note" role="region" aria-label="Miso’s quest idea" tabindex="-1" hidden>
<div class="cat-top"><strong>Miso</strong><button class="another">Another idea</button><button class="dismiss" aria-label="Close Miso’s note">×</button></div>
<div aria-live="polite">{notes}</div></div></div>"""


# Each studio has a tiny pixel landscape behind its shared game icon. Keep the
# foreground separate so the artwork can fill both narrow and wide cards.
def studio_art(card: dict) -> str:
    sky = {
        "postcard": "#80d2ff", "comic": "#8c83db", "pitch": "#96e6cb",
        "shop": "#ffdaa1", "demo": "#764999",
    }.get(card["art"], "#f8db99")
    clouds = ('<path fill="#fffbe3" d="M0 9h3V6h4V4h7v2h4v3h5v2H0zM26 15h7v2h-7z'
              'M91 14h5v-3h5V8h11v2h4v3h4v3H91zM82 7h7v2h-7z"/>')
    twinkles = ('<path fill="#fffada" d="M20 13h2v3h3v2h-3v3h-2v-3h-3v-2h3zM9 5h2v2H9z'
                'M31 30h2v2h-2zM102 19h2v3h3v2h-3v3h-2v-3h-3v-2h3zM88 9h2v2h-2zM85 27h1v2h-1z"/>')
    scenes = {
        "postcard": clouds + (
            '<path fill="#589bd0" d="M0 27h7v-3h6v-4h5v-3h5v4h5v4h7v4h56v-5h9v-4h6v-2h7v4h7v16H0z"/>'
            '<path fill="#297e87" d="M0 25h8v2h6v3h9v2h64v-2h7v-4h6v-3h7v2h13v16H0z"/>'
            '<path fill="#48bdc7" d="M0 34h120v18H0z"/>'
            '<path fill="#fff7b5" d="M15 37h6v1h-6zm5 6h10v1H20zm61-3h12v1H81zm22-4h9v1h-9zM70 46h10v1H70z"/>'
            '<path fill="#237758" d="M0 34h7v3h5v4h6v3h6v3h12v5H0zm120 3h-9v3h-4v4h-6v2H86v6h34z"/>'
            '<path fill="#80b853" d="M0 40h8v3h5v3h7v4h10v2H0zm120 1h-5v3h-6v3h-7v2H92v3h28z"/>'),
        "comic": twinkles + (
            '<path fill="#ffdf9b" d="M97 6h5v2h-4v5h3v2h5v-2h2v4h-3v2h-8v-2h-2v-2h-2V9h2V7h2z"/>'
            '<path fill="#6359a7" d="M0 32h6v-4h11v4h8v5h13v4h53v-6h9v-4h9v-4h11v25H0z"/>'
            '<path fill="#443877" d="M0 19h5v3h4v3h4v4h5v9h5v-5h5v7h6v2h49v-3h9v-4h6v3h5v-6h5v-4h6v-4h6v28H0z"/>'
            '<path fill="#ffba86" d="M3 31h3v5H3zm7 0h3v5h-3zm0 9h3v4h-3zm14 2h3v3h-3zm85-5h3v4h-3zm6 0h3v4h-3zm-22 6h3v3h-3z"/>'),
        "pitch": clouds + (
            '<path fill="#68c493" d="M0 15h8v4h6v3h6v3h6v3h11v3h44v-3h8v-3h10v-4h6v-2h9v-3h6v36H0z"/>'
            '<path fill="#35a579" d="M0 27h11v3h6v3h11v3h8v5h42v-7h17v-3h11v-3h14v24H0z"/>'
            '<path fill="#23745b" d="M0 19h2v5h3v4h3v4H5v3h6v6h5v-4h3v-4h3v4h4v4h4v3h60v-3h7v-6h6v4h7v-6h-3v-4h4v-4h3v-5h4v6h2v26H0z"/>'
            '<path fill="#f3f698" d="M5 40h2v2H5zm12 5h3v2h-3zm14-3h3v2h-3zm56 5h2v2h-2zm15-5h3v2h-3zm12 3h3v2h-3z"/>'),
        "shop": (
            '<path fill="#ebb174" d="M0 0h120v14H0zM0 39h120v13H0z"/>'
            '<path fill="#c77554" d="M0 40h120v2H0zm7 5h24v2H7zm84 2h16v1H91z"/>'
            '<path fill="#f0734d" d="M0 0h120v8H0zM0 8h10v2H0zm20 0h10v2H20zm20 0h10v2H40zm20 0h10v2H60zm20 0h10v2H80zm20 0h10v2h-10z"/>'
            '<path fill="#fff3cd" d="M10 0h10v10H10zm20 0h10v10H30zm20 0h10v10H50zm20 0h10v10H70zm20 0h10v10H90zm20 0h10v10h-10z"/>'
            '<path fill="#39996d" d="M10 35v-3H6v-7h4v2h3v-7h5v7h4v-3h5v5h-3v3h-5v3zm93 0v-4h-4v-5h4v2h3v-7h4v8h5v5h-4v2z"/>'
            '<path fill="#d45d44" d="M7 34h15v3h-2v5H9v-5H7zm93 0h13v3h-2v5h-9v-5h-2z"/>'),
        "demo": twinkles + (
            '<path fill="#462567" d="M0 38h24v4h18v2h39v-2h19v-4h20v14H0z"/>'
            '<path fill="#fc7078" d="M0 0h19v7h-2v5h-3v5h-3v6H8v6h3v10h4v8h3v5H0zm120 0h-19v7h2v5h3v5h3v6h3v6h-3v10h-4v8h-3v5h18z"/>'
            '<path fill="#bc425d" d="M0 0h10v9H8v8H5v12h1v12h3v11H0zm120 0h-10v9h2v8h3v12h-1v12h-3v11h9z"/>'
            '<path fill="#ffca6c" d="M0 26h10v4H0zm110 0h10v4h-10zM0 0h120v3H0zm15 48h90v2H15z"/>'),
    }
    return (f'<span class="desk-art" aria-hidden="true" style="background:{sky}">'
            f'<svg viewBox="0 0 120 52" preserveAspectRatio="xMidYMid slice" shape-rendering="crispEdges">'
            f'{scenes.get(card["art"], twinkles)}</svg>'
            f'<img src="{card["image"]}" width="72" height="64" alt=""></span>')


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
    studios = {card["id"]: card for card in studio_cards() if card["id"] in live}
    desks = "".join(
        f'<a href="practice.html?quest={e(card["id"])}">{studio_art(card)}'
        f'<span class="desk-title"><b>{e(card["name"])}</b>{e(card["action"])}</span></a>'
        for card in studios.values() if not card.get("extra"))
    extra = "".join(
        f'<a href="practice.html?quest={e(card["id"])}"><img width="60" height="54" alt="" src="{card["image"]}">'
        f'<span class="desk-title"><b>{e(card["name"])}</b>{e(card["action"])}</span></a>'
        for card in studios.values() if card.get("extra"))
    first = ('<a class="btn big" href="practice.html?quest=m1">Name your town <span aria-hidden="true">→</span></a>'
             if "m1" in studios else '<a class="btn big" href="#quests">Explore quests ↓</a>')
    body = f"""<section class="hero">
<div class="intro"><div class="season"><i></i>Season 0 · Beta</div>
<h1>Make things.<br><em>Grow a town.</em></h1>
<p>Write a comic, build an app, or open a shop. Show your work to Ada, the game’s AI judge, to earn badges and grow your town.</p>
<div class="actions">{first}
<button class="btn light big random" hidden><svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
<path fill="currentColor" fill-rule="evenodd" d="M0 2h2V0h16v2h2v16h-2v2H2v-2H0zm2 0v16h16V2zM4 4h3v3H4zm9 0h3v3h-3zM8.5 8.5h3v3h-3zM4 13h3v3H4zm9 0h3v3h-3z"/></svg>Surprise me</button></div>
<small>Practice free in your browser. No sign-in needed.</small>
</div>{town_scene(quests)}
</section>
<section id="how" class="wrap" aria-labelledby="how-title"><h2 id="how-title">How to play</h2><ol class="steps">
<li><b>Pick a quest</b>Start with a free project in the <a href="#studio">creative studio</a>, or browse the <a href="#quests">quest board</a>. “Start now” shows quests you can do today.</li>
<li><b>Make something</b>Work by hand or with your favorite AI. Each quest has a starter prompt. Practice here and keep what you make. No sign-in needed.</li>
<li><b>Show Ada</b>Ada is the game’s AI judge. Copy your work, then <a href="{PLAY_URL}">play on Claude</a> with a Claude account. Ada awards a badge or tells you what to try next.</li>
</ol>
<p class="note"><b>Played before?</b> The game moved to a new page on Claude in December 2026. Badges and progress from the old page didn’t carry over, so everyone starts fresh.</p></section>
<section class="desks wrap" id="studio" aria-label="Creative studio">
<div class="desk-heading"><h2>Creative studio</h2>
<span>Make something to keep or share.</span><a href="practice.html?studio=1">Your gallery →</a></div>
<div class="desk-choices">{desks}</div>
<div class="extra-studios">
<a class="story-link" href="practice.html?walk=1"><span><b>Story walk →</b>Collect three keepsakes and write an illustrated tale.</span></a>
<a class="story-link play-link" href="practice.html?play=1"><span><b>Make a game →</b>Write the choices. Play every ending.</span></a>
{extra}</div>
</section>
<section class="wrap" id="quests">
<div class="toolbar"><h2>Quest board</h2>
<div class="controls" hidden><label><svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="8" cy="8" r="6"/><path d="m12 12 6 6"/></svg>
<input type="search" aria-label="Search quests" placeholder="Search quests" title="Search by quest, tool, or badge" autocomplete="off" enterkeyhint="search" maxlength="100"></label>
<select aria-label="Quest type"><option value="">All quests</option><option value="start">Start now</option><option value="studio">Studios</option>
<option value="ladder">Main quests</option><option value="side">Side quests</option>
<option value="featured">Featured</option><option value="future">Previews</option></select></div></div>
<div class="filters" role="group" aria-label="Filter by track" hidden><button data-track="" aria-pressed="true">All tracks</button>{tabs}</div>
<div class="result-row" hidden><span id="results" role="status"></span>
<button class="clear" hidden>Clear filters</button><button class="saved" aria-pressed="false">{BOOKMARK} Saved <span></span></button></div>
<div class="empty" hidden><h3>No matching quests</h3><p>Try a different track or search term.</p></div>
<ul class="grid">{"".join(quest_card(q, quests, studios) for q in sorted(quests, key=order))}</ul>
<a class="back-top" href="#quests">Back to quest board ↑</a>
</section>
<section id="faq" class="wrap"><h2>Questions</h2>
<p class="note">Badges are a public journal of what you made. <a href="{REPO_URL}#what-the-game-can-and-cant-vouch-for">What the game can and can’t vouch for</a>.</p>
<details><summary>Where does my work go?</summary>
<p>Practice drafts, gallery pictures and saved quests stay in this browser. Anyone who uses this browser profile can see them. Use the download option to keep your own copy. Practice earns no XP or badges.</p></details>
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


def track_start(q: dict, quests: list[dict]) -> dict | None:
    """The open first quest on q's track, where a visitor can start today."""
    return next((o for o in quests if o["track"] == q["track"] and not prerequisite(o, quests)
                 and not o.get("partner") and not o.get("side") and not o.get("future")), None)


def quest_page(q: dict, base: str, quests: list[dict] = (), *, studio=None) -> str:
    track = TRACK_NAME.get(q["track"], q["track"])
    kind = "Featured quest" if q.get("partner") else "Side quest" if q.get("side") else f"{track} quest, tier {q['tier']}"
    prev = prerequisite(q, quests)
    body = ['<div class="wrap detail"><div class="detail-head"><a class="crumb" href="../index.html#quests">← Quest board</a>'
            '<button class="copy-link" hidden>Copy link</button>'
            '<input aria-label="Quest link to copy" readonly hidden></div>',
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
        if prev:
            body.append(f'<p class="requires">This quest opens after you pass '
                        f'<a href="{e(prev["id"])}.html">{e(prev["title"])}</a> in {e(TRACK_PLACE[q["track"]])}.</p>')
            first = track_start(q, quests)
            if first:
                body.append(f'<div class="actions"><a class="track-start btn big" href="../practice.html?quest={e(first["id"])}">'
                            f'Start with {e(first["title"])} <span aria-hidden="true">→</span></a></div>'
                            f'<p class="note">{e(first["title"])} is the first quest in {e(TRACK_PLACE[q["track"]])}. '
                            'No sign-in needed.</p>')
        else:
            label = 'Open the ' + studio["name"].lower() + ' studio' if studio else 'Practice this quest'
            body.append(f'<div class="actions"><a class="practice-link btn big" href="../practice.html?quest={e(q["id"])}">'
                        f'{e(label)} <span aria-hidden="true">→</span></a>{bookmark(q)}</div>'
                        '<p class="note">No sign-in needed. Anyone using this browser profile can see your practice draft.</p>')
        body.append(f'<h2>Starter prompt</h2><div class="prompt"><blockquote>{e(q["prompt"])}</blockquote>'
                    '<button hidden class="copy btn light">Copy prompt</button><span role="status"></span></div>')
        body.append('<div class="check-heading"><h2>What Ada checks</h2><span role="status"></span></div>'
                    '<ul class="rubric">'
                    + "".join(f'<li><label><input type="checkbox">{e(r)}</label></li>' for r in q["rubric"]) + "</ul>"
                    '<p class="note">Ada is the game’s AI judge. Use this list to review your work. '
                    'Only Ada can award your badge in the game.</p>')
        desc = f'{q["title"]}: {q["make"]}'

    body.append(f'</div><aside>{town_scene(quests, q["id"])}<div class="panel">'
                f'<div class="badge">{icon("badge")} Badge: {e(q["badge"])}</div>')
    if not q.get("future"):
        # The artifact URL can't carry a quest, so the button opens the game and says where to look.
        body.append(f'<p>Find “{e(q["title"])}” in the game on Claude. Show Ada your work to earn this badge.</p>'
                    f'<a class="btn big light" href="{PLAY_URL}">Play on Claude {EXTERNAL}</a>'
                    '<p class="note">Free to play with a Claude account.</p>')
    body.append("</div></aside></article>")
    if not q.get("partner") and not q.get("side"):
        path = sorted((o for o in quests if o["track"] == q["track"] and not o.get("partner") and not o.get("side")),
                      key=lambda o: o["tier"])
        if len(path) > 1:
            body.append(f'<section class="path"><h2>{e(TRACK_PLACE[q["track"]])} quests</h2><ol>')
            for step in path:
                label = 'Season 1' if step.get('future') else f'Tier {step["tier"]}'
                content = f'<small>{e(label)}</small>{e(step["title"])}'
                if step["id"] == q["id"]:
                    body.append(f'<li aria-current="page">{content}</li>')
                else:
                    body.append(f'<li><a href="{e(step["id"])}.html">{content}</a></li>')
            body.append('</ol></section>')
    body.append("</div>")
    return page(f'{q["title"]} · Builder Quest', desc[:300], NL.join(body),
                depth=1, path=f'quests/{q["id"]}.html', base=base)


PRACTICE_TITLE = "Practice · Builder Quest"
PRACTICE_DESC = ("Try Builder Quest in your browser. Name your town, make a postcard or a comic, "
                 "and practice the quests you can start today. Free, no sign-in needed.")


def practice_meta(base: str) -> str:
    """Search and link-preview tags for the practice game, which has none of its own."""
    url = base + "practice.html"
    return (f'<meta name="description" content="{e(PRACTICE_DESC)}">'
            f'<link rel="canonical" href="{e(url)}">'
            f'<meta property="og:title" content="{e(PRACTICE_TITLE)}">'
            f'<meta property="og:description" content="{e(PRACTICE_DESC)}">'
            '<meta property="og:type" content="website"><meta property="og:site_name" content="Builder Quest">'
            f'<meta property="og:url" content="{e(url)}">'
            f'<meta property="og:image" content="{e(base + OG_IMAGE)}">'
            '<meta property="og:image:type" content="image/jpeg">'
            '<meta property="og:image:width" content="1200"><meta property="og:image:height" content="675">'
            '<meta property="og:image:alt" content="The Builder Quest harbor, a pixel village with a workshop, windmill and lighthouse">'
            '<meta name="twitter:card" content="summary_large_image">')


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
    # Public practice can reuse local artwork. The hosted and portable builds
    # keep their own embedded postcard and deterministic terrain renderer.
    game = practice.read_text(encoding="utf-8")
    game, count = re.subn(r'id="townArt" src="data:image/webp;base64,[A-Za-z0-9+/=]+"',
                          'id="townArt" data-src="town.webp"', game)
    if count != 1:
        raise ValueError("Missing embedded town postcard in practice page")
    if not game.lstrip().lower().startswith("<!doctype"):
        game = '<!DOCTYPE html>\n<html lang="en">\n' + game + '\n</html>\n'
    head = ('<link rel="icon" href="castle.svg">'
            '<meta name="town-terrain" content="valley-day.webp" data-night="valley-night.webp">'
            '<meta name="town-renderer" content="vendor/pixi-8.23.0.min.js">' + practice_meta(base))
    game, count = re.subn(r"<title>[^<]*</title>", lambda _: head + f"<title>{e(PRACTICE_TITLE)}</title>", game, count=1)
    if count != 1:
        raise ValueError("Missing <title> in practice page")
    write("practice.html", game)
    shutil.copytree(SRC / "vendor", out / "vendor")
    studio_by_id = {studio["id"]: studio for studio in studio_cards()}
    for q in quests:
        write(f'quests/{q["id"]}.html', quest_page(q, base, quests, studio=studio_by_id.get(q["id"])))
    # Refresh these two lossless terrain frames with python scripts/valley.py.
    for asset in ("style.css", "site.js", "castle.svg", "town.webp", OG_IMAGE, "valley-day.webp", "valley-night.webp",
                  "stage-forest.webp", "stage-market.webp"):
        shutil.copy(SRC / asset, out / asset)
    if (SRC / "moonrise.webp").is_file():
        shutil.copy(SRC / "moonrise.webp", out / "moonrise.webp")
    shutil.copytree(SRC / "fonts", out / "fonts")
    write("404.html", page("Not found · Builder Quest", "Page not found.",
                           f'<div class="wrap detail"><h1>Not here.</h1><p>This page moved or never existed.</p>'
                           f'<div class="actions"><a class="btn big" href="{e(base)}index.html#quests">See the quest board</a>'
                           f'<a class="btn big light" href="{e(base)}practice.html">Try the practice game</a></div></div>',
                           depth=0, path="404.html", base=base))
    urls = [base, base + "practice.html"] + [f'{base}quests/{q["id"]}.html' for q in quests]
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
