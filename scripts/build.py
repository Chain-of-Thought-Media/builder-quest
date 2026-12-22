"""Build the single-file web game: inject the shared core (rules, prompts) and validated quests into the template.

    python scripts/build.py            -> web/dist/index.html
"""
from __future__ import annotations

import base64
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from quests import ROOT, load_quests  # noqa: E402
from shiplog import load_studios  # noqa: E402

MARKER = "/*@QUESTS@*/[]"
CORE_MARKER = "/*@CORE@*/"
EVAL_MARKER = "/*@EVALCASES@*/[]"
STUDIO_MARKER = "/*@STUDIOS@*/[]"
EVAL_CASES = ROOT / "evals" / "judge" / "cases.json"
CORE = [ROOT / "core" / "confusables.js", ROOT / "core" / "rules.js", ROOT / "core" / "prompts.js", ROOT / "core" / "handoff.js", ROOT / "core" / "suggest.js", ROOT / "core" / "builds.js", ROOT / "core" / "shiplog.js", ROOT / "core" / "foes.js"]
SRC = ROOT / "web" / "src" / "index.html"
OUT = ROOT / "web" / "dist" / "index.html"


def embed_json(obj) -> str:
    """JSON for inlining in a <script>. Every '<' becomes \\u003c, so no data (a feed title included) can open a
    comment, close the script or enter the double-escaped script state."""
    return json.dumps(obj, ensure_ascii=False).replace("<", "\\u003c")


def studio_cards() -> list[dict]:
    cards = json.loads((ROOT / "site" / "studios.json").read_text(encoding="utf-8"))
    for card in cards:
        svg = (ROOT / "site" / (card["art"] + ".svg")).read_bytes()
        card["image"] = "data:image/svg+xml;base64," + base64.b64encode(svg).decode("ascii")
    return cards


def build(src: Path = SRC, out: Path = OUT) -> Path:
    quests, errs = load_quests()
    if errs:
        raise SystemExit("Quest files have problems:\n" + "\n".join(errs))
    html = src.read_text(encoding="utf-8")
    if html.count(MARKER) != 1:
        raise SystemExit(f"{src} must contain the marker {MARKER} exactly once")
    if html.count(CORE_MARKER) != 1:
        raise SystemExit(f"{src} must contain the marker {CORE_MARKER} exactly once")
    data = embed_json(quests)
    core = "\n".join(p.read_text(encoding="utf-8") for p in CORE)
    if html.count(EVAL_MARKER) != 1:
        raise SystemExit(f"{src} must contain the marker {EVAL_MARKER} exactly once")
    cases = embed_json(json.loads(EVAL_CASES.read_text(encoding="utf-8")))
    studios, serrs = load_studios()
    if serrs:
        raise SystemExit("Studio files have problems:\n" + "\n".join(serrs))
    if html.count(STUDIO_MARKER) != 1:
        raise SystemExit(f"{src} must contain the marker {STUDIO_MARKER} exactly once")
    studio_js = embed_json(studios)
    # Keep optional UI modules in their own source files, inline in the portable game.
    for ext in ("css", "js"):
        files = [SRC.parent / f"{module}.{ext}" for module in ("library", "villager", "pitch", "trail", "landscape", "portrait", "cinema", "interiors", "ada", "journal", "visits", "wardrobe", "guide", "shop", "showcase", "sound", "gallery", "party", "transfer", "portfolio", "island", "almanac", "jar", "walk", "miso", "poem", "room", "garden", "recipe", "playhouse", "emotes", "postcard", "backup", "mail", "naming", "foes", "battlemap", "duel", "bestiary")]
        if ext == "js":
            files.extend([SRC.parent / "districts.js", SRC.parent / "character-art.js", SRC.parent / "keepsakes.js", SRC.parent / "storyprint.js", SRC.parent / "homestead.js", SRC.parent / "stage-art.js", SRC.parent / "sticker-gif.js"])
        html = html.replace(f"/*@UI_{ext.upper()}@*/", "\n".join(f.read_text(encoding="utf-8") for f in files))
    html = html.replace("/*@DESKS@*/[]", embed_json(studio_cards()))
    # The artifact is one portable page. Share the catalog's art and default typefaces.
    for marker, asset in [("@TOWN@", "town.webp"), ("@PIXEL@", "fonts/pixelify-sans.woff2"), ("@INTER@", "fonts/inter.woff2")]:
        html = html.replace(marker, base64.b64encode((ROOT / "site" / asset).read_bytes()).decode("ascii"))
    licenses = "\n".join(path.read_text(encoding="utf-8") for path in sorted((ROOT / "site" / "fonts").glob("*-LICENSE.txt")))
    html = html.replace("@FONT_LICENSES@", licenses.replace("-->", "--&gt;"))
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(html.replace(MARKER, data).replace(CORE_MARKER, core).replace(EVAL_MARKER, cases).replace(STUDIO_MARKER, studio_js), encoding="utf-8")
    return out


if __name__ == "__main__":
    path = build()
    print(f"built {path.relative_to(ROOT)}")
