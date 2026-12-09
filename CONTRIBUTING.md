# Adding a quest

A quest is one JSON file. Copy an existing one, change it, and run `bash scripts/check.sh`. Once merged, it gets its own page on the [public site](https://chain-of-thought-media.github.io/builder-quest/) as soon as the site workflow has built and deployed it (a few minutes), and appears in the game the next time the game is rebuilt and republished.

Players can also suggest quests from the quest board in the game. Suggestions show up in the owner's Beta view; turning one into a quest means writing its file here.

```json
{
  "id": "w2",
  "track": "writer",
  "tier": 2,
  "title": "Publish a Poem",
  "badge": "Poet",
  "link": true,
  "make": "Write a poem and publish it anywhere public.",
  "rubric": ["Includes the poem or a link to it", "It's published where others can read it", "Says where you published it"],
  "prompt": "I'm writing a short poem about [topic]. Be my editor. Don't rewrite it."
}
```

| Field | Rules |
| --- | --- |
| `id` | Lowercase letters, digits and hyphens. Must match the file name. |
| `track` | `maker`, `writer`, `founder`, `seller` or `show`. |
| `tier` | 1 to 4. Each track has exactly one quest per tier; tier 1 is open to everyone, each later tier opens when the one below is done. |
| `title`, `badge` | Short. The badge names who you became ("Poet"), not what you did. |
| `make` | What to make, in one or two sentences a beginner can follow. Finishable in under an hour at tier 1. |
| `rubric` | 1 to 6 checklist items. The judge passes a submission only when every item is met, so write items a person can check from what's submitted. |
| `prompt` | A starter prompt for the player's own AI. It should coach the player, not do the work. |
| `link` | `true` if the quest needs a link to the thing. |
| `future` | Instead of `make`/`rubric`/`prompt`: for badges that need an account check we haven't built. Say how it will be proven. |
| `side` | `true` for a side quest: a small tier-1 quest on the quest board, outside the five ladders, in `quests/side/`. Most new quests should be side quests. |
| `partner`, `disclosure` | Featured quests only (`partner` names the tool) (in `quests/partners/`, tier 1). `disclosure` is shown on the card; use it for a paid placement or referral link. Conor's investments are listed in the README's Disclosures section instead, so it can be an empty string for them (Conor, 2026-12-08). |
| `website` | Featured quests only, optional: the tool's site, a plain `https://` URL. The card links to it. |

Good quests reward making, shipping and trying, including failing. Avoid quests that reward volume (posting ten times) or spending money.

# Adding a skin

A skin restyles the whole game, the town map included, by setting design tokens. Nothing else changes. Parchment, Night, Neon and Classical are the four that ship.

1. **Copy a skin block.** In `web/src/index.html`, copy the closest block, such as `:root[data-skin="neon"], [data-skin="neon"]{ ... }`, rename it, and change the values. Set every token the Parchment block sets; `bash scripts/check.sh` fails if one is missing, because a missing token leaks the previous skin's value.
2. **Add it to the picker.** Add a line to `SKINS` in the same file: `['yourskin', 'Your Skin', 'One line on the look.'],`. The check fails if a skin block has no picker entry (`test_picker_lists_every_skin`).
3. **Fonts.** Use a font from Google Fonts: add it to the stylesheet link at the top of the file, then set `--f-display`, `--f-body` or `--f-mono` to its family name. Other fonts run wider or taller, so tune `--display-scale` and `--display-case` until headings fit. Nothing else loads from outside.
4. **Look at it.** Run `python3 scripts/build.py`, open `web/dist/index.html`, and pick your skin from the header. Check the map, a quest, the Square and your room, at desktop width and at 390px, in light and dark. Put screenshots in the PR.

What the tokens do:

| Tokens | What they style |
| --- | --- |
| `--bg`, `--surface`, `--sunk`, `--ink`, `--body`, `--muted`, `--line`, `--hard` | Page, cards, text and borders. |
| `--accent`, `--cta` and their `-ink` pairs | Highlights and the main button. Keep text on them readable. |
| `--gold`, `--silver`, `--bronze` and their `-hi` pairs, `--record` | Badge rings. `--gold-hi` also lights the town: the sun, lamps, windows and lanterns. |
| `--t-maker`, `--t-writer`, `--t-founder`, `--t-seller`, `--t-show` | The five tracks: their regions, districts and badges. |
| `--sky-top`, `--sky-bot`, `--hill`, `--plank`, `--plank-edge`, `--fog`, `--cloud` | The town: sky, land and wood. |
| `--stars` | The day/night switch: `0` by day, `1` after dark (stars, moon, fireflies and shooting stars show; clouds fade). Use only `0` or `1`. |
| `--sx`, `--sy`, `--sb`, `--bw`, `--radius`, `--glow`, `--texture` | Shape: shadow offset and blur, border width, corner radius, glow and background texture. |
| `--pixel-art` | `1` draws the art as pixel art; `0` keeps it smooth (Classical). |
| `--f-display`, `--f-body`, `--f-mono`, `--display-scale`, `--display-case` | Type. |

A few skin-specific rules after the block are fine (Neon adds a glow to headings); keep them short. Skins must be original: no copying the look, characters or logos of an existing game or brand.

## Contribution terms

Builder Quest is not open source; Chain of Thought Media keeps all rights in it ([LICENSE](LICENSE)). By opening a pull request or otherwise submitting a contribution, you agree that:

1. The contribution is your own work, or you have the right to submit it, and it doesn't knowingly include anyone else's code, art or text that you can't give us rights to.
2. You grant Chain of Thought Media a perpetual, worldwide, non-exclusive, royalty-free, irrevocable licence to use, copy, modify, distribute, sublicense and relicense the contribution, including in commercial products and under any future licence.
3. You keep the copyright in your contribution and can use it elsewhere.

If you can't agree to these terms, please open an issue describing the idea instead of a pull request.
