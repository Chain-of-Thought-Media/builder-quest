# The game on our own site (plan B)

Status: plan, 2026-12-08. Nothing here is built yet. Conor asked to start on it after the public site (plan A, `scripts/website.py`) went in.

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

## Open decisions (Conor)

- Who pays for judging, and the caps. This is the main cost of plan B; hosting fits the free tier at beta scale.
- The name and domain. The site can live on a free address until then, but sign-in callbacks and links are easier to set once.
- Whether artifact players and site players share one world from day one (B3 first), or the site starts fresh.
