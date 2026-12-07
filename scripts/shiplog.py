"""Studio ship logs: a dated, public record of what a studio shipped, shown on the Players page.

Each studio is one JSON file under studios/. Its `ships` list holds two kinds of entry:
  - source "feed":   copied from a public feed by --refresh. The feed owns these: a refresh replaces them all,
                     so an entry the feed drops (a takedown) disappears here too.
  - source "manual": added by hand, with a public link as its proof. A refresh never touches them.

    python scripts/shiplog.py                       validate every studio file (check.sh runs this)
    python scripts/shiplog.py --refresh chain-of-thought [--feed URL_OR_FILE] [--allow-shrink]

Only public data goes in. The feed reader copies an allowlist of fields (FEED_FIELDS) and drops everything else,
including ranks and reach figures. The contract is docs/ship-log.md.
"""
from __future__ import annotations

import argparse
import os
import datetime as dt
import json
import re
import sys
import tempfile
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
STUDIO_DIR = ROOT / "studios"

STUDIO_FIELDS = {"id", "name", "kind", "initials", "line", "people", "links", "feed", "ships"}
PERSON_FIELDS = {"name", "role", "link"}
FEED_META_FIELDS = {"url", "refreshed"}
SHIP_FIELDS = {"id", "date", "kind", "title", "with", "link", "source"}
SHIP_KINDS = ("episode", "launch", "release")
SOURCES = ("feed", "manual")

# The episodes feed: which schema we read, and the only row fields we copy. Anything else in a row is ignored.
FEED_SCHEMA = 2
FEED_FIELDS = ("id", "title", "guests", "url", "published_at")
FEED_ID = re.compile(r"^[A-Za-z0-9]{4,32}$")

ID_RE = re.compile(r"^[a-z0-9][a-z0-9-]{0,40}$")
SHIP_ID_RE = re.compile(r"^(ep|m)-[A-Za-z0-9-]{1,40}$")
DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
# A proof link: https, a DNS host with a letter TLD (no IP, punycode, port or credentials), and only RFC 3986
# characters after it (no backslash, quotes or spaces). core/shiplog.js uses the same pattern, character for
# character, so a link the gate accepts is never one the page drops, and both read the same host.
# No case flag: Python's re.I folds non-ASCII letters (U+0130, U+017F, U+212A) into [a-z], and JavaScript's doesn't.
LINK_RE = re.compile(r"^https://(?:(?![xX][nN]--)[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+(?![xX][nN]--)[a-zA-Z]{2,63}(?:[/?#][A-Za-z0-9\-._~!$&()*+,;=:@%/?#\[\]]*)?$")
MAX_TITLE, MAX_WITH, MAX_LINE, MAX_LINK = 160, 160, 200, 300


def _text(v, n: int) -> str:
    # A lone surrogate (\ud800) can't be written as UTF-8; drop it rather than fail the write.
    v = str(v or "").encode("utf-8", "ignore").decode("utf-8") if isinstance(v, str) else v
    return re.sub(r"\s+", " ", re.sub(r"[\x00-\x1f\x7f]", " ", str(v or ""))).strip()[:n]


def _is_date(s) -> bool:
    if not isinstance(s, str) or not DATE_RE.match(s):
        return False
    try:
        dt.date.fromisoformat(s)
        return True
    except ValueError:
        return False


def _is_link(s) -> bool:
    return isinstance(s, str) and len(s) <= MAX_LINK and LINK_RE.fullmatch(s) is not None


