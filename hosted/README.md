# Builder Quest on our own site

The same game as the Claude artifact, playable without a Claude account. Plan and decisions: [docs/hosted-game.md](../docs/hosted-game.md).

**Status:** runs locally. Nothing is deployed yet.

## How it works

- **One game file.** `scripts/build.mjs` takes the built game (`web/dist/index.html`) and loads `runtime/runtime.js` before it. The runtime defines `window.claude.use` for `user`, `db` and `downloads`, answered by this Worker. The artifact is unchanged.
- **Database rules on the server.** `src/rules.js` enforces `web/capabilities.json`, the same declaration the artifact uses, so the rules have one home. `data/users/<id>/` stays private to that player, the owner included.
- **Ada on our side.** The page sends a quest id and the player's work to `/api/ada/judge` (or an idea to `/api/ada/coach`). The server builds the prompt itself from `core/prompts.js`, so the page can't send its own prompts to our API key. There's no `sample` capability on this site.
  - Caps: `ADA_OFF` is the kill switch; it also closes the hosted connector (`/mcp`). `ADA_PLAYER_JUDGE_DAILY` (20) and `ADA_PLAYER_COACH_DAILY` (10) limit each player per day, and `ADA_DAILY_CALLS` (600) limits everyone together. Only a call the API turns away for load (429 rate limited, or 529 overloaded) gives the turn back. Any other failure stays counted: a server error, timeout or lost connection may have been billed, and a bad request a player could cause on purpose would otherwise be a way around the limit.
  - Every verdict is stored in the `verdicts` table.
- **Limits.** A player can save at most 1,000 documents and 2 MB in total, the whole site at most 300 MB (`ALL_BYTES`), and documents only in the collections the rules name. Polling never reveals anything about what a player can't read.
- **Sign-in.** GitHub and Google, each started only by a same-origin POST, with PKCE. GitHub players are shown by their login with an `@`, which is unique, so nobody can pose as someone else. Google players are shown by their Google name plus a short tag from their account id ("Alex Chen #3f9a1c"), because Google names aren't unique. Hidden characters are removed and the name can never start with `@`, so it can't pass for a GitHub login. Google sign-in asks only for `openid profile`, so we never hold an email address. Email links come next, using the same `users` and `sessions` tables. A session is a random token in an HttpOnly cookie, and only its hash is stored.
- **Live updates.** Subscriptions are polled every 4 seconds while the tab is visible, and straight after a save. Each poll reads one small row per subscription.
- **Spend.** One counted request is one billable call: the Worker turns off SDK retries and refusal fallbacks, so the daily caps bound spend.

- **Badges and XP come from the server.** In the artifact the page works out a player's XP, level and badges and saves them to `players/<id>`, so a player could edit them. Here the server works them out from its own `verdicts` table (`src/progress.js`, using the same `core/rules.js`). It saves `players/<id>` after every verdict, and refuses the page's writes to it. That record is what other players see. A player's view of their own room still comes from their own records, so only they can fool themselves. Secret badges that read the local hour use the timezone offset the browser sends with each judging.

## The hosted connector (`/mcp`)

A player's AI assistant can play as them on this site: a remote MCP server at `https://<site>/mcp` (`src/mcp.js`). It shows the same progress as the web game and sends work to Ada through our server, so a verdict can't be made up on the player's side.

