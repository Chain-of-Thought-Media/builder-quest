// Ada on our own API key. The server builds every prompt itself from the quest id and the player's text,
// using the same core/prompts.js as the artifact, so nobody can send arbitrary prompts on our key.
// Caps: a kill switch, a per-player daily limit, and a global daily limit.
import Anthropic from '@anthropic-ai/sdk';
import Prompts from '../../core/prompts.js';
import QUESTS from './quests.gen.js';
import { fail, json, take } from './http.js';
import { isLocal } from './auth.js';

const BY_ID = new Map(QUESTS.map(q => [q.id, q]));
const str = (v, max) => (typeof v === 'string' && v.length <= max ? v : null);
const num = (v, d) => (Number.isFinite(Number(v)) && v !== '' && v != null ? Number(v) : d);
// Models whose requests may ask for server-side fallbacks on a refusal.
const FALLBACKS = /^claude-(opus-5|sonnet-5-5|fable-5)/;

let makeClient = env => new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
/** Tests only: replace the Anthropic client. */
export const setClientForTests = f => { makeClient = f; };

async function ask(env, prompt) {
  const model = env.ADA_MODEL || 'claude-opus-5-5';
  const params = { model, max_tokens: 4000, output_config: { effort: env.ADA_EFFORT || 'low' }, messages: [{ role: 'user', content: prompt }] };
  const client = makeClient(env);
  const res = FALLBACKS.test(model)
    ? await client.beta.messages.create({ ...params, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' })
    : await client.messages.create(params);
  if (res.stop_reason === 'refusal') throw Object.assign(new Error('refused'), { code: 'refused' });
  const text = res.content.filter(b => b.type === 'text').map(b => b.text).join('');
  const out = Prompts.lastJSON(text);
  if (!out) throw Object.assign(new Error('unparsed'), { code: 'unparsed' });
  return { out, model: res.model || model, usage: res.usage || {} };
}

const FAKE_VERDICT = q => ({ checks: q.rubric.map(() => true), verdict: 'pass', feedback: 'Local test judge: every item met.', quote: '' });

export async function handleAda(req, env, url, user) {
  const kind = url.pathname === '/api/ada/judge' ? 'judge' : url.pathname === '/api/ada/coach' ? 'coach' : null;
  if (!kind || req.method !== 'POST') return fail(404, 'not_found', 'Not found');
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== 'object') return fail(400, 'bad_request', 'Expected JSON');

  let prompt, q = null, appeal = null;
  if (kind === 'judge') {
    q = BY_ID.get(body.quest);
    const text = str(body.text, 20000), link = body.link == null ? '' : str(body.link, 2000);
    if (!q || q.future || text == null || link == null) return fail(400, 'bad_request', 'Unknown quest or bad submission');
    if (body.appeal != null) {
      const a = body.appeal;
      const checks = a && Array.isArray(a.checks) && a.checks.length <= q.rubric.length ? a.checks.map(x => x === true) : null;
      const note = a && (a.note == null ? '' : str(a.note, 600));
      if (!checks || note == null) return fail(400, 'bad_request', 'Bad appeal');
      appeal = { checks, note };
    }
    prompt = Prompts.judgePrompt(q, text, link, appeal);
  } else {
    const idea = str(body.idea, 2000), stuck = body.stuck == null ? '' : str(body.stuck, 2000);
    const open = Array.isArray(body.open) ? body.open.slice(0, 60).map(id => BY_ID.get(id)).filter(x => x && !x.future) : null;
    if (idea == null || stuck == null || !open) return fail(400, 'bad_request', 'Bad request');
    prompt = Prompts.coachPrompt(idea, stuck, open);
  }

  if (env.ADA_FAKE === '1' && env.DEV_LOGIN === '1' && isLocal(req.url)) {
    return json(kind === 'judge' ? FAKE_VERDICT(q) : { pitch: 'A local test pitch.', encouragement: 'Local test coach.', questions: [], first_step: 'Write one sentence.', quests: [] });
  }
  if (env.ADA_OFF === '1' || !env.ANTHROPIC_API_KEY) return fail(503, 'off', 'Ada is resting right now. Try again later.');
  const perPlayer = kind === 'judge' ? num(env.ADA_PLAYER_JUDGE_DAILY, 30) : num(env.ADA_PLAYER_COACH_DAILY, 10);
  if (!(await take(env.DB, `${kind}:${user.id}`, perPlayer))) return fail(429, 'limit', 'That’s all of Ada’s time for today. Come back tomorrow.');
  if (!(await take(env.DB, 'ada:all', num(env.ADA_DAILY_CALLS, 300)))) return fail(429, 'busy_today', 'Ada has judged all she can today. Come back tomorrow.');

  let r;
  try { r = await ask(env, prompt); }
  catch (e) {
    if (e instanceof Anthropic.RateLimitError) return fail(503, 'rate_limited', 'Ada is busy. Try again in a minute.');
    if (e && e.code === 'refused') return fail(422, 'refused', 'Ada can’t judge that one.');
    if (e && e.code === 'unparsed') return fail(502, 'unparsed', 'Ada lost her train of thought. Try again.');
    console.error('ada error', e && e.status, e && e.message);
    return fail(502, 'error', 'Ada couldn’t answer. Try again.');
  }
  if (kind === 'judge') {
    const v = Prompts.parseJudge(r.out, q, body.text, appeal && appeal.checks);
    await env.DB.prepare('INSERT INTO verdicts (user_id, quest, verdict, checks, appeal, model, input_tokens, output_tokens, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(user.id, q.id, v.verdict, JSON.stringify(v.checks), appeal ? 1 : 0, r.model, r.usage.input_tokens || 0, r.usage.output_tokens || 0, Date.now()).run();
    return json(v);
  }
  return json(r.out);
}