def validate_ship(s: dict, where: str) -> list[str]:
    errs: list[str] = []
    if not isinstance(s, dict):
        return [f"{where}: each ship must be an object"]
    unknown = set(s) - SHIP_FIELDS
    if unknown:
        errs.append(f"{where}: unknown fields {sorted(unknown)}")
    sid = s.get("id")
    if not isinstance(sid, str) or not SHIP_ID_RE.match(sid):
        errs.append(f"{where}: id must start with ep- (feed) or m- (manual)")
    if not _is_date(s.get("date")):
        errs.append(f"{where}: date must be a real YYYY-MM-DD date")
    if s.get("kind") not in SHIP_KINDS:
        errs.append(f"{where}: kind must be one of {', '.join(SHIP_KINDS)}")
    title = s.get("title")
    if not isinstance(title, str) or not 3 <= len(title.strip()) <= MAX_TITLE or title != _text(title, MAX_TITLE):
        errs.append(f"{where}: title must be 3 to {MAX_TITLE} characters of plain text")
    if "with" in s and (not isinstance(s["with"], str) or not s["with"].strip() or s["with"] != _text(s["with"], MAX_WITH)):
        errs.append(f"{where}: with must be up to {MAX_WITH} characters of plain text")
    if not _is_link(s.get("link")):
        errs.append(f"{where}: link must be a public https:// link (its proof)")
    src = s.get("source")
    if src not in SOURCES:
        errs.append(f"{where}: source must be one of {', '.join(SOURCES)}")
    elif isinstance(sid, str) and (src == "feed") != sid.startswith("ep-"):
        errs.append(f"{where}: feed entries use ep- ids and manual entries use m- ids")
    return errs


def validate(studio: dict, filename: str = "") -> list[str]:
    """Return a list of problems with one studio file; empty means valid."""
    where = filename or (str(studio.get("id", "?")) if isinstance(studio, dict) else "?")
    if not isinstance(studio, dict):
        return [f"{where}: a studio file must hold one JSON object"]
    errs: list[str] = []
    unknown = set(studio) - STUDIO_FIELDS
    if unknown:
        errs.append(f"{where}: unknown fields {sorted(unknown)}")
    sid = studio.get("id")
    if not isinstance(sid, str) or not ID_RE.match(sid):
        errs.append(f"{where}: id must be lowercase letters, digits and hyphens")
    elif filename and Path(filename).stem != sid:
        errs.append(f"{where}: file name must match id '{sid}'")
    if studio.get("kind") != "studio":
        errs.append(f"{where}: kind must be 'studio'")
    for key, n in (("name", 60), ("initials", 4), ("line", MAX_LINE)):
        v = studio.get(key)
        if not isinstance(v, str) or not v.strip() or len(v) > n:
            errs.append(f"{where}: {key} is required (up to {n} characters)")
    people = studio.get("people", [])
    if not isinstance(people, list):
        errs.append(f"{where}: people must be a list")
        people = []
    for i, p in enumerate(people):
        if not isinstance(p, dict) or set(p) - PERSON_FIELDS or not all(isinstance(p.get(k), str) and p[k].strip() for k in ("name", "role")):
            errs.append(f"{where}: people[{i}] needs name and role, and nothing but name, role and link")
        elif not _is_link(p.get("link")):
            errs.append(f"{where}: people[{i}] needs a public https:// link as its source")
    links = studio.get("links")
    if not isinstance(links, list) or not links or not all(
            isinstance(x, list) and len(x) == 2 and isinstance(x[0], str) and x[0].strip() and _is_link(x[1]) for x in links):
        errs.append(f"{where}: links must be a non-empty list of [label, https link] pairs (the profile's sources)")
    feed = studio.get("feed")
    if feed is not None:
        if not isinstance(feed, dict) or set(feed) - FEED_META_FIELDS or not _is_link(feed.get("url")):
            errs.append(f"{where}: feed must be {{url, refreshed}} with a public https url")
        elif "refreshed" in feed and not _is_date(feed["refreshed"]):
            errs.append(f"{where}: feed.refreshed must be YYYY-MM-DD")
    ships = studio.get("ships")
    if not isinstance(ships, list):
        return errs + [f"{where}: ships must be a list"]
    seen: set = set()
    for i, s in enumerate(ships):
        bad = validate_ship(s, f"{where}: ships[{i}]")
        errs += bad
        if bad:
            continue  # the field errors say what's wrong; later checks assume valid fields
        if isinstance(s, dict):
            if s.get("id") in seen:
                errs.append(f"{where}: ships[{i}]: duplicate id {s.get('id')}")
            seen.add(s.get("id"))
            if s.get("source") == "feed" and feed is None:
                errs.append(f"{where}: ships[{i}]: a feed entry needs the studio's feed url")
    keys = [(s.get("date", ""), s.get("id", "")) for s in ships if isinstance(s, dict) and not validate_ship(s, "")]
    if keys != sorted(keys, key=lambda k: (_neg(k[0]), k[1])):
        errs.append(f"{where}: ships must be sorted newest first (date, then id); run --refresh or sort them")
    return errs


