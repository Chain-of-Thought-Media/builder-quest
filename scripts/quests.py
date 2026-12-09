"""Load and validate Builder Quest quest files.

Each quest is one JSON file under quests/. Track quests live in quests/<track>/,
side quests in quests/side/, partner quests in quests/partners/. Run `python scripts/quests.py` to validate.
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parent.parent
QUEST_DIR = ROOT / "quests"
TRACKS = ("maker", "writer", "founder", "seller", "show")
ID_RE = re.compile(r"^[a-z0-9][a-z0-9-]{0,40}$")
FIELDS = {
    "id", "track", "tier", "title", "badge", "make", "rubric", "prompt",
    "link", "future", "partner", "disclosure", "side", "website",
}
HOST_RE = re.compile(r"^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$")


def website_ok(url: object) -> bool:
    """A featured quest's link to its tool: a plain https URL with a real host name, no credentials, spaces or quotes."""
    # Lowercase scheme and no brackets, so the page's own check (siteLink) links every URL this accepts.
    if not isinstance(url, str) or not url.startswith("https://") or any(c.isspace() or c in "\"'<>`\\[]" for c in url):
        return False
    try:
        u = urlsplit(url)
        port = u.port  # raises ValueError when out of range
    except ValueError:
        return False
    return (u.scheme == "https" and u.username is None and u.password is None
            and bool(u.hostname) and HOST_RE.match(u.hostname) is not None
            and (port is None or 1 <= port <= 65535))


def validate(quest: dict, filename: str = "") -> list[str]:
    """Return a list of problems with one quest; empty means valid."""
    errs: list[str] = []
    where = filename or quest.get("id", "?")
    unknown = set(quest) - FIELDS
    if unknown:
        errs.append(f"{where}: unknown fields {sorted(unknown)}")
    qid = quest.get("id")
    if not isinstance(qid, str) or not ID_RE.match(qid):
        errs.append(f"{where}: id must be lowercase letters, digits and hyphens")
    elif filename and Path(filename).stem != qid:
        errs.append(f"{where}: file name must match id '{qid}'")
    if quest.get("track") not in TRACKS:
        errs.append(f"{where}: track must be one of {', '.join(TRACKS)}")
    tier = quest.get("tier")
    if not isinstance(tier, int) or isinstance(tier, bool) or not 1 <= tier <= 4:
        errs.append(f"{where}: tier must be an integer from 1 to 4")
    for key in ("title", "badge"):
        if not isinstance(quest.get(key), str) or not quest[key].strip():
            errs.append(f"{where}: {key} is required")
    if "link" in quest and not isinstance(quest["link"], bool):
        errs.append(f"{where}: link must be true or false")

    if "future" in quest:
        if not isinstance(quest["future"], str) or not quest["future"].strip():
            errs.append(f"{where}: future must say how the badge will be proven")
        for key in ("make", "rubric", "prompt"):
            if key in quest:
                errs.append(f"{where}: a future quest has no {key}; it can't be played yet")
    else:
        for key in ("make", "prompt"):
            if not isinstance(quest.get(key), str) or not quest[key].strip():
                errs.append(f"{where}: {key} is required for a playable quest")
        rubric = quest.get("rubric")
        if (not isinstance(rubric, list) or not 1 <= len(rubric) <= 6
                or not all(isinstance(r, str) and r.strip() for r in rubric)):
            errs.append(f"{where}: rubric must be a list of 1 to 6 checklist items")

    if "side" in quest:
        if quest["side"] is not True:
            errs.append(f"{where}: side must be true when present")
        if tier != 1 or "partner" in quest or "future" in quest:
            errs.append(f"{where}: side quests are playable tier-1 quests, not partner or future quests")
    if "partner" in quest:
        if not isinstance(quest["partner"], str) or not quest["partner"].strip():
            errs.append(f"{where}: partner must name the partner")
        if not isinstance(quest.get("disclosure"), str):
            errs.append(f"{where}: partner quests need a disclosure string (empty unless the tie is paid or a referral; investments go in the README)")
        if tier != 1:
            errs.append(f"{where}: partner quests are tier 1 so anyone can start them")
        if "website" in quest and (not website_ok(quest["website"])):
            errs.append(f"{where}: website must be a plain https:// URL")
    elif "disclosure" in quest:
        errs.append(f"{where}: disclosure only applies to partner quests")
    if "website" in quest and "partner" not in quest:
        errs.append(f"{where}: website only applies to partner quests")
    return errs


def load_quests(quest_dir: Path = QUEST_DIR) -> tuple[list[dict], list[str]]:
    """Load every quest file and validate the set as a whole."""
    quests: list[dict] = []
    errs: list[str] = []
    for path in sorted(quest_dir.rglob("*.json")):
        rel = str(path.relative_to(quest_dir))
        try:
            quest = json.loads(path.read_text(encoding="utf-8"))
        except json.JSONDecodeError as e:
            errs.append(f"{rel}: not valid JSON ({e.msg}, line {e.lineno})")
            continue
        if not isinstance(quest, dict):
            errs.append(f"{rel}: must be a JSON object")
            continue
        errs += validate(quest, rel)
        folder = path.parent.name
        want = "partners" if "partner" in quest else "side" if quest.get("side") else quest.get("track")
        if folder != want and folder in ("partners", "side"):
            errs.append(f"{rel}: only {'partner' if folder == 'partners' else 'side'} quests go in quests/{folder}/")
        elif folder != want and want in ("partners", "side"):
            errs.append(f"{rel}: {'partner' if want == 'partners' else 'side'} quests go in quests/{want}/")
        elif folder != want:
            errs.append(f"{rel}: lives in quests/{path.parent.name}/ but its track is '{quest.get('track')}'")
        quests.append(quest)

    seen: set[str] = set()
    for q in quests:
        if q.get("id") in seen:
            errs.append(f"duplicate quest id '{q.get('id')}'")
        seen.add(q.get("id"))
    for track in TRACKS:
        tiers = sorted(q.get("tier") for q in quests if q.get("track") == track and "partner" not in q and not q.get("side"))
        if tiers != list(range(1, len(tiers) + 1)):
            errs.append(f"track '{track}' needs exactly one quest per tier, starting at 1 (found {tiers})")
    order = {t: i for i, t in enumerate(TRACKS)}
    quests.sort(key=lambda q: ("partner" in q, bool(q.get("side")), order.get(q.get("track"), 99), q.get("tier", 0), q.get("id", "")))
    return quests, errs


if __name__ == "__main__":
    qs, problems = load_quests()
    for p in problems:
        print("ERROR", p)
    print(f"{len(qs)} quests, {len(problems)} problems")
    sys.exit(1 if problems else 0)