- **Tools.** `suggest_quests`, `list_quests`, `get_quest`, `submit_work`, `get_profile`. Statuses, badges and level come from the server's own record (`players/<id>` and the `verdicts` table), not the player's computer.
- **`submit_work` is the web judge.** It calls `runAda` in `src/ada.js`, the same function behind `/api/ada/judge`. So it gets the same quest lock check, prompt built from the quest id, per-player and global daily limits (one shared count: 20 judgings a day across the web game and the connector), second look and `record()`, which refreshes `players/<id>`. The server also saves the submission to the player's own journal (`data/users/<id>/`), as the page does after a verdict, so their map shows it.
- **Left out:** `build_log` and `build_line`. `build_log` reads session logs on the player's own computer and checks each build with the player's own GitHub sign-in; neither exists on our side, so the build log's GitHub check stays in the local connector (`mcp/`) for now. `build_line` only formats a line for those local session logs, so it's no use here without `build_log`. The local connector keeps working as it is.
- **Sign-in is a connector token, not OAuth.** In the game, **AI assistant** (in the corner) makes a token: 32 random bytes, shown once with the URL and setup text. The server keeps only its SHA-256, with the player id and when it was made (`connector_tokens`). There's one token per player: making a new one replaces the old one at once, and **Revoke token** deletes it. Deleting the account deletes it too. Download my data says whether a token exists and when it was made, never the token or its hash.
- **The endpoint reads only `Authorization: Bearer <token>`.** It never reads a cookie, and never a token in the URL. A connector token doesn't open `/api/*`. A request with an `Origin` header that isn't this site gets a 403 before anything else, as the MCP spec asks against DNS rebinding. Failures are logged with `logFailure` (label, error name and stack frames, never the message), so no token or player text reaches the logs.
- **Protocol.** Streamable HTTP, with one JSON response per request. There are no sessions and no server-sent stream, so GET and DELETE get 405. It speaks both eras of the spec:
  - the current revision, 2026-07-28: `server/discover`, and per-request `_meta` checked against the `MCP-Protocol-Version`, `Mcp-Method` and `Mcp-Name` headers;
  - the handshake revisions (2025-11-25, 2025-06-18, 2025-03-26): `initialize`, answered without a session.
- **Limits.** 60 calls a minute per player (`MCP_PER_MINUTE`, per isolate, like polling). Ada's own daily limits apply as above.
- **Clock.** The connector doesn't know the player's time zone, so verdicts judged through it are dated in UTC for the secret badges that read the local hour (the page sends its offset; the connector sends none).

### Adding it to an assistant

After **AI assistant** → **Make a token**:

