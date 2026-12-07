"""Studio ship logs: validation, refresh from the public feed, and the web build. No network."""
import contextlib
import copy
import io
import json
import re
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))
import build  # noqa: E402
import shiplog  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
FEED = json.loads((ROOT / "tests" / "fixtures" / "episodes-feed.json").read_text(encoding="utf-8"))
STUDIO = {
    "id": "demo", "name": "Demo", "kind": "studio", "initials": "D", "line": "A demo studio.",
    "people": [{"name": "Host Person", "role": "Host", "link": "https://example.com/"}],
    "links": [["example.com", "https://example.com/"]],
    "feed": {"url": "https://example.com/episodes.json"},
    "ships": [],
}
MANUAL = {"id": "m-site", "date": "2025-06-01", "kind": "launch", "title": "Site launch", "link": "https://example.com/", "source": "manual"}


def studio(**kw):
    s = copy.deepcopy(STUDIO)
    s.update(kw)
    return s


class ValidateTest(unittest.TestCase):
    def test_committed_studios_are_valid(self):
        studios, errs = shiplog.load_studios()
        self.assertEqual(errs, [])
        self.assertTrue(any(s["id"] == "chain-of-thought" for s in studios))

    def test_committed_files_hold_only_allowlisted_keys(self):
        # The public feed also carries ranks and reach figures; none of that may land in the game.
        for path in (ROOT / "studios").glob("*.json"):
            data = json.loads(path.read_text(encoding="utf-8"))
            self.assertLessEqual(set(data), shiplog.STUDIO_FIELDS, path.name)
            for s in data["ships"]:
                self.assertLessEqual(set(s), shiplog.SHIP_FIELDS, (path.name, s.get("id")))
            self.assertNotRegex(path.read_text(encoding="utf-8"), r'"(rank|reach_floor|reach|downloads|views)"')

    def test_good_studio_and_manual_entry(self):
        self.assertEqual(shiplog.validate(studio(ships=[MANUAL]), "demo.json"), [])

    def test_bad_entries_are_caught(self):
        bad = [
            {**MANUAL, "link": "javascript:alert(1)"},
            {**MANUAL, "link": "http://example.com/"},
            {**MANUAL, "date": "2025-02-30"},
            {**MANUAL, "kind": "tweet"},
            {**MANUAL, "id": "ep-x"},  # manual entries can't take feed ids
            {**MANUAL, "rank": 1},
            {**MANUAL, "title": "a\nb c"},
        ]
        for s in bad:
            self.assertTrue(shiplog.validate(studio(ships=[s]), "demo.json"), s)

    def test_unknown_studio_field_name_mismatch_and_order(self):
        self.assertTrue(shiplog.validate(studio(deals=[]), "demo.json"))
        self.assertTrue(shiplog.validate(studio(), "other.json"))
        older = {**MANUAL, "id": "m-old", "date": "2024-01-01"}
        self.assertTrue(any("sorted" in e for e in shiplog.validate(studio(ships=[older, MANUAL]), "demo.json")))
        self.assertEqual(shiplog.validate(studio(ships=[MANUAL, older]), "demo.json"), [])

    def test_people_need_a_public_source(self):
        self.assertTrue(shiplog.validate(studio(people=[{"name": "X", "role": "Host"}]), "demo.json"))


