# Builder Quest on our own site

The same game as the Claude artifact, playable without a Claude account. Plan and decisions: [docs/hosted-game.md](../docs/hosted-game.md).

**Status:** runs locally. Nothing is deployed yet.

## How it works

- **One game file.** `scripts/build.mjs` takes the built game (`web/dist/index.html`) and loads `runtime/runtime.js` before it. The runtime defines `window.claude.use` for `user`, `db` and `downloads`, answered by this Worker. The artifact is unchanged.
- **Database rules on the server.** `src/rules.js` enforces `web/capabilities.json`, the same declaration the artifact uses, so the rules have one home. `data/users/<id>/` stays private to that player, the owner included.
- **Ada on our side.** The page sends a quest id and the player's work to `/api/ada/judge` (or an idea to `/api/ada/coach`). The server builds the prompt itself from `core/prompts.js`, so the page can't send its own prompts to our API key. There's no `sample` capability on this site.
  - Caps: `ADA_OFF` is the kill switch. `ADA_PLAYER_JUDGE_DAILY` (20) and `ADA_PLAYER_COACH_DAILY` (10) limit each player per day, and `ADA_DAILY_CALLS` (600) limits everyone together. Only a call the API turns away for load (429 rate limited, or 529 overloaded) gives the turn back. Any other failure stays counted: a server error, timeout or lost connection may have been billed, and a bad request a player could cause on purpose would otherwise be a way around the limit.
  - Every verdict is stored in the `verdicts` table.
- **Limits.** A player can save at most 1,000 documents and 2 MB in total, the whole site at most 300 MB (`ALL_BYTES`), and documents only in the collections the rules name. Polling never reveals anything about what a player can't read.
- **Sign-in.** GitHub and Google, each started only by a same-origin POST, with PKCE. GitHub players are shown by their login with an `@`, which is unique, so nobody can pose as someone else. Google players are shown by their Google name plus a short tag from their account id ("Alex Chen #3f9a1c"), because Google names aren't unique. Hidden characters are removed and the name can never start with `@`, so it can't pass for a GitHub login. Google sign-in asks only for `openid profile`, so it never gives us an email address.
  - **Email links** (`src/email.js`), on the same `users` and `sessions` tables. The landing page's form POSTs the address to `/auth/email`, which always gives the same answer for a well-formed address (account or not, limit reached or not, send failed or not), so it can't be used to learn who plays. The answer goes back before the address's limits are checked or anything is sent (`ctx.waitUntil`), so its timing can't tell either. Limits, counted under hashes in `usage`, each checked and counted in one statement (`WINDOW_SQL`) over the previous, current and next clock hour together, so no 60 minutes see more, even when requests cross the hour out of order: 3 links per address and 3 per mailbox (`mailboxKey`: no +tag on any domain, no dots for Gmail; `PER_ADDRESS_HOURLY`), 20 requests per client network address, an IPv6 address counting by its /64 (`PER_IP_HOURLY`, `clientKey`, answered 429), and 500 links a day for the whole site (`EMAIL_DAILY_SENDS`, default `DAILY_SENDS`, answered 503), charged only for sends that go out. The link carries a random 256-bit token in its fragment (`/auth/email/link#t=...`), which browsers never send, so it never reaches request logs even when a mail scanner opens the link. Only its SHA-256 is stored, with the address, a 15-minute expiry and a used flag. The link's page changes nothing: a short script moves the token into a form, and the Sign in button POSTs it from our own origin (the page keeps the Worker's same-origin referrer policy, since `no-referrer` would send `Origin: null`). One `UPDATE ... RETURNING` uses it up, so it works once. The address is lowercased whole and the link is sent to that spelling, so the mailbox that receives the link is the one the account id names. The account's provider id is its SHA-256, and the address itself stays only in the pending link's row, which is deleted when it is used, and expired rows are swept at the start of every link request and on every sign-in. The name is chosen on the first sign-in (default: the part before the @), cleaned like a Google name, with a random tag. Without the `EMAIL` binding and `EMAIL_FROM` the option is hidden and `/auth/email` answers 503 `off`.
  - A session is a random token in an HttpOnly cookie, and only its hash is stored.
- **Live updates.** Subscriptions are polled every 4 seconds while the tab is visible, and straight after a save. Each poll reads one small row per subscription.
- **Spend.** One counted request is one billable call: the Worker turns off SDK retries and refusal fallbacks, so the daily caps bound spend.

