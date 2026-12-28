/**
 * The side graph: a read-mostly Omnigraph index of who made what, who helped whom, and which guilds play together.
 *
 * Derived data, never a source of truth. `records()` turns a snapshot of the game's public collections into
 * Omnigraph load records; `scripts/graph.py build` loads them into a graph it can drop and rebuild at any time,
 * and nothing is ever written back to the game. Every rule comes from core/rules.js, so the graph counts exactly
 * what the page counts: standing only from real quests, credits only from players who hold the quest's badge,
 * hidden posts, guilds, thanks and asks left out.
 *
 * Privacy: the graph holds ids and structure, plus the public name of each listed guild. No player names, guild
 * lines, captions, notes, links, journals, submissions or ideas go in (AGENTS.md, "Player data"). A guild's key is
 * its founder's id, never the page's guild id, which spells out the guild's name and line.
 *
 * snapshot: {players, square, cheers, guilds, members, thanks, asks: [{id, ...doc}], hidden: {square: {keys}, guilds: {keys}, thanks: {keys}, asks: {keys}}}
 *   Each list is one collection's docs with the doc id as `id`, the same shape the page reads. Any may be missing.
 * opts: {now: ms}
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./rules.js'));
  else root.Graph = factory(root.Rules);
})(typeof self !== 'undefined' ? self : this, function (Rules) {
  'use strict';

  const SCHEMA = [
    'node Player {\n  pid: String @key\n  level: I32\n  badges: I32\n  helped: I32\n  asksUntil: String\n}',
    'node Quest {\n  qid: String @key\n  title: String\n  track: String\n  tier: I32\n  kind: String\n}',
    'node Guild {\n  gid: String @key\n  name: String\n  hosted: I32\n}',
    'node Post {\n  key: String @key\n  at: String\n}',
    'node Credit {\n  cid: String @key\n}',
    'node Need {\n  kind: String @key\n  label: String\n}',
    'edge Earned: Player -> Quest',
    'edge MemberOf: Player -> Guild',
    'edge Founded: Player -> Guild',
    'edge Posted: Player -> Post',
    'edge About: Post -> Quest',
    'edge RemixOf: Post -> Post',
    'edge Cheered: Player -> Post',
    'edge CreditFrom: Credit -> Player',
    'edge CreditTo: Credit -> Player',
    'edge CreditFor: Credit -> Quest',
    'edge Seeks: Player -> Need',
  ].join('\n\n') + '\n';

  const list = v => (Array.isArray(v) ? v.filter(d => d && typeof d.id === 'string' && d.id) : []);
  const keysOf = d => (d && Array.isArray(d.keys) ? d.keys.filter(k => typeof k === 'string') : []);
  const kindOf = q => (q.partner ? 'featured' : q.side ? 'side' : 'ladder');

  function records(snapshot, quests, opts) {
    const now = opts && Number.isFinite(opts.now) ? opts.now : Date.now();
    const snap = snapshot || {};
    const live = quests.filter(q => !q.future);
    const players = list(snap.players);
    const standing = Rules.standing(players, quests);
    const out = [];
    const node = (type, data) => out.push({ type, data });
    const edge = (name, from, to) => out.push({ edge: name, from, to });
    const seen = new Set(); // player ids already written as nodes
    const { credits, helpers } = Rules.helpCredits(list(snap.thanks), players, quests, { now, known: standing.keys(), hidden: keysOf(snap.hidden && snap.hidden.thanks) });
    const hiddenAsks = new Set(keysOf(snap.hidden && snap.hidden.asks));
    const asks = new Map(); // player id -> their current ask
    for (const d of list(snap.asks)) { const a = hiddenAsks.has(d.id) ? null : Rules.askOf(d, { now }); if (a) asks.set(d.id, a); }
    // helped: how many players credited them, under the page's weekly cap. asksUntil: when their ask fades, so a graph
    // built a while ago doesn't show an old ask as current ('' when they aren't asking).
    const player = id => {
      if (seen.has(id)) return;
      seen.add(id);
      const s = standing.get(id), h = helpers.get(id), a = asks.get(id);
      node('Player', { pid: id, level: s ? s.level : 1, badges: s ? s.count : 0, helped: h ? h.count : 0, asksUntil: a ? new Date(a.at + Rules.ASK_DAYS * 86400e3).toISOString() : '' });
    };

    for (const q of live) node('Quest', { qid: q.id, title: q.title, track: q.track, tier: q.tier, kind: kindOf(q) });
    for (const [id, s] of standing) {
      player(id);
      for (const qid of s.quests) edge('Earned', id, qid);
    }

    // Guilds: the same board the page shows, hidden guilds already gone.
    const board = Rules.guildBoard(list(snap.guilds), list(snap.members), players, quests, { now, hidden: keysOf(snap.hidden && snap.hidden.guilds) });
    for (const g of board) {
      const gid = g.hosted ? g.id : g.founder; // a player founds one guild at a time; hosted ids start with "@", player ids never do
      node('Guild', { gid, name: g.name, hosted: g.hosted ? 1 : 0 });
      if (g.founder) { player(g.founder); edge('Founded', g.founder, gid); }
      for (const m of g.members) { player(m); edge('MemberOf', m, gid); }
    }

    // The Square: posts players made about quests they hold, without their captions or links.
    const feed = Rules.squareFeed(list(snap.square), list(snap.cheers), players, quests, { now, hidden: keysOf(snap.hidden && snap.hidden.square) })
      .filter(it => !Number.isNaN(new Date(it.at).getTime())); // a hand-written time no date can hold would stop the build
    const posts = new Set(feed.map(it => it.key));
    for (const it of feed) {
      node('Post', { key: it.key, at: new Date(it.at).toISOString() });
      player(it.by);
      edge('Posted', it.by, it.key);
      edge('About', it.key, it.questId);
      for (const c of it.cheeredBy) { player(c); edge('Cheered', c, it.key); }
    }
    for (const it of feed) if (it.remixOf && posts.has(it.remixOf.key)) edge('RemixOf', it.key, it.remixOf.key);

    // Helped by: one Credit per thanked quest, to every helper the page would show.
    for (const [k, helpers] of credits) {
      const i = k.lastIndexOf(':'), by = k.slice(0, i), qid = k.slice(i + 1);
      node('Credit', { cid: k });
      player(by);
      edge('CreditFrom', k, by);
      edge('CreditFor', k, qid);
      for (const h of helpers) { player(h); edge('CreditTo', k, h); }
    }

    // Looking for: what each player is asking for now. The note and link stay out.
    const needs = new Set();
    for (const [id, a] of asks) {
      player(id);
      for (const k of a.kinds) {
        if (!needs.has(k)) { needs.add(k); node('Need', { kind: k, label: Rules.ASK_KINDS[k] }); }
        edge('Seeks', id, k);
      }
    }

    // Nodes first, then edges, so a loader never meets an edge before both of its ends.
    return out.filter(r => r.type).concat(out.filter(r => r.edge));
  }

  return { SCHEMA, records };
});