class RefreshTest(unittest.TestCase):
    def test_copies_only_allowlisted_fields_and_sorts_by_date(self):
        ships, skipped = shiplog.feed_ships(FEED)
        self.assertEqual(skipped, 3)  # bad link, impossible date, bad id
        self.assertEqual([s["id"] for s in ships], ["ep-bbbb2222", "ep-eeee5555", "ep-aaaa1111"])
        top = ships[2]
        self.assertEqual(top, {"id": "ep-aaaa1111", "date": "2025-03-01", "kind": "episode", "title": "Most popular one",
                               "with": "Ada of Example Co", "link": "https://share.transistor.fm/s/aaaa1111", "source": "feed"})
        self.assertEqual(ships[0]["title"], "Newest episode")
        self.assertNotIn("with", ships[0])  # empty guests are left out

    def test_keeps_manual_entries_and_mirrors_feed_removals(self):
        gone = {"id": "ep-zzzz9999", "date": "2024-05-05", "kind": "episode", "title": "Taken down", "link": "https://share.transistor.fm/s/zzzz9999", "source": "feed"}
        start = studio(ships=shiplog.sort_ships([MANUAL, gone]))
        new, stats = shiplog.refresh(start, FEED)
        ids = [s["id"] for s in new["ships"]]
        self.assertIn("m-site", ids)
        self.assertNotIn("ep-zzzz9999", ids)
        self.assertEqual((stats["added"], stats["removed"], stats["manual"]), (3, 1, 1))
        self.assertEqual(new["feed"]["refreshed"], "2026-11-20")
        self.assertEqual(shiplog.validate(new, "demo.json"), [])
        self.assertEqual(start["ships"][1]["id"], "ep-zzzz9999")  # input not mutated

    def test_refuses_unknown_schema_and_empty_feed(self):
        for feed in ({**FEED, "schema_version": 1}, {**FEED, "schema_version": 3}, {**FEED, "episodes": []}, [],
                     {**FEED, "episodes": [{"id": "cccc3333", "url": "javascript:x"}]}):
            with self.assertRaises(shiplog.FeedError):
                shiplog.refresh(studio(), feed)

    def test_refuses_a_feed_that_drops_more_than_half(self):
        old = [{"id": f"ep-old{i}", "date": "2024-01-0%d" % (i + 1), "kind": "episode", "title": "Old one",
                "link": "https://example.com/", "source": "feed"} for i in range(8)]
        start = studio(ships=shiplog.sort_ships(old))
        with self.assertRaises(shiplog.FeedError):
            shiplog.refresh(start, FEED)
        new, _ = shiplog.refresh(start, FEED, allow_shrink=True)
        self.assertEqual(len(new["ships"]), 3)

    def test_cli_refresh_leaves_file_alone_on_a_bad_feed(self):
        with tempfile.TemporaryDirectory() as d, contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
            old_dir = shiplog.STUDIO_DIR
            try:
                shiplog.STUDIO_DIR = Path(d)
                f = Path(d) / "demo.json"
                f.write_text(shiplog.dump(studio(ships=[MANUAL])), encoding="utf-8")
                bad = Path(d) / "feed.json"
                bad.write_text(json.dumps({**FEED, "schema_version": 9}), encoding="utf-8")
                before = f.read_text(encoding="utf-8")
                self.assertEqual(shiplog.main(["--refresh", "demo", "--feed", str(bad)]), 1)
                self.assertEqual(f.read_text(encoding="utf-8"), before)
                good = Path(d) / "good.json"
                good.write_text(json.dumps(FEED), encoding="utf-8")
                self.assertEqual(shiplog.main(["--refresh", "demo", "--feed", str(good)]), 0)
                self.assertEqual(len(json.loads(f.read_text(encoding="utf-8"))["ships"]), 4)
                self.assertNotEqual(shiplog.main(["--refresh", "../x"]), 0)
            finally:
                shiplog.STUDIO_DIR = old_dir

    def test_plain_http_feed_refused(self):
        with self.assertRaises(shiplog.FeedError):
            shiplog.read_feed("http://example.com/episodes.json")


