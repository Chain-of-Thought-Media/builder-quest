"""Quest file validation and the web build."""
import json
import re
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))
import build  # noqa: E402
import quests  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
GOOD = {"id": "m9", "track": "maker", "tier": 1, "title": "T", "badge": "B", "make": "Make it", "rubric": ["One"], "prompt": "Help"}


class ValidateTest(unittest.TestCase):
    def test_real_quests_are_valid(self):
        qs, errs = quests.load_quests()
        self.assertEqual(errs, [])
        self.assertGreaterEqual(len(qs), 20)

    def test_good_quest_passes(self):
        self.assertEqual(quests.validate(GOOD), [])

    def test_unknown_field_and_bad_track(self):
        errs = quests.validate({**GOOD, "track": "pirate", "xp": 9000})
        self.assertTrue(any("unknown fields" in e for e in errs))
        self.assertTrue(any("track must be" in e for e in errs))

    def test_rubric_required_and_bounded(self):
        self.assertTrue(quests.validate({**GOOD, "rubric": []}))
        self.assertTrue(quests.validate({**GOOD, "rubric": ["x"] * 7}))

    def test_future_quest_is_not_playable(self):
        fut = {"id": "m9", "track": "maker", "tier": 4, "title": "T", "badge": "B", "future": "Later"}
        self.assertEqual(quests.validate(fut), [])
        self.assertTrue(quests.validate({**fut, "make": "x"}))

    def test_partner_quest_needs_disclosure_and_tier_1(self):
        p = {**GOOD, "id": "p-x", "partner": "X"}
        self.assertTrue(any("disclosure" in e for e in quests.validate(p)))
        self.assertEqual(quests.validate({**p, "disclosure": ""}), [])
        self.assertTrue(quests.validate({**p, "disclosure": "", "tier": 2}))
        self.assertTrue(quests.validate({**GOOD, "disclosure": "x"}))

    def test_partner_website_is_https_only(self):
        p = {**GOOD, "id": "p-x", "partner": "X", "disclosure": ""}
        self.assertEqual(quests.validate({**p, "website": "https://example.com"}), [])
        for good in ("https://play.example.co/start?x=1", "https://example.com?ref=bq", "https://example.com#top", "https://example.com:8443/"):
            self.assertEqual(quests.validate({**p, "website": good}), [], good)
        for bad in ("http://example.com", "javascript:alert(1)", "https://", "https://user@example.com",
                    "https://example.com/a b", "https://example.com/\"onmouseover=x", "example.com", 5, "",
                    "https://example.com:99999/", "HTTPS://example.com/", "https://[v1.example.com]/", "https://example.com:0/", "https://localhost/", "https://-x.com/"):
            self.assertTrue(any("website" in e for e in quests.validate({**p, "website": bad})), bad)
        self.assertTrue(any("website" in e for e in quests.validate({**GOOD, "website": "https://example.com"})))

    def test_side_quest_rules(self):
        side = {**GOOD, "id": "sq-x", "side": True}
        self.assertEqual(quests.validate(side), [])
        self.assertTrue(quests.validate({**side, "tier": 2}))
        self.assertTrue(quests.validate({**side, "side": "yes"}))
        self.assertTrue(quests.validate({**side, "partner": "X", "disclosure": ""}))

    def test_file_name_must_match_id(self):
        self.assertTrue(quests.validate(GOOD, "maker/other.json"))

    def test_tier_gap_is_caught(self):
        with tempfile.TemporaryDirectory() as d:
            for t in ("maker", "writer", "founder", "seller", "show"):
                (Path(d) / t).mkdir()
                for tier in (1, 3) if t == "maker" else (1,):
                    q = {**GOOD, "id": f"{t[0]}{tier}", "track": t, "tier": tier}
                    (Path(d) / t / f"{q['id']}.json").write_text(json.dumps(q))
            _, errs = quests.load_quests(Path(d))
            self.assertTrue(any("one quest per tier" in e for e in errs))


class BuildTest(unittest.TestCase):
    def test_build_injects_rules_and_quests(self):
        with tempfile.TemporaryDirectory() as d:
            out = build.build(out=Path(d) / "index.html")
            html = out.read_text(encoding="utf-8")
            self.assertNotIn("/*@QUESTS@*/", html)
            self.assertNotIn("/*@CORE@*/", html)
            self.assertNotIn("/*@EVALCASES@*/", html)
            self.assertIn('"id": "i02"', html)
            self.assertIn("function judgePrompt(q, text, link, appeal)", html)
            self.assertIn('"id": "sq-taste"', html)
            self.assertIn("function derive(subs, quests, extras)", html)


