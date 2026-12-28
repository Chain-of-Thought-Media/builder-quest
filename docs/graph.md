# The side graph

A read-mostly [Omnigraph](https://www.omnigraph.dev/) index of the game's social structure, kept next to the game's database. The database stays the record; the graph answers questions about relationships that are awkward to ask of documents, like who helped whom, what your guild-mates finished, and who is asking for testers.

**Status:** pilot (Conor, 2026-12-07: "lets use it for the read-mostly graph next to game's database"). It is built from a snapshot and isn't wired into the page yet. Nothing in the game reads from it or depends on it.

## The rules it keeps

- **Derived, never a source of truth.** `scripts/graph.py build` rebuilds the whole graph from a snapshot, and never writes back to the game. Delete `.cache/graph/` at any time.
- **Same counting as the page.** The records come from `core/graph.js`, which uses `core/rules.js` for everything: standing counts only real quests (`Rules.standing`, so a self-written level never counts and a self-written xp counts only up to what the badges are worth), credits come only from players whose record lists an Ada-checked pass of the quest (`judged`, read by `helpCredits`), and posts, guilds, thanks and asks the page owner hid stay out. Asks fade after `ASK_DAYS`, also in a graph built before they did.
- **Ids, structure and guild names only.** A guild's public name goes in, and its key is its founder's id, because the page's guild id spells out the guild's line. No player names, guild lines, captions, notes, links, journals, submissions or ideas go in. `tests/graph.test.js` checks that none of a snapshot's writing reaches the records.
- **Public collections only.** The snapshot holds `players`, `square`, `cheers`, `guilds`, `members`, `thanks`, `asks` and `hidden`, which every player can already read. `beta`, `suggestions` and `evals` never go in.

## Graph

| Nodes | Key | Fields |
| --- | --- | --- |
| `Player` | `pid` | `level`, `badges`, `helped` (all recomputed; `helped` keeps the page's weekly cap), `asksUntil` (when their ask fades, or empty) |
| `Quest` | `qid` | `title`, `track`, `tier`, `kind` (`ladder`, `side` or `featured`) |
| `Guild` | `gid` (the founder's id, or `@…` for a hosted guild) | `name`, `hosted` |
| `Post` | `key` (`<author>:<id>`) | `at` |
| `Credit` | `cid` (`<thanker>:<questId>`) | |
| `Need` | `kind` | `label` |

Edges: `Player -Earned-> Quest`, `Player -MemberOf-> Guild`, `Player -Founded-> Guild`, `Player -Posted-> Post`, `Post -About-> Quest`, `Post -RemixOf-> Post`, `Player -Cheered-> Post`, `Credit -CreditFrom-> Player` (the thanker), `Credit -CreditTo-> Player` (a helper), `Credit -CreditFor-> Quest`, `Player -Seeks-> Need`.

## Usage

Needs Node and the `omnigraph` CLI (`brew tap ModernRelay/tap && brew install ModernRelay/tap/omnigraph`, a release archive, or `cargo install omnigraph-cli`).

```bash
python scripts/graph.py build --snapshot graph/sample-snapshot.json --now 1797292800000
python scripts/graph.py helpers f1        # who has done f1, most-credited helpers first
python scripts/graph.py next sample-cy    # quests your guild-mates finished that you haven't
python scripts/graph.py asks testers --now 1797292800000  # who is asking for testers, and their guilds
```

`graph/sample-snapshot.json` holds made-up players. For the live game, leave out `--now` and export each public collection with the artifact database tools (`db_list` on each path) into one JSON file shaped like the sample: `{collection: [{id, ...doc}], hidden: {square: {keys}, guilds: {keys}, thanks: {keys}, asks: {keys}}}`.

## Tests

- `tests/graph.test.js` (every run): what goes into the records and what stays out, checked against the page's rules.
- `tests/test_graph_cli.py`: builds the sample into a real Omnigraph and checks each query's exact answer. It runs when the `omnigraph` CLI is on PATH or named by `$OMNIGRAPH`, and is skipped otherwise, so CI skips it today. One test there, that a faded ask is left out, needs no CLI and always runs.

Tested 2026-12-07 on Omnigraph 0.8.0, the newest on crates.io. It was built with `cargo build --release --locked` from the crate's source, with `ethnum` bumped from 1.5.2 to 1.5.3 because 1.5.2 doesn't compile on Rust 1.97; it needs `protoc`. That CLI addresses a graph with `--store`, while the 0.16 CLI takes `--target`. `scripts/graph.py` checks `load --help` and uses whichever the installed CLI has. The query language was the same in both.

## Where it goes next

- **Suggestions:** "your guild-mates finished this" and "these players have helped with this quest" beside a quest. The page would read precomputed results; it never queries the graph itself.
- **Matching asks:** answer "who could help with testers" from people who finished the same quests and have helped others before.
- **The website backend:** when the game moves to its own site, the backend refreshes the graph from the database on a schedule or on write, and serves read endpoints. Omnigraph's authorization is per graph and branch, not per player, so players never get direct access; the backend reads it with one token.

## Limits

- Omnigraph is 0.x; storage formats and flags change between releases. The graph is rebuilt from the snapshot, so an upgrade costs a rebuild, not a migration.
- Counting and ranking happen in `scripts/graph.py`, after each query, so they don't depend on query-language aggregation.
- The graph inherits the page's trust limits: badges and credits are players' own records, which a player can edit by hand (README, "What the game can and can't vouch for").
