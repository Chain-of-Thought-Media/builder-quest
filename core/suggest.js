/* Builder Quest quest suggestions: "What do you want to build today?"
 * Turns a few words from the player (or nothing at all) into up to three open quests to start with.
 * Instant and offline: it needs no model, so it works on a plain-file copy and inside the connector.
 * Ada's coaching (core/prompts.js) goes deeper when the player wants it; this is the first nudge.
 * Shared by the web game (inlined at build time) and the connector (require). No DOM, no I/O. */
(function (root) {
  // Each topic: words that signal it, quests it points straight at (ids), and tracks it leans toward.
  // Featured quests (the `partner` field) are only ever suggested by id, never by track, so a commercial tie is never the default.
  // A topic's `weight` lifts its ids; its `unless` test drops them just under a plain match when the player's other words mean something else.
  const SONG = ['song', 'songs', 'music', 'anthem', 'jingle', 'lyrics'];
  const TOPICS = [
    { words: ['app', 'apps', 'tool', 'tools', 'website', 'site', 'webpage', 'page', 'software', 'code', 'coding', 'bot', 'agent', 'extension', 'automation', 'automate', 'dashboard', 'prototype', 'plugin'], ids: ['sq-postcard'], tracks: ['maker'] },
    { words: ['chatgpt', 'claude', 'gemini', 'llm', 'llms', 'models', 'compare'], ids: ['sq-taste'], tracks: [] },
    { words: ['game', 'games', 'puzzle', 'arcade'], ids: [], tracks: ['maker'] },
    { words: SONG, ids: ['p-suno'], tracks: [] },
    { words: ['voice', 'radio', 'mascot', 'audio', 'voiceover'], ids: ['p-elevenlabs'], tracks: [] },
    { words: ['write', 'writing', 'writer', 'poem', 'poems', 'poetry', 'story', 'stories', 'book', 'blog', 'essay', 'essays', 'novel', 'fiction', 'journal'], ids: ['w1'], tracks: ['writer'] },
    // Outranks the plain writing words beside it, but "a bedtime song" is a song first.
    { words: ['bedtime'], ids: ['sq-bedtime'], tracks: [], weight: 20, unless: said => SONG.some(w => said.has(w)) && !said.has('story') && !said.has('stories') },
    { words: ['newsletter', 'beehiiv', 'readers', 'subscribers'], ids: ['w3', 'p-substack'], tracks: ['writer'] },
    // A featured tool named outright points at its own quest, ahead of however many generic words come with it (a weight no stack of topics can reach).
    { words: ['substack'], ids: ['p-substack'], tracks: [], weight: 100 },
    { words: ['lovable'], ids: ['p-lovable'], tracks: [], weight: 100 },
    { words: ['suno'], ids: ['p-suno'], tracks: [], weight: 100 },
    { words: ['elevenlabs'], ids: ['p-elevenlabs'], tracks: [], weight: 100 },
    { words: ['business', 'startup', 'company', 'founder', 'customer', 'customers', 'hustle', 'product', 'saas', 'client', 'clients', 'consulting', 'agency', 'freelance'], ids: ['f1'], tracks: ['founder'] },
    { words: ['competitor', 'competitors', 'competition', 'rivals'], ids: ['sq-rivals'], tracks: [], weight: 20 }, // outranks the plain business words beside it
    { words: ['sell', 'selling', 'shop', 'store', 'price', 'pricing', 'etsy', 'merch', 'sales', 'revenue', 'gumroad', 'shopify'], ids: ['s1'], tracks: ['seller'] },
    { words: ['channel', 'youtube', 'podcast', 'video', 'videos', 'tiktok', 'instagram', 'linkedin', 'audience', 'followers', 'social', 'media', 'creator', 'stream', 'streaming', 'brand'], ids: ['x2', 'x1'], tracks: ['show'] },
    { words: ['recipe', 'recipes', 'cook', 'cooking', 'food', 'bake', 'baking', 'kitchen'], ids: ['sq-recipe'], tracks: [] },
    { words: ['menu', 'menus', 'cafe', 'restaurant', 'bakery', 'stall'], ids: ['sq-menu'], tracks: [], weight: 20 }, // outranks the plain shop and food words beside it
    { words: ['garden', 'gardening', 'plant', 'plants', 'farm', 'farming'], ids: ['sq-garden'], tracks: [] },
    { words: ['name', 'naming', 'rename'], ids: ['sq-name', 'm1'], tracks: [] },
    // Side quests that make exactly what the player named. The weight lifts each over the broad topics that tend to
    // come with it ("an FAQ for my shop"), so only words that name the thing itself belong here.
    { words: ['auction', 'auctions'], ids: ['sq-auction'], tracks: [], weight: 20 },
    { words: ['faq', 'faqs', 'helpdesk'], ids: ['sq-faq'], tracks: [], weight: 20 },
    { words: ['onboarding'], ids: ['sq-welcome'], tracks: [], weight: 20 },
    { words: ['demo', 'demos', 'walkthrough'], ids: ['sq-demo'], tracks: [], weight: 20 },
    { words: ['capsule', 'resolutions'], ids: ['sq-capsule'], tracks: [], weight: 20 },
    { words: ['risks', 'premortem'], ids: ['sq-premortem'], tracks: [], weight: 20 },
    { words: ['mvp', 'simplify'], ids: ['sq-whittle'], tracks: [], weight: 20 },
    { words: ['network', 'networking', 'intro', 'introduction', 'introductions', 'cofounder', 'mentor', 'investor', 'investors'], ids: [], tracks: ['founder'] },
    { words: ['map', 'world', 'island', 'fantasy', 'dnd'], ids: ['sq-map', 'w1'], tracks: [] },
    { words: ['gift', 'friend', 'family', 'mom', 'dad', 'partner', 'birthday'], ids: ['sq-gift', 'sq-thanks'], tracks: [] },
  ];
  // "Grow something I have": quests that put an existing thing in front of people.
  const GROW = { ids: ['x1', 'x2', 's2', 'f2', 'sq-name'], why: 'Good for something you already have' };
  // Small first wins: done in minutes, no idea needed (docs/vision.md). Only quests a beginner finishes alone, with
  // nothing to build or host: no link to a published page.
  const STARTERS = ['m1', 'w1', 'f1', 'sq-map', 'sq-thanks'];
  const MODES = ['new', 'grow', 'unsure'];

  const words = text => String(text || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[’']/g, '').match(/[a-z0-9&]+/g) || [];

  /** Up to `max` open quests for what the player wants to build today.
   * text: anything they typed (may be empty). mode: 'new', 'grow' or 'unsure'.
   * done: {questId: truthy} for finished quests. isOpen(q): whether the quest is playable now.
   * Returns [{id, why}] best first; any slots left over go to small starter quests. */
  function suggest({ text = '', mode = 'new', quests = [], done = {}, isOpen = () => true, max = 3 } = {}) {
    const byId = Object.fromEntries(quests.map(q => [q.id, q]));
    const playable = q => q && !q.future && !done[q.id] && isOpen(q);
    const score = new Map(); const why = new Map();
    const add = (id, n, reason) => {
      if (!playable(byId[id])) return;
      score.set(id, (score.get(id) || 0) + n);
      if (!why.has(id) && reason) why.set(id, reason);
    };
    const said = new Set(words(text));
    for (const t of TOPICS) {
      const hit = t.words.find(w => said.has(w));
      if (!hit) continue;
      const reason = `Fits “${hit}”`;
      const weight = t.unless && t.unless(said) ? 3 : t.weight || 4;
      t.ids.forEach((id, i) => add(id, weight - i * 0.5, reason));
      // A track only lends its ladder quests: side quests are picked by name, so a loose fit never fills a slot.
      for (const q of quests) if (!q.partner && !q.side && t.tracks.includes(q.track)) add(q.id, 2 - (q.tier - 1) * 0.25, reason);
    }
    if (mode === 'grow') GROW.ids.forEach((id, i) => add(id, 3 - i * 0.25, GROW.why));
    const order = Object.fromEntries(quests.map((q, i) => [q.id, i]));
    const picks = [...score.entries()]
      .sort((a, b) => b[1] - a[1] || byId[a[0]].tier - byId[b[0]].tier || order[a[0]] - order[b[0]])
      .slice(0, max)
      .map(([id]) => ({ id, why: why.get(id) || '' }));
    // Fewer good fits than slots: fill with small first wins, labelled as such rather than as a match.
    for (const id of STARTERS) {
      if (picks.length >= max) break;
      if (playable(byId[id]) && !picks.some(p => p.id === id)) picks.push({ id, why: 'A quick first win' });
    }
    return picks;
  }

  const api = { MODES, STARTERS, suggest };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Suggest = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
