"""Build the public Builder Quest site: a home page and one page per quest, from quests/.

Plain static HTML, so search engines and link previews can read every page. The game
itself still runs as a claude.ai artifact; "Play" opens it there.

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
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Pixelify+Sans:wght@500;600;700&family=Inter:wght@400;600;700&display=swap">
<link rel="stylesheet" href="{up}style.css">
</head>
<body>
<header class="top"><a class="brand" href="{up}index.html">Builder Quest</a>
<nav><a href="{up}index.html#quests">Quests</a><a href="{up}index.html#how">How it works</a><a class="btn" href="{PLAY_URL}">Play</a></nav></header>
<main>
{body}
</main>
<footer><p>Builder Quest is made by <a href="{COT_URL}">Chain of Thought</a> and is in beta with friends of the show. <a href="{REPO_URL}">Source on GitHub</a>.</p></footer>
</body>
</html>
"""


def quest_card(q: dict) -> str:
    tag = ""
    if q.get("future"):
        tag = '<span class="tag">Opens in Season 1</span>'
    elif q.get("partner"):
        tag = f'<span class="tag">With {e(q["partner"])}</span>'
    line = q.get("make") or q.get("future", "")
    # docs/partners.md: a tie is stated on the card itself, not only on the quest page.
    tie = f'<p class="note">{e(q["disclosure"])}</p>' if q.get("disclosure") else ""
    return (f'<li class="card t-{e(q["track"])}"><a href="quests/{e(q["id"])}.html">'
            f'<h3>{e(q["title"])}</h3></a>{tag}<p>{e(line)}</p>{tie}'
            f'<p class="badge">Badge: {e(q["badge"])}</p></li>')


def grid(qs: list[dict]) -> str:
    return '<ul class="grid">' + "".join(quest_card(q) for q in qs) + "</ul>"


def home(quests: list[dict], base: str) -> str:
    featured = [q for q in quests if q.get("partner")]
    side = [q for q in quests if q.get("side")]
    ladder = [q for q in quests if not q.get("partner") and not q.get("side")]
    parts = [f"""<section class="hero">
<h1>The playable social network that rewards what you make.</h1>
<p>Builder Quest is a game for people with ideas. Pick a quest, make the thing with whatever AI you use, and show the judge. Badges fill your room, clear the clouds from the next quest, and build a public profile of what you’ve made.</p>
<p><a class="btn big" href="{PLAY_URL}">Play Builder Quest</a></p>
<p class="note">Free. The game runs inside Claude, so you need a Claude account.</p>
</section>
<section id="how"><h2>How it works</h2><ol class="steps">
<li><b>Pick a quest.</b> Start small: a postcard generator, a recipe card, a name for your town.</li>
<li><b>Make it</b> with any AI you like, or by hand. Every quest comes with a starter prompt.</li>
<li><b>Show Ada, the judge.</b> She checks your work against the quest’s checklist. Pass and the badge is yours. If not yet, she tells you what’s missing.</li>
</ol>
<p class="note">Badges are a public journal of what you made, not a credential. <a href="{REPO_URL}#what-the-game-can-and-cant-vouch-for">What the game can and can’t vouch for</a>.</p>
</section>
<section id="quests"><h2>Quests</h2>"""]
    if featured:
        parts.append('<h3 class="sub">Featured</h3><p class="note">Fun first quests with tools we like.</p>' + grid(featured))
    if side:
        parts.append('<h3 class="sub">Side quests</h3><p class="note">Small, cozy builds. A good place to start.</p>' + grid(side))
    for tid, name, place, blurb in TRACKS:
        qs = sorted((q for q in ladder if q["track"] == tid), key=lambda q: (q["tier"], q["id"]))
        if qs:
            parts.append(f'<h3 class="sub t-{tid}">{e(name)} · {e(place)}</h3><p class="note">{e(blurb)}</p>' + grid(qs))
    parts.append(f"""</section>
<section id="agent"><h2>Play from your own agent</h2>
<p>Builder Quest has an MCP connector. Ask Claude, Cursor or any MCP client that runs local servers “what should I build today?”, make the thing there, and hand it to Ada in the game. <a href="{REPO_URL}#play-from-your-own-agent">Set it up</a>.</p>
</section>""")
    return page("Builder Quest: the game that rewards what you make",
                "Pick a quest, make the thing with any AI, and show the judge. A free game for people with ideas, from Chain of Thought.",
                NL.join(parts), depth=0, path="", base=base)


def prerequisite(q: dict, quests: list[dict]) -> dict | None:
    """The quest that unlocks q in the game, mirroring isOpen in core/rules.js."""
    if q.get("partner") or q.get("side") or q["tier"] == 1:
        return None
    return next((o for o in quests if o["track"] == q["track"] and not o.get("partner")
                 and not o.get("side") and o["tier"] == q["tier"] - 1), None)


def quest_page(q: dict, base: str, quests: list[dict] = ()) -> str:
    track = TRACK_NAME.get(q["track"], q["track"])
    kind = "Featured quest" if q.get("partner") else "Side quest" if q.get("side") else f"{track} quest, tier {q['tier']}"
    body = [f'<p class="crumb"><a href="../index.html#quests">Quests</a> · {e(kind)}</p>',
            f'<article class="quest t-{e(q["track"])}"><h1>{e(q["title"])}</h1>',
            f'<p class="badge">Badge: <b>{e(q["badge"])}</b></p>']
    if q.get("future"):
        body.append(f'<p>This quest opens in Season 1. {e(q["future"])}.</p>')
        desc = f'{q["title"]}: a Builder Quest quest that opens in Season 1.'
    else:
        body.append(f'<h2>Make</h2><p>{e(q["make"])}</p>')
        if q.get("partner"):
            site = safe_url(q.get("website"))
            tool = f'<a href="{e(site)}" rel="noopener">{e(q["partner"])}</a>' if site else e(q["partner"])
            body.append(f'<p class="note">Made with {tool}.</p>')
        if q.get("disclosure"):
            body.append(f'<p class="note">{e(q["disclosure"])}</p>')
        body.append('<h2>Ada checks that your work</h2><ul class="rubric">'
                    + "".join(f"<li>{e(r)}</li>" for r in q["rubric"]) + "</ul>")
        body.append(f'<h2>Starter prompt</h2><blockquote class="prompt">{e(q["prompt"])}</blockquote>')
        # The artifact URL can't carry a quest, so the button opens the game and says where to look.
        body.append(f'<p><a class="btn big" href="{PLAY_URL}">Open the game</a></p>')
        prev = prerequisite(q, list(quests))
        place = next((t[2] for t in TRACKS if t[0] == q["track"]), "")
        if prev:
            body.append(f'<p class="note">In the game, this quest opens after you pass '
                        f'<a href="{e(prev["id"])}.html">{e(prev["title"])}</a> in {e(place)}.</p>')
        else:
            body.append(f'<p class="note">Look for “{e(q["title"])}” in the game.</p>')
        desc = f'{q["title"]}: {q["make"]}'
    body.append("</article>")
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
    for q in quests:
        write(f'quests/{q["id"]}.html', quest_page(q, base, quests))
    shutil.copy(SRC / "style.css", out / "style.css")
    write("404.html", page("Not found · Builder Quest", "Page not found.",
                           f'<h1>Not here.</h1><p><a href="{base}index.html">Back to the quests</a></p>',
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
