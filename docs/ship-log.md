# Studio ship logs: a public record of what a studio ships

Conor, 2026-11-25: Builder Quest is the thing to pair with Chain of Thought, and it can double as a public record of what we ship, by putting our timeline in Builder Quest's social graph.

A **studio** is a builder that ships in public under one name: a show, a small company, a team. Its profile carries a **ship log**, a dated timeline of what it shipped, and every entry links its public proof. Chain of Thought is the first studio. Conor appears on it as host, linked to the public page that says so.

This doc covers the design, the data contract and what's built. It's the first slice of the "shipping log, sourced public facts" that clan pages call for (#8). Clans are startups that players join; a studio is the same kind of page before anyone can join it. Whether the two merge is an open question below.

## What's built

- **`studios/chain-of-thought.json`**: the curated record, checked in. It holds 85 episodes from the public feed, refreshed 2026-11-25, and no manual entries yet.
- **`scripts/shiplog.py`**: two jobs.
  - Validates every studio file; `check.sh` and `build.py` run it.
  - `--refresh <studio>` rewrites a studio's feed entries from its public feed.
- **`core/shiplog.js`**: pure helpers the page uses: renderable entries newest first, counts per kind, and grouping by year. `build.py` inlines it like the other core files.
- **Players page:** a **Studios** section above Founding players. The studio card shows:
  - the counts per kind, the year shipping started, and how many entries are from the last 30 days;
  - the host;
  - the latest 10 entries, with the rest folded by year;
  - the sources.
  It carries a "Studio · public record" tag, and each timeline dot has the dashed-record ring colour.
- **Tests:**
  - `tests/test_shiplog.py`: validation, refresh from a fixture feed, the build, and a guard that the ship log never reaches builds or rules.
  - `tests/shiplog.test.js`: the helpers.
  - `tests/e2e/shiplog.py` (optional, headless Chrome): the card renders, every link is https, and the Built list and streak stay empty.

The page has no database collection and no capability change. Studios are baked into the built page at build time, the same way quests are.

## How it fits the game

| Existing piece | How the ship log uses it |
| --- | --- |
| Unclaimed and founding profiles | The same card, timeline and record styling. Public-source facts only, with the source linked on the card (AGENTS.md). |
| Build log (`core/builds.js`, #24) | Borrows its idea of an entry: an https proof link, a title and a date, plus a past-tense state (here every entry is published). It is **not** stored in the Built list. See below. |
| Quests (`quests/`, `scripts/quests.py`) | Same pattern: one JSON file per studio, validated with a script, then inlined by `build.py` at a marker. |
| Rules (`core/rules.js`) | Untouched. A ship log never earns XP or badges and never counts toward the weekly streak. A test checks that `STUDIOS` and `ShipLog` never reach `S.builds`, `saveBuilds`, `weekStreak`, `xpFor` or `Rules`. |

**Why not reuse the Build log directly?** Builds belong to one player. They live in that player's own records, arrive as a pasted `BQB1.` code, carry `how` (an agent built it, or the player and an agent together), and count toward the streak once the connector's GitHub check passes (`at`). None of that fits a public studio record. Nobody pastes it in, it isn't about agents, and an episode has no GitHub proof. So the ship log keeps the Build log's vocabulary but none of its storage or rewards. Once a studio can be claimed, its owner's checked builds could appear on the studio's timeline next to its public entries. That's an open question below.

## Data contract

### The studio file (`studios/<id>.json`)

| Field | Type | Notes |
| --- | --- | --- |
| `id` | string | Lowercase letters, digits and hyphens. Matches the file name. |
| `name`, `initials`, `line` | string | Display. `line` is up to 200 characters. |
| `kind` | `"studio"` | Leaves room for clans later. |
| `people` | list of `{name, role, link}` | Each person needs a public https `link` that states the role. Conor's links to chainofthought.show, which says "Hosted by Conor Bronsdon". |
| `links` | list of `[label, https url]` | The profile's sources, shown on the card. |
| `feed` | `{url, refreshed}` | Optional. The public feed that feed entries come from. `refreshed` is the feed's own `generated_at` date. |
| `ships` | list | Sorted newest first (date, then id). Validation fails otherwise. |

Each entry in `ships`:

| Field | Type | Notes |
| --- | --- | --- |
| `id` | string | `ep-<feed id>` for feed entries, `m-<slug>` for manual ones. |
| `date` | `YYYY-MM-DD` | A real date: the public publish date. |
| `kind` | `episode` \| `launch` \| `release` | |
| `title` | string | 3 to 160 characters of plain text. |
| `with` | string | Optional, up to 160 characters. For episodes, the guests as the feed names them. |
| `link` | https url | The public proof. Validation rejects any other scheme. |
| `source` | `feed` \| `manual` | Who owns the entry (see Refresh). |

Validation rejects unknown fields at every level, so a field from a source (a rank, a count) can't slip through. A test also fails if a committed studio file contains any of the keys `rank`, `reach_floor`, `reach`, `downloads` or `views`.

### Sources

| Source | Public URL | What it supplies |
| --- | --- | --- |
| Chain of Thought episodes feed | `https://dashboard.chainofthought.show/episodes.json` (`schema_version` 2) | Published episodes |
| chainofthought.show | `https://chainofthought.show/` | The studio line and the host |
| Manual entries | Any public https page | Launches and releases with a public, dated proof |

From each feed row the refresher copies **only** `id`, `title`, `guests`, `url` and `published_at` (`FEED_FIELDS`). It never reads `rank`, `reach_floor` or anything else. It ignores the feed's order, which is a popularity ranking, and sorts entries by date. Episode links point to the public episode page at `share.transistor.fm`.

The URL `https://chainofthought.show/episodes.json` returns 404. The feed is served from the dashboard host above.

Nothing in this repo reads a private source. Sponsor terms, sponsor outcome numbers, pipeline notes and private repositories are out of scope. A launch belongs in the log only when a public page proves it, with a date.

### Refresh

```bash
python3 scripts/shiplog.py --refresh chain-of-thought            # from feed.url
python3 scripts/shiplog.py --refresh chain-of-thought --feed f.json
```

- **Feed entries mirror the feed.** A refresh replaces all of a studio's feed entries. If an episode comes down from the feed, it comes off the ship log at the next refresh.
- **Manual entries persist.** A refresh never touches them, and a manual id can't collide with a feed id.
- **The refresh refuses to guess.** In each of the cases below it exits 1 and leaves the file as it was:
  - an unknown `schema_version`;
  - an empty feed, or one with no usable rows;
  - a non-https feed URL;
  - a feed that would drop more than half the existing feed entries. `--allow-shrink` accepts that case when it's real.
- **Bad rows are skipped and counted.** That covers a bad id, an impossible date or a non-https link.
- **When it runs:** by hand, then commit the result in a PR, as with any content change. Nothing refreshes on a schedule: CI (`.github/workflows/check.yml`) validates the ship logs on every PR, but never fetches feeds, and the published page changes only when someone publishes it. The data is as current as the last published build.

## Open questions for Conor

1. **What counts as a ship?** Today: published episodes. Candidates:
   - site and sponsor-page launches;
   - Builder Quest's own releases;
   - newsletter issues;
   - clips and Shorts (probably not: they come out daily and would drown the episodes).
2. **Manual entries for site and sponsor-page launches.** The format is ready (`source: "manual"`, an `m-` id, a public link), but there are none yet. The repos behind those pages are private, and I didn't find a public page that dates their launches. Add them when there's a public proof with a date, or decide that the live page alone is proof enough, dated by you.
3. **Automatic vs manual.** Today the refresh runs by hand and goes through a PR. Options:
   - keep it by hand;
   - refresh on publish (the artifact is published by hand anyway);
   - have the hosted connector (#3) serve the log live.
4. **Guest names on the timeline.** Each episode shows "with <guests>" as the public feed names them. It's public, but it names real people on a game page. Keep it, or show titles only?
5. **Other builders' studios.** Should players get the same: a studio page fed by their own public feeds (an RSS feed, GitHub releases, their checked Build log), set up with the claim flow (#5)? This connects to clans (#8): is a studio a one-person clan, or its own kind of profile?
6. **Claiming.** Should Chain of Thought's studio link to Conor's player profile once claiming exists, so his checked builds and the studio's public log show together?
7. **Rewards.** The ship log gives no XP, badges or streak today. Should a studio ever earn studio badges (a 50th episode, a first launch), and if so, from what proof?
