// What this site keeps about a player, in plain words. Served at /privacy to anyone, signed in or not.
// Keep it true: every claim here matches the code in this folder (schema.sql, auth.js, ada.js, account.js, connector.js, mcp.js).
import { USAGE_KEEP_DAYS } from './auth.js';

export function privacyPage() {
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Privacy · Builder Quest</title>
<style>
:root{color-scheme:light dark;--bg:#f6efe0;--ink:#2b2118;--muted:#6b5a48;--accent:#b4532a}
@media (prefers-color-scheme:dark){:root{--bg:#171a24;--ink:#efe6d6;--muted:#b3a58f;--accent:#e0875c}}
body{margin:0;background:var(--bg);color:var(--ink);font:17px/1.6 system-ui,sans-serif}
main{max-width:40rem;margin:0 auto;padding:2rem 1.25rem 4rem}
h1{font-size:2rem;margin:0 0 .5rem}h2{font-size:1.15rem;margin:1.8rem 0 .3rem}
p,li{color:var(--ink)}.muted{color:var(--muted)}a{color:var(--accent)}
</style></head>
<body><main>
<h1>Privacy</h1>
<p class="muted">What Builder Quest keeps about you, and how to take it back.</p>

<h2>When you sign in</h2>
<p>We keep the id your sign-in provider gives us (GitHub or Google) and the name we show for you: your GitHub login, or the name on your Google account. We don't ask for your email address or a password, so we don't have them.</p>
<p>Your browser holds a sign-in cookie for up to 30 days. We store only a scrambled copy (a hash) of it.</p>

<h2>If you connect an AI assistant</h2>
<p>Connecting your AI assistant makes a connector token, which lets the assistant play as you. We show it to you once and keep only a scrambled copy (a hash), with when you made it. Making a new one or revoking it stops the old one working. What you send Ada through your assistant is handled as if you sent it from the game: we keep her verdict, and the submission goes into your own saved records.</p>

<h2>What you save in the game</h2>
<p>Your town, submissions, ideas, build links and journal are saved to your account. Only you can read them. What the game shows other players is public to everyone signed in: your name, level and badges, your posts on the Square, the cheers you give, the guilds you found or join, and your Looking for note and link.</p>
<p>While the game saves a change that it must not make twice at once (joining a guild, say), it holds a short lock on that record, kept with a random id for your browser tab. A lock lasts at most 10 minutes. Once it has run out it is cleared away the next time anyone takes a lock, and deleting your account removes it at once.</p>

<h2>Ada, the judge</h2>
<p>When you ask Ada to judge or coach, the words and link you give her are sent to Anthropic's API, which runs the model that answers. We keep Ada's verdict: the quest, the result, which checks passed, the time, the model and how many tokens it used. We also keep a hash of the work, so a second look can only follow your own first one. The words themselves stay in your own saved records.</p>
<p>To keep costs fair, we count how many times you used Ada, saved things, took a lock, downloaded your data and made a connector token each day. Those counts are tied to your sign-in id. They aren't deleted with your account, so deleting and signing up again doesn't reset today's limits; a cleanup that runs whenever someone signs in removes counts more than ${USAGE_KEEP_DAYS} days old.</p>

<h2>During the beta</h2>
<p>The game also records which days you played and a few of the things you did there (for example, that you asked Ada to judge something), so we can see how the game is used. The site's admins can read that, and the quest ideas you suggest.</p>

<h2>Where it runs</h2>
<p>The site and its database run on Cloudflare. Errors are logged there so we can fix them.</p>

<h2>Your data, your call</h2>
<p>In the game, open <b>My data</b> in the corner:</p>
<ul>
<li><b>Download my data</b> gives you everything above as one file.</li>
<li><b>Delete my account</b> removes your account, everything you saved, Ada's verdicts, your sign-in and any connector token at once. The database's own backups can hold deleted data for up to 30 days before it ages out. If we ever have to restore the database to an earlier moment in those 30 days to undo a fault, an account deleted after that moment comes back with it; we delete it again as part of the restore. A restore also signs everyone out.</li>
</ul>

<h2>Questions</h2>
<p>Ask on the project's <a href="https://github.com/Chain-of-Thought-Media/builder-quest">GitHub page</a>.</p>
<p><a href="/">Back to Builder Quest</a></p>
</main></body></html>`;
}
