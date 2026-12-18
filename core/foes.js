/* Builder Quest foes: who guards each ladder quest on the battle map, in words only.
 * One foe per ladder quest, each an obstacle that stops people making things: never a player, a real person, a tool
 * or a featured partner, and side and featured quests have none. Rules.campaign() (core/rules.js) decides each foe's
 * state; the web game draws them (web/src/foes.js) and the connector names them. Nothing here grants anything.
 * Shared by the web game (inlined at build time) and the connector (require). No DOM, no I/O. */
(function (root) {
  const ROSTER = {
    m1: { name: 'The Blank Page', taunt: 'Stare all you like. I’m very good at staying exactly this empty.' },
    m2: { name: 'The Someday Swamp', taunt: 'Why build it today? Sink in. Someday is lovely this time of year.' },
    m3: { name: 'The Busywork Golem', taunt: 'So many chores! Do every one by hand, forever. I insist.' },
    m4: { name: 'The Empty Room', taunt: 'Echo! Echo! Nobody here but me and a very polite cobweb.' },
    w1: { name: 'The Monotone Moth', taunt: 'Every voice the same flat gray. Shh. Gray is so soothing.' },
    w2: { name: 'The Inner Critic', taunt: 'Publish that? I’d fix line two first. And line one. And the title.' },
    w3: { name: 'The Unsent Ghost', taunt: 'Keep it in the drafts folder with me. It’s ever so cozy in here.' },
    w4: { name: 'The Crickets', taunt: 'Chirp. That’s it. That’s the whole audience so far.' },
    f1: { name: 'The Jargon Fog', taunt: 'Leverage synergies to empower paradigms! Clear as fog, isn’t it?' },
    f2: { name: 'The Mirage', taunt: 'Everyone wants it, trust me! No need to go and ask anyone.' },
    f3: { name: 'The Dread of No', taunt: 'What if they say no? Better never ask. Better never ask anything.' },
    f4: { name: 'The Paper Kraken', taunt: 'Fill in form 7B. Then 7C. Oops, I lost 7B. Shall we start again?' },
    s1: { name: 'The Invisible Stall', taunt: 'No sign, no button. Nobody will ever find us here. Lovely and quiet.' },
    s2: { name: 'The Underpricer', taunt: 'Charge nothing! Or a penny. Or say sorry and pay them instead.' },
    s3: { name: 'The Stranger’s Shrug', taunt: 'Buy it? I don’t even know what it is. Shrug. Ask someone else?' },
    s4: { name: 'The Once-Only Ghost', taunt: 'Lovely shop! Bought one thing. Never coming back. Toodle-oo!' },
    x1: { name: 'Stage Fright', taunt: 'What if they look at it? With their eyes? Quick, behind the curtain!' },
    x2: { name: 'The Perfectionist', taunt: 'Post it? There’s a speck on it. Polish it for another year or two.' },
    x3: { name: 'The Zombie Project', taunt: 'Plaaans... You can’t stop me. I’m nearly done, honest!' },
    x4: { name: 'The Hush', taunt: 'Shhh. Make wonderful things, by all means. Just keep them very quiet.' },
  };
  const has = id => typeof id === 'string' && Object.prototype.hasOwnProperty.call(ROSTER, id);
  const VIEW = Object.create(null);

  /** {id, name, taunt} for a ladder quest's foe, or null for any other id. */
  function of(id) {
    if (!has(id)) return null;
    return VIEW[id] || (VIEW[id] = Object.freeze({ id, name: ROSTER[id].name, taunt: ROSTER[id].taunt }));
  }
  const ids = () => Object.keys(ROSTER);

  const api = { of, ids };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FoeRoster = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
