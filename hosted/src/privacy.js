// What this site keeps about a player, in plain words. Served at /privacy to anyone, signed in or not.
// Keep it true: every claim here matches the code in this folder (schema.sql, auth.js, ada.js, account.js, connector.js, mcp.js).
import { USAGE_KEEP_DAYS } from './auth.js';
import { DAILY_SENDS, LINK_MINUTES, PER_ADDRESS_HOURLY, PER_IP_HOURLY } from './email.js';

export function privacyPage() {
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Privacy · Builder Quest</title>
<link rel="icon" href="/castle.svg">
<link rel="stylesheet" href="/account.css"></head>
<body class="privacy"><main><img src="/castle.svg" alt="" width="40" height="40">
<h1>Privacy</h1>
<p class="muted">What Builder Quest keeps about you, and how to take it back.</p>

<h2>When you sign in</h2>
<p>We keep the id your sign-in provider gives us (GitHub or Google) and the name we show for you: your GitHub login, or the name on your Google account. GitHub and Google sign-in don't give us your email address, and we never ask for a password.</p>
<p>If you sign in with an email link, we send the link to the address you type (in lower case), using Cloudflare's email service. Your account is then known by a scrambled copy (a hash) of the address, not the address itself. The address is kept only next to the link while it waits to be used: it is deleted when you use the link, and an unused link stops working after ${LINK_MINUTES} minutes and is deleted the next time anyone signs in or asks for a link. The name other players see is the one you choose on your first sign-in, or “Player” if you leave the name blank, with a short random tag after it.</p>
<p>For restricted playtests, we also keep a separate list of hashed invited addresses in a private Worker setting. We remove entries when invitations are withdrawn or the playtest ends. Deleting a player account does not withdraw its invitation.</p>
<p>Cloudflare's email service keeps its own record of each email it sends, including the address it went to and whether it was delivered, which we can look through for up to 30 days. If an email bounces, Cloudflare may keep the address on a list so it isn't sent to again. Cloudflare can also keep a copy of each message (its Email preview setting) for about seven days; we keep that setting off.</p>
<p>To stop links being sent to anyone over and over, we count link requests for each address and each mailbox (at most ${PER_ADDRESS_HOURLY} in any hour; Gmail dots and +tags count as one mailbox), from each network address (at most ${PER_IP_HOURLY} in any hour), and for the whole site (at most ${DAILY_SENDS} a day, unless we set another number). The counts are kept under a hash, never the address itself, and are removed with the other daily counts below. The count for your exact address is part of your account: it is in your download. The per-mailbox and per-network counts are kept under hashes of their own, different from your account’s, so nothing in our records links them to your account; they are not in your download and not removed when you delete your account; the cleanup below removes them like the rest. (For IPv6, a network address means its first half, the /64.)</p>
<p>Your browser holds a sign-in cookie for up to 30 days. We store only a scrambled copy (a hash) of it.</p>

<h2>If you connect an AI assistant</h2>
<p>Connecting your AI assistant makes a connector token, which lets the assistant play as you. We show it to you once and keep only a scrambled copy (a hash), with when you made it. Making a new one or revoking it stops the old one working. What you send Ada through your assistant is handled as if you sent it from the game: we keep her verdict, and the submission goes into your own saved records.</p>

<h2>What you save in the game</h2>
<p>Your town, saved character looks, submissions, ideas, build links and journal are saved to your account. Only you can read them. What the game shows other players is public to everyone signed in: your name, level and badges, your posts on the Square, the cheers you give, the guilds you found or join, and your Looking for note and link.</p>
<p>While the game saves a change that it must not make twice at once (joining a guild, say), it holds a short lock on that record, kept with a random id for your browser tab. A lock lasts at most 10 minutes. Once it has run out it is cleared away the next time anyone takes a lock, and deleting your account removes it at once.</p>

<h2>On this browser</h2>
<p>This browser keeps a local copy of saved character looks. Your account restores equipped looks when you sign in elsewhere. Room decorations, frame choices, the reward you track and favorite looks saved to the wardrobe rack stay in this browser and are cleared on sign-out. A style code shares appearance choices only. It contains no account or quest details.</p>
<p>When you choose “Keep in gallery”, this browser saves a copy of the PNG under your player ID. These pictures stay on this device and are visible to anyone using this browser profile. Removing a print leaves drafts and downloaded files intact. Signing out clears your gallery here.</p>
<p>Unsent quest drafts, including links, remembered demo invitations, Playhouse scripts and Story Walk pages, and the list of quests you bookmark stay in this browser under your player ID. They don’t sync across devices or appear in your account download. Anyone with access to this browser profile could read them. Keep a separate copy of work you want to keep.</p>
<p>Signing in, signing out or deleting your account asks this browser to clear local site data. To remove local copies on other devices, clear this site’s data in each browser.</p>

<h2>Ada, the judge</h2>
<p>When you ask Ada to judge or coach, the words and link you give her are sent to Anthropic's API, which runs the model that answers. We keep Ada's verdict: the quest, the result, which checks passed, the time, the model and how many tokens it used. We also keep a hash of the work, so a second look can only follow your own first one. The words themselves stay in your own saved records.</p>
<p>To keep costs fair, we count how many times you used Ada, saved things, took a lock, downloaded your data and made a connector token each day. Those counts are tied to your sign-in id. They aren't deleted with your account, so deleting and signing up again doesn't reset today's limits; a cleanup that runs whenever anyone signs in or asks for a sign-in link removes every count from before yesterday (in UTC days), so once it has run no count is more than ${USAGE_KEEP_DAYS} days old. If nobody signs in or asks for a link, the cleanup waits until someone does.</p>

<h2>If your account is suspended</h2>
<p>The site's owner can suspend an account that breaks the game for others. While it is suspended you can still sign in, look around, download your data and delete your account, but you can't save, post or ask Ada, and the things you made public (your name and level on the Players list, your Square posts, cheers, guilds, memberships, Looking for note and Helped by credits) are hidden from other players, and so is your name. Signing in while suspended doesn't change the name we hold. We keep the suspension against your sign-in id (the one your provider gives us, or the hash of your email address), with the time and the owner's short reason if they wrote one. It is in your download. Deleting your account doesn't remove it: it stays, with just that id, time and reason, until the owner lifts it, so signing up again comes back suspended.</p>

<h2>During the beta</h2>
<p>The game also records which days you played and a few of the things you did there (for example, that you asked Ada to judge something), so we can see how the game is used. The site's admins can read that, and the quest ideas you suggest.</p>

<h2>Where it runs</h2>
<p>The site and its database run on Cloudflare. Errors are logged there so we can fix them.</p>

<h2>Your data, your call</h2>
<p>In the game, open <b>My data</b> in the corner:</p>
<ul>
<li><b>Download my data</b> gives you a file of the records linked to your account on our server.</li>
<li><b>Delete my account</b> removes your account, everything you saved, Ada's verdicts, your sign-in, any connector token and any email sign-in links still waiting, at once. A suspension, if there is one, stays (see above). The database's own backups can hold deleted data for up to 30 days before it ages out. If we ever have to restore the database to an earlier moment in those 30 days to undo a fault, an account deleted after that moment comes back with it; we delete it again as part of the restore. A restore also signs everyone out and cancels any email sign-in links not yet used.</li>
</ul>

<h2>Questions</h2>
<p>Ask on the project's <a href="https://github.com/Chain-of-Thought-Media/builder-quest">GitHub page</a>.</p>
<p><a href="/">Back to Builder Quest</a></p>
</main></body></html>`;
}