- **Suspension** (`src/suspend.js`). The owner suspends a player from the Beta view (or `POST /api/owner/suspend` with `{id, on, reason}`, from our own page, owner only). It is kept in `suspensions` by sign-in identity, like the daily counts, so deleting the account and signing in again comes back suspended; it is lifted by player id, or by its sign-in `key` from `GET /api/owner/suspensions` once the account is gone. A suspended player can still sign in, read, download their data (which includes the suspension and its reason) and delete their account. Every write (document saves, leases, Ada judge and coach) gets 403 `suspended`, checked before any count is taken. Their public documents, `<collection>/<their id>` in every collection everyone can read and each player writes their own of (worked out from the rules: players, square, cheers, guilds, members, asks, thanks), read as absent to everyone else, the owner included, in document gets, collection gets and watches; they still see their own. A hidden document reads exactly like one never written (version 0); collection reads leave hidden rows out in SQL, before the row limit. `/api/profiles` gives others an empty name for them, as for an unknown id, so the page shows "Someone". Suspending and lifting bump those documents' and collections' revisions, so open pages read them again. Saves, leases and verdicts also check in the write itself (as they do for a deleted account), so a request that passed the check just before a suspension landed writes nothing and gets `suspended`. Signing in while suspended keeps the old name. When to suspend is Conor's call. Credits other players gave them drop out on the page because they are no longer on the Players list. Accepted residual: if a suspended player deletes their account, the collections their hidden records were in still get a new revision, so a watcher can see that something changed without seeing what.

- **Badges and XP come from the server.** In the artifact the page works out a player's XP, level and badges and saves them to `players/<id>`, so a player could edit them. Here the server works them out from its own `verdicts` table (`src/progress.js`, using the same `core/rules.js`). It saves `players/<id>` after every verdict, including the `judged` list of passes that backs "Helped by" credits (every counted pass here was judged by Ada), and refuses the page's writes to it, so the page never tries to republish it. That record is what other players see. A player's view of their own room still comes from their own records, so only they can fool themselves. Secret badges that read the local hour use the timezone offset the browser sends with each judging.

