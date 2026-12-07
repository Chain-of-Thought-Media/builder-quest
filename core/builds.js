/* Builder Quest build log: things a player (or their agents) shipped, each with a link that proves it.
 * A build is a record, not a claim on a badge: nothing here awards a badge or XP (no badge on the player's
 * word alone, AGENTS.md). A build that fits a quest still goes to Ada through submit_work.
 *
 * Where builds come from: a session log's "### Built" section, one line per build:
 *   - <https link> · <state> · <how> · <title>
 * state: merged | opened | released | published. how: autonomous (an agent built it on its own) | paired.
 * A session-closing step writes these lines; the connector reads them (build_log) and packs them into a
 * build-log code ("BQB1." + base64url(JSON {b: [[link, state, how, title, date, at?], ...]})) for the web game.
 * at is set only when the connector's proof check found the build on GitHub, made by the player's own account
 * (mcp/src/verify.js): it is when GitHub says it happened, and only builds with it count toward the weekly streak
 * (Rules.weekStreak). Like every pass in a client-side game, a hand-made code could fake it; the hosted connector
 * (issue #3) is what will make the check server-side.
 * Shared by the web game (inlined at build time) and the connector (require). No DOM, no I/O. */
(function (root) {
  const PREFIX = 'BQB1.';
  const STATES = ['merged', 'opened', 'released', 'published'];
  const HOW = ['autonomous', 'paired'];
  const MAX_LINK = 300, MAX_TITLE = 120, MAX_PER_CODE = 60, MAX_CODE = 24000;
  const SEP = ' · ';
  const HTTPS = /^https:\/\/[^\s<>"'`]+$/;
  const DATE = /^\d{4}-\d{2}-\d{2}$/;
  const RANK = { opened: 0, merged: 1, released: 1, published: 1 };
  const cut = (s, n) => Array.from(s).slice(0, n).join('');
  const clean = s => String(s || '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();

  /** What the link points at, read from the URL alone. */
  function kindOf(link) {
    let u; try { u = new URL(link); } catch { return 'link'; }
    if (u.hostname === 'github.com') {
      const p = u.pathname.split('/').filter(Boolean);
      if (p[2] === 'pull' && /^\d+$/.test(p[3] || '')) return 'pr';
      if (p[2] === 'commit') return 'commit';
      if (p[2] === 'releases') return 'release';
      return 'repo';
    }
    if (u.hostname === 'claude.ai' && /\/artifact\//.test(u.pathname)) return 'page';
    return 'link';
  }

  /** owner/repo for a GitHub link, else the host. */
  function whereOf(link) {
    let u; try { u = new URL(link); } catch { return ''; }
    if (u.hostname === 'github.com') return u.pathname.split('/').filter(Boolean).slice(0, 2).join('/');
    return u.hostname;
  }

  /** Check one build and normalise it. Throws with a message an agent can act on. */
  function check({ link, state, how, title, date = '', at }) {
    const l = String(link || '').trim();
    if (!HTTPS.test(l)) throw new Error('A build needs its proof link, starting with https://');
    if (Array.from(l).length > MAX_LINK) throw new Error('That link is too long to log.');
    if (!STATES.includes(state)) throw new Error(`state must be one of: ${STATES.join(', ')}`);
    if (!HOW.includes(how)) throw new Error(`how must be one of: ${HOW.join(', ')}`);
    const t = cut(clean(title), MAX_TITLE);
    if (t.length < 3) throw new Error('Give the build a short title.');
    if (date && !DATE.test(date)) throw new Error('date must be YYYY-MM-DD');
    const v = { link: l, state, how, title: t, date, kind: kindOf(l), where: whereOf(l) };
    if (Number.isFinite(at) && at > 0) v.at = Math.round(at);
    return v;
  }

  /** The line for a session log's "### Built" section. */
  function line(b) {
    const v = check(b);
    return `- ${v.link}${SEP}${v.state}${SEP}${v.how}${SEP}${v.title}`;
  }

  /** Read every "### Built" section in one session log. Returns {builds, skipped}: skipped counts lines
   * under a Built heading that don't match the format, so a writer can see what was dropped. */
  function parse(text, date = '') {
    // A block that never closes would hide everything after it, real builds included. When one is left open at
    // the end, read it as plain text and look again: at worst an example is imported, never a build lost.
    // Past 50 such blocks, stop looking for blocks at all (as before fences were read), so a hostile log stays fast.
    const lines = String(text || '').split(/\r?\n/); const ignore = new Set();
    for (;;) {
      const r = scan(lines, date, ignore.size >= 50 ? null : ignore);
      if (r.open < 0) return { builds: r.builds, skipped: r.skipped };
      ignore.add(r.open);
    }
  }

  const FENCE = /^(`{3,}|~{3,})([^]*)$/; // [^] also takes U+2028, which a line can hold
  const cols = s => { let c = 0; for (const ch of s) c = ch === '\t' ? c + 4 - (c % 4) : c + 1; return c; };
  /** The end of a CommonMark HTML block that holds raw text (comments, pre, script, style, textarea, <?...?>,
   * <!DOCTYPE...>, CDATA), or null. */
  function htmlEnd(s) {
    const t = s.match(/^<(pre|script|style|textarea)(?=[ \t\f\v>]|$)/i); // CommonMark whitespace, not \s (no U+00A0)
    if (t) return { re: /<\/(pre|script|style|textarea)>/i, from: t[0].length };
    if (s.startsWith('<!--')) return { re: /-->/, from: 4 };
    if (s.startsWith('<?')) return { re: /\?>/, from: 2 }; // types 3-5: processing instruction, CDATA, declaration
    if (s.startsWith('<![CDATA[')) return { re: /\]\]>/, from: 9 };
    return /^<![A-Za-z]/.test(s) ? { re: />/, from: 3 } : null;
  }
  /** CommonMark HTML block type 6 (div, details, table...): raw HTML up to the next blank line. */
  const BLOCK6 = /^<\/?(address|article|aside|base|basefont|blockquote|body|caption|center|col|colgroup|dd|details|dialog|dir|div|dl|dt|fieldset|figcaption|figure|footer|form|frame|frameset|h[1-6]|head|header|hr|html|iframe|legend|li|link|main|menu|menuitem|nav|noframes|ol|optgroup|option|p|param|search|section|summary|table|tbody|td|tfoot|th|thead|title|tr|track|ul)(?=[ \t\f\v>]|\/>|$)/i;
  /** CommonMark HTML block type 7: a line holding only one complete open or closing tag (<span>, </pre>). Raw HTML up
   * to the next blank line, like type 6, but it can't interrupt a paragraph. */
  const ATTR = `[ \\t]+[A-Za-z_:][A-Za-z0-9_.:-]*(?:[ \\t]*=[ \\t]*(?:[^ \\t"'=<>\`]+|'[^']*'|"[^"]*"))?`;
  const BLOCK7 = new RegExp(`^(?:<[A-Za-z][A-Za-z0-9-]*(?:${ATTR})*[ \\t]*\\/?>|<\\/[A-Za-z][A-Za-z0-9-]*[ \\t]*>)[ \\t]*$`);
  const BREAK = /^([-*_])[ \t]*(\1[ \t]*){2,}$/;
  // A link reference definition on one line: [label] (no unescaped brackets, not blank): destination, then at most a title ("t", 't' or (t)). An escape
  // takes any character but a line ending (U+2028/U+2029 are text). A bare destination has no control characters
  // and balanced parentheses, which a pattern can't check, so linkDef does.
  const LINKDEF = /^\[((?:[^[\]\\\r\n]|\\[^\r\n])+)\]:[ \t]*(?:<(?:[^<>\\\r\n]|\\[^\r\n])*>|([^\s<]\S*))(?:[ \t]+(?:"(?:[^"\\\r]|\\[^\r\n])*"|'(?:[^'\\\r]|\\[^\r\n])*'|\((?:[^()\\\r]|\\[^\r\n])*\)))?[ \t]*$/;
  const linkDef = s => {
    const m = LINKDEF.exec(s); if (!m || !/\S/.test(m[1]) || m[1].length > 999) return false; // a label: a non-space, at most 999 characters
    if (m[2] === undefined) return true; // an <...> destination
    if (/[\x00-\x1f\x7f]/.test(m[2])) return false;
    let depth = 0;
    for (let i = 0; i < m[2].length; i++) {
      const c = m[2][i];
      if (c === '\\') i++; else if (c === '(') depth++; else if (c === ')' && --depth < 0) return false;
    }
    return depth === 0;
  };
  /** Does this text start a block that can interrupt a paragraph? (Otherwise it continues the paragraph.) */
  const isFence = s => { const f = s.match(FENCE); return !!f && !(f[1][0] === '`' && f[2].includes('`')); }; // ```x``` is inline code
  const STARTS = s => isFence(s) || /^([-*+]|\d{1,9}[.)])([ \t]|$)/.test(s) || /^>/.test(s) || /^#{1,6}([ \t]|$)/.test(s) ||
    BREAK.test(s) || !!htmlEnd(s) || BLOCK6.test(s);

  function scan(lines, date, ignore) {
    const builds = []; let skipped = 0; let inBuilt = false;
    // Code fences hold examples, not builds: skip the rows inside one. CommonMark: a fence
    // may be indented up to three columns past its container (the page, or a list item's text, and items nest);
    // a list marker can open a fence on its own line; a tab moves to the next multiple of four; "- - -" is a
    // break, not an item; a backtick fence's info has no backtick; only spaces and tabs may follow a closing
    // marker; and a fence inside a list item ends when the item does (a line indented less than its text).
    // HTML comments and pre/script/style/textarea blocks are skipped the same way, so a marker in one is not a fence.
    // In a div/details/table-style block, or a line holding one lone tag (each to the next blank line), no fence,
    // comment or list item opens, but build lines in it are still read, as before blocks were read.
    // Paragraphs are followed only as far as they decide block bounds: a line that only continues one ("lazy", even
    // unindented) stays in its list item; a lone tag line, an ordered list not starting at 1, or an empty item can't
    // interrupt one; "=====" or "-----" under one ends it. Not modelled: block quotes, beyond what ends a paragraph; link definitions over several lines.
    // Checked against commonmark.js on generated logs: no build that main imports and CommonMark shows as text under
    // a Built heading is hidden here.
    let fence = ''; let html = null; let fenceBase = 0; let open = -1; let raw6 = false; let raw6Base = 0;
    let para = false; // the line before was paragraph text
    let paraQuote = false; // that paragraph is quoted: a line outside the quote can't underline it
    let paraDefs = false; // it holds only link definitions ("[x]: url"), which can't be underlined either
    const items = []; // the text columns of the open list items, outermost first
    const top = () => (items.length ? items[items.length - 1] : 0);
    for (let i = 0; i < lines.length; i++) {
      const raw = lines[i];
      // The Built section is read as before blocks were: any unindented "#" line starts or ends it, even one inside a
      // block. Reading headings the CommonMark way only ever moved section bounds in ways that could hide a build.
      const mh = raw.match(/^(#{1,6})\s+(.*)$/); if (mh) inBuilt = /^built\b/i.test(mh[2].trim());
      const lead = raw.match(/^[ \t]*/)[0]; const ind = cols(lead); const body = raw.slice(lead.length);
      const blank = !body; // CommonMark: blank means only spaces and tabs (not U+2028 or a no-break space)
      if ((fence || html) && !blank && ind < fenceBase) { fence = ''; html = null; } // its list item has ended
      if (fence) {
        const f = body.match(FENCE);
        if (f && ind - fenceBase <= 3 && f[1][0] === fence[0] && f[1].length >= fence.length && /^[ \t]*$/.test(f[2])) fence = '';
        para = false; continue;
      }
      if (html) { if (html.test(raw)) html = null; para = false; continue; }
      if (blank || ind < raw6Base) raw6 = false; // a blank line ends it, and so does the end of its list item
      const wasPara = para; para = false;
      // A line that only continues the paragraph before it ("lazy") stays in that paragraph's list item.
      const host = items.filter(c => c <= ind).pop() || 0; // the container the line would land in if it ended the item
      const lazy = wasPara && !blank && ind < top() && !(ind - host < 4 && STARTS(body));
      const inPara = wasPara && ind >= top(); // still inside the paragraph's own container
      // "=====" or "-----" under a paragraph ends it (a setext heading; it doesn't change the Built section, as on main).
      const underline = inPara && !paraQuote && !paraDefs && !blank && ind - top() < 4 && /^(=+|-+)[ \t]*$/.test(body);
      if (!blank && !lazy) while (items.length && ind < top()) items.pop();
      // Open the list items this line starts ("- 1. text" opens two), then look at what follows them.
      let pre = lead; let rest = body; let col = ind;
      while (!blank && !raw6 && !lazy && col - top() <= 3 && !BREAK.test(rest)) {
        const li = rest.match(/^([-*+]|\d{1,9}[.)])([ \t]+|$)/);
        if (!li) break;
        const mark = cols(pre + li[1]); const pad = cols(pre + li[0]) - mark; const empty = !rest.slice(li[0].length).trim();
        // A list can interrupt a paragraph (in its own container) only with a non-empty item, and an ordered one only from 1.
        if (pre === lead && inPara && (empty || (/^\d/.test(li[1]) && parseInt(li[1], 10) !== 1))) break;
        items.push(mark + (empty || pad > 4 ? 1 : pad));
        if (!empty && pad > 4) { rest = ''; break; } // the item's text is indented code, not a fence
        pre += li[0]; rest = rest.slice(li[0].length); col = mark + pad;
      }
      const f = rest.match(FENCE); const near = !!ignore && !raw6 && !lazy && col - top() <= 3 && !ignore.has(i);
      if (f && near && !(f[1][0] === '`' && f[2].includes('`'))) { fence = f[1]; fenceBase = top(); open = i; continue; }
      const hb = near ? htmlEnd(rest) : null;
      if (hb) { if (!hb.re.test(rest.slice(hb.from))) { html = hb.re; fenceBase = top(); open = i; } continue; }
      // A lone tag line can't interrupt a paragraph (on a list marker's line there is none to interrupt).
      if (near && (BLOCK6.test(rest) || ((!wasPara || pre !== lead) && BLOCK7.test(rest)))) { raw6 = true; raw6Base = top(); }
      // Paragraph text: a lazy line; otherwise not blank (a no-break space is text), not raw HTML, and, where it could
      // start a block (under four columns in), not a break, a heading or a quoted line that opens a block. Indented
      // code can't start inside a paragraph, so a line four columns in continues one.
      const blockAt = col - top() < 4;
      para = lazy || !raw6 && !!rest && !underline && (wasPara || blockAt) && !(blockAt && (BREAK.test(rest) ||
        /^#{1,6}([ \t]|$)/.test(rest) || (rest[0] === '>' && STARTS(rest.replace(/^>[ \t]?/, '')))));
      // A new paragraph starts after a non-paragraph line, on a list marker's line, or where a quote interrupts one.
      if (para && (!wasPara || pre !== lead || (rest[0] === '>' && !paraQuote))) { paraQuote = rest[0] === '>'; paraDefs = linkDef(rest); }
      else if (para) paraDefs = paraDefs && linkDef(rest);
      if (!inBuilt || mh || !raw.trim()) continue;
      const m = raw.match(/^\s*[-*]\s+(\S+)\s+·\s+(\S+)\s+·\s+(\S+)\s+·\s+(.+)$/);
      if (!m) { skipped++; continue; }
      try { builds.push(check({ link: m[1], state: m[2].toLowerCase(), how: m[3].toLowerCase(), title: m[4], date })); }
      catch { skipped++; }
    }
    return { builds, skipped, open: fence || html ? open : -1 };
  }

  /** One entry per link: a later or more finished state (merged over opened) wins, keeping the first date. */
  function merge(list) {
    const by = new Map();
    for (const b of list) {
      const old = by.get(b.link);
      if (!old) { by.set(b.link, { ...b, first: b.date }); continue; }
      const better = RANK[b.state] > RANK[old.state] || (RANK[b.state] === RANK[old.state] && b.date >= old.date);
      const first = [old.first, b.date].filter(Boolean).sort()[0] || '';
      const win = better ? { ...b, first } : { ...old, first }; const lose = better ? old : b;
      if (!Number.isFinite(win.at) && Number.isFinite(lose.at)) win.at = lose.at; // keep the GitHub check
      by.set(b.link, win);
    }
    return [...by.values()].sort((a, b) => (b.date || '').localeCompare(a.date || '') || a.title.localeCompare(b.title));
  }

  function toB64url(str) {
    const bytes = new TextEncoder().encode(str); let bin = '';
    for (const b of bytes) bin += String.fromCharCode(b);
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function fromB64url(s) {
    const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
    return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(bin, c => c.charCodeAt(0)));
  }

  /** Pack builds into as few codes as fit (each at most MAX_PER_CODE builds and MAX_CODE characters). */
  function encode(builds) {
    const rows = builds.map(b => { const v = check(b); return v.at ? [v.link, v.state, v.how, v.title, v.date, v.at] : [v.link, v.state, v.how, v.title, v.date]; });
    const codes = []; let batch = [];
    const pack = rs => PREFIX + toB64url(JSON.stringify({ b: rs }));
    for (const r of rows) {
      const next = [...batch, r];
      if (batch.length && (next.length > MAX_PER_CODE || pack(next).length > MAX_CODE)) { codes.push(pack(batch)); batch = [r]; }
      else batch = next;
    }
    if (batch.length) codes.push(pack(batch));
    return codes;
  }

  /** Find and unpack every build-log code in pasted text. Bad rows are dropped; never throws. */
  function decode(text) {
    const out = [];
    for (const m of String(text || '').match(/BQB1\.[A-Za-z0-9_-]+/g) || []) {
      if (m.length > MAX_CODE) continue;
      try {
        const v = JSON.parse(fromB64url(m.slice(PREFIX.length)));
        if (!v || typeof v !== 'object' || !Array.isArray(v.b)) continue;
        for (const r of v.b.slice(0, MAX_PER_CODE)) {
          if (!Array.isArray(r)) continue;
          try { out.push(check({ link: r[0], state: r[1], how: r[2], title: r[3], date: typeof r[4] === 'string' ? r[4] : '', at: typeof r[5] === 'number' ? r[5] : undefined })); } catch {}
        }
      } catch {}
    }
    return merge(out);
  }

  const api = { PREFIX, STATES, HOW, kindOf, whereOf, check, line, parse, merge, encode, decode };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Builds = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
