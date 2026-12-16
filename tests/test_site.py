"""The public site: a page per quest, escaped text, https-only links."""
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))
import quests  # noqa: E402
import website as bqsite  # noqa: E402

BASE = "https://example.test/bq/"
EVIL = {"id": "m9", "track": "maker", "tier": 1, "title": "<script>alert(1)</script>", "badge": "B",
        "make": "Make <b>it</b>", "rubric": ["One & two"], "prompt": "Help \"me\"",
        "partner": "Tool<i>", "disclosure": "", "website": "javascript:alert(1)"}


class SiteTest(unittest.TestCase):
    def build(self, qs=None):
        out = Path(tempfile.mkdtemp())
        if qs is None:
            bqsite.build(BASE, out)
        else:
            with mock.patch.object(bqsite, "load_quests", return_value=(qs, [])):
                bqsite.build(BASE, out)
        return out

    def test_every_quest_gets_a_page_and_a_sitemap_entry(self):
        qs, errs = quests.load_quests()
        self.assertEqual(errs, [])
        out = self.build()
        for q in qs:
            page = (out / "quests" / f'{q["id"]}.html').read_text(encoding="utf-8")
            self.assertIn(f'<link rel="canonical" href="{BASE}quests/{q["id"]}.html">', page)
        sitemap = (out / "sitemap.xml").read_text(encoding="utf-8")
        self.assertEqual(sitemap.count("<loc>"), len(qs) + 1)
        home = (out / "index.html").read_text(encoding="utf-8")
        self.assertEqual(home.count('<li class="card'), len(qs))

    def test_practice_art_is_available_as_local_files(self):
        out = self.build()
        practice = (out / "practice.html").read_text(encoding="utf-8")
        self.assertIn('id="townArt" data-src="town.webp"', practice)
        self.assertNotIn("fonts.googleapis.com", practice)
        self.assertNotIn("fonts.gstatic.com", practice)
        self.assertNotIn('id="townArt" src="data:', practice)
        for name in ("town.webp", "valley-day.webp", "valley-night.webp"):
            self.assertIn(f'"{name}"', practice)
            self.assertEqual((out / name).read_bytes(), (bqsite.SRC / name).read_bytes())

    def test_studios_link_to_practice_and_a_device_gallery(self):
        out = self.build()
        practice = (out / "practice.html").read_text(encoding="utf-8").lower()
        self.assertTrue(practice.startswith("<!doctype html>"))
        self.assertEqual(practice.partition("<title>")[0].count("<!doctype html>"), 1)
        home = (out / "index.html").read_text(encoding="utf-8")
        self.assertIn('href="practice.html?studio=1"', home)
        self.assertIn('href="practice.html?walk=1"', home)
        studios = bqsite.studio_cards()
        self.assertTrue({"m1", "w1", "f1", "s1", "x1", "sq-map", "sq-almanac"} <= {studio["id"] for studio in studios})
        for studio in studios:
            key = studio["id"]
            link = f'href="practice.html?quest={key}"'
            self.assertIn(link, home)
            self.assertIn(studio["name"], home)
            detail = (out / "quests" / f"{key}.html").read_text(encoding="utf-8")
            self.assertIn(f'href="../practice.html?quest={key}"', detail)
            self.assertIn(f'data-save="{key}"', detail)

    def test_quest_text_is_escaped_and_only_https_links_leave(self):
        out = self.build([EVIL])
        page = (out / "quests" / "m9.html").read_text(encoding="utf-8")
        home = (out / "index.html").read_text(encoding="utf-8")
        for html in (page, home):
            self.assertNotIn("<script>alert", html)
            self.assertNotIn("<b>it</b>", html)
            self.assertNotIn("javascript:", html)
        self.assertIn("&lt;script&gt;", page)
        self.assertIn("Made with Tool&lt;i&gt;.", page)

    def test_disclosure_shows_on_the_card(self):
        out = self.build([{**EVIL, "disclosure": "Conor <is> an investor."}])
        home = (out / "index.html").read_text(encoding="utf-8")
        self.assertIn('<p class="note">Conor &lt;is&gt; an investor.</p>', home)

    def test_https_website_is_linked(self):
        out = self.build([{**EVIL, "website": "https://tool.example/"}])
        page = (out / "quests" / "m9.html").read_text(encoding="utf-8")
        self.assertIn('<a href="https://tool.example/" rel="noopener">Tool&lt;i&gt;</a>', page)

    def test_a_locked_quest_names_the_quest_that_opens_it(self):
        qs, _ = quests.load_quests()
        out = self.build()
        for q in qs:
            if q.get("partner") or q.get("side") or q.get("future") or q["tier"] == 1:
                continue
            prev = next(o for o in qs if o["track"] == q["track"] and not o.get("partner")
                        and not o.get("side") and o["tier"] == q["tier"] - 1)
            page = (out / "quests" / f'{q["id"]}.html').read_text(encoding="utf-8")
            self.assertNotIn('class="practice-link', page)
            self.assertNotIn('data-save=', page)
            self.assertIn(f'opens after you pass <a href="{prev["id"]}.html">', page)

    def test_404_links_absolutely(self):
        nf = (self.build() / "404.html").read_text(encoding="utf-8")
        self.assertIn(f'href="{BASE}style.css"', nf)


if __name__ == "__main__":
    unittest.main()