class HardeningTest(unittest.TestCase):
    def test_embed_json_escapes_every_angle_bracket_and_round_trips(self):
        data = [{"title": "<!--<script>alert(1)</script>", "with": "a < b"}]
        out = build.embed_json(data)
        self.assertNotIn("<", out)
        self.assertEqual(json.loads(out), data)

    def test_feed_rows_with_non_string_fields_are_skipped(self):
        feed = copy.deepcopy(FEED)
        good = {"id": "ffff6666", "title": "Fine", "guests": "Someone", "url": "https://share.transistor.fm/s/ffff6666", "published_at": "2026-02-02"}
        feed["episodes"] = [good,
                            dict(good, id="gggg7777", title={"downloads": 12345}),
                            dict(good, id="hhhh8888", guests={"reach": 98765}),
                            dict(good, id="iiii9999", guests=["A", "B"])]
        ships, skipped = shiplog.feed_ships(feed)
        self.assertEqual([s["id"] for s in ships], ["ep-ffff6666"])
        self.assertEqual(skipped, 3)
        self.assertNotIn("12345", json.dumps(ships))
        self.assertNotIn("98765", json.dumps(ships))

    def test_a_link_needs_a_host(self):
        for bad in ("https://?missing-host", "https://", "https:///path", "https://#x"):
            self.assertFalse(shiplog._is_link(bad), bad)
        self.assertTrue(shiplog._is_link("https://example.com/x?y=1"))
        errs = shiplog.validate(studio(ships=[dict(MANUAL, link="https://?missing-host")]), "demo.json")
        self.assertTrue(any("link" in e for e in errs), errs)

    def test_a_port_that_is_not_a_number_is_not_a_link(self):
        self.assertFalse(shiplog._is_link("https://example.org:abc/episode"))
        for bad in ("https://999.999.999.999/episode", "https://exa%mple.org/episode", "https://127.0.0.1/x", "https://localhost/x", "https://exa_mple.org/"):
            self.assertFalse(shiplog._is_link(bad), bad)
        self.assertTrue(shiplog._is_link("https://share.transistor.fm/s/abc"))
        for bad in ("https://xn--a.example/", "https://example.org/x\n", "https://example.org/a\ufeffb",
                    "https://other.example\\@example.org/x", "https://example.org:8443/x", "https://u:p@example.org/",
                    "https://example.org/\"x", "https://example.org/<x>"):
            self.assertFalse(shiplog._is_link(bad), repr(bad))

    def test_a_lone_surrogate_in_a_feed_title_is_dropped_and_the_file_survives(self):
        feed = copy.deepcopy(FEED)
        feed["episodes"][0]["title"] = "Bad \ud800 title"
        ships, _ = shiplog.feed_ships(feed)
        self.assertTrue(all("\ud800" not in s["title"] for s in ships))
        json.dumps(ships, ensure_ascii=False).encode("utf-8")  # writable

    def test_python_and_the_page_share_one_link_pattern(self):
        js = (ROOT / "core" / "shiplog.js").read_text(encoding="utf-8")
        m = re.search(r"const HTTPS = /(.*)/;", js)
        self.assertIsNotNone(m)
        self.assertEqual(m.group(1).replace("\\/", "/"), shiplog.LINK_RE.pattern)

    def test_python_and_the_page_give_the_same_verdict_on_every_link(self):
        node = shutil.which("node")
        if not node:
            self.skipTest("node not installed")
        links = ["https://share.transistor.fm/s/abc", "https://Example.ORG/x?y=1#z", "https://a.b.co/%20",
                 "https://xn--a.example/", "https://XN--a.example/", "https://example.org/x\n", "https://example.org/a\ufeffb",
                 "https://other.example\\@example.org/x", "https://example.org:8443/x", "https://u:p@example.org/",
                 "https://999.999.999.999/", "https://localhost/", "https://exa_mple.org/", "http://example.org/",
                 "https://example.org./", "https://-a.org/", "https://a-.org/", "https://example.org/<x>",
                 "HTTPS://example.org/", "https://example.org/" + "a" * 280, "https://example.org/" + "a" * 300]
        links += [f"https://exampl{c}.org/" for c in "\u0130\u0131\u017f\u212aK\u00e9"]
        links.append(["https://example.org/"])  # not a string: both sides must refuse it
        script = ("const S=require(process.argv[1]);let d='';process.stdin.on('data',c=>d+=c).on('end',()=>"
                  "console.log(JSON.stringify(JSON.parse(d).map(u=>S.entries({ships:[{id:'m-a',date:'2026-01-01',"
                  "kind:'launch',title:'t',link:u}]}).length===1))))")
        out = subprocess.run([node, "-e", script, str(ROOT / "core" / "shiplog.js")], input=json.dumps(links),
                             capture_output=True, text=True, encoding="utf-8", check=True).stdout
        page = json.loads(out)
        for u, p in zip(links, page, strict=True):
            self.assertEqual(shiplog._is_link(u), p, repr(u))
        self.assertTrue(any(page) and not all(page))

    def test_malformed_ids_are_reported_not_crashed_on(self):
        errs = shiplog.validate(studio(ships=[dict(MANUAL, id=[]), dict(MANUAL, id={"a": 1})]), "demo.json")
        self.assertTrue(any("id must start" in e for e in errs), errs)

    def test_redirects_must_stay_on_https(self):
        import urllib.request
        h = shiplog._HttpsOnlyRedirects()
        req = urllib.request.Request("https://example.com/episodes.json")
        with self.assertRaises(shiplog.FeedError):
            h.redirect_request(req, None, 302, "Found", {}, "http://example.com/episodes.json")
        self.assertIsNotNone(h.redirect_request(req, None, 302, "Found", {}, "https://cdn.example.com/episodes.json"))


class BuildTest(unittest.TestCase):
    def test_build_inlines_studios_and_escapes_script_close(self):
        with tempfile.TemporaryDirectory() as d:
            src = Path(d) / "index.html"
            src.write_text("/*@CORE@*/ const Q = /*@QUESTS@*/[]; const E = /*@EVALCASES@*/[]; const STUDIOS = /*@STUDIOS@*/[];", encoding="utf-8")
            out = build.build(src, Path(d) / "out.html")
            html = out.read_text(encoding="utf-8")
            self.assertNotIn("/*@STUDIOS@*/", html)
            self.assertIn('"id": "chain-of-thought"', html)
            self.assertIn("root.ShipLog = api", html)
            m = re.search(r"const STUDIOS = (\[.*\]);$", html, re.S)
            self.assertNotIn("</", m.group(1))

    def test_ship_log_never_feeds_builds_or_streak(self):
        # STUDIOS is read only by the Players page: never stored as builds, never passed to the rules.
        html = (ROOT / "web" / "src" / "index.html").read_text(encoding="utf-8")
        uses = [ln.strip() for ln in html.splitlines() if re.search(r"\bSTUDIOS\b|\bShipLog\b", ln)]
        for ln in uses:
            self.assertNotRegex(ln, r"S\.builds|saveBuilds|weekStreak|xpFor|Rules\.", ln)
        self.assertTrue(any(ln.startswith("const STUDIOS") for ln in uses))


if __name__ == "__main__":
    unittest.main()
