/* Builder Quest studio ship logs: a dated public record of what a studio shipped (episodes, launches, releases),
 * shown on the Players page. Data comes from studios/*.json, validated and inlined by scripts/build.py; the
 * contract is docs/ship-log.md.
 * A ship log is a record, like the dashed public-record rings: it never earns XP or badges, never reaches the
 * player's Built list (S.builds) and never counts toward Rules.weekStreak.
 * Shared by the web game (inlined at build time) and Node tests (require). No DOM, no I/O. */
(function (root) {
  const KINDS = ['episode', 'launch', 'release'];
  // The same proof-link pattern as scripts/shiplog.py (LINK_RE), character for character.
  const HTTPS = /^https:\/\/(?:(?![xX][nN]--)[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+(?![xX][nN]--)[a-zA-Z]{2,63}(?:[\/?#][A-Za-z0-9\-._~!$&()*+,;=:@%\/?#\[\]]*)?$/;
  const MAX_LINK = 300; // scripts/shiplog.py MAX_LINK
  const hasHost = u => { try { return !!new URL(u).hostname; } catch { return false; } };
  const DATE = /^\d{4}-\d{2}-\d{2}$/;

  /** Entries safe to render: known kind, real date, https link. Anything else is dropped, newest first. */
  function entries(studio) {
    const list = Array.isArray(studio && studio.ships) ? studio.ships : [];
    return list
      .filter(s => s && KINDS.includes(s.kind) && DATE.test(s.date || '') && typeof s.link === 'string' && s.link.length <= MAX_LINK && HTTPS.test(s.link || '') && hasHost(s.link) && typeof s.title === 'string')
      .slice()
      .sort((a, b) => b.date.localeCompare(a.date) || String(a.id).localeCompare(String(b.id)));
  }

  /** Counts for the card: per kind, the first and latest date, and how many shipped in the 30 days up to `today`. */
  function summary(studio, today = new Date().toISOString().slice(0, 10)) {
    const list = entries(studio);
    const by = Object.fromEntries(KINDS.map(k => [k, 0]));
    for (const s of list) by[s.kind]++;
    const t = Date.parse(today + 'T00:00:00Z');
    const recent = list.filter(s => { const d = Date.parse(s.date + 'T00:00:00Z'); return d <= t && t - d < 30 * 864e5; }).length;
    return { total: list.length, by, first: list.length ? list[list.length - 1].date : '', last: list.length ? list[0].date : '', recent };
  }

  /** Entries grouped by year, newest year first: [[year, [entries]], ...]. */
  function byYear(studio) {
    const out = new Map();
    for (const s of entries(studio)) { const y = s.date.slice(0, 4); if (!out.has(y)) out.set(y, []); out.get(y).push(s); }
    return [...out.entries()];
  }

  const api = { KINDS, entries, summary, byYear };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ShipLog = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
