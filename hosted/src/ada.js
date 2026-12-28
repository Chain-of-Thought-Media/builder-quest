// Ada on our own API key. The server builds every prompt itself from the quest id and the player's text,
// using the same core/prompts.js as the artifact, so nobody can send arbitrary prompts on our key.
// Caps: a kill switch, a per-player daily limit, and a global daily limit.
import Anthropic from '@anthropic-ai/sdk';
import Prompts from '../../core/prompts.js';
import QUESTS from './quests.gen.js';
import { day, fail, giveBack, json, logFailure, readJson, sha256, take, TOO_BIG, WRITE_DEADLINE_MS } from './http.js';
import { identity, isLocal } from './auth.js';
import { passedQuests, refreshProgress, tzOffset } from './progress.js';
import { suspendedFail, suspendedSql, suspensionOf } from './suspend.js';
import Rules from '../../core/rules.js';

const BY_ID = new Map(QUESTS.map(q => [q.id, q]));
// Lone surrogates are replaced, so nothing a player sends can make the API reject the request as malformed.
const str = (v, max) => (typeof v === 'string' && v.length <= max ? v.toWellFormed() : null);
const num = (v, d) => (Number.isFinite(Number(v)) && v !== '' && v != null ? Number(v) : d);

// One counted request is one billable attempt: no automatic retries and no refusal fallbacks, so the daily caps
// bound spend. A refusal comes back as "Ada can't judge that one", and the player can try again.
// The whole of an Ada call, reading the answer included, ends within this; a verdict is recorded only inside it. So
// once Ada is turned off, waiting longer than this guarantees nothing more is written (see Restoring in the README).
export const ADA_DEADLINE_MS = WRITE_DEADLINE_MS;
let makeClient = env => new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, maxRetries: 0, timeout: ADA_DEADLINE_MS });
/** Tests only: replace the Anthropic client. */
export const setClientForTests = f => { makeClient = f; };

async function ask(env, prompt, deadlineMs = ADA_DEADLINE_MS) {
  const model = env.ADA_MODEL || 'claude-opus-5-5';
  const params = { model, max_tokens: 4000, output_config: { effort: env.ADA_EFFORT || 'low' }, messages: [{ role: 'user', content: prompt }] };
  const client = makeClient(env);
  // The SDK's timeout stops once the headers arrive; this abort also covers a body that stalls after them.
  const abort = new AbortController(); const timer = setTimeout(() => abort.abort(), Math.max(0, deadlineMs));
  let res;
  try { res = await client.messages.create(params, { signal: abort.signal }); } finally { clearTimeout(timer); }
  if (res.stop_reason === 'refusal') throw Object.assign(new Error('refused'), { code: 'refused' });
  const text = res.content.filter(b => b.type === 'text').map(b => b.text).join('');
  const out = Prompts.lastJSON(text);
  if (!out) throw Object.assign(new Error('unparsed'), { code: 'unparsed' });
  return { out, model: res.model || model, usage: res.usage || {} };
}

/** Ada's daily judging limit for one player, and how many of today's judgings they have left (shown by the connector). */
export const judgeLimit = env => num(env.ADA_PLAYER_JUDGE_DAILY, 20);
export async function judgesLeft(env, user) {
  const row = await env.DB.prepare('SELECT n FROM usage WHERE day = ? AND key = ?').bind(day(), `judge:${identity(user)}`).first();
  return Math.max(0, judgeLimit(env) - ((row && row.n) || 0));
}

const FAKE_VERDICT = q => ({ checks: q.rubric.map(() => true), verdict: 'pass', feedback: 'Local test judge: every item met.', quote: '' });

export async function handleAda(req, env, url, user, started = Date.now()) {
  // The Ada deadline (ADA_DEADLINE_MS) counts from `started`: when the worker received the request.
  const kind = url.pathname === '/api/ada/judge' ? 'judge' : url.pathname === '/api/ada/coach' ? 'coach' : null;
  if (!kind || req.method !== 'POST') return fail(404, 'not_found', 'Not found');
  const body = await readJson(req, 64_000);
  if (body === TOO_BIG) return fail(413, 'too_large', 'That is too long for Ada');
  if (!body || typeof body !== 'object') return fail(400, 'bad_request', 'Expected JSON');
  return runAda(env, user, kind, body, { local: isLocal(req.url), started });
}

