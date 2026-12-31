# Miso's loft (prototype)

A playable sketch of a **work session** for Builder Quest: put the phone down, make something, and come back to a room that shows it. Nothing here is part of the game. The game and site builds don't read this folder, and nothing in it earns XP or a badge.

## The loop

1. Name what you're making and pick 15, 25 or 50 minutes.
2. Miso cuts one plank for every five minutes. Stopping early keeps every whole plank.
3. Show what you made, and Miso builds the next piece of furniture.

Time only makes planks. Furniture needs planks **and** something you made, so sitting with the timer open never finishes anything. That is how the idea stays inside the rule in [docs/vision.md](../../docs/vision.md): every streak and challenge is tied to finishing something, never to opening the app.

## What isn't real

- Any link or text of three characters or more counts as proof. In the game, Ada would check it.
- It can't notify you, block other apps, or tell whether you put the phone down.
- It doesn't know what your AI agent is doing.
- Progress is saved only in that browser.
- It has been played in Chrome at phone sizes, not on a real phone.

## Run it

```sh
python3 prototypes/loft/build.py   # writes prototypes/loft/dist/index.html; open it in a browser
python3 prototypes/loft/play.py    # optional: plays it through (needs Playwright and Chrome)
```

"Test speed" starts on, so 25 minutes takes 25 seconds. Untick it for a real session.

The build uses the game's room and cat art from `web/src/`. `play.py` isn't in CI, so a change to that art can break the prototype without failing a check; `build.py` stops and names the text it couldn't find.