- **Claude (claude.ai, desktop app): Free, Pro, Max or Ultra.**
  1. Open the [Connectors directory](https://claude.ai/customize/connectors), choose **Add**, then **Add custom connector**, and enter the URL `https://<site>/mcp`.
  2. The token goes in the `Authorization` header. The dialog comes in more than one form:
     - If it offers **API key** with **Send as**, choose **API key**, set **Send as** to **Authorization: Bearer**, and enter the token alone. Claude adds `Bearer `.
     - If it has **Request headers** instead (open **Advanced** if you don't see it), pick `authorization` and enter `Bearer <token>`, with the word `Bearer` and a space. Claude sends that value exactly as entered.
  3. Claude can't edit a connector's headers later. To use a new token, remove the connector and add it again.

  (From Claude's help page "Add a connector that isn't in the directory", read 2026-12-09.)
- **Claude Team or Enterprise.** An Owner adds custom connectors for the whole organization, and a request header set there is sent for every member. So one player's token would let everyone in the organization play as that player. Don't use a personal token in an organization connector. Per-player sign-in on those plans needs OAuth, which this connector doesn't have yet.
- **Claude Code:**

  Keep the token out of your shell history: don't paste it into a command line. Read it into a variable with a prompt that doesn't echo or save it, and pass the variable:

  ```bash
  read -rs BQ_TOKEN      # paste the token, press Enter; nothing is shown or saved to history
  claude mcp add --transport http builder-quest --scope user https://<site>/mcp --header "Authorization: Bearer $BQ_TOKEN"
  unset BQ_TOKEN
  ```

  In PowerShell, `$BQ_TOKEN = Read-Host 'Token'` reads it without saving it to history, then the same `claude mcp add` line works, followed by `Remove-Variable BQ_TOKEN`. Claude Code keeps the header in its own configuration (`~/.claude.json`). In a shared `.mcp.json`, never commit the token: write `"headers": { "Authorization": "Bearer ${BQ_TOKEN}" }`, which Claude Code fills in from the environment.
- **Other clients.** Any MCP client that can reach a Streamable HTTP server and send a fixed `Authorization` header can connect. A client that can only do OAuth for remote servers can't use this connector yet.

**Known limits for the beta,** accepted for now from the security reviews:
- A collection snapshot isn't paginated. A collection would need roughly 50 MB of documents to hit D1's limit, and a failure there affects only that subscription.
- The daily Ada budget is shared. A handful of throwaway GitHub accounts could use up the 600 calls and lock everyone out until the next day. `ADA_DAILY_CALLS` and the kill switch are the levers.
- Two tabs of the same player that change the same document within a few seconds (both town signs, or two quest suggestions) can overwrite each other: the last save wins.
- Deleting an account removes every document the player last wrote, including any in places they could write only while they held a role (an admin's `evals` docs). Roles are only ever ours.
- Saves made at exactly the same moment can overshoot a quota by a few documents.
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
npm run dev                                                    # http://127.0.0.1:8787
BQ_URL=http://127.0.0.1:8787 python3 test/e2e_hosted.py        # in another terminal
npm test                                                       # rules, server, caps (also run by scripts/check.sh)
```

`DEV_LOGIN` adds a local test sign-in, and it works only on localhost. `ADA_FAKE` passes every submission without calling a model. To try the real Ada locally, put `ANTHROPIC_API_KEY=...` in `.dev.vars` instead of `ADA_FAKE`.

## Going live (Conor)

Each step is a deliberate action on our accounts. CI never deploys this.

1. `npx wrangler d1 create builder-quest`, then put the id in `wrangler.jsonc`.
2. `npx wrangler d1 execute builder-quest --remote --file=schema.sql`.
3. Create a GitHub OAuth app (org settings, Developer settings, OAuth Apps).
   - Callback: `https://<site>/auth/github/callback`.
   - Put its client id in `wrangler.jsonc` as `GITHUB_CLIENT_ID`, then run `npx wrangler secret put GITHUB_CLIENT_SECRET`.
   - Optional, Google too: in Google Cloud console, create an OAuth client (Web application) with the redirect URI `https://<site>/auth/google/callback`. The consent screen needs only the `openid` and `profile` scopes. Put its client id in `wrangler.jsonc` as `GOOGLE_CLIENT_ID`, then run `npx wrangler secret put GOOGLE_CLIENT_SECRET`. Either button shows only when its client id is set.
4. Run `npx wrangler secret put ANTHROPIC_API_KEY`, with a key from a workspace that has a spend limit.
5. Set `OWNERS` to `github:<your numeric GitHub id>`.
6. Run `npm run build && npx wrangler deploy`.

To update a site that is already live, apply `schema.sql` first (step 2; every statement is `IF NOT EXISTS`, so it's safe to run again), then deploy. The new code reads its new tables straight away: Download my data and Delete my account both read `connector_tokens`, so deploying before the schema would break them.

## Operating it (Conor)

Set these up once, after the first deploy.

**Alerts.** `wrangler.jsonc` turns on Workers Logs and **Issues**, which groups uncaught exceptions, 5xx responses and error-level logs. The Worker logs at error level for every unexpected Ada failure, every document read that fails during polling, every request that fails with a 500, and when Ada's daily budget (`ADA_DAILY_CALLS`) runs out. Those logs carry a fixed label, the error's name, HTTP status and code locations, never the error's message, which can hold an upstream response or a player's text.
- In the dashboard, open the Worker, then **Issues**, then **Automations**, and add one with an occurrence threshold of 1. Destinations are a webhook, a chat service or an incident tool (a Discord or Slack webhook works). A recurrence trigger tells you when an issue comes back after a quiet spell.
- Under **Billing**, then **Spend limits**, add a Workers email alert, with usage blocking off, so a traffic spike reaches you before the bill does. The Anthropic workspace's own spend limit caps Ada.

**Backups.** D1 Time Travel is always on: the database can be restored to any minute within the last 30 days on the Workers Paid plan, or 7 days on Free. The privacy page's "up to 30 days" assumes Paid. Once a month, check that a restore point exists:

```bash
npx wrangler d1 time-travel info builder-quest --timestamp="$(date -u -d '-1 day' +%Y-%m-%dT%H:%M:%SZ)"
```

It should print a bookmark. To restore after a bad write, note the time just before it, then follow these steps in order:

1. Deploy with maintenance on, from the command line:

   ```bash
   npm run build && npx wrangler deploy --var MAINTENANCE:1
   ```

   Not from the dashboard: every `wrangler deploy` replaces the dashboard's variables with those in `wrangler.jsonc`, so a dashboard setting would be undone by the next deploy without warning. Every `/api/*`, `/auth/*` and `/mcp` request is then answered 503 `maintenance` before any cookie or token is read, so nothing reaches the database: no saves, no judging, no sign-in or sign-out, no connector. The home page shows a short "down for maintenance" note; static files and the privacy page still load. This holds only for the deployed version, which is why `wrangler.jsonc` turns version URLs off (`"preview_urls": false`): an older version reached at its own URL would answer without `MAINTENANCE`, against the same database. Don't turn them back on.
2. Check that it's on. This must print `503`:

   ```bash
   curl -s -o /dev/null -w '%{http_code}\n' https://<host>/api/me
   ```

3. Wait two minutes. A request admitted just before step 1 can still be running. No request writes anything once 60 seconds have passed since it arrived (`WRITE_DEADLINE_MS` in `src/http.js`): saves, locks, account deletion, connector tokens, sign-in and sign-out, and Ada's daily counts, second-look claims and verdicts each check just before they write, and Ada's model call is cut off at that point. So after the wait no earlier request can write to the restored database.
4. List the accounts the live database has:

   ```bash
   npx wrangler d1 execute builder-quest --remote --json --command "SELECT id, created_at FROM users" > users-before.json
   ```

   A restore brings back every account deleted after the restore point, with everything in it. Nothing outside D1 records who deleted their account (no log names them), so this list is the only way to find those accounts afterwards. If you skip it they can't be told apart from the rest; keep restores rare.
5. Restore. This overwrites the live database in place, cancels queries in flight, and prints the bookmark to restore if you need to undo it:

   ```bash
   RESTORE_AT="2026-12-24T09:30:00Z"   # just before the bad write, in UTC
   npx wrangler d1 time-travel restore builder-quest --timestamp="$RESTORE_AT"
   ```

6. Re-apply the schema, then delete every connector token and every sign-in:

   ```bash
   npx wrangler d1 execute builder-quest --remote --file=schema.sql
   npx wrangler d1 execute builder-quest --remote --command "DELETE FROM connector_tokens"
   npx wrangler d1 execute builder-quest --remote --command "DELETE FROM sessions"
   ```

   The schema comes first because a restore to a moment before a table was added (`connector_tokens`, say) takes that table away, and the deployed code expects it. Without it, the token delete fails, and Download my data and Delete my account answer with errors. Every statement is `IF NOT EXISTS`, so on a database that already has everything it changes nothing. The tokens go because a restore to a moment before a player revoked or replaced theirs would bring it back to life; players make a new one under **AI assistant**. The sign-ins go for the same reason: a restore brings back sessions that were signed out or belonged to deleted accounts. Everyone signs in again.
7. Work out which accounts the restore brought back: those in the restored database, made by `RESTORE_AT`, that weren't in the list from step 4. `scripts/revived-accounts.mjs` finds them and writes the statements **Delete my account** runs for each:

   ```bash
   npx wrangler d1 execute builder-quest --remote --json --command "SELECT id, created_at FROM users" > users-after.json
   node scripts/revived-accounts.mjs "$RESTORE_AT" users-before.json users-after.json > revived.sql
   ```

8. Review the list before applying it. The script prints each account it will delete, when it was made, and how many. The list can also hold accounts the bad write itself deleted (they were missing from the list in step 4 too), and those are what the restore is meant to bring back. Check the candidates against the incident; if the bad write deleted rows from `users`, run step 7 again with `--exclude` and those ids (comma-separated) so they stay. Then apply it:

   ```bash
   npx wrangler d1 execute builder-quest --remote --file=revived.sql
   ```

   If the count is zero, `revived.sql` is empty and there's nothing to run. Delete the two lists and `revived.sql` afterwards: they hold player ids.
9. Deploy as usual, which puts back the checked-in `"MAINTENANCE": "0"`: `npm run build && npx wrangler deploy`. Check the same `curl` no longer prints `503`.

`ADA_OFF` is a separate switch, for turning Ada off while the game stays up; a restore uses `MAINTENANCE`, which covers Ada too.

