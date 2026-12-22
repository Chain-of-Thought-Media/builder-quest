// Email sign-in links (src/email.js).
process.env.TZ = 'UTC';
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeD1 } from './d1.mjs';
import worker from '../src/worker.js';
import { DAILY_SENDS, LINK_MINUTES, PER_ADDRESS_HOURLY, PER_IP_HOURLY, addressId, cleanAddress, mailboxId, mailboxKey } from '../src/email.js';
import { sha256 } from '../src/http.js';

const SITE = 'https://quest.example.com';
const LOCAL = 'http://localhost:8787';
function fakeMail({ fail = false, gate = null } = {}) {
  const sent = [];
  return { sent, send: async m => { if (gate) await gate; sent.push(m); if (fail) { const e = new Error('upstream said: ' + m.to); e.code = 'E_INTERNAL_SERVER_ERROR'; throw e; } return { messageId: 'm' + sent.length }; } };
}
function env(extra = {}) {
  return { DB: makeD1(), DEV_LOGIN: '0', ASSETS: { fetch: async () => new Response('<game>') }, EMAIL: fakeMail(), EMAIL_FROM: 'signin@mail.example.com', ...extra };
}
const form = obj => new URLSearchParams(obj).toString();
const post = (e, path, body, { base = SITE, origin = base, ip = '203.0.113.5', cookie, ctx } = {}) => worker.fetch(new Request(base + path, {
  method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', ...(origin ? { origin } : {}), 'cf-connecting-ip': ip, ...(cookie ? { cookie } : {}) }, body: form(body),
}), e, ctx);
const ask = (e, email, opts) => post(e, '/auth/email', { email }, opts);
const linkOf = m => new URL(m.text.match(/https?:\/\/\S+/)[0]);
const tokenOf = m => /^#t=(.+)$/.exec(linkOf(m).hash)[1];
const use = (e, t, extra = {}, opts) => post(e, '/auth/email/link', { t, ...extra }, opts);
const cookieOf = r => r.headers.get('set-cookie').split(';')[0];
const me = async (e, c) => (await worker.fetch(new Request(SITE + '/api/me', { headers: { cookie: c } }), e)).json();
const rows = (e, sql, ...a) => e.DB.raw.prepare(sql).all(...a);
const hourKey = at => new Date(at).toISOString().slice(0, 13);
const dayOf = at => new Date(at).toISOString().slice(0, 10);
async function signInByEmail(e, address, extra, opts) {
  assert.equal((await ask(e, address, opts)).status, 200);
  const r = await use(e, tokenOf(e.EMAIL.sent.at(-1)), extra);
  assert.equal(r.status, 302);
  return cookieOf(r);
}
const dumpAll = e => rows(e, "SELECT name FROM sqlite_master WHERE type = 'table'").map(({ name }) => [name, JSON.stringify(rows(e, `SELECT * FROM ${name}`))]);

test('email-only playtest explains the link and the limits before a player signs up', async () => {
  const e = env();
  const page = async () => (await worker.fetch(new Request(SITE + '/'), e)).text();
  const html = await page();
  assert.match(html, /action="\/auth\/email"/);
  assert.match(html, new RegExp(LINK_MINUTES + ' minutes'));
  assert.match(html, /Ada is offline/);
  assert.doesNotMatch(html, /Sign in with|Local test sign-in|Sign-in opens soon|earn a badge/);
  e.ANTHROPIC_API_KEY = 'test';
  const online = await page();
  assert.doesNotMatch(online, /Ada is offline/);
  assert.match(online, /earn a badge/);
  e.ADA_OFF = '1';
  assert.match(await page(), /Ada is offline/);
  delete e.EMAIL;
  assert.doesNotMatch(await page(), /action="\/auth\/email"/);
});

