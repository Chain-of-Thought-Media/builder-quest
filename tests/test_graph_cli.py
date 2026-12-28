"""The side graph end to end: build the sample snapshot into a real Omnigraph and check every query's answer.

Runs only where the `omnigraph` CLI is installed (on PATH, or named by $OMNIGRAPH); elsewhere it is skipped and says
so. tests/graph.test.js covers the records themselves on every run.
"""
import os
import shutil
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))
import graph  # noqa: E402

OMNIGRAPH = os.environ.get("OMNIGRAPH") or shutil.which("omnigraph")
NOW = 1797292800000  # 2026-12-15, inside every sample ask's window


@unittest.skipUnless(OMNIGRAPH and shutil.which("node"), "needs the omnigraph CLI (set OMNIGRAPH or put it on PATH) and Node")
class SideGraphCliTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.dir = tempfile.TemporaryDirectory()
        cls.out = Path(cls.dir.name)
        graph.main(["--out", str(cls.out), "--omnigraph", OMNIGRAPH, "build", "--snapshot", str(ROOT / "graph" / "sample-snapshot.json"), "--now", str(NOW)])
        cls.g = graph.Graph(cls.out, OMNIGRAPH)

    @classmethod
    def tearDownClass(cls):
        cls.dir.cleanup()

    def test_helpers_rank_by_people_who_credited_them(self):
        # ana was credited by bo (twice: f1 and m1) and cy (x1), so two people; bo by ed (m1). ana's forged-looking 5000 XP is capped by her badges.
        rows = graph.helpers(self.g, "f1")
        self.assertEqual([(r["pid"], r["helped"]) for r in rows], [("sample-ana", 2), ("sample-bo", 1)])
        self.assertEqual(rows[0]["level"], 3)  # her 5000 XP alone would reach 8

    def test_next_quests_come_from_guild_mates_and_skip_your_own(self):
        rows = graph.next_quests(self.g, "sample-di")  # Night Shippers with ana (founder) and bo
        self.assertEqual([(r["qid"], r["mates"]) for r in rows],
                         [("f1", ["sample-ana", "sample-bo"]), ("m1", ["sample-ana", "sample-bo"]), ("sq-recipe", ["sample-ana"])])
        self.assertEqual([r["qid"] for r in graph.next_quests(self.g, "sample-cy")], ["f1"])  # Chain of Thought, with bo
        self.assertEqual(graph.next_quests(self.g, "sample-ed"), [])  # in no guild

    def test_asks_list_current_seekers_with_their_guilds(self):
        self.assertEqual(graph.asks(self.g, "testers", NOW), [{"pid": "sample-ed", "level": 2, "guilds": []}])
        self.assertEqual([(r["pid"], r["guilds"]) for r in graph.asks(self.g, "mentor", NOW)], [("sample-fi", ["Chain of Thought"])])
        self.assertEqual(graph.asks(self.g, "cofounder", NOW), [])
        self.assertEqual(graph.asks(self.g, "testers", NOW + 90 * 86400000), [])  # faded since the build


class AsksFadeTest(unittest.TestCase):
    """Needs no CLI: a stand-in graph answers the two queries."""

    def test_an_ask_that_faded_since_the_build_is_left_out(self):
        class Stub:
            def query(self, source, name, params):
                return [] if name == "guilds" else [
                    {"p.pid": "a", "p.level": 1, "p.asksUntil": "2026-12-15T00:00:00.000Z"},
                    {"p.pid": "b", "p.level": 1, "p.asksUntil": "2026-12-14T23:59:59.999Z"}]
        self.assertEqual([r["pid"] for r in graph.asks(Stub(), "testers", NOW)], ["a"])


if __name__ == "__main__":
    unittest.main()