class SkinTokenTest(unittest.TestCase):
    """Every skin must set every token the base theme sets, or a reskin leaks the previous skin's values."""

    def blocks(self):
        css = (ROOT / "web" / "src" / "index.html").read_text(encoding="utf-8").split("</style>", 1)[0]
        found = {}
        for m in re.finditer(r'\[data-skin="([a-z]+)"\]\s*\{([^}]*)\}', css):
            found[m.group(1)] = set(re.findall(r"(--[\w-]+)\s*:", m.group(2)))
        return found

    def test_every_skin_sets_every_token(self):
        skins = self.blocks()
        # The four that ship must stay; a contributed skin is checked the same way without editing this test.
        self.assertLessEqual({"parchment", "night", "neon", "classical"}, set(skins))
        base = skins["parchment"]
        self.assertGreater(len(base), 40)
        for name, tokens in skins.items():
            self.assertEqual(base - tokens, set(), f"{name} skin is missing tokens")

    def test_picker_lists_every_skin(self):
        html = (ROOT / "web" / "src" / "index.html").read_text(encoding="utf-8")
        for name in self.blocks():
            self.assertIn(f"['{name}', ", html)


class CapabilitiesTest(unittest.TestCase):
    """The checked-in declaration must keep every rule the live page relies on: a publish replaces the whole set."""

    def test_declaration_keeps_every_collection_rule(self):
        caps = json.loads((ROOT / "web" / "capabilities.json").read_text(encoding="utf-8"))
        self.assertEqual(set(caps), {"db", "downloads", "sample", "user"})
        self.assertEqual(caps["user"], {"scopes": ["profile"]})
        rules = {r["path"]: r for r in caps["db"]["rules"]}
        for col in ["players", "beta", "suggestions", "evals", "square", "cheers", "hidden", "guilds", "members", "asks", "thanks"]:
            self.assertIn(col, rules, f"{col} has no rule, so any Contributor could write it")
            self.assertIn("read", rules[col]); self.assertIn("write", rules[col])
        for col in ["players", "square", "cheers"]:
            self.assertEqual((rules[col]["read"], rules[col]["write"]), ("view", "owner"))
            self.assertEqual(rules[col + "/{self}"]["write"], "interact")
        # Guilds, memberships, asks and credits are each player's alone: not even the owner can write another player's.
        for col in ["guilds", "members", "asks", "thanks"]:
            self.assertEqual((rules[col]["read"], rules[col]["write"]), ("view", "self"))
            self.assertEqual(rules[col + "/{self}"]["write"], "interact")
        for col in ["beta", "suggestions"]:
            self.assertEqual(rules[col]["read"], "admin")

    def test_declaration_is_exactly_the_reviewed_set(self):
        """Pinned on purpose: a looser or missing rule ships the moment this file is published."""
        caps = json.loads((ROOT / "web" / "capabilities.json").read_text(encoding="utf-8"))
        self.assertEqual(caps["db"]["rules"], [
            {"path": "players", "read": "view", "write": "owner"},
            {"path": "players/{self}", "write": "interact"},
            {"path": "beta", "read": "admin", "write": "owner"},
            {"path": "beta/{self}", "read": "interact", "write": "interact"},
            {"path": "suggestions", "read": "admin", "write": "owner"},
            {"path": "suggestions/{self}", "read": "interact", "write": "interact"},
            {"path": "evals", "read": "admin", "write": "admin"},
            {"path": "square", "read": "view", "write": "owner"},
            {"path": "square/{self}", "write": "interact"},
            {"path": "cheers", "read": "view", "write": "owner"},
            {"path": "cheers/{self}", "write": "interact"},
            {"path": "hidden", "read": "view", "write": "owner"},
            {"path": "guilds", "read": "view", "write": "self"},
            {"path": "guilds/{self}", "write": "interact"},
            {"path": "members", "read": "view", "write": "self"},
            {"path": "members/{self}", "write": "interact"},
            {"path": "asks", "read": "view", "write": "self"},
            {"path": "asks/{self}", "write": "interact"},
            {"path": "thanks", "read": "view", "write": "self"},
            {"path": "thanks/{self}", "write": "interact"},
        ])

    def test_page_writes_only_declared_collections(self):
        html = (ROOT / "web" / "src" / "index.html").read_text(encoding="utf-8")
        caps = json.loads((ROOT / "web" / "capabilities.json").read_text(encoding="utf-8"))
        declared = {r["path"].split("/")[0] for r in caps["db"]["rules"]} | {"data"}
        used = set(re.findall(r"S\.db\.(?:doc|collection)\('([a-z]+)", html))
        self.assertTrue(used, "no db calls found")
        self.assertEqual(used - declared, set())


if __name__ == "__main__":
    unittest.main()
