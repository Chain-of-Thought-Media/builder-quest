// Local game state for the MCP connector: quests from the repo, progress in a JSON file.
import { createRequire } from 'node:module';
import { readFileSync, readdirSync, writeFileSync, mkdirSync, existsSync, renameSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
export const Rules = require('../../core/rules.js');
export const Handoff = require('../../core/handoff.js');
export const Suggest = require('../../core/suggest.js');
export const Builds = require('../../core/builds.js');

const HERE = dirname(fileURLToPath(import.meta.url));
export const DEFAULT_QUEST_DIR = join(HERE, '..', '..', 'quests');
export const DEFAULT_PROGRESS = join(process.env.BUILDER_QUEST_HOME || join(homedir(), '.builder-quest'), 'progress.json');
export const CHECK_CACHE = join(process.env.BUILDER_QUEST_HOME || join(homedir(), '.builder-quest'), 'checked-builds.json');
export const DEFAULT_SESSIONS = process.env.BUILDER_QUEST_SESSIONS || '';
export const TRACKS = ['maker', 'writer', 'founder', 'seller', 'show'];
const TRACK_ORDER = Object.fromEntries(TRACKS.map((t, i) => [t, i]));

export function loadQuests(dir = DEFAULT_QUEST_DIR) {
  const out = [];
  for (const sub of readdirSync(dir, { withFileTypes: true })) {
    if (!sub.isDirectory()) continue;
    for (const f of readdirSync(join(dir, sub.name))) {
      if (f.endsWith('.json')) out.push(JSON.parse(readFileSync(join(dir, sub.name, f), 'utf8')));
    }
  }
  return out.sort((a, b) => (!!a.partner - !!b.partner) || (!!a.side - !!b.side) || TRACK_ORDER[a.track] - TRACK_ORDER[b.track] || a.tier - b.tier);
}

export function createGame({ questDir = DEFAULT_QUEST_DIR, progressFile = DEFAULT_PROGRESS, now = () => Date.now() } = {}) {
  const quests = loadQuests(questDir);
  const byId = Object.assign(Object.create(null), Object.fromEntries(quests.map(q => [q.id, q])));

  const readSubs = () => {
    if (!existsSync(progressFile)) return [];
    try { const data = JSON.parse(readFileSync(progressFile, 'utf8')); return Array.isArray(data.subs) ? data.subs : []; }
    catch { throw new Error(`Couldn't read ${progressFile}. Fix or delete it to start fresh.`); }
  };
  const writeSubs = subs => {
    mkdirSync(dirname(progressFile), { recursive: true });
    const tmp = progressFile + '.tmp';
    writeFileSync(tmp, JSON.stringify({ version: 1, subs }, null, 2));
    renameSync(tmp, progressFile);
  };
  const status = (q, done) => done[q.id] ? 'done' : q.future ? 'coming' : Rules.isOpen(q, done, quests) ? 'open' : 'locked';
  const submittable = id => {
    const q = byId[id];
    if (!q) throw new Error(`No quest called "${id}". Use list_quests to see quest ids.`);
    if (q.future) throw new Error(`${q.title} can't be submitted yet: ${q.future}.`);
    return q;
  };

  return {
    quests,
    list({ track, status: want = 'all' } = {}) {
      const { done } = Rules.derive(readSubs(), quests);
      return quests
        .filter(q => !track || q.track === track)
        .map(q => ({ id: q.id, title: q.title, track: q.track, tier: q.tier, badge: q.badge, partner: q.partner, status: status(q, done), xp: q.future ? null : Rules.xpFor(q, 'judged') }))
        .filter(q => want === 'all' || q.status === want);
    },
    get(id) {
      const q = byId[id];
      if (!q) throw new Error(`No quest called "${id}". Use list_quests to see quest ids.`);
      const { done } = Rules.derive(readSubs(), quests);
      return { ...q, status: status(q, done) };
    },
    /** Pack finished work into a handoff code for Ada. Awards nothing: badges come only from Ada's judgment
     * (or, later, a connected proof) in the web game. The submission is kept locally as pending.
     * proof: checkProof results. They travel with the work and award nothing, passed or not. */
    submit(id, { whatYouMade, link = '', agent = '', proof = [] }) {
      const q = submittable(id);
      const code = Handoff.encode({ questId: id, work: whatYouMade, link, agent, proof });
      const subs = readSubs();
      const { done } = Rules.derive(subs, quests);
      const sub = { id: now().toString(36) + Math.random().toString(36).slice(2, 6), questId: id, tier: 'pending', verdict: 'pending', evidence: whatYouMade.slice(0, 4000), link, at: now(), via: 'mcp', ...(proof.length ? { proof } : {}) };
      writeSubs([...subs, sub]);
      return { quest: q, code, status: status(q, done) };
    },
    submittable,
    suggest({ idea = '', mode = 'new' } = {}) {
      const { done } = Rules.derive(readSubs(), quests);
      return Suggest.suggest({ text: idea, mode, quests, done, isOpen: q => Rules.isOpen(q, done, quests) })
        .map(p => ({ ...byId[p.id], why: p.why }));
    },
    profile() {
      const subs = readSubs();
      const d = Rules.derive(subs, quests);
      return { ...d, badges: Object.keys(d.done).map(id => ({ id, badge: byId[id].badge, track: byId[id].track, tier: d.done[id].tier })), secret: [...d.hidden], submissions: subs.length, pending: subs.filter(s => s.verdict === 'pending').length, proven: subs.filter(s => s.verdict === 'pending' && Array.isArray(s.proof) && s.proof.some(p => p && p.ok)).length };
    },
  };
}

/** Read the build log from a folder of dated session logs (sessions/YYYY-MM-DD.md, as a session-closing step
 * writes them). Reads only; awards nothing. since: only builds dated on or after YYYY-MM-DD. */
export function readBuildLog(dir = DEFAULT_SESSIONS, { since = '' } = {}) {
  if (!dir) throw new Error('No session folder. Pass sessions_dir, or set BUILDER_QUEST_SESSIONS to the folder that holds your dated session logs.');
  if (!existsSync(dir)) throw new Error(`No folder at ${dir}.`);
  if (since && !/^\d{4}-\d{2}-\d{2}$/.test(since)) throw new Error('since must be YYYY-MM-DD');
  const all = []; let skipped = 0; let files = 0;
  for (const f of readdirSync(dir).sort()) {
    const m = f.match(/^(\d{4}-\d{2}-\d{2})\.md$/);
    if (!m || (since && m[1] < since)) continue;
    files++;
    const r = Builds.parse(readFileSync(join(dir, f), 'utf8'), m[1]);
    all.push(...r.builds); skipped += r.skipped;
  }
  return { builds: Builds.merge(all), skipped, files };
}