**Known limits for the beta,** accepted for now from the security reviews:
- A collection snapshot isn't paginated. A collection would need roughly 50 MB of documents to hit D1's limit, and a failure there affects only that subscription.
- The daily Ada budget is shared. A handful of throwaway GitHub accounts could use up the 600 calls and lock everyone out until the next day. `ADA_DAILY_CALLS` and the kill switch are the levers.
- Two tabs of the same player that change the same document within a few seconds (both town signs, or two quest suggestions) can overwrite each other: the last save wins.
- Deleting an account removes every document the player last wrote, including any in places they could write only while they held a role (an admin's `evals` docs). Roles are only ever ours.
- Saves made at exactly the same moment can overshoot a quota by a few documents.
- An email account's id is an unsalted SHA-256 of the address, as asked for. Anyone holding the database could check whether a given address plays, by hashing it. A keyed hash (a secret) would stop that, at the cost of losing every email account if the secret were lost.
- The site-wide daily cap is also a lever against us: someone with many network addresses can use it up, and then email sign-in pauses for everyone until the next UTC day. GitHub and Google sign-in still work. Raising `EMAIL_DAILY_SENDS` is the answer. Players who already have an account are not exempt: telling them apart before sending would need a lookup whose answer must never show, and the simple cap was preferred.
- Per-mailbox and per-network counts can't be tied to an account, so they aren't in the download and aren't removed on deletion; like all counts, they go within two days.
- Email sign-in needs JavaScript on the link's page (the token is read from the fragment). The game needs it anyway.
- Addresses are plain ASCII; international addresses can't use email sign-in. A mailbox on one of the rare servers that treat upper and lower case as different can't either, if its name has capitals.
- GitHub logins can be renamed and reclaimed. Players are matched by their numeric GitHub id, but a reclaimed login could show the same handle.
- Ada's prompts are the artifact's, read in public. The judge evals (`evals/judge/`) cover injection attempts.

**Cost, measured 2026-12-08 on the 55 judge evals at the server's settings (effort `low`):**

| Model | Correct | Cost per verdict |
| --- | --- | --- |
| Claude Haiku 5.5 | 53/55 | about $0.0002 |
| Claude Sonnet 5.5 | 53/55 | about $0.003 |
| Claude Opus 5.5 | 55/55 | about $0.007 |

Opus is the default. At the 600-call daily cap, that is at most about $4 a day.

## Run it locally

```bash
cd hosted
npm install
printf 'DEV_LOGIN=1\nADA_FAKE=1\nOWNERS=dev:boss\n' > .dev.vars   # local only; never set these when deployed
npm run dev > .dev.log 2>&1                                    # http://127.0.0.1:8787; the email check reads its log
BQ_URL=http://127.0.0.1:8787 BQ_DEV_LOG=.dev.log python3 test/e2e_hosted.py   # in another terminal
npm test                                                       # rules, server, caps (also run by scripts/check.sh)
```

`DEV_LOGIN` adds a local test sign-in, and it works only on localhost. With it, the email option shows on localhost too, and the sign-in link is printed in the `wrangler dev` console instead of sent, so no binding is needed. `ADA_FAKE` passes every submission without calling a model. To try the real Ada locally, put `ANTHROPIC_API_KEY=...` in `.dev.vars` instead of `ADA_FAKE`.

## Going live (Conor)

Each step is a deliberate action on our accounts. CI never deploys this.

1. `npx wrangler d1 create builder-quest`, then put the id in `wrangler.jsonc`.
2. `npx wrangler d1 execute builder-quest --remote --file=schema.sql`. Run it again whenever `schema.sql` changes: every statement is `IF NOT EXISTS`, so re-running only adds what is new. Every sign-in, not only email, now clears expired rows from `email_links`, so a database made before that table existed needs this before the deploy. The same goes for `suspensions`: every page load reads it (`/api/me`), so deploying the code before the table exists breaks the game for everyone.
3. Create a GitHub OAuth app (org settings, Developer settings, OAuth Apps).
   - Callback: `https://<site>/auth/github/callback`.
   - Put its client id in `wrangler.jsonc` as `GITHUB_CLIENT_ID`, then run `npx wrangler secret put GITHUB_CLIENT_SECRET`.
   - Optional, Google too: in Google Cloud console, create an OAuth client (Web application) with the redirect URI `https://<site>/auth/google/callback`. The consent screen needs only the `openid` and `profile` scopes. Put its client id in `wrangler.jsonc` as `GOOGLE_CLIENT_ID`, then run `npx wrangler secret put GOOGLE_CLIENT_SECRET`. Either button shows only when its client id is set.
   - Optional, email links too (Cloudflare Email Sending needs the Workers paid plan). The sending domain isn't chosen yet; `<sending-domain>` below stands for it.
     1. In the Cloudflare dashboard, **Compute & AI > Email Service > Onboard Domain**, pick `<sending-domain>` and let it add the DNS records it asks for (SPF and DKIM; add a DMARC record too if the domain has none). Or run `npx wrangler email sending enable <sending-domain>`, then `npx wrangler email sending dns get <sending-domain>` to see the records. They usually take 5 to 15 minutes.
     2. **Turn Email preview off:** Email Sending, select the domain, Settings, toggle off **Enable email preview**. It is on by default for domains onboarded since 2026-07-02, and it keeps a copy of every message, sign-in link included, for about seven days. The privacy page says it is off. The Activity log still keeps each send's recipient and delivery status (viewable for up to 30 days), which the privacy page also says.
     3. In `wrangler.jsonc`, set `EMAIL_FROM` to `signin@<sending-domain>` and uncomment the `send_email` binding, with the same address in `allowed_sender_addresses`.
     4. Optional: `EMAIL_DAILY_SENDS` (default 500) caps the links the whole site sends a day.
     5. After deploying, sign in once with a real address you own, and check the link arrives and isn't in spam.
4. Run `npx wrangler secret put ANTHROPIC_API_KEY`, with a key from a workspace that has a spend limit.
5. Set `OWNERS` to `github:<your numeric GitHub id>`.
6. Run `npm run build && npx wrangler deploy`.

## Operating it (Conor)

Set these up once, after the first deploy.

**Alerts.** `wrangler.jsonc` turns on Workers Logs and **Issues**, which groups uncaught exceptions, 5xx responses and error-level logs. The Worker logs at error level for every unexpected Ada failure, every document read that fails during polling, every request that fails with a 500, and when Ada's daily budget (`ADA_DAILY_CALLS`) runs out. Those logs carry a fixed label, the error's name, HTTP status and code locations, never the error's message, which can hold an upstream response or a player's text.
- In the dashboard, open the Worker, then **Issues**, then **Automations**, and add one with an occurrence threshold of 1. Destinations are a webhook, a chat service or an incident tool (a Discord or Slack webhook works). A recurrence trigger tells you when an issue comes back after a quiet spell.
- Under **Billing**, then **Spend limits**, add a Workers email alert, with usage blocking off, so a traffic spike reaches you before the bill does. The Anthropic workspace's own spend limit caps Ada.

**Backups.** D1 Time Travel is always on: the database can be restored to any minute within the last 30 days on the Workers Paid plan, or 7 days on Free. The privacy page's "up to 30 days" assumes Paid. Once a month, check that a restore point exists:

```bash
npx wrangler d1 time-travel info builder-quest --timestamp="$(date -u -d '-1 day' +%Y-%m-%dT%H:%M:%SZ)"
```

It should print a bookmark. To restore after a bad write, note the time just before it, then run:

```bash
RESTORE_AT="2026-12-24T09:30:00Z"   # just before the bad write, in UTC
npx wrangler d1 time-travel restore builder-quest --timestamp="$RESTORE_AT"
```

This overwrites the live database in place and cancels queries in flight. It prints the bookmark to restore if you need to undo it.

Before you restore, set `ADA_OFF` to `1` and deploy, then wait two minutes. Every Ada call, reading the answer included, is abandoned after 60 seconds (`ADA_DEADLINE_MS` in `src/ada.js`), and a verdict is recorded only within that time, so after the wait no earlier call can write to the restored database. A player's public progress record is rewritten only from the verdicts and suggestions in the database at that moment, so a refresh caught mid-restore writes nothing rather than bringing back a badge the restore removed. Turn Ada back on once the restore is done.