test('verified-only playtest warns before and after requesting a link without disclosing delivery', async () => {
  const settings = { EMAIL_VERIFIED_ONLY: '1', EMAIL_TESTER_IDS: await addressId('player@example.com'), EMAIL_FROM: 'signin@quests.chainofthought.show' };
  const ok = env(settings);
  const blocked = env({ ...settings, EMAIL: fakeMail({ fail: true }) });
  const landing = await (await worker.fetch(new Request(SITE + '/'), ok)).text();
  assert.match(landing, /Tester sign-in/);
  assert.match(landing, /verified for this playtest/);
  const confirmation = await (await ask(ok, 'player@example.com')).text();
  assert.match(confirmation, /verified for this playtest/);
  assert.doesNotMatch(confirmation, /player@example|#t=/);
  assert.equal(confirmation, await (await ask(blocked, 'player@example.com')).text());
  assert.equal(blocked.EMAIL.sent.length, 1);
  const denied = env(settings);
  assert.equal(confirmation, await (await ask(denied, 'other@example.com')).text());
  assert.equal(denied.EMAIL.sent.length, 0);
  assert.equal(rows(denied, 'SELECT * FROM email_links').length, 0);
  assert.equal(rows(denied, "SELECT * FROM usage WHERE key = 'email-sends'").length, 0);
  await use(ok, tokenOf(ok.EMAIL.sent[0]));
  assert.equal(confirmation, await (await ask(ok, 'PLAYER@example.com')).text());
  assert.equal(ok.EMAIL.sent.length, 2);
  for (const ids of [undefined, '', 'invalid']) {
    const unconfigured = env({ ...settings, EMAIL_TESTER_IDS: ids });
    const page = await worker.fetch(new Request(SITE + '/'), unconfigured);
    assert.doesNotMatch(await page.text(), /action="\/auth\/email"/);
    assert.equal((await ask(unconfigured, 'player@example.com')).status, 503);
    assert.equal(unconfigured.EMAIL.sent.length, 0);
  }
  assert.equal(ok.EMAIL.sent[0].from.email, settings.EMAIL_FROM);
  assert.equal(rows(blocked, 'SELECT * FROM email_links').length, 0);
  assert.doesNotMatch(await (await ask(env(), 'open@example.com')).text(), /verified for this playtest/);
});

test('withdrawing an invitation blocks an outstanding link before account creation', async () => {
  const keep = await addressId('keep@example.com');
  const drop = await addressId('drop@example.com');
  const e = env({ EMAIL_VERIFIED_ONLY: '1', EMAIL_TESTER_IDS: ` ${keep}, ${drop.toUpperCase()} ` });
  await ask(e, 'drop@example.com');
  const token = tokenOf(e.EMAIL.sent[0]);
  e.EMAIL_TESTER_IDS = keep;
  assert.equal((await use(e, token)).status, 410);
  for (const table of ['email_links', 'sessions', 'users']) assert.equal(rows(e, 'SELECT * FROM ' + table).length, 0);
  assert.ok(await signInByEmail(e, 'keep@example.com'));
});

test('a working sender cannot deliver to an uninvited address even if the provider accepts everyone', async () => {
  const e = env({ EMAIL_VERIFIED_ONLY: '1', EMAIL_TESTER_IDS: await addressId('invited@example.com') });
  const first = await ask(e, 'notinvited@example.com');
  assert.equal(first.status, 200);
  assert.equal(e.EMAIL.sent.length, 0);
  assert.deepEqual(rows(e, "SELECT key FROM usage WHERE key LIKE 'email-addr:%' OR key LIKE 'email-box:%' OR key='email-sends'"), []);
  assert.equal(rows(e, 'SELECT * FROM email_links').length, 0);
  const second = await ask(e, 'Invited@example.com');
  assert.equal(await first.text(), await second.text());
  assert.deepEqual(e.EMAIL.sent.map(m => m.to), ['invited@example.com']);
  e.EMAIL_VERIFIED_ONLY = '0';
  await ask(e, 'other@example.com');
  assert.equal(e.EMAIL.sent[1].to, 'other@example.com');
});

test('addresses: one @, at most 254 characters, no spaces or control characters', () => {
  assert.equal(cleanAddress('  Ann@Example.com '), 'Ann@Example.com');
  for (const bad of ['', 'ann', 'a@@b.co', 'a@b@c.co', 'a@b.co@c.co', '@b.co', 'a@', 'a b@c.co', 'a@b\n.co', 'a\u0000@b.co', 'a​@b.co', 'a@localhost', 'a@.co', 'x'.repeat(250) + '@b.co', 42, null,
    // One mailbox spelled other ways, which would each get their own hourly limit.
    'x<victim@example.com>', '"x"@example.com', 'victim@example.com(x)', 'x,victim@example.com', 'victim@[127.0.0.1]', 'vïctim@example.com']) {
    assert.equal(cleanAddress(bad), null, JSON.stringify(bad));
  }
  assert.ok(cleanAddress('x'.repeat(249) + '@b.co'));
  for (const good of ['a.b+tag@mail.example.co.uk', "o'brien@example.com", 'x_y-z@sub-domain.example']) assert.equal(cleanAddress(good), good);
});

test('the same answer whether or not the address has an account', async () => {
  const e = env();
  await signInByEmail(e, 'known@example.com');
  e.EMAIL.sent.length = 0;
  const a = await ask(e, 'known@example.com', { ip: '198.51.100.1' }), b = await ask(e, 'nobody@example.com', { ip: '198.51.100.2' });
  assert.equal(a.status, b.status); assert.equal(a.status, 200);
  assert.equal(await a.text(), await b.text());
  assert.deepEqual([...a.headers], [...b.headers]);
  assert.deepEqual(e.EMAIL.sent.map(m => m.to), ['known@example.com', 'nobody@example.com'], 'both were sent a link');
  // ...and the same answer again when the address has used up its links, or the send fails.
  const quiet = env(); for (let i = 0; i < PER_ADDRESS_HOURLY; i++) await ask(quiet, 'known@example.com');
  const limited = await ask(quiet, 'known@example.com');
  assert.equal(limited.status, 200); assert.equal(await limited.text(), await (await ask(env(), 'x@example.com')).text());
  const broken = env({ EMAIL: fakeMail({ fail: true }) });
  const failed = await ask(broken, 'known@example.com');
  assert.equal(failed.status, 200); assert.equal(await failed.text(), await (await ask(env(), 'x@example.com')).text());
  assert.equal(rows(broken, 'SELECT * FROM email_links').length, 0, 'a link that was never sent is not kept');
});

test('the answer does not wait for the send, so its timing says nothing', async () => {
  let open; const gate = new Promise(r => { open = r; });
  const e = env({ EMAIL: fakeMail({ gate }) }), later = [];
  const ctx = { waitUntil: p => later.push(p) };
  const r = await Promise.race([ask(e, 'ann@example.com', { ctx }), new Promise(r => setTimeout(() => r('waited for the send'), 500))]);
  assert.notEqual(r, 'waited for the send'); assert.equal(r.status, 200);
  assert.equal(e.EMAIL.sent.length, 0, 'not sent yet'); assert.equal(later.length, 1);
  open(); await Promise.all(later);
  assert.equal(e.EMAIL.sent.length, 1, 'sent after the answer');
});

test('rate limits: per address and mailbox, per client, across the hour boundary, and for the whole site', async () => {
  // Fixed numbers here, not the module's, so raising a limit fails this test.
  assert.equal(PER_ADDRESS_HOURLY, 3); assert.equal(PER_IP_HOURLY, 20); assert.equal(DAILY_SENDS, 500);
  const e = env();
  for (let i = 0; i < 5; i++) assert.equal((await ask(e, i % 2 ? 'Ann@Example.com' : ' ann@example.COM', { ip: '198.51.100.' + i })).status, 200);
  assert.equal(e.EMAIL.sent.length, 3, 'the same address (any case) gets at most this many links, from any client');
  // One mailbox, spelled with +tags, dots (Gmail) or googlemail.com.
  assert.equal(mailboxKey('A.n.N+x@GoogleMail.com'), 'ann@gmail.com'); assert.equal(mailboxKey('b.ob+1@example.com'), 'b.ob@example.com');
  const g = env();
  for (const [i, a] of ['ann@gmail.com', 'a.n.n@gmail.com', 'ann+x@gmail.com', 'A.nn+y@googlemail.com', 'an.n@gmail.com'].entries()) await ask(g, a, { ip: '198.51.100.' + i });
  assert.equal(g.EMAIL.sent.length, 3, 'one Gmail mailbox, five spellings, three links');
  const o = env();
  for (const [i, a] of ['bob+1@example.com', 'bob+2@example.com', 'bob@example.com', 'bob+3@example.com'].entries()) await ask(o, a, { ip: '198.51.100.' + i });
  assert.equal(o.EMAIL.sent.length, 3, '+tags are one mailbox on any domain');
  await ask(o, 'b.ob@example.com', { ip: '198.51.100.9' });
  assert.equal(o.EMAIL.sent.length, 4, 'dots only fold for Gmail');
  // Across an hour boundary: three links late last hour leave none for the start of this one.
  const b = env(), before = Date.now() - 3_600_000, id = await addressId('ann@example.com');
  b.DB.raw.prepare('INSERT INTO usage (day, key, n) VALUES (?, ?, 3)').run(dayOf(before), `email-addr:${id}:${hourKey(before)}`);
  await ask(b, 'ann@example.com');
  assert.equal(b.EMAIL.sent.length, 0, 'the previous hour still counts');
  const box = await mailboxId('ann@example.com');
  const b2 = env(); b2.DB.raw.prepare('INSERT INTO usage (day, key, n) VALUES (?, ?, 3)').run(dayOf(before), `email-box:${box}:${hourKey(before)}`);
  await ask(b2, 'ann+new@example.com');
  assert.equal(b2.EMAIL.sent.length, 0, 'the mailbox window spans the boundary too');
  // Per client: twenty an hour, the previous hour included.
  const e2 = env();
  for (let i = 0; i < 20; i++) assert.equal((await ask(e2, `p${i}@example.com`)).status, 200);
  assert.equal((await ask(e2, 'one-more@example.com')).status, 429);
  assert.equal(e2.EMAIL.sent.length, 20);
  assert.equal((await ask(e2, 'one-more@example.com', { ip: '198.51.100.9' })).status, 200, 'another client is not affected');
  e2.DB.raw.exec(`UPDATE usage SET key = replace(key, substr(key, -13), '${hourKey(before)}'), day = '${dayOf(before)}' WHERE key LIKE 'email-ip:%'`);
  assert.equal((await ask(e2, 'again@example.com')).status, 429, 'an hour later, the last hour still counts');
  e2.DB.raw.exec("UPDATE usage SET key = replace(key, substr(key, -13), '2000-01-01T00') WHERE key LIKE 'email-ip:%'");
  assert.equal((await ask(e2, 'again@example.com')).status, 200, 'two hours later it is clear');
  // The whole site: EMAIL_DAILY_SENDS links a day, from any number of clients.
  const s = env({ EMAIL_DAILY_SENDS: '2' });
  for (let i = 0; i < 2; i++) assert.equal((await ask(s, `s${i}@example.com`, { ip: '198.51.100.' + i })).status, 200);
  assert.equal((await ask(s, 's9@example.com', { ip: '198.51.100.99' })).status, 503);
  assert.equal(s.EMAIL.sent.length, 2);
});

test('a link works once', async () => {
  const e = env();
  await ask(e, 'ann@example.com');
  const t = tokenOf(e.EMAIL.sent[0]);
  const first = await use(e, t);
  assert.equal(first.status, 302); assert.match(first.headers.get('set-cookie'), /__Host-bq_session=/);
  assert.equal((await use(e, t)).status, 410);
  assert.equal(rows(e, 'SELECT * FROM email_links').length, 0, 'the used link and its address are gone');
  // Two uses at the same moment: one signs in.
  await ask(e, 'ann@example.com');
  const t2 = tokenOf(e.EMAIL.sent[1]);
  const both = await Promise.all([use(e, t2), use(e, t2)]);
  assert.deepEqual(both.map(r => r.status).sort(), [302, 410]);
  // A row marked used but not yet deleted (the delete after it never ran) is refused too.
  await ask(e, 'ann@example.com');
  e.DB.raw.exec('UPDATE email_links SET used = 1');
  assert.equal((await use(e, tokenOf(e.EMAIL.sent[2]))).status, 410);
});

test('a link expires after 15 minutes, and expired rows (with their addresses) are swept first, always', async () => {
  assert.equal(LINK_MINUTES, 15);
  const e = env();
  const before = Date.now();
  await ask(e, 'ann@example.com');
  const row = e.DB.raw.prepare('SELECT expires_at FROM email_links').get();
  assert.ok(row.expires_at >= before + 15 * 60_000 && row.expires_at <= Date.now() + 15 * 60_000);
  e.DB.raw.exec('UPDATE email_links SET expires_at = ' + (Date.now() - 1));
  const t = tokenOf(e.EMAIL.sent[0]);
  assert.equal((await use(e, t)).status, 410);
  await ask(e, 'bob@example.com', { ip: '198.51.100.3' });
  assert.deepEqual(rows(e, 'SELECT address FROM email_links').map(r => r.address), ['bob@example.com'], 'the expired one was swept');
  // Even when the request goes no further: a client over its limit, or a bad address.
  const expire = x => x.DB.raw.prepare("INSERT INTO email_links (token_hash, address, addr_hash, expires_at) VALUES (?, 'old@example.com', 'h', ?)").run(String(Math.random()), Date.now() - 1);
  const l = env(); for (let i = 0; i < 20; i++) await ask(l, `p${i}@example.com`);
  expire(l);
  assert.equal((await ask(l, 'more@example.com')).status, 429);
  assert.equal(rows(l, "SELECT * FROM email_links WHERE address = 'old@example.com'").length, 0, 'swept before the client limit');
  const q = env({ EMAIL_DAILY_SENDS: '0' }); expire(q);
  assert.equal((await ask(q, 'more@example.com')).status, 503);
  assert.equal(rows(q, 'SELECT * FROM email_links').length, 0, 'swept before the site limit');
  const v = env(); expire(v);
  assert.equal((await ask(v, 'not an address')).status, 400);
  assert.equal(rows(v, 'SELECT * FROM email_links').length, 0, 'swept before the address check');
});

test('only the token’s hash is stored, and only a hash of the client’s network address', async () => {
  const e = env();
  await ask(e, 'ann@example.com', { ip: '203.0.113.77' });
  const t = tokenOf(e.EMAIL.sent[0]);
  assert.equal(t.length, 43, '256 bits');
  assert.equal(e.DB.raw.prepare('SELECT token_hash FROM email_links').get().token_hash, await sha256(t));
  for (const [name, dump] of dumpAll(e)) {
    assert.ok(!dump.includes(t), name + ' holds the token'); assert.ok(!dump.includes('203.0.113.77'), name + ' holds the IP');
  }
});

test('the token is in the fragment, so no request carries it; opening the link changes nothing', async () => {
  const e = env();
  await ask(e, 'ann@example.com');
  const link = linkOf(e.EMAIL.sent[0]);
  assert.equal(link.origin + link.pathname, SITE + '/auth/email/link');
  assert.equal(link.search, '', 'nothing in the query string'); assert.match(link.hash, /^#t=[A-Za-z0-9_-]{43}$/);
  for (let i = 0; i < 3; i++) {
    const r = await worker.fetch(new Request(link), e); // fetch drops the fragment, as browsers and scanners do
    assert.equal(r.status, 200); assert.equal(r.headers.get('set-cookie'), null);
    assert.equal(r.headers.get('cache-control'), 'no-store');
    const html = await r.text();
    assert.match(html, /<form id="f" method="post" action="\/auth\/email\/link">/); assert.match(html, /location\.hash/);
    assert.ok(!html.includes(tokenOf(e.EMAIL.sent[0])));
  }
  assert.equal(e.DB.raw.prepare('SELECT used FROM email_links').get().used, 0);
  assert.equal(rows(e, 'SELECT * FROM users').length, 0);
  assert.equal((await use(e, tokenOf(e.EMAIL.sent[0]))).status, 302, 'still good after being opened');
});

test('the link page keeps the Origin header on its post: same-origin referrer policy, not no-referrer', async () => {
  const r = await worker.fetch(new Request(SITE + '/auth/email/link'), env());
  assert.equal(r.headers.get('referrer-policy'), 'same-origin');
  assert.doesNotMatch(await r.text(), /no-referrer/);
  // The game-page sign-in forms (GitHub, Google, email request) don't set one either.
  assert.doesNotMatch(await (await worker.fetch(new Request(SITE + '/'), env({ GITHUB_CLIENT_ID: 'g' }))).text(), /no-referrer/);
  assert.equal((await worker.fetch(new Request(SITE + '/'), env())).headers.get('referrer-policy'), 'same-origin');
});

test('requesting and using a link need our own origin', async () => {
  const e = env();
  for (const origin of ['https://evil.example', 'null', null]) {
    assert.equal((await ask(e, 'ann@example.com', { origin })).status, 403, String(origin));
  }
  assert.equal((await worker.fetch(new Request(SITE + '/auth/email?email=ann@example.com'), e)).status, 403, 'not by GET');
  assert.equal(e.EMAIL.sent.length, 0);
  await ask(e, 'ann@example.com');
  const t = tokenOf(e.EMAIL.sent[0]);
  for (const origin of ['https://evil.example', 'null', null]) {
    assert.equal((await use(e, t, {}, { origin })).status, 403, String(origin));
  }
  assert.equal(e.DB.raw.prepare('SELECT used FROM email_links').get().used, 0, 'a refused use leaves the link alone');
  assert.equal((await use(e, t)).status, 302);
});

test('the address is kept nowhere but the pending link; the account is keyed by its hash; mail goes to the spelling the id names', async () => {
  const e = env();
  const c = await signInByEmail(e, '  Ann.Lee@Example.COM ', { name: 'Ann' });
  assert.equal(e.EMAIL.sent[0].to, 'ann.lee@example.com', 'sent to the normalized address the account id is made from');
  const id = await addressId('ann.lee@example.com');
  const user = e.DB.raw.prepare("SELECT * FROM users WHERE provider = 'email'").get();
  assert.equal(user.provider_id, id);
  assert.match(user.name, /^Ann #[0-9a-f]{6}$/);
  // Every table, every column: the address (any case) and its local part appear nowhere.
  for (const [name, dump] of dumpAll(e)) assert.ok(!dump.toLowerCase().includes('ann.lee'), name);
  // Signing in again (any case) is the same account, and keeps the name chosen the first time.
  const again = await signInByEmail(e, 'ANN.LEE@example.com', { name: 'Someone Else' });
  const a = await me(e, c), b = await me(e, again);
  assert.equal(a.id, b.id); assert.equal(b.name, user.name);
});

test('names: a private default independent of the address, cleaned like a Google name, with a random tag nobody can work out from the address', async () => {
  const e2 = env();
  const c2 = await signInByEmail(e2, 'conor.b@example.com');
  assert.match((await me(e2, c2)).name, /^Player #[0-9a-f]{6}$/);
  for (const [table, data] of dumpAll(e2)) assert.ok(!data.toLowerCase().includes('conor.b'), table);
  const e3 = env();
  const c3 = await signInByEmail(e3, 'x@example.com', { name: '＠ghlogin' });
  assert.match((await me(e3, c3)).name, /^ghlogin #[0-9a-f]{6}$/, 'never passes for a GitHub login');
  // The same address on two sites (or after deleting and coming back) gets a different tag: it isn't a hash of the address.
  const tags = [];
  for (let i = 0; i < 3; i++) { const x = env(); tags.push((await me(x, await signInByEmail(x, 'same@example.com'))).name.slice(-6)); }
  assert.equal(new Set(tags).size, 3, tags.join(' '));
  const id = await addressId('same@example.com');
  for (const guess of [await sha256('email:' + id), id, await sha256('same@example.com')]) assert.ok(!tags.includes(guess.slice(0, 6)));
});

test('the link is printed only in local development, and never sent there', async () => {
  const logs = [], log = console.log, error = console.error;
  console.log = (...a) => logs.push(a.join(' ')); console.error = (...a) => logs.push(a.map(x => typeof x === 'string' ? x : JSON.stringify(x)).join(' '));
  try {
    const dev = env({ DEV_LOGIN: '1' });
    assert.equal((await ask(dev, 'ann@example.com', { base: LOCAL })).status, 200);
    assert.equal(dev.EMAIL.sent.length, 0);
    assert.equal(logs.length, 1); assert.match(logs[0], /http:\/\/localhost:8787\/auth\/email\/link#t=/);
    logs.length = 0;
    // DEV_LOGIN set but not on localhost (a misconfigured deploy): sent, nothing printed.
    const prod = env({ DEV_LOGIN: '1' });
    assert.equal((await ask(prod, 'ann@example.com')).status, 200);
    assert.equal(prod.EMAIL.sent.length, 1); assert.deepEqual(logs, []);
    // A failed send logs only a label, the service's code and code locations: not the address, not the link.
    const broken = env({ EMAIL: fakeMail({ fail: true }) });
    await ask(broken, 'secret.person@example.com');
    const t = tokenOf(broken.EMAIL.sent[0]);
    assert.equal(logs.length, 1); assert.match(logs[0], /^email send E_INTERNAL_SERVER_ERROR /, 'with the service’s error code');
    assert.ok(!logs[0].includes('secret.person') && !logs[0].includes(t), logs[0]);
  } finally { console.log = log; console.error = error; }
  // Local development works without a binding.
  const bare = env({ DEV_LOGIN: '1', EMAIL: undefined, EMAIL_FROM: undefined });
  console.log = () => {};
  try { assert.equal((await ask(bare, 'ann@example.com', { base: LOCAL })).status, 200); } finally { console.log = log; }
});

test('without the binding or a from-address the option is hidden and the endpoints say off', async () => {
  for (const extra of [{ EMAIL: undefined }, { EMAIL_FROM: '' }, { EMAIL_FROM: undefined }]) {
    const e = env(extra);
    assert.doesNotMatch(await (await worker.fetch(new Request(SITE + '/'), e)).text(), /auth\/email/, JSON.stringify(extra));
    const r = await ask(e, 'ann@example.com');
    assert.equal(r.status, 503); assert.equal((await r.json()).code, 'off');
    assert.equal((await worker.fetch(new Request(SITE + '/auth/email/link'), e)).status, 503);
  }
  const html = await (await worker.fetch(new Request(SITE + '/'), env())).text();
  assert.match(html, /action="\/auth\/email"/); assert.match(html, /Email me a sign-in link/);
});

test('export and delete cover pending links and link counts; delete reads by index', async () => {
  const e = env();
  const c = await signInByEmail(e, 'ann@example.com');
  await ask(e, 'ann@example.com'); // a link still waiting
  await signInByEmail(e, 'bob@example.com');
  await ask(e, 'bob@example.com'); // Bob's link, still waiting
  const call = (method, path, body) => worker.fetch(new Request(SITE + path, { method, headers: { cookie: c, 'x-bq': '1', ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined }), e);
  const out = await (await call('GET', '/api/account/export')).json();
  assert.deepEqual(out.pendingSignInLinks.map(l => l.address), ['ann@example.com']);
  const annId = await addressId('ann@example.com');
  assert.ok(out.dailyCounts.some(d => d.key.startsWith('email-addr:' + annId + ':') && d.n === 2));
  assert.ok(!JSON.stringify(out).includes('bob'));
  // An expired link (not swept yet) is not exported as if it were waiting.
  const annRow = rows(e, 'SELECT token_hash FROM email_links WHERE addr_hash = ?', annId)[0].token_hash;
  e.DB.raw.prepare('UPDATE email_links SET expires_at = ? WHERE token_hash = ?').run(Date.now() - 1, annRow);
  assert.deepEqual((await (await call('GET', '/api/account/export')).json()).pendingSignInLinks, []);
  const seen = [], prepare = e.DB.prepare.bind(e.DB);
  e.DB.prepare = sql => { seen.push(sql); return prepare(sql); };
  assert.equal((await call('GET', '/api/account/export')).status, 200);
  assert.equal((await call('POST', '/api/account/delete', { confirm: 'delete my account' })).status, 200);
  e.DB.prepare = prepare;
  assert.deepEqual(rows(e, 'SELECT address FROM email_links').map(r => r.address), ['bob@example.com'], 'Ann’s pending link went with the account');
  assert.equal(rows(e, "SELECT * FROM users WHERE provider = 'email'").length, 1);
  for (const q of seen.filter(q => /email_links|email-addr/.test(q))) {
    const n = Math.max((q.match(/\?(?!\d)/g) || []).length, ...(q.match(/\?\d+/g) || []).map(t => +t.slice(1)), 0);
    const detail = e.DB.raw.prepare('EXPLAIN QUERY PLAN ' + q).all(...Array(n).fill(null)).map(r => r.detail);
    assert.ok(!detail.some(l => /^SCAN /.test(l)), q + ' -> ' + detail.join(' | '));
  }
});

test('the privacy page says what the email option keeps, here and at Cloudflare, and for how long', async () => {
  const page = await (await worker.fetch(new Request(SITE + '/privacy'), env())).text();
  assert.match(page, /email address/); assert.ok(page.includes(`${LINK_MINUTES} minutes`));
  assert.match(page, /Email preview/); assert.match(page, /30 days/);
  assert.doesNotMatch(page, /We don't ask for your email address/);
});

// Two players' requests for one address, one either side of the hour, with the previous hour one short of the cap of
// three. A reads the clock at 10:59:59 and is held once at its first statement on the address's counts, either just
// before that statement runs (`before`) or just after it (`after`); B reads 11:00:00 and runs to the end; then A goes on.
// Either way only one link may go out and the counts may never pass three.
async function crossTheHour(when) {
  const realNow = Date.now, H = Date.UTC(2026, 11, 9, 11), id = await addressId('ann@example.com');
  const e = env();
  e.DB.raw.prepare('INSERT INTO usage (day, key, n) VALUES (?, ?, 2)').run(dayOf(H - 3_600_000), `email-addr:${id}:${hourKey(H - 3_600_000)}`);
  let reached, release; const atGate = new Promise(r => { reached = r; }), gate = new Promise(r => { release = r; });
  let hold = true; const prepare = e.DB.prepare.bind(e.DB);
  // Every way a statement can run (first, all, run) goes through the gate, so a limiter that reads with one and writes
  // with another is still held at its first statement on the address's counts.
  e.DB.prepare = sql => { const st = prepare(sql); return { ...st, bind: (...a) => { const b = st.bind(...a);
    const gated = m => async () => {
      const mine = hold && a.some(x => typeof x === 'string' && x.startsWith('email-addr:'));
      if (mine) hold = false;
      if (mine && when === 'before') { reached(); await gate; }
      const out = await b[m]();
      if (mine && when === 'after') { reached(); await gate; }
      return out;
    };
    return { ...b, first: gated('first'), all: gated('all'), run: gated('run') }; } }; };
  let clock = H - 1000; Date.now = () => clock;
  try {
    const a = ask(e, 'ann@example.com', { ip: '198.51.100.1' });
    await atGate;
    clock = H; await ask(e, 'ann@example.com', { ip: '198.51.100.2' });
    clock = H - 900; release(); await a;
  } finally { Date.now = realNow; e.DB.prepare = prepare; }
  const counted = rows(e, "SELECT SUM(n) AS n FROM usage WHERE key LIKE 'email-addr:%'")[0].n;
  assert.equal(e.EMAIL.sent.length, 1, 'one link, not two'); assert.equal(counted, 3, 'never past the cap of three');
}

test('the hourly window is one indexed statement', async () => {
  const { WINDOW_SQL } = await import('../src/email.js');
  const plan = makeD1().raw.prepare('EXPLAIN QUERY PLAN ' + WINDOW_SQL).all(...Array(7).fill(null)).map(r => r.detail);
  assert.ok(!plan.some(l => /^SCAN usage/.test(l)), plan.join(' | '));
});

// Needs the next-hour term: A's statement runs after B's, so A must count B's hour too.
test('across the hour, A held after reading the clock and before its statement: the next hour counts', () => crossTheHour('before'));

// Needs the check and the count to be one statement: split into a read and a write, B would run in between.
test('across the hour, A held after its first statement: a read and its write can’t be split', () => crossTheHour('after'));

test('per-client limit: an IPv6 /64 is one client', async () => {
  const e = env();
  for (let i = 0; i < 20; i++) assert.equal((await ask(e, `p${i}@example.com`, { ip: `2001:db8:1:2:${i.toString(16)}::1` })).status, 200);
  assert.equal((await ask(e, 'more@example.com', { ip: '2001:DB8:1:2:ffff:ffff:ffff:ffff' })).status, 429, 'the rest of the /64 is the same client');
  assert.equal((await ask(e, 'more@example.com', { ip: '2001:db8:1:3::1' })).status, 200, 'the next /64 is another');
});

test('the site-wide allowance is charged only for sends that go out', async () => {
  const e = env({ EMAIL_DAILY_SENDS: '1', EMAIL: fakeMail({ fail: true }) });
  const error = console.error; console.error = () => {};
  try { for (let i = 0; i < 3; i++) assert.equal((await ask(e, `f${i}@example.com`, { ip: '198.51.100.' + i })).status, 200); } finally { console.error = error; }
  assert.equal(rows(e, "SELECT n FROM usage WHERE key = 'email-sends'")[0].n, 0, 'failed sends are given back');
  e.EMAIL = fakeMail();
  assert.equal((await ask(e, 'ok@example.com', { ip: '198.51.100.9' })).status, 200);
  assert.equal(e.EMAIL.sent.length, 1, 'the day’s one send was still there');
  assert.equal((await ask(e, 'ok2@example.com', { ip: '198.51.100.10' })).status, 503);
});

test('the privacy page says per-mailbox and per-network counts aren’t linked to an account, and how long they last', async () => {
  const page = await (await worker.fetch(new Request(SITE + '/privacy'), env())).text();
  assert.match(page, /kept under hashes of their own, different from your account’s/); assert.match(page, /not in your download and not removed when you delete your account/);
});

test('old counts go on link requests too, by UTC day: none is more than two days old once the cleanup has run', async () => {
  const realNow = Date.now, D = Date.UTC(2026, 11, 1);
  const e = env();
  const add = (at, key) => e.DB.raw.prepare('INSERT INTO usage (day, key, n) VALUES (?, ?, 1)').run(dayOf(at), key);
  add(D + 1000, 'just-after-midnight'); add(D + 86_400_000 + 1000, 'yesterday');
  Date.now = () => D + 2 * 86_400_000 + 1000; // two days and a second after the first count
  try { assert.equal((await ask(e, 'ann@example.com')).status, 200); } finally { Date.now = realNow; }
  assert.deepEqual(rows(e, "SELECT key FROM usage WHERE key IN ('just-after-midnight', 'yesterday')").map(r => r.key), ['yesterday'], 'a link request, not only a sign-in, removes it');
  const page = await (await worker.fetch(new Request(SITE + '/privacy'), env())).text();
  assert.match(page, /whenever anyone signs in or asks for a sign-in link removes every count from before yesterday/);
});

// The write deadline (WRITE_DEADLINE_MS, http.js): nothing an email request does is written once it has passed.
async function lateBody(e, path, body, deadlineMs) {
  const now = Date.now; let sent = false;
  const text = form(body);
  const stream = new ReadableStream({ pull(ctl) { if (sent) return ctl.close(); sent = true; const late = now() + deadlineMs + 1000; Date.now = () => late; ctl.enqueue(new TextEncoder().encode(text)); } }, { highWaterMark: 0 });
  // Writes made once the clock has moved on are recorded.
  const writes = []; const prepare = e.DB.prepare.bind(e.DB), batch = e.DB.batch.bind(e.DB);
  e.DB.prepare = sql => { if (Date.now !== now && /^\s*(INSERT|UPDATE|DELETE)/i.test(sql)) writes.push(sql.trim().slice(0, 50)); return prepare(sql); };
  e.DB.batch = s => { if (Date.now !== now) writes.push('batch'); return batch(s); };
  try {
    const r = await worker.fetch(new Request(SITE + path, { method: 'POST', duplex: 'half', headers: { 'content-type': 'application/x-www-form-urlencoded', origin: SITE, 'cf-connecting-ip': '203.0.113.5' }, body: stream }), e);
    return { r, writes };
  } finally { Date.now = now; e.DB.prepare = prepare; e.DB.batch = batch; }
}

test('email: a link request or a link use whose body arrives after the deadline writes nothing', async () => {
  const { WRITE_DEADLINE_MS } = await import('../src/http.js');
  const e = env();
  let { r, writes } = await lateBody(e, '/auth/email', { email: 'ann@example.com' }, WRITE_DEADLINE_MS);
  assert.equal(r.status, 408); assert.deepEqual(writes, []);
  assert.equal(e.EMAIL.sent.length, 0);
  assert.equal(rows(e, "SELECT * FROM usage WHERE key LIKE 'email-%'").length, 0, 'no counts taken');
  assert.equal(rows(e, 'SELECT * FROM email_links').length, 0);
  // A link sent in time, used by a request that comes too late: the link is still there, unused, and no session.
  assert.equal((await ask(e, 'ann@example.com')).status, 200);
  const t = tokenOf(e.EMAIL.sent.at(-1));
  ({ r, writes } = await lateBody(e, '/auth/email/link', { t }, WRITE_DEADLINE_MS));
  assert.equal(r.status, 408); assert.deepEqual(writes, []);
  assert.deepEqual(rows(e, 'SELECT used FROM email_links').map(x => x.used), [0]);
  assert.equal(rows(e, 'SELECT * FROM sessions').length, 0); assert.equal(rows(e, 'SELECT * FROM users').length, 0);
  assert.equal((await use(e, t)).status, 302, 'the link still works');
});

// Runs `run` with the clock jumping past the deadline right after the statement `at` picks out.
async function jumpAfter(e, at, run) {
  const { WRITE_DEADLINE_MS } = await import('../src/http.js');
  const now = Date.now; const prepare = e.DB.prepare; let jumped = false;
  e.DB.prepare = sql => {
    const st = prepare(sql);
    return { ...st, bind: (...a) => {
      const b = st.bind(...a);
      const wrap = f => async () => { const r = await b[f](); if (!jumped && at(sql, a)) { jumped = true; const late = now() + WRITE_DEADLINE_MS + 1000; Date.now = () => late; } return r; };
      return { ...b, first: wrap('first'), run: wrap('run'), all: wrap('all') };
    } };
  };
  try { return { res: await run(), jumped: () => jumped }; } finally { Date.now = now; e.DB.prepare = prepare; }
}

test('email: the link is sent after the answer, and past the deadline it writes nothing new (cleanup of a failed send still runs)', async () => {
  // Past the deadline when delivery starts (just after the per-client count): no address counts, no link, no email.
  let e = env();
  let { res, jumped } = await jumpAfter(e, (sql, a) => /^INSERT INTO usage/.test(sql) && String(a[1]).startsWith('email-ip:'), () => ask(e, 'ann@example.com'));
  assert.ok(jumped()); assert.equal(res.status, 200, 'the answer never says');
  assert.equal(rows(e, "SELECT * FROM usage WHERE key LIKE 'email-addr:%' OR key LIKE 'email-box:%' OR key = 'email-sends'").length, 0);
  assert.equal(rows(e, 'SELECT * FROM email_links').length, 0); assert.equal(e.EMAIL.sent.length, 0);
  // A send that fails after the deadline is still cleaned up and given back: the cleanup only undoes this request's own
  // writes, and a send that never went out must not count against the site's daily allowance.
  e = env({ EMAIL: fakeMail({ fail: true }) });
  ({ res, jumped } = await jumpAfter(e, sql => /^INSERT INTO email_links/.test(sql), () => ask(e, 'ann@example.com')));
  assert.ok(jumped()); assert.equal(res.status, 200);
  assert.deepEqual(rows(e, "SELECT n FROM usage WHERE key = 'email-sends'").map(x => x.n), [0], 'refunded after the deadline');
  assert.equal(rows(e, 'SELECT * FROM email_links').length, 0, 'cleaned up after the deadline');
  // The same failure in time is cleaned up and given back.
  e = env({ EMAIL: fakeMail({ fail: true }) });
  assert.equal((await ask(e, 'ann@example.com')).status, 200);
  assert.deepEqual(rows(e, "SELECT n FROM usage WHERE key = 'email-sends'").map(x => x.n), [0]);
  assert.equal(rows(e, 'SELECT * FROM email_links').length, 0);
  // Past it just after the link is claimed: the sign-in is finished anyway, once, so the link isn't burned for nothing.
  e = env();
  assert.equal((await ask(e, 'ann@example.com')).status, 200);
  const t = tokenOf(e.EMAIL.sent.at(-1));
  ({ res, jumped } = await jumpAfter(e, sql => /^UPDATE email_links SET used = 1/.test(sql), () => use(e, t)));
  assert.ok(jumped()); assert.equal(res.status, 302);
  assert.equal(rows(e, 'SELECT * FROM users').length, 1); assert.equal(rows(e, 'SELECT * FROM sessions').length, 1);
  assert.equal((await me(e, cookieOf(res))).name.startsWith('Player #'), true, 'the new session works');
  assert.equal((await use(e, t)).status, 410, 'and only once');
  assert.equal(rows(e, 'SELECT * FROM sessions').length, 1);
});

test('the per-mailbox count is never keyed by the account id, even for a plain address', async () => {
  const e = env();
  for (const a of ['ann@example.com', 'bob.smith@gmail.com', 'Cat+x@Example.com']) {
    assert.notEqual(await mailboxId(a), await addressId(a), a);
    assert.equal(await mailboxId(a), await sha256('box:' + mailboxKey(a)));
  }
  assert.equal((await ask(e, 'ann@example.com')).status, 200);
  const id = await addressId('ann@example.com');
  const keys = rows(e, "SELECT key FROM usage WHERE key LIKE 'email-%'").map(r => r.key);
  // Only the exact-address count names the account; the mailbox and network counts don't contain its id.
  assert.deepEqual(keys.filter(k => k.includes(id)).map(k => k.split(':')[0]), ['email-addr']);
  assert.equal(keys.filter(k => k.startsWith('email-box:')).length, 1);
});
