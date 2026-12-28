# builder-quest: agent instructions

The repository contract for every agent runtime. Claude Code reads it through `CLAUDE.md`.

Builder Quest is the playable social network that rewards what you make. It belongs to Chain of Thought Media.

## Where to read

- What the game is and how the repo fits together: [README.md](README.md).
- Where the game is going, and the test every feature must pass: [docs/vision.md](docs/vision.md).
- Adding or changing a quest: [CONTRIBUTING.md](CONTRIBUTING.md).
- Featured quests (real tools, stored as `partner` quests) and their rules: [docs/partners.md](docs/partners.md).
- The judge's test set and latest results: [evals/judge/README.md](evals/judge/README.md).

## Before you edit

- **Game rules live only in `core/rules.js`, Ada's prompts only in `core/prompts.js`.** The web game and the connector load them; never copy rule or prompt logic into either.
- **`web/dist/` and `site/dist/` are generated** by `scripts/build.py` (the game) and `scripts/website.py` (the public site) and never committed. The site is built from `quests/`, so a quest change shows there once the site workflow that a push to `main` starts has built and deployed it; the game itself changes only when it's republished.
- **After any change to `core/prompts.js` or the model tier the game uses, rerun the judge evals** and update the results table in `evals/judge/README.md`.
- **Featured quests state every commercial tie.** A paid placement or referral link goes in the quest's `disclosure` field, on the card. Conor's investments go in the README's Disclosures section, not on the card (Conor, 2026-12-08); add a company there when he invests in one that has a featured quest. Never add a quest that requires buying something, and never let points convert to investor introductions or grant decisions. Points don't convert to money either: that may change later, but not at launch, and only by Conor's decision (Conor, 2026-11-24).
- **No badge on the player's word alone (Conor, 2026-11-24).** Enforced in the interface only (`tests/e2e/handoff.py` checks there is no self-report button); the page saves verdicts client-side, so a player editing their own records can still fake one (README, "What the game can and can't vouch for"). Agents playing through the connector must show proof of work: the work itself, a link, or a connected proof, checked by Ada or the proof check. Don't add a tool or button that awards a badge because the player says they did it. The connector's `submit_work` packs the work into a handoff code (`core/handoff.js`) that the player pastes into the web game, where Ada judges it; nothing in the connector awards a badge. It can carry GitHub proof links, which the connector checks itself (`mcp/src/verify.js`); a passed check supports the submission and earns nothing, and the code that carries it is only as honest as the player holding it (SECURITY.md). Don't give that check to Ada as a trusted fact until it runs on our side (#8). Builds (`core/builds.js`, the connector's `build_line` and `build_log`) are a record, not a claim: a build counts toward the weekly streak only when the connector's proof check (`mcp/src/verify.js`) finds it on GitHub made by the player's own account, and no build ever earns XP or a badge (Conor, 2026-11-25). Like verdicts, that check is enforced only by the honest path: the page trusts the build-log code it's given, so a hand-made code can still add streak weeks (SECURITY.md).
- **Profiles of real people** (founding and unclaimed) use only facts from a public source, linked on the card. Don't add a private individual without Conor's go.
- **Player data:** the beta view may show visits, quests opened and finished, and suggestions. Never surface journal entries, submissions or ideas to anyone but their author. The Square shows only what a player posts there themselves, in words written for it; never fill a post from a submission, Ada's feedback or an idea.
- **Capabilities:** the published declaration lives in `web/capabilities.json`. When it changes, publish with that whole object; when it doesn't, omit `capabilities` so the stored one carries forward. Cheers and other reactions are status only and never change XP.

## Verify before push

Run `bash scripts/check.sh` (quests, Python and Node tests, build, and connector tests once `npm install` has run in `mcp/`) before pushing. GitHub Actions runs the same script, plus every browser suite in `tests/e2e/`, on every pull request and push to `main` (`.github/workflows/check.yml`); a PR merges only when that check is green. Every push to `main` also starts a rebuild of the public site and deploys it to GitHub Pages (`.github/workflows/site.yml`): merging publishes, once that workflow succeeds.

## Working conventions

- One branch per task, named `<agent>/<topic>`, ending in a PR. Run `git pull --rebase` before committing.
- Changing the published artifact: build, then publish the built page; say in the PR which artifact version it went to.