def _neg(date: str) -> str:
    """A sort key that orders YYYY-MM-DD dates newest first."""
    return "".join(chr(255 - ord(c)) for c in str(date))


def sort_ships(ships: list[dict]) -> list[dict]:
    return sorted(ships, key=lambda s: (_neg(s["date"]), s["id"]))


def load_studios(directory: Path = STUDIO_DIR) -> tuple[list[dict], list[str]]:
    studios: list[dict] = []
    errs: list[str] = []
    for path in sorted(directory.glob("*.json")):
        rel = path.relative_to(directory).as_posix()
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError) as e:
            errs.append(f"{rel}: not valid JSON ({e})")
            continue
        found = validate(data, rel)
        errs += found
        if not found:
            studios.append(data)
    return studios, errs


# ---------- refresh from the public episodes feed ----------

class FeedError(Exception):
    pass


class _HttpsOnlyRedirects(urllib.request.HTTPRedirectHandler):
    """Follow a redirect only to another https:// URL, so the feed can't be downgraded mid-way."""
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        if not str(newurl).startswith("https://"):
            raise FeedError(f"the feed redirected to a non-https URL ({newurl}); refusing")
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def read_feed(source: str) -> dict:
    if source.startswith("https://"):
        req = urllib.request.Request(source, headers={"User-Agent": "builder-quest-shiplog", "Accept": "application/json"})
        with urllib.request.build_opener(_HttpsOnlyRedirects).open(req, timeout=30) as r:  # noqa: S310 (https only, redirects too)
            return json.loads(r.read().decode("utf-8"))
    if source.startswith("http://"):
        raise FeedError("feeds are read over https only")
    return json.loads(Path(source).read_text(encoding="utf-8"))


def feed_ships(feed: dict) -> tuple[list[dict], int]:
    """Turn a public episodes feed into feed entries. Returns (entries, rows skipped). Never copies a field
    outside FEED_FIELDS, and never keeps the feed's order (it is a ranking): entries are sorted by date."""
    if not isinstance(feed, dict) or feed.get("schema_version") != FEED_SCHEMA:
        raise FeedError(f"unknown feed shape (schema_version {feed.get('schema_version') if isinstance(feed, dict) else '?'}, expected {FEED_SCHEMA}); refusing to guess")
    rows = feed.get("episodes")
    if not isinstance(rows, list) or not rows:
        raise FeedError("the feed has no episodes; keeping the current file")
    out: list[dict] = []
    skipped = 0
    seen: set = set()
    for raw in rows:
        row = {k: raw.get(k) for k in FEED_FIELDS} if isinstance(raw, dict) else {}
        # Text fields must be strings: an object or list would be stringified, numbers and all, into the record.
        if not all(isinstance(row.get(k), str) for k in ("id", "title", "url", "published_at")) or \
                not isinstance(row.get("guests"), (str, type(None))):
            skipped += 1
            continue
        fid = row.get("id")
        ship = {
            "id": f"ep-{fid}" if isinstance(fid, str) else "",
            "date": row.get("published_at"),
            "kind": "episode",
            "title": _text(row.get("title"), MAX_TITLE),
            "link": row.get("url"),
            "source": "feed",
        }
        guests = _text(row.get("guests"), MAX_WITH)
        if guests:
            ship["with"] = guests
        if not isinstance(fid, str) or not FEED_ID.match(fid) or ship["id"] in seen or validate_ship(ship, "row"):
            skipped += 1
            continue
        seen.add(ship["id"])
        out.append({k: ship[k] for k in ("id", "date", "kind", "title", "with", "link", "source") if k in ship})
    if not out:
        raise FeedError("no usable rows in the feed; keeping the current file")
    return sort_ships(out), skipped


