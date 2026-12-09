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
            else s.cb({ docs: c.docs.map(d => docSnap(d.id, true, d.value)), empty: !c.docs.length, size: c.docs.length, metadata: { fromCache: false } });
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
  });
  const db = Object.freeze({
    doc: docApi,
    collection: path => Object.freeze({ path, doc: id => docApi(path + '/' + id), onSnapshot: (cb, onError) => subscribe('col', path, cb, onError) }),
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
  });

  // A small way out: sign out, in the corner.
  addEventListener('DOMContentLoaded', () => {
    const f = document.createElement('form'); f.method = 'post'; f.action = '/auth/logout';
    f.style.cssText = 'position:fixed;right:10px;bottom:10px;z-index:9999;margin:0';
    const b = document.createElement('button'); b.type = 'submit'; b.textContent = 'Sign out';
    b.style.cssText = 'font:12px system-ui;padding:4px 8px;border-radius:8px;border:1px solid #8888;background:#fff8;cursor:pointer';
    f.appendChild(b); document.body.appendChild(f);
  });
})();
