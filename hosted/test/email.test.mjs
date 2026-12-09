// Email sign-in links (src/email.js).
process.env.TZ = 'UTC';
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeD1 } from './d1.mjs';
import worker from '../src/worker.js';
import { LINK_MINUTES, PER_ADDRESS_HOURLY, PER_IP_HOURLY, addressId, cleanAddress } from '../src/email.js';

const SITE = 'https://quest.example.com';
const LOCAL = 'http://localhost:8787';
function fakeMail({ fail = false } = {}) {
  const sent = [];
  return { sent, send: async m => { sent.push(m); if (fail) { const e = new Error('upstream said: ' + m.to); e.code = 'E_INTERNAL_SERVER_ERROR'; throw e; } return { messageId: 'm' + sent.length }; } };
}
function env(extra = {}) {
  return { DB: makeD1(), DEV_LOGIN: '0', ASSETS: { fetch: async () => new Response('<game>') }, EMAIL: fakeMail(), EMAIL_FROM: 'signin@mail.example.com', ...extra };
}
const form = obj => new URLSearchParams(obj).toString();
const post = (e, path, body, { base = SITE, origin = base, ip = '203.0.113.5', cookie } = {}) => worker.fetch(new Request(base + path, {
  method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', ...(origin ? { origin } : {}), 'cf-connecting-ip': ip, ...(cookie ? { cookie } : {}) }, body: form(body),
}), e);
const ask = (e, email, opts) => post(e, '/auth/email', { email }, opts);
const linkOf = m => new URL(m.text.match(/https?:\/\/\S+/)[0]);
const tokenOf = m => linkOf(m).searchParams.get('t');
const use = (e, t, extra = {}, opts) => post(e, '/auth/email/link', { t, ...extra }, opts);
const cookieOf = r => r.headers.get('set-cookie').split(';')[0];
const me = async (e, c) => (await worker.fetch(new Request(SITE + '/api/me', { headers: { cookie: c } }), e)).json();
async function signInByEmail(e, address, extra) {
  assert.equal((await ask(e, address)).status, 200);
  const r = await use(e, tokenOf(e.EMAIL.sent.at(-1)), extra);
  assert.equal(r.status, 302);
  return cookieOf(r);
}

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
  // ...and the same answer again when the address has used up its links this hour, or the send fails.
  const quiet = env(); for (let i = 0; i < PER_ADDRESS_HOURLY; i++) await ask(quiet, 'known@example.com');
  const limited = await ask(quiet, 'known@example.com');
  assert.equal(limited.status, 200); assert.equal(await limited.text(), await (await ask(env(), 'x@example.com')).text());
  const broken = env({ EMAIL: fakeMail({ fail: true }) });
  const failed = await ask(broken, 'known@example.com');
  assert.equal(failed.status, 200); assert.equal(await failed.text(), await (await ask(env(), 'x@example.com')).text());
  assert.equal(broken.DB.raw.prepare('SELECT COUNT(*) AS n FROM email_links').get().n, 0, 'a link that was never sent is not kept');
});

test('rate limits: per address and per client, each hour', async () => {
  // Fixed numbers here, not the module's, so raising a limit fails this test.
  assert.equal(PER_ADDRESS_HOURLY, 3); assert.equal(PER_IP_HOURLY, 20);
  const e = env();
  for (let i = 0; i < 5; i++) assert.equal((await ask(e, i % 2 ? 'Ann@Example.com' : ' ann@example.COM', { ip: '198.51.100.' + i })).status, 200);
  assert.equal(e.EMAIL.sent.length, 3, 'the same address (any case) gets at most this many links an hour, from any client');
  const e2 = env();
  for (let i = 0; i < 20; i++) assert.equal((await ask(e2, `p${i}@example.com`)).status, 200);
  assert.equal((await ask(e2, 'one-more@example.com')).status, 429);
  assert.equal(e2.EMAIL.sent.length, 20);
  assert.equal((await ask(e2, 'one-more@example.com', { ip: '198.51.100.9' })).status, 200, 'another client is not affected');
  // The next hour starts fresh.
  e2.DB.raw.exec("UPDATE usage SET key = replace(key, substr(key, -13), '2000-01-01T00')");
  assert.equal((await ask(e2, 'again@example.com')).status, 200);
});

