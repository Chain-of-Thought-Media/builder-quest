import { LINK_MINUTES, verifiedOnly } from './email.js';

// The page a signed-out visitor sees. Forms only appear when their provider is configured.
const catalogue = 'https://chain-of-thought-media.github.io/builder-quest/';

export function landingPage(env, { email = false, dev = false } = {}) {
  const buttons = [];
  const judging = (dev && env.ADA_FAKE === '1') || (env.ADA_OFF !== '1' && !!env.ANTHROPIC_API_KEY);
  if (env.GITHUB_CLIENT_ID) buttons.push('<form method="post" action="/auth/github"><button class="btn" type="submit">Sign in with GitHub</button></form>');
  if (env.GOOGLE_CLIENT_ID) buttons.push('<form method="post" action="/auth/google"><button class="btn" type="submit">Sign in with Google</button></form>');
  if (email) buttons.push(`<form method="post" action="/auth/email" class="email">
    <label for="email">${buttons.length ? 'Or use your email' : 'Email address'}</label>
    <input inputmode="email" autocapitalize="none" spellcheck="false" aria-describedby="email-help" id="email" type="email" name="email" maxlength="254" required autocomplete="email" placeholder="you@example.com">
    <p id="email-help">${verifiedOnly(env) ? 'Use an address verified for this playtest. Other addresses won’t receive a link. ' : ''}Your link works once for ${LINK_MINUTES} minutes.</p>
    <button class="btn primary" type="submit">Email me a sign-in link</button>
  </form>`);
  if (dev) buttons.push('<a class="dev" href="/auth/dev?as=dev-player&amp;name=Dev%20Player">Local test sign-in</a>');
  const signIn = buttons.length ? `<h2>${email && verifiedOnly(env) ? 'Tester sign-in' : 'Sign in to play'}</h2>
    ${buttons.length > 1 ? '<p>Returning player? Use the same sign-in method to get back to your town.</p>' : ''}
    ${!judging ? '<p>Explore quests and save drafts. Ada is offline, so judging and new badges are paused.</p>' : ''}
    ${buttons.join('')}` : `<h2>Sign-in opens soon.</h2>
    <p>Try your first quest while you wait. Give an imaginary town a name and write a welcome sign that hints at its strangest tradition.</p>
    <a class="btn primary" href="${catalogue}">See every quest</a>`;
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Builder Quest</title>
<meta name="description" content="Create things with AI, earn badges and build a town with each quest you finish.">
<link rel="icon" href="/castle.svg">
<link rel="stylesheet" href="/account.css">
</head>
<body class="landing">
<header><span class="brand"><img src="/castle.svg" width="36" height="36" alt="">Builder Quest</span><a href="${catalogue}#quests">Browse quests</a></header>
<main>
  <section class="landscape">
    <img src="/town.webp" fetchpriority="high" alt="">
    <div>
      <span class="season">Season 0 · Beta</span>
      <h1>Build your town,<br>one quest at a time.</h1>
      <p>Write a poem, build an app or make your first sale with AI. ${judging ? 'Show Ada what you made to earn a badge and watch your town grow.' : 'Pick a quest and try it with the tools you already use.'}</p>
    </div>
  </section>
  <section class="panel">${signIn}</section>
</main>
<footer><span>Made by Chain of Thought</span><a href="/privacy">Privacy</a></footer>
</body></html>`;
}
