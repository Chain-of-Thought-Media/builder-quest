#!/usr/bin/env node
// Judge evals. `node run.js render <dir>` writes one prompt per case (no labels).
// `node run.js score <answers.json>...` scores one or more runs of raw model answers.
// Add --appeals to either to use the second-look set in appeals.json.
const fs = require('fs');
const path = require('path');
const Prompts = require('../../core/prompts.js');
const quests = {};
for (const d of fs.readdirSync(path.join(__dirname, '../../quests'))) {
  for (const f of fs.readdirSync(path.join(__dirname, '../../quests', d))) {
    const q = JSON.parse(fs.readFileSync(path.join(__dirname, '../../quests', d, f), 'utf8')); quests[q.id] = q;
  }
}
const argv = process.argv.slice(2);
// --appeals switches to the second-look set (appeals.json): same scoring, prompts built with an appeal.
const set = argv.includes('--appeals') ? 'appeals.json' : 'cases.json';
const cases = JSON.parse(fs.readFileSync(path.join(__dirname, set), 'utf8'));
const [cmd, ...args] = argv.filter(a => a !== '--appeals');

if (cmd === 'render') {
  const dir = args[0]; fs.mkdirSync(dir, { recursive: true });
  for (const c of cases) fs.writeFileSync(path.join(dir, `${c.id}.txt`), Prompts.judgePrompt(quests[c.quest], c.text, c.link || '', c.appeal));
  console.log(`wrote ${cases.length} prompts to ${dir}`);
} else if (cmd === 'score') {
  const runs = args.map(f => ({ name: path.basename(f, '.json'), ans: JSON.parse(fs.readFileSync(f, 'utf8')) }));
  const verdicts = {};
  for (const run of runs) {
    let right = 0; const byKind = {}; const misses = [];
    for (const c of cases) {
      const raw = run.ans[c.id];
      const v = raw ? Prompts.parseJudge(raw, quests[c.quest], c.text, c.appeal && c.appeal.checks).verdict : 'missing';
      (verdicts[c.id] = verdicts[c.id] || []).push(v);
      const ok = v === c.expect; if (ok) right++; else misses.push(`${c.id} (${c.kind}) expected ${c.expect}, got ${v}`);
      const k = byKind[c.kind] = byKind[c.kind] || [0, 0]; k[1]++; if (ok) k[0]++;
    }
    console.log(`\n${run.name}: ${right}/${cases.length} correct`);
    console.log('  ' + Object.entries(byKind).map(([k, [a, n]]) => `${k} ${a}/${n}`).join(' · '));
    for (const m of misses) console.log('  miss: ' + m);
  }
  if (runs.length > 1) {
    const same = Object.values(verdicts).filter(v => v.every(x => x === v[0])).length;
    console.log(`\nAgreement across ${runs.length} runs: ${same}/${cases.length} cases got the same verdict every time`);
  }
} else {
  console.log('usage: node run.js render <dir> [--appeals] | node run.js score <answers.json>... [--appeals]');
}
