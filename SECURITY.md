# Security

## Reporting a problem

Please report security problems privately, through this repository's **Security** tab ("Report a vulnerability"). Don't open a public issue for them. We aim to reply within a week.

Useful reports include: a way to read another player's journal, submissions or ideas; a way to post to the Square as someone else; a prompt that gets Ada, the judge, to pass work it should fail; and anything in the connector (`mcp/`) that leaks a token or reaches beyond the player's own GitHub account.

## What the game can and can't vouch for

Badges are worked out in the player's browser and saved to that player's own records (README, "What the game can and can't vouch for"). A player who edits their own records can fake their own badges, level and streak; pasting a hand-made build-log code (`BQB1.`) can add streak weeks too, and a hand-made handoff code (`BQ1.`) can show GitHub proof as checked when it never was (that mark earns nothing). Accounts that edit their own records can likewise credit another player as a helper ("Helped by") past the weekly cap's intent. That's a known limit until the judge runs on a server, so a report that only shows it isn't a new vulnerability. A way to change *someone else's* records is.

Guild names: names are compared by how they look, using Unicode's table of confusable characters (`core/confusables.js`), so a copy of a taken name in Cyrillic, Greek, Lisu, small capitals or a mix is refused when a player founds a guild, and a guild saved by hand with a copy of a hosted name is never listed. Two player guilds saved by hand can still share a name; each card shows its founder. A lookalike that Unicode's table doesn't list isn't caught: please report it.