def refresh(studio: dict, feed: dict, allow_shrink: bool = False) -> tuple[dict, dict]:
    """Replace a studio's feed entries with the feed's, keep its manual entries. Returns (new studio, stats)."""
    new_feed, skipped = feed_ships(feed)
    old = studio.get("ships", [])
    old_feed = [s for s in old if s.get("source") == "feed"]
    manual = [s for s in old if s.get("source") != "feed"]
    if old_feed and len(new_feed) < len(old_feed) / 2 and not allow_shrink:
        raise FeedError(f"the feed has {len(new_feed)} usable episodes, down from {len(old_feed)}; "
                        "refusing to drop more than half (pass --allow-shrink if that's real)")
    clash = {s["id"] for s in manual} & {s["id"] for s in new_feed}
    if clash:
        raise FeedError(f"manual entries reuse feed ids: {sorted(clash)}")
    out = dict(studio)
    out["ships"] = sort_ships(manual + new_feed)
    gen = feed.get("generated_at")
    meta = dict(studio.get("feed") or {})
    if isinstance(gen, str) and _is_date(gen[:10]):
        meta["refreshed"] = gen[:10]
    out["feed"] = meta
    before, after = {s["id"] for s in old_feed}, {s["id"] for s in new_feed}
    return out, {"added": len(after - before), "removed": len(before - after), "kept": len(after & before),
                 "manual": len(manual), "skipped": skipped}


def dump(studio: dict) -> str:
    return json.dumps(studio, ensure_ascii=False, indent=1) + "\n"


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--refresh", metavar="STUDIO_ID", help="refresh this studio's feed entries")
    ap.add_argument("--feed", help="feed URL or local file (default: the studio's feed.url)")
    ap.add_argument("--allow-shrink", action="store_true", help="accept a feed that drops more than half the entries")
    args = ap.parse_args(argv)

    if args.refresh:
        path = STUDIO_DIR / f"{args.refresh}.json"
        if not ID_RE.match(args.refresh) or not path.exists():
            print(f"no studio file studios/{args.refresh}.json", file=sys.stderr)
            return 2
        studio = json.loads(path.read_text(encoding="utf-8"))
        errs = validate(studio, path.name)
        if errs:
            print("\n".join(errs), file=sys.stderr)
            return 1
        source = args.feed or (studio.get("feed") or {}).get("url")
        if not source:
            print(f"{path.name} has no feed url; pass --feed", file=sys.stderr)
            return 2
        try:
            new, stats = refresh(studio, read_feed(source), args.allow_shrink)
        except (FeedError, OSError, ValueError) as e:
            print(f"refresh refused, {path.name} unchanged: {e}", file=sys.stderr)
            return 1
        errs = validate(new, path.name)
        if errs:
            print("refresh produced an invalid file, nothing written:\n" + "\n".join(errs), file=sys.stderr)
            return 1
        # Write a sibling file, then swap it in, so a failed write never leaves the studio file half-written.
        # The temporary file is created exclusively with a unique name, so two refreshes never share one.
        tmp = None
        try:
            fd, tmp_name = tempfile.mkstemp(dir=path.parent, prefix=f".{path.stem}.", suffix=".tmp")
            tmp = Path(tmp_name)
            with os.fdopen(fd, "w", encoding="utf-8", newline="\n") as f:
                f.write(dump(new))
            os.replace(tmp, path)
        except (OSError, UnicodeError) as e:
            if tmp:
                tmp.unlink(missing_ok=True)
            print(f"refresh not written, {path.name} unchanged: {e}", file=sys.stderr)
            return 1
        print(f"{path.name}: {stats['added']} added, {stats['removed']} removed, {stats['kept']} kept, "
              f"{stats['manual']} manual, {stats['skipped']} feed rows skipped")
        return 0

    studios, errs = load_studios()
    for e in errs:
        print(e)
    ships = sum(len(s["ships"]) for s in studios)
    print(f"{len(studios)} studio{'' if len(studios) == 1 else 's'}, {ships} ships, {len(errs)} problems")
    return 1 if errs else 0


if __name__ == "__main__":
    sys.exit(main())
