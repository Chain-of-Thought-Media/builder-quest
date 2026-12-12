// Builder Quest's own-site runtime: defines window.claude.use for the same game file the artifact serves,
// answering 'user', 'db' and 'downloads' from our server. 'sample' is not offered: Ada runs on the server,
// reached through window.BQHost.ada, so the page can never send a prompt of its own to our API key.
(() => {
  const clone = v => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
  const freeze = v => { if (v && typeof v === 'object') { Object.freeze(v); for (const k of Object.keys(v)) freeze(v[k]); } return v; };
  // The player this page was loaded for. Every call names them, so a tab left open after someone else signs in on
  // another tab is turned away (409) and reloads as the new player, instead of mixing two players on one screen.
  let uid = null;
  async function call(method, url, body) {
    // Nothing goes out before the page knows whose it is, so no call can act for whoever signed in since.
    if (!uid && url !== '/api/me') await meOnce();
    const headers = { 'x-bq': '1' };
    if (uid) headers['x-bq-uid'] = uid;
    if (body !== undefined) headers['content-type'] = 'application/json';
    const res = await fetch(url, { method, credentials: 'same-origin', headers, body: body === undefined ? undefined : JSON.stringify(body) });
    const data = await res.json().catch(() => ({}));
    if (res.status === 401) { location.assign('/'); }
    if (res.status === 409 && data.code === 'account_changed') { location.reload(); }
    if (!res.ok) throw Object.assign(new Error(data.message || 'Request failed'), { code: data.code || 'error', status: res.status });
    return data;
  }

  const docSnap = (id, exists, value) => { const v = freeze(clone(value)); return { id, exists: !!exists, metadata: { fromCache: false }, data: () => (exists ? v : undefined) }; };
  const lastSeg = p => p.split('/').pop();
  // A collection's snapshot, the same from get and from onSnapshot.
  const colSnap = docs => ({ docs: docs.map(d => docSnap(d.id, true, d.value)), empty: !docs.length, size: docs.length, metadata: { fromCache: false } });

  // Subscriptions are polled: one request for all of them, every few seconds while the tab is visible,
  // and straight after this page saves something.
  const subs = new Map(); let nextId = 1, timer = null, polling = null, again = false;
  async function poll() {
    if (polling) { again = true; return polling; }
    polling = (async () => {
      do {
        again = false;
        if (!subs.size) break;
        // A subscription whose reads keep failing waits longer each time (2, 4, 8… polls, up to 64) before asking again.
        const list = [...subs.entries()].filter(([, s]) => !(s.wait > 0 && s.wait--)).map(([id, s]) => ({ id, kind: s.kind, path: s.path, v: s.v }));
        if (!list.length) break;
        let out;
        try { out = await call('POST', '/api/db/watch', { subs: list }); } catch (e) { for (const s of subs.values()) if (s.onError && s.v === -1) s.onError(e); break; }
        const byId = new Map(out.changes.map(c => [c.id, c]));
        for (let c of out.changes) {
          const s = subs.get(c.id); if (!s) continue;
          if (c.same) c = { ...byId.get(c.same), id: c.id };
          // A read that failed for now is tried again on the next poll; only a refusal ends the subscription.
          if (c.error === 'unavailable') { s.fails = (s.fails || 0) + 1; s.wait = Math.min(64, 2 ** s.fails); continue; }
          s.fails = 0;
          if (c.error) { subs.delete(c.id); if (s.onError) s.onError(Object.assign(new Error('Not allowed'), { code: c.error })); continue; }
          s.v = c.v;
          try {
            if (s.kind === 'doc') s.cb(docSnap(lastSeg(s.path), c.exists, c.value));
            else s.cb(colSnap(c.docs));
          } catch (e) { console.error(e); }
        }
      } while (again);
    })().finally(() => { polling = null; });
    return polling;
  }
  function schedule() { clearTimeout(timer); timer = setTimeout(async () => { if (document.visibilityState === 'visible') await poll(); schedule(); }, 4000); }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') poll(); });
  function subscribe(kind, path, cb, onError) {
    const id = 's' + nextId++;
    subs.set(id, { kind, path, cb, onError, v: -1 });
    setTimeout(poll, 0); schedule();
    return () => { subs.delete(id); };
  }

  const docApi = path => ({
    id: lastSeg(path), path,
    get: async () => { const d = await call('GET', '/api/db/doc?path=' + encodeURIComponent(path)); return docSnap(lastSeg(path), d.exists, d.value); },
    set: async value => { await call('PUT', '/api/db/doc', { path, value: clone(value) }); poll(); },
    onSnapshot: (cb, onError) => subscribe('doc', path, cb, onError),
    // A short lease, as the artifact host's acquire: {acquired, holder, expiresAt} when granted, {acquired: false,
    // expiresAt} while another holder has it (an answer, not an error); a refusal or a failed request throws.
    // The host's `data` option (merged into the document on a grant) isn't offered here, so asking for it fails
    // loudly instead of being dropped.
    acquire: async ({ holder, ttlMs, data } = {}) => {
      if (data !== undefined) throw Object.assign(new Error('acquire with data is not supported on this site'), { code: 'invalid_argument' });
      return freeze(await call('POST', '/api/db/acquire', { path, holder, ttlMs }));
    },
  });
  const db = Object.freeze({
    doc: docApi,
    collection: path => Object.freeze({
      path, doc: id => docApi(path + '/' + id),
      get: async () => colSnap((await call('GET', '/api/db/col?path=' + encodeURIComponent(path))).docs),
      onSnapshot: (cb, onError) => subscribe('col', path, cb, onError),
    }),
  });

  let me = null;
  // A failed lookup isn't kept, so the next call asks again.
  const meOnce = () => (me = me || call('GET', '/api/me').then(m => {
    if (!m || typeof m.id !== 'string' || !m.id) throw new Error('Could not tell who is signed in');
    uid = m.id; return m;
  }).catch(e => { me = null; throw e; }));
  const user = Object.freeze({
    id: async () => (await meOnce()).id,
    isOwner: async () => !!(await meOnce()).isOwner,
    profiles: async ids => call('POST', '/api/profiles', { ids: [...ids] }),
  });
  const downloads = Object.freeze({
    save: async ({ filename, data }) => {
      const blob = data instanceof Blob ? data : new Blob([data]);
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = String(filename || 'download');
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    },
  });
  const caps = { db, user, downloads };
  window.claude = Object.freeze({ use: async name => (Object.hasOwn(caps, name) ? caps[name] : null) });
  window.BQHost = Object.freeze({
    ada: Object.freeze({
      // tz: secret badges look at the player's local hour, and the server runs in UTC.
      judge: ({ quest, text, link, appeal }) => call('POST', '/api/ada/judge', { quest, text, link: link || '', appeal: appeal || null, tz: new Date().getTimezoneOffset() }),
      // The answer carries `id`, our record of this reading; a second look sends it back as appeal.first.
      coach: ({ idea, stuck, open }) => call('POST', '/api/ada/coach', { idea, stuck: stuck || '', open }),
    }),
    // The owner's suspensions (the server refuses anyone else). A suspension is lifted by player id, or by `key` (the
    // sign-in, as the list gives it) once the account itself is gone.
    owner: Object.freeze({
      suspensions: async () => (await call('GET', '/api/owner/suspensions')).suspended,
      suspend: (id, reason) => call('POST', '/api/owner/suspend', { id, on: true, reason: reason || '' }),
      unsuspend: ({ id, key }) => call('POST', '/api/owner/suspend', id ? { id, on: false } : { key, on: false }),
    }),
  });

  // A small way out, in the corner: AI assistant (the connector token), My data (download or delete) and Sign out.
  const el = (tag, props, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
  const BTN = 'font:600 12px var(--f-body);padding:7px 8px;border-radius:var(--radius);border:1px solid var(--muted);background:var(--surface);color:var(--ink);cursor:pointer;margin-left:6px';
  async function download() {
    if (!uid) await meOnce();
    const res = await fetch('/api/account/export', { credentials: 'same-origin', headers: { 'x-bq': '1', 'x-bq-uid': uid } });
    if (res.status === 409) { location.reload(); return; }
    if (!res.ok) throw new Error('Could not get your data. Try again.');
    const url = URL.createObjectURL(await res.blob());
    const a = el('a', { href: url, download: 'builder-quest-my-data.json' }); document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }
  // The server also requests Clear-Site-Data on sign-out and deletion. Explicitly clear
  // this player's browser-only work for browsers without that header.
  function localQuestKeys(includeEmpty = false) {
    if (!uid) return [];
    try {
      const drafts = 'bq-draft:player:' + encodeURIComponent(uid) + ':';
      const saved = 'bq-saved:user:' + uid;
      return Object.keys(localStorage).filter(key => key === 'bq-room:user:' + uid || key === 'bq-gallery:user:' + uid || key === 'bq-rack:user:' + uid || key === 'bq-wardrobe:user:' + uid || key === 'bq-journal:user:' + uid || key.startsWith(drafts) || (key === saved && (includeEmpty || localStorage.getItem(key) !== '[]')));
    } catch { return []; }
  }
  function clearQuests(keys) {
    try { for (const k of keys) localStorage.removeItem(k); } catch { /* storage blocked */ }
    if (uid) {
      try { indexedDB.deleteDatabase('bq-gallery:user:' + uid); } catch { /* storage blocked */ }
    }
  }
  function myData() {
    const say = el('p', { role: 'status', style: 'margin:.6rem 0 0;min-height:1.2em' });
    const typed = el('input', { id: 'bqDelete', type: 'text', autocomplete: 'off', placeholder: 'delete my account', style: 'font:inherit;padding:4px;width:100%;box-sizing:border-box' });
    const dl = el('button', { type: 'button', textContent: 'Download my data', style: BTN.replace('margin-left:6px', '') });
    const del = el('button', { type: 'button', textContent: 'Delete my account', style: BTN.replace('margin-left:6px', '') + ';border-color:var(--t-show);color:var(--t-show)' });
    const close = el('button', { type: 'button', textContent: 'Close', style: BTN });
    const d = el('dialog', { ariaLabel: 'My data', style: 'max-width:26rem;padding:18px;font:14px/1.5 var(--f-body)' },
      el('h2', { textContent: 'My data', style: 'margin:0 0 .5rem;font-size:1.1rem' }),
      el('p', { textContent: 'Download your account records, or delete your account. The download excludes the local gallery, room décor, favorite looks, drafts, bookmarks and town styling stored in this browser. Deleting your account also clears them here.' }),
      el('p', {}, dl),
      el('label', { htmlFor: 'bqDelete', textContent: 'To delete, type "delete my account":', style: 'display:block;margin-top:.8rem' }), typed,
      el('p', { style: 'margin:.5rem 0 0' }, del, close),
      say,
      el('p', { style: 'margin:.5rem 0 0' }, el('a', { href: '/privacy', target: '_blank', rel: 'noopener', style: 'color:var(--accent)', textContent: 'What we keep (privacy)' })));
    dl.onclick = async () => { say.textContent = ''; try { await download(); } catch (e) { say.textContent = e.message; } };
    del.onclick = async () => {
      if (typed.value.trim().toLowerCase() !== 'delete my account') { say.textContent = 'Type "delete my account" first.'; return; }
      del.disabled = true; say.textContent = 'Deleting…';
      try { await call('POST', '/api/account/delete', { confirm: 'delete my account' }); clearQuests(localQuestKeys(true)); location.assign('/'); }
      catch (e) { del.disabled = false; say.textContent = e.message || 'Could not delete. Try again.'; }
    };
    d.onclose = () => d.remove();
    close.onclick = () => d.close();
    document.body.append(d); d.showModal();
  }
  // Connect your AI assistant: a connector token for /mcp, shown once. We keep only its hash (hosted/src/connector.js).
  const setupText = (url, token) => [
    'Claude (claude.ai and the desktop app): open claude.ai/customize/connectors, choose Add, then Add custom connector.',
    `  URL: ${url}`,
    `  If it offers API key with "Send as": choose API key, Send as "Authorization: Bearer", and enter just: ${token}`,
    `  If it shows Request headers instead (open Advanced if you don't see it): pick "authorization" and enter: Bearer ${token}`,
    '  Not in an organization connector on a Team or Enterprise plan: everyone there would play as you.',
    '',
    'Claude Code: keep the token out of your shell history. Don\'t paste it into a command; read it into a variable first.',
    'In bash or zsh, run these lines one at a time; at the first, paste the token and press Enter (nothing is shown):',
    '    read -rs BQ_TOKEN',
    `    claude mcp add --transport http builder-quest --scope user ${url} --header "Authorization: Bearer $BQ_TOKEN"`,
    '    unset BQ_TOKEN',
    'In PowerShell, the same three steps:',
    '    $BQ_TOKEN = Read-Host \'Token\'',
    `    claude mcp add --transport http builder-quest --scope user ${url} --header "Authorization: Bearer $BQ_TOKEN"`,
    '    Remove-Variable BQ_TOKEN',
    '',
    'Other assistants: add a remote MCP server (Streamable HTTP) at the URL above that sends the header',
    `  Authorization: Bearer ${token}`,
  ].join('\n');
  function assistant() {
    const say = el('p', { role: 'status', style: 'margin:.6rem 0 0;min-height:1.2em' });
    const state = el('p', { textContent: 'Checking…' });
    const make = el('button', { type: 'button', textContent: 'Make a token', style: BTN.replace('margin-left:6px', '') });
    const revoke = el('button', { type: 'button', textContent: 'Revoke token', style: BTN + ';border-color:var(--t-show);color:var(--t-show)', hidden: true });
    const close = el('button', { type: 'button', textContent: 'Close', style: BTN });
    const shown = el('div', { hidden: true });
    const d = el('dialog', { ariaLabel: 'Connect your AI assistant', style: 'max-width:34rem;padding:18px;font:14px/1.5 var(--f-body)' },
      el('h2', { textContent: 'Connect your AI assistant', style: 'margin:0 0 .5rem;font-size:1.1rem' }),
      el('p', { textContent: 'Let Claude, or another AI assistant that can add a remote MCP connector, play Builder Quest as you: find quests, get the checklist, and send your finished work to Ada. Her verdicts count here, against the same daily limit.' }),
      el('p', { textContent: 'It needs a connector token. Anyone who has it can play as you, so keep it private. On a Team or Enterprise plan of Claude, a connector an Owner adds sends the same header for everyone in the organization, so don’t put your token there.' }),
      state, shown, el('p', { style: 'margin:.5rem 0 0' }, make, revoke, close), say);
    const show = info => {
      state.textContent = info ? `You have a connector token, made ${new Date(info.createdAt).toLocaleString()}. Making a new one stops the old one working.` : 'You have no connector token.';
      make.textContent = info ? 'Make a new token' : 'Make a token'; revoke.hidden = !info;
    };
    call('GET', '/api/connector').then(r => show(r.token), e => { state.textContent = e.message; });
    make.onclick = async () => {
      make.disabled = true; say.textContent = '';
      try {
        const r = await call('POST', '/api/connector');
        show({ createdAt: r.createdAt });
        const box = el('textarea', { readOnly: true, rows: 10, style: 'width:100%;box-sizing:border-box;font:12px ui-monospace,monospace' });
        box.value = setupText(r.url, r.token);
        const copy = el('button', { type: 'button', textContent: 'Copy', style: BTN.replace('margin-left:6px', '') });
        copy.onclick = async () => { try { await navigator.clipboard.writeText(box.value); say.textContent = 'Copied.'; } catch { box.select(); say.textContent = 'Select the text and copy it.'; } };
        shown.replaceChildren(el('p', { textContent: 'Your token is in the setup text below. This is the only time it is shown: copy it now.', style: 'font-weight:600' }), box, el('p', { style: 'margin:.3rem 0 0' }, copy));
        shown.hidden = false;
      } catch (e) { say.textContent = e.message || 'Could not make a token. Try again.'; }
      make.disabled = false;
    };
    revoke.onclick = async () => {
      revoke.disabled = true;
      try { await call('DELETE', '/api/connector'); show(null); shown.hidden = true; shown.replaceChildren(); say.textContent = 'Revoked. Your assistant can no longer play as you.'; }
      catch (e) { say.textContent = e.message || 'Could not revoke. Try again.'; }
      revoke.disabled = false;
    };
    d.onclose = () => d.remove();
    close.onclick = () => d.close();
    document.body.append(d); d.showModal();
  }
  // Reuse the same account controls and POST form across viewport changes. Keeping
  // the dialog outside the sticky header also avoids clipping the dialog backdrop.
  function mountAccount(form) {
    const slot = document.getElementById('accountSlot');
    if (!slot) { document.body.append(form); return; }
    const mobile = matchMedia('(max-width:720px)');
    const trigger = el('button', { type: 'button', className: 'btn', title: 'Account',
      ariaLabel: 'Account', style: 'display:grid;place-items:center;width:38px;height:38px;padding:0' });
    trigger.setAttribute('aria-haspopup', 'dialog');
    trigger.innerHTML = '<svg width="21" height="21" viewBox="0 0 16 16" aria-hidden="true" shape-rendering="crispEdges"><path fill="currentColor" d="M6 1h4v1h1v5h-1v1H6V7H5V2h1zM5 9h6v1h2v2h1v3H2v-3h1v-2h2z"/><path fill="var(--surface)" d="M7 3h2v3H7zM5 12h6v1H5z"/></svg>';
    slot.append(trigger);
    const close = el('button', { type: 'button', className: 'x', textContent: '✕', ariaLabel: 'Close account' });
    const name = el('p', { className: 'note', style: 'overflow-wrap:anywhere' });
    const menu = el('dialog', { ariaLabel: 'Account', style: 'max-width:22rem;padding:18px' },
      el('div', { className: 'dlg-h' }, el('h2', { textContent: 'Account' }), close), name);
    document.body.append(menu);
    trigger.onclick = () => menu.showModal();
    close.onclick = () => menu.close();
    // Close before moving into My data or AI assistant so Escape returns to the trigger.
    form.addEventListener('click', e => {
      if (menu.open && e.target.closest('button[type="button"]')) menu.close();
    }, { capture: true });
    const desktopStyle = form.style.cssText;
    function place() {
      const compact = mobile.matches;
      if (menu.open) menu.close();
      slot.hidden = !compact;
      form.style.cssText = compact ? 'display:grid;gap:12px;margin-top:16px' : desktopStyle;
      for (const button of form.children) {
        button.className = compact ? 'btn' : '';
        button.style.cssText = compact ? 'min-height:44px' : BTN;
      }
      (compact ? menu : document.body).append(form);
    }
    mobile.addEventListener('change', place);
    place();
    meOnce().then(m => { name.textContent = m.name; }).catch(() => {});
  }

  addEventListener('DOMContentLoaded', () => {
    const f = el('form', { method: 'post', action: '/auth/logout', style: 'position:fixed;right:10px;bottom:calc(6px + env(safe-area-inset-bottom,0px));z-index:4;margin:0' });
    const mine = el('button', { type: 'button', textContent: 'My data', style: BTN });
    mine.onclick = myData;
    const ai = el('button', { type: 'button', textContent: 'AI assistant', style: BTN });
    ai.onclick = assistant;
    f.onsubmit = e => {
      const keys = localQuestKeys();
      // While identity is loading we cannot tell whether local work exists.
      if ((!uid || keys.length) && !confirm('Signing out clears your local gallery, room décor, favorite looks, drafts, bookmarks and town styling on this browser. Saved character looks stay in your account. Sign out anyway?')) {
        e.preventDefault(); return;
      }
      clearQuests(keys);
    };
    f.append(ai, mine, el('button', { type: 'submit', textContent: 'Sign out', style: BTN }));
    mountAccount(f);
    // A suspended player is told plainly, once, at the top of the page: what still works, and the owner's reason. Not
    // sticky, so it never covers the game's own sticky header.
    meOnce().then(m => {
      if (!m.suspended) return;
      const why = m.suspended.reason ? ' Reason: ' + m.suspended.reason : '';
      const note = el('p', { id: 'bqSuspended', role: 'status', textContent: 'Your account is suspended. You can look around, download your data or delete your account (My data, under Account on phones), but you can’t save, post or ask Ada, and other players don’t see what you made.' + why,
        style: 'margin:0;padding:8px 12px;font:14px/1.4 system-ui;background:#fde8c8;color:#3a2410;border-bottom:1px solid #c9853a' });
      document.body.prepend(note);
    }).catch(() => {});
  });
})();
