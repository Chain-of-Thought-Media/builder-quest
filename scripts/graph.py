#!/usr/bin/env python3
"""The side graph: a read-mostly Omnigraph index next to the game's database.

Derived data, never a source of truth. `build` turns a snapshot of the game's public collections into a graph
(records come from core/graph.js, so every rule stays in core/); the queries read it. Nothing is written back to
the game, and the graph can be deleted and rebuilt at any time. See docs/graph.md.

  python scripts/graph.py build --snapshot graph/sample-snapshot.json [--now MS]
  python scripts/graph.py helpers m1          # who has done quest m1, most-credited helpers first
  python scripts/graph.py next sample-cy      # quests your guild-mates finished that you haven't
  python scripts/graph.py asks testers        # who is asking for testers, and the guilds they are in

Needs Node and the `omnigraph` CLI on PATH (or --omnigraph).
"""
from __future__ import annotations

import argparse
import json
import os
import shutil
import subprocess
import sys
import tempfile
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_OUT = ROOT / ".cache" / "graph"
RECORDS_JS = ROOT / "scripts" / "graph_records.js"


class Graph:
    def __init__(self, out: Path, omnigraph: str):
        self.out = out
        self.target = out / "bq.omni"
        self.bin = omnigraph
        self._addr = None

    def addr(self) -> str:
        """How to name the graph: `--target` on the 0.16 CLI, `--store` on builds that renamed it."""
        if self._addr is None:
            self._addr = "--target" if "--target" in self.run("load", "--help") else "--store"
        return self._addr

    def run(self, *args: str) -> str:
        env = {**os.environ, "RUST_BACKTRACE": "0", "NO_COLOR": "1"}
        try:
            raw = subprocess.run([self.bin, *args], capture_output=True, env=env)
        except FileNotFoundError:
            sys.exit(f"omnigraph CLI not found ({self.bin}); install it or pass --omnigraph")
        if raw.returncode != 0:
            detail = (raw.stdout.decode("utf-8", "backslashreplace").strip() or raw.stderr.decode("utf-8", "backslashreplace").strip())
            sys.exit(f"omnigraph {' '.join(args[:2])} failed:\n{detail[-2000:]}")
        return raw.stdout.decode("utf-8")

    def query(self, source: str, name: str, params: dict) -> list[dict]:
        if not (self.out / "built.json").exists():
            sys.exit(f"no complete build in {self.out}; run: python scripts/graph.py build --snapshot <file>")
        with tempfile.NamedTemporaryFile("w", encoding="utf-8", dir=self.out, prefix=f"{name}-", suffix=".gq", delete=False) as fh:
            fh.write(source)
        try:
            out = self.run("query", name, "--query", fh.name, "--params", json.dumps(params), "--format", "json", self.addr(), str(self.target))
        finally:
            Path(fh.name).unlink(missing_ok=True)
        return json.loads(out)["rows"]


def node_out(*args: str) -> str:
    raw = subprocess.run(["node", str(RECORDS_JS), *args], capture_output=True)
    if raw.returncode != 0:
        sys.exit(f"graph_records.js {args[0]} failed:\n{raw.stderr.decode('utf-8', 'backslashreplace')[-2000:]}")
    return raw.stdout.decode("utf-8")


def cmd_build(args) -> None:
    args.out.mkdir(parents=True, exist_ok=True)
    graph = Graph(args.out, args.omnigraph)
    built = args.out / "built.json"
    built.unlink(missing_ok=True)  # written last: a failed build is never queried
    schema = args.out / "schema.pg"
    schema.write_text(node_out("schema"), encoding="utf-8")
    extra = ["--now", str(args.now)] if args.now is not None else []
    records = node_out("records", str(args.snapshot), *extra)
    data = args.out / "records.jsonl"
    data.write_text(records, encoding="utf-8")
    if graph.target.exists():
        shutil.rmtree(graph.target)
    graph.run("init", "--schema", str(schema), str(graph.target))
    graph.run("load", "--data", str(data), "--mode", "overwrite", graph.addr(), str(graph.target))
    counts = Counter(json.loads(line).get("type") or json.loads(line)["edge"] for line in records.splitlines())
    built.write_text(json.dumps({"snapshot": str(args.snapshot), "counts": counts}, indent=1) + "\n", encoding="utf-8")
    print(f"built {graph.target}: " + ", ".join(f"{counts[k]} {k}" for k in ("Player", "Quest", "Guild", "Post", "Credit", "Need")))