/** One call to Ada, for the web game (handleAda) and the hosted connector (mcp.js) alike: the same checks, daily
 *  limits, second look and record(), so a verdict from either counts the same and neither has a way round the
 *  other's limits. `body` is what the page sends ({quest, text, link, appeal, tz} or {idea, stuck, open}); `local`
 *  says the request came to localhost (the fake judge works only there). Returns the Response the page gets. */
export async function runAda(env, user, kind, body, { local = false, started = Date.now() } = {}) {
  let prompt, q = null, appeal = null, workHash = '', first = null, open = [];
  if (kind === 'judge') {
    q = BY_ID.get(body.quest);
    const text = str(body.text, 20000), link = body.link == null ? '' : str(body.link, 2000);
    if (!q || q.future || text == null || link == null) return fail(400, 'bad_request', 'Unknown quest or bad submission');
    // A quest further along a track opens once the one before it has passed; Ada isn't asked about a locked one.
    if (!Rules.isOpen(q, await passedQuests(env, user.id), QUESTS)) return fail(409, 'locked', 'Finish the quest before this one first.');
    workHash = await sha256(JSON.stringify([link, text]));
    if (body.appeal != null) {
      // A second look follows this player's own first reading of the same work, once. The checks it keeps come
      // from our record of that reading, never from the request.
      const note = body.appeal && typeof body.appeal === 'object' ? (body.appeal.note == null ? '' : str(body.appeal.note, 600)) : null;
      if (note == null) return fail(400, 'bad_request', 'Bad appeal');
      const firstId = Number(body.appeal.first);
      first = Number.isInteger(firstId) ? await env.DB.prepare("SELECT id, checks FROM verdicts WHERE id = ? AND user_id = ? AND quest = ? AND work_hash = ? AND appeal = 0 AND verdict = 'needs_more' AND appealed = 0")
        .bind(firstId, user.id, q.id, workHash).first() : null;
      if (!first) return fail(409, 'no_first_reading', 'Ada can only take a second look at work she has judged once.');
      appeal = { checks: JSON.parse(first.checks), note };
    }
    prompt = Prompts.judgePrompt(q, text, link, appeal);
  } else {
    const idea = str(body.idea, 2000), stuck = body.stuck == null ? '' : str(body.stuck, 2000);
    open = Array.isArray(body.open) ? body.open.slice(0, 60).map(id => BY_ID.get(id)).filter(x => x && !x.future) : null;
    if (idea == null || stuck == null || !open) return fail(400, 'bad_request', 'Bad request');
    prompt = Prompts.coachPrompt(idea, stuck, open);
  }

  // Saves a verdict and brings the player's public record up to date. The local fake judge goes through it too.
  const record = async (v, model, usage) => {
    if (Date.now() - started > ADA_DEADLINE_MS) {
      // Too late to record: give back the second look this request claimed, so the player can still use it.
      if (first) await env.DB.prepare('UPDATE verdicts SET appealed = 0 WHERE id = ?').bind(first.id).run();
      return fail(504, 'too_slow', 'Ada took too long. Try again.');
    }
    // Recorded only while the account exists and isn't suspended: if the player deleted it while Ada was thinking, or
    // the owner suspended it, nothing is kept.
    const row = await env.DB.prepare(`INSERT INTO verdicts (user_id, quest, verdict, checks, appeal, work_hash, model, input_tokens, output_tokens, at, tz) SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11 WHERE EXISTS (SELECT 1 FROM users WHERE id = ?1) AND NOT ${suspendedSql('?1')} RETURNING id`)
      .bind(user.id, q.id, v.verdict, JSON.stringify(v.checks), appeal ? 1 : 0, workHash, model, usage.input_tokens || 0, usage.output_tokens || 0, Date.now(), tzOffset(body.tz)).first();
    if (!row) {
      if (await suspensionOf(env, user)) { if (first) await env.DB.prepare('UPDATE verdicts SET appealed = 0 WHERE id = ?').bind(first.id).run(); return suspendedFail(); }
      return fail(401, 'signed_out', 'Your account was deleted.');
    }
    // If this write fails the verdict still stands, and the next verdict catches the record up.
    try { await refreshProgress(env, user.id); } catch (e) { logFailure('progress refresh failed', e); }
    return json({ ...v, id: row.id });
  };
  // Checked again now that the body has arrived: a request that passed the gate (worker.js, mcp.js) and finished
  // uploading after a suspension landed takes no allowance and doesn't reach Ada. One primary-key read.
  if (await suspensionOf(env, user)) return suspendedFail();
  if (env.ADA_FAKE === '1' && env.DEV_LOGIN === '1' && local) {
    return kind === 'judge' ? record(FAKE_VERDICT(q), 'fake', {}) : json({ pitch: 'A local test pitch.', encouragement: 'Local test coach.', questions: [], first_step: 'Write one sentence.', quests: [] });
  }
  if (env.ADA_OFF === '1' || !env.ANTHROPIC_API_KEY) return fail(503, 'off', 'Ada is resting right now. Try again later.');
  // Nothing is written once ADA_DEADLINE_MS has passed since the request arrived: each write below is checked first,
  // and the model call is cut off when the time is up. So a request admitted before a restore began can't change the
  // restored database, however slowly its body arrived (README, restore steps). A refund right after a passed check
  // is the only write that can land a moment later.
  const late = () => Date.now() - started > ADA_DEADLINE_MS;
  const tooSlow = () => fail(504, 'too_slow', 'Ada took too long. Try again.');
  const perPlayer = kind === 'judge' ? judgeLimit(env) : num(env.ADA_PLAYER_COACH_DAILY, 10);
  const at = Date.now(); // refunds go back to the day the turn was taken from
  if (late()) return tooSlow();
  if (!(await take(env.DB, `${kind}:${identity(user)}`, perPlayer, at))) return fail(429, 'limit', 'That’s all of Ada’s time for today. Come back tomorrow.');
  if (late()) { await giveBack(env.DB, `${kind}:${identity(user)}`, at); return tooSlow(); }
  if (!(await take(env.DB, 'ada:all', num(env.ADA_DAILY_CALLS, 600), at))) { await giveBack(env.DB, `${kind}:${identity(user)}`, at); console.error('ada budget used up', { limit: num(env.ADA_DAILY_CALLS, 600) }); return fail(429, 'busy_today', 'Ada has judged all she can today. Come back tomorrow.'); }

  if (late()) { await giveBack(env.DB, `${kind}:${identity(user)}`, at); await giveBack(env.DB, 'ada:all', at); return tooSlow(); }
  // Claim the second look before asking, so two requests at once can't both use it; give it back on failure.
  if (first && !(await env.DB.prepare('UPDATE verdicts SET appealed = 1 WHERE id = ? AND appealed = 0 RETURNING id').bind(first.id).first())) {
    await giveBack(env.DB, `${kind}:${identity(user)}`, at); await giveBack(env.DB, 'ada:all', at);
    return fail(409, 'no_first_reading', 'Ada can only take a second look at work she has judged once.');
  }
  const release = () => (first ? env.DB.prepare('UPDATE verdicts SET appealed = 0 WHERE id = ?').bind(first.id).run() : null);
  // Out of time before Ada is asked: undo the claim and both counts, and don't ask.
  if (late()) { await release(); await giveBack(env.DB, `${kind}:${identity(user)}`, at); await giveBack(env.DB, 'ada:all', at); return tooSlow(); }
  let r;
  // Cut off when the request's own deadline comes, not a full ADA_DEADLINE_MS from now.
  try { r = await ask(env, prompt, started + ADA_DEADLINE_MS - Date.now()); }
  catch (e) {
    await release();
    // Only a call the API turned away for load gives the turn back: 429 (rate limited) or 529 (overloaded). Any other
    // error stays counted: a 5xx, timeout or lost connection may have been billed, and a 400 the player could cause
    // on purpose would otherwise be a way to call the API without limit.
    if (e instanceof Anthropic.APIError && (e.status === 429 || e.status === 529)) { await giveBack(env.DB, `${kind}:${identity(user)}`, at); await giveBack(env.DB, 'ada:all', at); }
    if (e instanceof Anthropic.RateLimitError || (e instanceof Anthropic.APIError && e.status === 529)) return fail(503, 'rate_limited', 'Ada is busy. Try again in a minute.');
    if (e && e.code === 'refused') return fail(422, 'refused', 'Ada can’t judge that one.');
    if (e && e.code === 'unparsed') return fail(502, 'unparsed', 'Ada lost her train of thought. Try again.');
    logFailure('ada error', e);
    return fail(502, 'error', 'Ada couldn’t answer. Try again.');
  }
  if (kind === 'judge') {
    return record(Prompts.parseJudge(r.out, q, body.text, appeal && appeal.checks), r.model, r.usage);
  }
  // Parsed and clipped here, so the endpoint can only ever return a coaching card, whatever the model wrote.
  return json(Prompts.parseCoach(r.out, open));
}