test('a link works once', async () => {
  const e = env();
  await ask(e, 'ann@example.com');
  const t = tokenOf(e.EMAIL.sent[0]);
  const first = await use(e, t);
  assert.equal(first.status, 302); assert.match(first.headers.get('set-cookie'), /__Host-bq_session=/);
  assert.equal((await use(e, t)).status, 410);
  assert.equal(e.DB.raw.prepare('SELECT COUNT(*) AS n FROM email_links').get().n, 0, 'the used link and its address are gone');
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

test('a link expires after 15 minutes, and the expired row (with its address) is swept', async () => {
  assert.equal(LINK_MINUTES, 15);
  const e = env();
  const before = Date.now();
  await ask(e, 'ann@example.com');
  const row = e.DB.raw.prepare('SELECT expires_at FROM email_links').get();
  assert.ok(row.expires_at >= before + 15 * 60_000 && row.expires_at <= Date.now() + 15 * 60_000);
  e.DB.raw.exec('UPDATE email_links SET expires_at = ' + (Date.now() - 1));
  const t = tokenOf(e.EMAIL.sent[0]);
  assert.equal((await worker.fetch(new Request(SITE + '/auth/email/link?t=' + t), e)).status, 410);
  assert.equal((await use(e, t)).status, 410);
  await ask(e, 'bob@example.com', { ip: '198.51.100.3' });
  assert.deepEqual(e.DB.raw.prepare('SELECT address FROM email_links').all().map(r => r.address), ['bob@example.com'], 'the expired one was swept');
});

test('only the token’s hash is stored, and only a hash of the client’s network address', async () => {
  const e = env();
  await ask(e, 'ann@example.com', { ip: '203.0.113.77' });
  const t = tokenOf(e.EMAIL.sent[0]);
  assert.equal(t.length, 43, '256 bits');
  const { sha256 } = await import('../src/http.js');
  assert.equal(e.DB.raw.prepare('SELECT token_hash FROM email_links').get().token_hash, await sha256(t));
  for (const { name } of e.DB.raw.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all()) {
    const dump = JSON.stringify(e.DB.raw.prepare(`SELECT * FROM ${name}`).all());
    assert.ok(!dump.includes(t), name + ' holds the token'); assert.ok(!dump.includes('203.0.113.77'), name + ' holds the IP');
  }
});

test('opening the link only shows a button; it does not sign in or use the link up', async () => {
  const e = env();
  await ask(e, 'ann@example.com');
  const link = linkOf(e.EMAIL.sent[0]);
  assert.equal(link.origin + link.pathname, SITE + '/auth/email/link');
  for (let i = 0; i < 3; i++) {
    const r = await worker.fetch(new Request(link), e);
    assert.equal(r.status, 200); assert.equal(r.headers.get('set-cookie'), null);
    assert.equal(r.headers.get('cache-control'), 'no-store');
    const html = await r.text();
    assert.match(html, /<form method="post" action="\/auth\/email\/link">/); assert.match(html, /name="name"/, 'a new player picks a name');
  }
  assert.equal(e.DB.raw.prepare('SELECT used FROM email_links').get().used, 0);
  assert.equal(e.DB.raw.prepare('SELECT COUNT(*) AS n FROM users').get().n, 0);
  assert.equal((await use(e, link.searchParams.get('t'))).status, 302, 'still good after being opened');
  // A token that isn't one of ours never reaches the page.
  assert.equal((await worker.fetch(new Request(SITE + '/auth/email/link?t="><script>x</script>'), e)).status, 410);
});

test('requesting and using a link need our own origin', async () => {
  const e = env();
  for (const origin of ['https://evil.example', null]) {
    assert.equal((await ask(e, 'ann@example.com', { origin })).status, 403, String(origin));
  }
  assert.equal((await worker.fetch(new Request(SITE + '/auth/email?email=ann@example.com'), e)).status, 403, 'not by GET');
  assert.equal(e.EMAIL.sent.length, 0);
  await ask(e, 'ann@example.com');
  const t = tokenOf(e.EMAIL.sent[0]);
  for (const origin of ['https://evil.example', null]) {
    assert.equal((await use(e, t, {}, { origin })).status, 403, String(origin));
  }
  assert.equal(e.DB.raw.prepare('SELECT used FROM email_links').get().used, 0, 'a refused use leaves the link alone');
  assert.equal((await use(e, t)).status, 302);
});

test('the address is kept nowhere but the pending link; the account is keyed by its hash', async () => {
  const e = env();
  const c = await signInByEmail(e, '  Ann.Lee@Example.COM ', { name: 'Ann' });
  const id = await addressId('ann.lee@example.com');
  const user = e.DB.raw.prepare("SELECT * FROM users WHERE provider = 'email'").get();
  assert.equal(user.provider_id, id);
  assert.match(user.name, /^Ann #[0-9a-f]{6}$/);
  // Every table, every column: the address (any case) and its local part appear nowhere.
  for (const { name } of e.DB.raw.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all()) {
    const dump = JSON.stringify(e.DB.raw.prepare(`SELECT * FROM ${name}`).all()).toLowerCase();
    assert.ok(!dump.includes('ann.lee'), name);
  }
  // Signing in again (any case) is the same account, and keeps the name chosen the first time.
  const again = await signInByEmail(e, 'ANN.LEE@example.com', { name: 'Someone Else' });
  const a = await me(e, c), b = await me(e, again);
  assert.equal(a.id, b.id); assert.equal(b.name, user.name);
  // The second link page doesn't ask for a name.
  await ask(e, 'ann.lee@example.com', { ip: '198.51.100.7' });
  assert.doesNotMatch(await (await worker.fetch(new Request(linkOf(e.EMAIL.sent.at(-1))), e)).text(), /name="name"/);
});

test('the default name is the part before @, cleaned and tagged like a Google name', async () => {
  const e2 = env();
  const c2 = await signInByEmail(e2, 'conor.b@example.com');
  assert.match((await me(e2, c2)).name, /^conor\.b #[0-9a-f]{6}$/);
  const e3 = env();
  const c3 = await signInByEmail(e3, 'x@example.com', { name: '＠ghlogin' });
  assert.match((await me(e3, c3)).name, /^ghlogin #[0-9a-f]{6}$/, 'never passes for a GitHub login');
});

test('the link is printed only in local development, and never sent there', async () => {
  const logs = [], log = console.log, error = console.error;
  console.log = (...a) => logs.push(a.join(' ')); console.error = (...a) => logs.push(a.map(x => typeof x === 'string' ? x : JSON.stringify(x)).join(' '));
  try {
    const dev = env({ DEV_LOGIN: '1' });
    assert.equal((await ask(dev, 'ann@example.com', { base: LOCAL })).status, 200);
    assert.equal(dev.EMAIL.sent.length, 0);
    assert.equal(logs.length, 1); assert.match(logs[0], /http:\/\/localhost:8787\/auth\/email\/link\?t=/);
    logs.length = 0;
    // DEV_LOGIN set but not on localhost (a misconfigured deploy): sent, nothing printed.
    const prod = env({ DEV_LOGIN: '1' });
    assert.equal((await ask(prod, 'ann@example.com')).status, 200);
    assert.equal(prod.EMAIL.sent.length, 1); assert.deepEqual(logs, []);
    // A failed send logs only a label and code locations: not the address, not the link.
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
    assert.equal((await worker.fetch(new Request(SITE + '/auth/email/link?t=' + 'a'.repeat(43)), e)).status, 503);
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
  const seen = [], prepare = e.DB.prepare.bind(e.DB);
  e.DB.prepare = sql => { seen.push(sql); return prepare(sql); };
  assert.equal((await call('GET', '/api/account/export')).status, 200);
  assert.equal((await call('POST', '/api/account/delete', { confirm: 'delete my account' })).status, 200);
  e.DB.prepare = prepare;
  assert.deepEqual(e.DB.raw.prepare('SELECT address FROM email_links').all().map(r => r.address), ['bob@example.com'], 'Ann’s pending link went with the account');
  assert.equal(e.DB.raw.prepare("SELECT COUNT(*) AS n FROM users WHERE provider = 'email'").get().n, 1);
  for (const q of seen.filter(q => /email_links|email-addr/.test(q))) {
    const n = Math.max((q.match(/\?(?!\d)/g) || []).length, ...(q.match(/\?\d+/g) || []).map(t => +t.slice(1)), 0);
    const detail = e.DB.raw.prepare('EXPLAIN QUERY PLAN ' + q).all(...Array(n).fill(null)).map(r => r.detail);
    assert.ok(!detail.some(l => /^SCAN /.test(l)), q + ' -> ' + detail.join(' | '));
  }
});

test('the privacy page says what the email option keeps, and for how long', async () => {
  const page = await (await worker.fetch(new Request(SITE + '/privacy'), env())).text();
  assert.match(page, /email address/); assert.ok(page.includes(`${LINK_MINUTES} minutes`));
  assert.doesNotMatch(page, /We don't ask for your email address/);
});
