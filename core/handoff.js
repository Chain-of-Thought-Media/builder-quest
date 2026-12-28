/* Builder Quest handoff codes: how work made with your own agent reaches Ada.
 * The connector can't award badges (no badge on the player's word alone, docs/vision.md), so it packs the
 * work into a code the player pastes into the web game, where Ada judges it like any other submission.
 * Shared by the web game (inlined at build time) and the connector (require). No DOM, no I/O.
 * Format: "BQ1." + base64url(JSON {q: quest id, w: the work, l: optional https link, a: optional agent name}). */
(function (root) {
  const PREFIX = 'BQ1.';
  // Worst case (limits count code points): 4000 four-byte emoji + a 300-character link + 60 emoji for the agent,
  // as JSON then base64, is about 22.5K. encode() refuses anything longer than MAX_CODE, so the two ends agree.
  const MAX_WORK = 4000, MAX_LINK = 300, MAX_AGENT = 60, MAX_CODE = 24000;
  const QID = /^[a-z0-9-]{1,40}$/;
  // Cut by code points, not UTF-16 units, so an emoji at the limit is never split into a lone surrogate.
  const cut = (s, n) => Array.from(s).slice(0, n).join('');
  const HTTPS = /^https:\/\/[^\s<>"']+$/;

  function toB64url(str) {
    const bytes = new TextEncoder().encode(str); let bin = '';
    for (const b of bytes) bin += String.fromCharCode(b);
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function fromB64url(s) {
    const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
    return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(bin, c => c.charCodeAt(0)));
  }

  /** Pack work for one quest. Throws with a player-facing message if something is wrong. */
  function encode({ questId, work, link = '', agent = '' }) {
    if (!QID.test(String(questId || ''))) throw new Error('That quest id doesn’t look right.');
    const w = String(work || '').trim();
    if (w.length < 15) throw new Error('Describe the work in a few sentences: Ada judges what the code carries.');
    const l = String(link || '').trim();
    if (l && !HTTPS.test(l)) throw new Error('Links need to start with https://');
    if (Array.from(l).length > MAX_LINK) throw new Error('That link is too long. Use a shorter one.'); // a cut URL is a broken URL
    const body = { q: questId, w: cut(w, MAX_WORK) };
    if (l) body.l = l;
    const a = cut(String(agent || '').trim(), MAX_AGENT); if (a) body.a = a;
    const code = PREFIX + toB64url(JSON.stringify(body));
    if (code.length > MAX_CODE) throw new Error('That\u2019s too long for one code. Trim the description and send the rest as a link.');
    return code;
  }

  /** Find and unpack a code in pasted text. Returns {questId, work, link, agent} or null. Never throws. */
  function decode(text) {
    const m = String(text || '').match(/BQ1\.[A-Za-z0-9_-]+/);
    if (!m || m[0].length > MAX_CODE) return null;
    try {
      const v = JSON.parse(fromB64url(m[0].slice(PREFIX.length)));
      if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
      if (typeof v.q !== 'string' || !QID.test(v.q) || typeof v.w !== 'string' || !v.w.trim()) return null;
      const link = typeof v.l === 'string' && HTTPS.test(v.l) && Array.from(v.l).length <= MAX_LINK ? v.l : '';
      const agent = typeof v.a === 'string' ? cut(v.a, MAX_AGENT) : '';
      return { questId: v.q, work: cut(v.w, MAX_WORK), link, agent };
    } catch { return null; }
  }

  /** The other direction: Ada's verdict as plain text the player pastes back to their own agent,
   * so the agent can coach the fix. Any assistant can read it; nothing in it awards or changes anything.
   * q: the quest. r: {verdict, checks, feedback}. Ada's words are quoted as hers, for context.
   * A check is true (met) or false (missed), shown as [x] or [ ]; anything else (null, or no check at all) means her
   * answer didn't settle that item, shown as [?] and not counted as missing. */
  function feedbackPrompt(q, r) {
    const mark = i => { const c = r && Array.isArray(r.checks) ? r.checks[i] : undefined; return c === true ? 'x' : c === false ? ' ' : '?'; };
    const pass = !!(r && r.verdict === 'pass');
    const rubric = Array.isArray(q.rubric) ? q.rubric : [];
    const missing = rubric.filter((_, i) => mark(i) === ' ').length;
    const unsure = rubric.some((_, i) => mark(i) === '?');
    return [
      `Builder Quest: Ada, the judge, read my work for "${q.title}" (quest id ${q.id}).`,
      `Verdict: ${pass ? 'PASSED' : 'NOT YET'}`,
      `\nHer checklist:\n${rubric.map((item, i) => `- [${mark(i)}] ${item}`).join('\n')}${unsure ? '\n([?] means Ada didn’t settle that item; her note below says what she wants.)' : ''}`,
      `\nWhat Ada said:\n${cut(String((r && r.feedback) || '(no note)'), 600)}`,
      pass
        ? '\nI passed. Help me pick what to build next: if you have the Builder Quest connector, call suggest_quests or list_quests with status "open". Keep coaching me rather than doing the work.'
        : `\nHelp me finish ${missing === 1 ? 'the missing item' : missing ? `the ${missing} missing items` : 'what Ada asked for'} myself: ask me questions and give feedback, but don't do the work for me. When it's ready, pack the updated work with submit_work (quest id ${q.id}) so I can paste the new code and send it back to Ada.`,
    ].join('\n');
  }

  const api = { PREFIX, encode, decode, feedbackPrompt };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Handoff = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
