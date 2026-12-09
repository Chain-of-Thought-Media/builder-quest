// The page a signed-out visitor sees: what the game is, and how to sign in.
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** email: whether to offer email links (email.js emailEnabled: the binding and EMAIL_FROM are set, or local development). */
export function landingPage(env, { email = false } = {}) {
  const buttons = [];
  if (env.GITHUB_CLIENT_ID) buttons.push('<form method="post" action="/auth/github" style="display:inline"><button class="btn" type="submit">Sign in with GitHub</button></form>');
  if (env.GOOGLE_CLIENT_ID) buttons.push('<form method="post" action="/auth/google" style="display:inline"><button class="btn" type="submit">Sign in with Google</button></form>');
  if (email) buttons.push('<form method="post" action="/auth/email" class="email"><label for="email">Or get a sign-in link by email</label><input id="email" type="email" name="email" maxlength="254" required autocomplete="email" placeholder="you@example.com"><button class="btn" type="submit">Email me a sign-in link</button></form>');
  if (env.DEV_LOGIN === '1') buttons.push('<a class="btn alt" href="/auth/dev?as=dev-player&amp;name=Dev%20Player">Local test sign-in</a>');
  const signIn = buttons.length ? buttons.join('') : '<p>Sign-in opens soon.</p>';
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Builder Quest</title>
<style>
:root{color-scheme:light dark;--bg:#f6efe0;--ink:#2b2118;--muted:#6b5a48;--accent:#b4532a}
@media (prefers-color-scheme:dark){:root{--bg:#171a24;--ink:#efe6d6;--muted:#b3a58f;--accent:#e0875c}}
body{margin:0;background:var(--bg);color:var(--ink);font:17px/1.55 system-ui,sans-serif;display:grid;place-items:center;min-height:100vh}
main{max-width:34rem;padding:2rem}
h1{font-size:2.2rem;margin:0 0 .4rem}
p{color:var(--muted)}
.btn{display:inline-block;border:0;cursor:pointer;font:inherit;margin:.4rem .6rem .4rem 0;padding:.7rem 1.1rem;border-radius:10px;background:var(--accent);color:#fff;text-decoration:none;font-weight:600}
.btn.alt{background:transparent;color:var(--accent);border:2px solid var(--accent)}
.email{margin:.6rem 0}.email label{display:block;color:var(--muted);margin-bottom:.2rem}
.email input{font:inherit;padding:.6rem .7rem;border-radius:8px;border:2px solid var(--muted);background:transparent;color:var(--ink);width:100%;max-width:22rem;box-sizing:border-box}
</style></head>
<body><main>
<h1>Builder Quest</h1>
<p><b>The playable social network that rewards what you make.</b> Pick a quest, make the thing with whatever AI you use, and show Ada the judge. Badges fill your town and build a public profile of what you've made.</p>
<p>We have only just started building this, so expect rough edges.</p>
${signIn}
<p><a href="https://chain-of-thought-media.github.io/builder-quest/" style="color:var(--accent)">${esc('See every quest')}</a> · <a href="/privacy" style="color:var(--accent)">Privacy</a></p>
</main></body></html>`;
}
