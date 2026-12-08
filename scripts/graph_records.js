#!/usr/bin/env node
// Print the side graph's schema or load records (core/graph.js) for a snapshot of the game's public collections.
//   node scripts/graph_records.js schema
//   node scripts/graph_records.js records <snapshot.json> [--now <ms>]
// scripts/graph.py calls this, so every rule stays in core/ (AGENTS.md).
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const Graph = require('../core/graph.js');

const root = path.join(__dirname, '..');
function quests() {
  const out = [];
  for (const dir of fs.readdirSync(path.join(root, 'quests')).sort()) {
    const d = path.join(root, 'quests', dir);
    if (!fs.statSync(d).isDirectory()) continue;
    for (const f of fs.readdirSync(d).sort()) if (f.endsWith('.json')) out.push(JSON.parse(fs.readFileSync(path.join(d, f), 'utf8')));
  }
  return out;
}

const [cmd, file, ...rest] = process.argv.slice(2);
if (cmd === 'schema') process.stdout.write(Graph.SCHEMA);
else if (cmd === 'records' && file) {
  const i = rest.indexOf('--now');
  const now = i >= 0 ? Number(rest[i + 1]) : Date.now();
  if (!Number.isFinite(now)) { console.error('--now takes milliseconds since 1970'); process.exit(2); }
  const snap = JSON.parse(fs.readFileSync(file, 'utf8'));
  for (const r of Graph.records(snap, quests(), { now })) process.stdout.write(JSON.stringify(r) + '\n');
} else { console.error('usage: graph_records.js schema | records <snapshot.json> [--now <ms>]'); process.exit(2); }