Q_EARNED = "query earned($qid: String) {\n  match {\n    $q: Quest { qid: $qid }\n    $p earned $q\n  }\n  return { $p.pid, $p.level }\n}\n"
Q_CREDITED = "query credited() {\n  match {\n    $c: Credit\n    $c creditTo $p\n  }\n  return { $p.pid, $c.cid }\n}\n"
Q_MY_QUESTS = "query mine($pid: String) {\n  match {\n    $p: Player { pid: $pid }\n    $p earned $q\n  }\n  return { $q.qid }\n}\n"
Q_MATES_QUESTS = (
    "query mates($pid: String) {\n  match {\n    $me: Player { pid: $pid }\n    $me memberOf $g\n    $m memberOf $g\n"
    "    $m earned $q\n  }\n  return { $m.pid, $g.name, $q.qid, $q.title }\n}\n"
)
Q_SEEKERS = "query seekers($kind: String) {\n  match {\n    $n: Need { kind: $kind }\n    $p seeks $n\n  }\n  return { $p.pid, $p.level }\n}\n"
Q_GUILDS = "query guilds() {\n  match {\n    $p: Player\n    $p memberOf $g\n  }\n  return { $p.pid, $g.name }\n}\n"


def helpers(graph: Graph, qid: str) -> list[dict]:
    """Players who hold quest `qid`, ranked by how many different players credited them as a helper."""
    done = graph.query(Q_EARNED, "earned", {"qid": qid})
    thanked = defaultdict(set)
    for r in graph.query(Q_CREDITED, "credited", {}):
        thanked[r["p.pid"]].add(r["c.cid"].rsplit(":", 1)[0])
    rows = [{"pid": r["p.pid"], "level": r["p.level"], "helped": len(thanked[r["p.pid"]])} for r in done]
    return sorted(rows, key=lambda r: (-r["helped"], -r["level"], r["pid"]))


def next_quests(graph: Graph, pid: str) -> list[dict]:
    """Quests that the player's guild-mates finished and the player hasn't, most-finished first."""
    mine = {r["q.qid"] for r in graph.query(Q_MY_QUESTS, "mine", {"pid": pid})}
    by_quest: dict[str, dict] = {}
    for r in graph.query(Q_MATES_QUESTS, "mates", {"pid": pid}):
        if r["m.pid"] == pid or r["q.qid"] in mine:
            continue
        q = by_quest.setdefault(r["q.qid"], {"qid": r["q.qid"], "title": r["q.title"], "mates": set()})
        q["mates"].add(r["m.pid"])
    rows = [{**q, "mates": sorted(q["mates"])} for q in by_quest.values()]
    return sorted(rows, key=lambda r: (-len(r["mates"]), r["qid"]))


def asks(graph: Graph, kind: str) -> list[dict]:
    """Players asking for `kind` now, with the guilds they're in (so a guild-mate can answer first)."""
    guilds = defaultdict(list)
    for r in graph.query(Q_GUILDS, "guilds", {}):
        guilds[r["p.pid"]].append(r["g.name"])
    rows = [{"pid": r["p.pid"], "level": r["p.level"], "guilds": sorted(guilds[r["p.pid"]])} for r in graph.query(Q_SEEKERS, "seekers", {"kind": kind})]
    return sorted(rows, key=lambda r: r["pid"])


def main(argv=None) -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--out", type=Path, default=DEFAULT_OUT)
    ap.add_argument("--omnigraph", default="omnigraph")
    ap.add_argument("--json", action="store_true", help="print rows as JSON")
    sub = ap.add_subparsers(dest="cmd", required=True)
    b = sub.add_parser("build")
    b.add_argument("--snapshot", type=Path, required=True)
    b.add_argument("--now", type=int, help="ms since 1970; asks fade and future-dated items drop relative to this")
    sub.add_parser("helpers").add_argument("quest")
    sub.add_parser("next").add_argument("player")
    sub.add_parser("asks").add_argument("kind")
    args = ap.parse_args(argv)
    if args.cmd == "build":
        return cmd_build(args)
    graph = Graph(args.out, args.omnigraph)
    rows = {"helpers": lambda: helpers(graph, args.quest), "next": lambda: next_quests(graph, args.player), "asks": lambda: asks(graph, args.kind)}[args.cmd]()
    if args.json:
        print(json.dumps(rows, indent=1))
        return
    for r in rows:
        print("  ".join(f"{k}={','.join(v) if isinstance(v, list) else v}" for k, v in r.items()))
    if not rows:
        print("(nothing)")


if __name__ == "__main__":
    main()
