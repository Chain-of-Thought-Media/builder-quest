#!/usr/bin/env bash
# Everything that must pass before a commit: quests, build, rules, connector.
set -euo pipefail
cd "$(dirname "$0")/.."
python3 scripts/quests.py
python3 scripts/shiplog.py
python3 -m unittest discover -s tests -p 'test_*.py' -q
node --test tests/*.test.js
python3 scripts/build.py
python3 scripts/website.py
if [ -d hosted/node_modules ]; then (cd hosted && npm run build --silent && npm test --silent); else echo "skip hosted tests: run 'npm install' in hosted/ first"; fi
if [ -d mcp/node_modules ]; then (cd mcp && npm test --silent); else echo "skip connector tests: run 'npm install' in mcp/ first"; fi
