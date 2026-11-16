#!/usr/bin/env node
// Measures the AI Chef paths on this machine and, only when asked, against a running server.
//
//   node scripts/voice-benchmark.mjs                       local command path only (free, offline)
//   node scripts/voice-benchmark.mjs --api http://127.0.0.1:5556   adds the server action door and the planner (free, no model)
//   node scripts/voice-benchmark.mjs --api <url> --token <session> --live   also asks the server for one Realtime session secret.
//        --live calls OpenAI through that server and is billed to the account that owns its key. It never runs by default.
//
// What it can and cannot say:
// - It measures speed and whether each fixture phrase did the right thing. It does not measure accuracy of speech
//   recognition, accents, noise, or how a cook feels about the voice. Those need real devices and real people.
// - It never invents a price. Pass --price-minute-in and --price-minute-out (USD per audio minute, from the provider's
//   current price page) to turn measured session minutes into a cost estimate. Without them, cost is reported as "unknown".
import { handleUtterance, initialVoiceState } from '../shared/hands-free.js';
import { performance } from 'node:perf_hooks';

const args = Object.fromEntries(process.argv.slice(2).map((arg, i, all) => (arg.startsWith('--') ? [arg.slice(2), all[i + 1] && !all[i + 1].startsWith('--') ? all[i + 1] : true] : null)).filter(Boolean));
const pct = (list, p) => { const sorted = [...list].sort((a, b) => a - b); return sorted.length ? Math.round(sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))] * 100) / 100 : null; };
const report = { ranAt: new Date().toISOString(), paths: [] };

// 1. Local command path: what a cook says, what should happen. No network, no model.
const ctx = { steps: ['Heat the oil in a pot over medium heat for 2 minutes.', 'Add the onions and cook until soft, about 5 minutes.', 'Simmer for 20 minutes.'], step: 1, ingredients: [{ name: 'Onion', amount: '2', unit: 'pcs' }, { name: 'Oil', amount: '2', unit: 'tbsp' }], stepIngredients: [{ name: 'Onion', amount: '2', unit: 'pcs' }], timers: [{ id: 't1', label: 'rice', seconds: 300, running: true }], pantry: null, substitutions: [] };
const fixtures = [
  ['next step', 'goto'], ['go back', 'goto'], ['repeat that', null], ['read the ingredients', null], ['how much onion', null],
  ['set a timer for ten minutes', 'timer.add'], ['how much time is left', null], ['explain this technique', null], ['how do I simmer', null],
  ['keep it short', 'detail'], ['speak slower', 'rate'], ['do I have onions', null], ['change language', null], ['is the chicken done', null], ['pause', 'guidance'],
];
{
  const times = []; let right = 0; let state = initialVoiceState();
  for (let round = 0; round < 200; round += 1) {
    for (const [phrase, effect] of fixtures) {
      const start = performance.now();
      const turn = handleUtterance(state, { text: phrase, confidence: 0.9 }, { ...ctx, now: 1_000_000 + round * 100_000 });
      times.push(performance.now() - start);
      if (round === 0) { const hit = effect ? turn.effects.some((e) => e.type === effect) : turn.say.length > 0 && turn.status !== 'unknown'; if (hit) right += 1; }
      state = initialVoiceState();
    }
  }
  report.paths.push({ name: 'local command path', samples: times.length, p50Ms: pct(times, 50), p95Ms: pct(times, 95), maxMs: pct(times, 100), fixturesRight: `${right} of ${fixtures.length}`, networkCalls: 0, modelCalls: 0, costUsd: 0 });
}

// 2. The server's action door and planner. Reads published data. No model.
async function post(base, path, body, headers = {}) {
  const start = performance.now();
  const response = await fetch(base + path, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });
  const json = await response.json().catch(() => ({}));
  return { ms: performance.now() - start, status: response.status, json };
}
if (typeof args.api === 'string') {
  const base = args.api.replace(/\/$/, '');
  const actions = [
    ['search_recipes', { query: 'jollof', limit: 3 }, 200], ['recommend_recipes', { request: 'African dinner in 45 minutes, no oven' }, 200],
    ['get_recipe_step', { recipe_id: 'definitely-not-a-recipe', step: 1 }, 404], ['run_sql', { q: 'select 1' }, 400], ['create_timer', { seconds: 300 }, 200],
  ];
  const times = []; let right = 0;
  for (let round = 0; round < 10; round += 1) for (const [action, input, want] of actions) {
    const out = await post(base, '/api/chef/action', { action, args: input });
    times.push(out.ms);
    if (round === 0 && out.status === want) right += 1;
  }
  report.paths.push({ name: 'server action door', samples: times.length, p50Ms: pct(times, 50), p95Ms: pct(times, 95), maxMs: pct(times, 100), fixturesRight: `${right} of ${actions.length}`, modelCalls: 0, costUsd: 0 });
  const plan = [];
  for (let i = 0; i < 10; i += 1) plan.push((await post(base, '/api/agent/cook', { message: 'dinner with chicken and rice in 45 minutes, no oven', pantry: [] })).ms);
  report.paths.push({ name: 'server planner', samples: plan.length, p50Ms: pct(plan, 50), p95Ms: pct(plan, 95), maxMs: pct(plan, 100), modelCalls: 0, costUsd: 0 });
  const usage = await fetch(base + '/api/system/usage').then((r) => r.json()).catch(() => null);
  if (usage) report.serverUsage = usage.routes;
}

// 3. Realtime: one session secret, only with --live. Time to connect is measured. Audio quality is not.
if (args.live === true) {
  if (typeof args.api !== 'string' || typeof args.token !== 'string') { console.error('--live needs --api and --token. Nothing was sent.'); process.exit(2); }
  const out = await post(args.api.replace(/\/$/, ''), '/api/voice/realtime', { recipeId: typeof args.recipe === 'string' ? args.recipe : '', step: 0 }, { Authorization: `Bearer ${args.token}` });
  report.paths.push({ name: 'realtime session secret (billed call)', samples: 1, status: out.status, ms: Math.round(out.ms), modelCalls: 1, secretIssued: typeof out.json?.token === 'string' });
} else {
  report.paths.push({ name: 'realtime session', skipped: 'Not run. Pass --live with --api and --token to issue one billed session secret. Audio latency, interruption and accent accuracy need a real device.' });
}
const minutes = Number(args['minutes-per-session']) || 6;
const priceIn = Number(args['price-minute-in']);
const priceOut = Number(args['price-minute-out']);
report.costPerSession = Number.isFinite(priceIn) && Number.isFinite(priceOut) ? { assumedMinutes: minutes, usd: Math.round(minutes * (priceIn + priceOut) * 1000) / 1000, note: 'Uses the prices you passed. Not a measured bill.' } : 'unknown: pass --price-minute-in and --price-minute-out from the provider price page, or read the provider usage report.';

console.log(JSON.stringify(report, null, 2));
