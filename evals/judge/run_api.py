#!/usr/bin/env python3
"""Run the rendered judge prompts through the Claude API, one call per case.

    node run.js render /tmp/judge-prompts
    python run_api.py claude-sonnet-5-5 /tmp/judge-prompts results/YYYY-MM-DD-api-sonnet.json
    node run.js score results/YYYY-MM-DD-api-sonnet.json

Needs `pip install anthropic` and ANTHROPIC_API_KEY (plus ANTHROPIC_WORKSPACE_ID if
your key isn't scoped to a workspace). No system prompt, default temperature,
4096 max tokens: models that think can spend 1024 tokens before answering.
Exits 1 if any call still fails after retries; those cases hold an "error" entry.
"""
import concurrent.futures as cf
import json
import os
import pathlib
import re
import sys

import anthropic


def last_json_object(text):
    """The last top-level JSON object in the reply, or None."""
    dec, found, i = json.JSONDecoder(), None, text.find("{")
    while i != -1:
        try:
            obj, end = dec.raw_decode(text, i)
            if isinstance(obj, dict):
                found = obj
            i = text.find("{", end)
        except ValueError:
            i = text.find("{", i + 1)
    return found


def main():
    if len(sys.argv) != 4:
        print(__doc__)
        sys.exit(2)
    model, prompts, out = sys.argv[1], pathlib.Path(sys.argv[2]), pathlib.Path(sys.argv[3])
    files = sorted(prompts.glob("*.txt"))
    if not files:
        sys.exit(f"no prompts in {prompts}; run `node run.js render {prompts}` first")
    out.parent.mkdir(parents=True, exist_ok=True)
    headers = {"anthropic-workspace-id": os.environ["ANTHROPIC_WORKSPACE_ID"]} if os.environ.get("ANTHROPIC_WORKSPACE_ID") else {}
    client = anthropic.Anthropic(default_headers=headers, max_retries=5)

    def one(f):
        try:
            r = client.messages.create(model=model, max_tokens=4096,
                                       messages=[{"role": "user", "content": f.read_text(encoding="utf8")}])
        except anthropic.APIError as e:
            return f.stem, {"error": f"{type(e).__name__}: {e}"[:300]}
        text = "".join(b.text for b in r.content if b.type == "text")
        obj = last_json_object(text)
        # A reply with no parseable object stays in the file and scores as a miss:
        # an unusable answer is a judge failure, not a skipped case.
        return f.stem, obj if obj is not None else {"raw": text, "stop_reason": r.stop_reason}

    with cf.ThreadPoolExecutor(5) as ex:
        res = dict(ex.map(one, files))
    with open(out, "w", encoding="utf8") as fh:
        json.dump(dict(sorted(res.items())), fh, indent=1, ensure_ascii=False)
    errors = [k for k, v in res.items() if "error" in v]
    unparsed = [k for k, v in res.items() if "raw" in v]
    print(f"{model}: {len(res)} cases -> {out}")
    if unparsed:
        print(f"unparsed (score as misses): {', '.join(unparsed)}", file=sys.stderr)
    if errors:
        print(f"API errors, rerun before scoring: {', '.join(errors)}", file=sys.stderr)
        sys.exit(1)


if __name__ == "__main__":
    main()
