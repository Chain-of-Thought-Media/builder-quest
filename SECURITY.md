# Security

## Reporting a problem

Please report security problems privately, through this repository's **Security** tab ("Report a vulnerability"). Don't open a public issue for them. We aim to reply within a week.

Useful reports include: a way to read another player's journal, submissions or ideas; a way to post to the Square as someone else; a prompt that gets Ada, the judge, to pass work it should fail; and anything in the connector (`mcp/`) that leaks a token or reaches beyond the player's own GitHub account.

## What the game can and can't vouch for

Badges are worked out in the player's browser and saved to that player's own records (README, "What the game can and can't vouch for"). A player who edits their own records can fake their own badges, level and streak; pasting a hand-made build-log code (`BQB1.`) can add streak weeks too. Accounts that edit their own records can likewise credit another player as a helper ("Helped by") past the weekly cap's intent. That's a known limit until the judge runs on a server, so a report that only shows it isn't a new vulnerability. A way to change *someone else's* records is.

Guild names: a name must be written in one alphabet (Chinese, Japanese and Korean characters count as one). A name that mixes two, such as Latin with Cyrillic or Greek with Cyrillic, is refused after Unicode NFKC folding, and names are compared after that folding too. A name written wholly in another alphabet can still look like an existing Latin one (for example an all-Cyrillic lookalike), and so can Latin lookalike letters such as small capitals. Checking against Unicode's confusables table is tracked in [#15](https://github.com/Chain-of-Thought-Media/builder-quest/issues/15); a report that only shows those cases is known. That includes the hosted Chain of Thought guild: its name is reserved against exact and mixed-alphabet copies, not yet against those.
