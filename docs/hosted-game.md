# The game on our own site (plan B)

Status: 2026-12-08. The road to 1.0 is in [1.0.md](1.0.md). The first slice is built and runs locally (`hosted/`, see its README); nothing is deployed. The main goal now: the game is playable without a Claude account.

Today the game runs only as a claude.ai artifact. Players need a Claude account, judging runs on their own Claude plan, and verdicts are worked out in their browser, so badges are "a public journal, not a credential" (README). Plan B runs the same game on our own site, with our own sign-in, database and judge.

## The idea: one game file, two runtimes

The game talks to its host through a small surface, `claude.use(...)`:

| Capability | What the game uses |
| --- | --- |
| `user` | `id`, `isOwner`, `profiles(ids)` for display names |
| `db` | `doc(path).get / set / onSnapshot`, `collection(path)` subscriptions, under the rules in `web/capabilities.json` |
| `sample` | `sample.json(...)`: Ada's judging and coaching calls |
| `downloads` | `save(...)` for badge cards |

So the site doesn't fork the game. It serves the same `web/dist/index.html` with a small runtime script that defines `window.claude.use` against our server. The artifact keeps working unchanged, and every game fix ships to both.

## Pieces

1. **Runtime shim** (`web/runtime/`): implements the four capabilities above over HTTPS and server-sent events. Tests: run the existing e2e suites against the shim instead of `tests/e2e/stub.js`.
2. **Server**: Cloudflare Workers with D1 (SQLite) for documents, on the free tier to start.
   - One table of documents keyed by path, with JSON values and a `updated_at`.
   - **Rules on the server:** the server enforces `web/capabilities.json` itself, using the same declaration, so the rules have one home. A port of the rule evaluator with the stub's tests is the core of this piece.
3. **Sign-in**: GitHub OAuth first (free, and our first players have GitHub). Email sign-in later.
4. **Judge** (`sample`): a Worker endpoint that runs Ada's prompts from `core/prompts.js` on our API key. This moves verdicts to our side, which is what the hosted connector (issue 8) also needs: a badge earned on the site can be trusted in a way the artifact can't offer.
   - Caps: a per-player daily limit, a global daily budget with a kill switch, and the second-look rules unchanged.
   - Model: whichever tier passes the judge evals (`evals/judge/`). Measure cost per verdict per tier before choosing.
5. **Downloads**: a plain browser download.

## Order

- **B1:** shim, server, rules and sign-in, with judging off. Players can browse, post to the Square and join guilds; quests say judging opens soon. Proves the runtime against the e2e suites.
- **B2:** server judge with caps. Badges earned here are checked on our side.
- **B3:** move players over. Export artifact records, import them keyed to the player's new sign-in, and decide what happens to the artifact (keep it as a client of the same server, or retire it).

## Decisions (Conor, 2026-12-08)

- **Sign-in:** Google, GitHub and email magic links, starting with one. GitHub is first, because it needs no email service. Google and email come next, using the same users and sessions.
- **Judging:** our Anthropic API credits, capped: a kill switch, a per-player daily limit and a global daily limit. Before launch, measure cost per verdict on the judge evals (`evals/judge/`) for each model and pick the cheapest that passes.
- **World:** a fresh start. Site players start a new world, and artifact players move over later (B3).

## How the build differs from the first plan

- **Judging is in the first slice.** Without it the game isn't playable, so B1 and B2 shipped together.
- **The shim lives in `hosted/runtime/runtime.js`, tested by its own suite.** `hosted/test/e2e_hosted.py` drives the game against a local Worker in CI; the artifact's e2e suites keep their stub. Documents carry a revision number (`seq`, plus a `versions` table per collection), not `updated_at`.
- **Trust needs two steps.** Judging on the server records every verdict on our side, but in the first slice players can still write their own public XP and badges. Badges become trustworthy when the server works them out from its verdicts and refuses the page's writes (#18).
- **The page never sends prompts.** A faithful `sample` shim would forward any text to our paid key. Instead the page sends the quest id and the work to `/api/ada/judge`, and the server builds the prompt from `core/prompts.js`. The game picks this path when `window.BQHost.ada` exists, and the artifact never sets it.
- **Polling, not server-sent events.** A Worker can't push one request's write to another without a Durable Object. Polling every 4 seconds while the tab is visible is enough at beta scale.
- **Same origin.** The Worker serves the game and the API from one address, so the session cookie is first-party.

## Still open

- The name and domain. A workers.dev address works until then, but the OAuth callback has to be updated when it changes.
- Which model judges. Measured on the 55 judge cases (`hosted/README.md`): Opus 5.5 passed 55/55 at about 0.7¢ a verdict, Sonnet 5.5 and Haiku 5.5 53/55. `hosted/wrangler.jsonc` defaults to Opus 5.5; Conor confirms the launch choice.
