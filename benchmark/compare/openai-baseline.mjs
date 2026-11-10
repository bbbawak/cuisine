// Runs a separately configured OpenAI model on benchmark requests. This is "Cuisine vs OpenAI model baseline", not "vs ChatGPT".
// Default mode is a dry run that estimates cost and makes no network calls.
// usage (estimate): node compare/openai-baseline.mjs --split dev --per-category 25 --price-in 2.5 --price-out 10
// usage (paid run): OPENAI_BASELINE_API_KEY=... node compare/openai-baseline.mjs --run --model <id> --split dev --per-category 25 \
//                      --price-in <usd per 1M input tokens> --price-out <usd per 1M output tokens> --approved-usd 5 --label first
// Prices are never hard-coded. You pass the current price from the vendor's price list.
import { readFileSync, writeFileSync, appendFileSync, mkdirSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { ROOT } from '../lib/ground-truth.mjs';
import { stratified } from '../lib/sample.mjs';
import { SYSTEM_PROMPT } from './prompt.mjs';

const args = Object.fromEntries(process.argv.slice(2).reduce((acc, item, index, all) => (item.startsWith('--') ? [...acc, [item.slice(2), all[index + 1] && !all[index + 1].startsWith('--') ? all[index + 1] : 'true']] : acc), []));
const split = args.split || 'dev';
const label = args.label || 'baseline';
const run = args.run === 'true';
const model = args.model || process.env.OPENAI_BASELINE_MODEL || '';
const priceIn = Number(args['price-in']);
const priceOut = Number(args['price-out']);
const expectedOut = Number(args['expected-output-tokens'] || 700);
const cap = Number(args['approved-usd'] || 0);
const concurrency = Math.min(8, Number(args.concurrency || 4));
const endpoint = args.endpoint || 'https://api.openai.com/v1/chat/completions';

const all = readFileSync(path.join(ROOT, 'requests', `${split}.v1.jsonl`), 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line));
const chosen = stratified(all, Number(args['per-category'] || 0)).filter((item) => item.expect.type !== 'assistant' && item.surface !== 'suggest');
const only = args.only ? new Set(args.only.split(',')) : null;
const requests = (only ? chosen.filter((item) => only.has(item.category)) : chosen).slice(0, Number(args.limit || Infinity));

const approxTokens = (text) => Math.ceil(String(text).length / 4);
const promptTokens = approxTokens(SYSTEM_PROMPT);
const estimate = () => {
  const input = requests.reduce((sum, item) => sum + promptTokens + approxTokens(item.text) + 8, 0);
  const output = requests.length * expectedOut;
  const usd = Number.isFinite(priceIn) && Number.isFinite(priceOut) ? (input * priceIn + output * priceOut) / 1e6 : null;
  return { requests: requests.length, inputTokens: input, outputTokens: output, usd };
};

const est = estimate();
console.log(JSON.stringify({ mode: run ? 'run' : 'dry-run', split, model: model || '(not set)', ...est, estimateNote: 'chars/4 token approximation; output tokens assumed per request; real cost is metered from API usage', cap }, null, 1));
if (!run) { console.log('Dry run only. No requests were sent. Re-run with --run, --model, prices and --approved-usd to spend money.'); process.exit(0); }

if (!process.env.OPENAI_BASELINE_API_KEY) { console.error('OPENAI_BASELINE_API_KEY is not set. Use a key reserved for this comparison, not the one Cuisine staging uses.'); process.exit(2); }
if (!model) { console.error('--model is required.'); process.exit(2); }
if (!Number.isFinite(priceIn) || !Number.isFinite(priceOut)) { console.error('--price-in and --price-out (USD per 1M tokens) are required so spend can be metered.'); process.exit(2); }
if (!(cap > 0)) { console.error('--approved-usd must be a positive spending cap that you approved.'); process.exit(2); }
if (est.usd !== null && est.usd > cap) { console.error(`Estimated cost $${est.usd.toFixed(2)} exceeds the approved cap $${cap}. Lower --per-category/--limit or raise the approved amount.`); process.exit(2); }

const outDir = path.join(ROOT, 'compare', 'results', label);
mkdirSync(outDir, { recursive: true });
mkdirSync(path.join(ROOT, 'compare', 'cache'), { recursive: true });
const cachePath = path.join(ROOT, 'compare', 'cache', `${model.replace(/[^\w.-]/g, '_')}.jsonl`);
const cache = new Map();
if (existsSync(cachePath)) for (const line of readFileSync(cachePath, 'utf8').split('\n').filter(Boolean)) { const row = JSON.parse(line); cache.set(row.key, row); }
const keyOf = (text) => createHash('sha1').update(`${model}\n${SYSTEM_PROMPT}\n${text}`).digest('hex');

let spent = 0;
let stop = false;
const meter = (usage) => { spent += ((usage?.prompt_tokens || 0) * priceIn + (usage?.completion_tokens || 0) * priceOut) / 1e6; if (spent >= cap) stop = true; };
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function ask(text) {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${process.env.OPENAI_BASELINE_API_KEY}` },
      body: JSON.stringify({ model, response_format: { type: 'json_object' }, max_completion_tokens: 1500, messages: [{ role: 'system', content: SYSTEM_PROMPT }, { role: 'user', content: text }] }),
      signal: AbortSignal.timeout(90000),
    }).catch((error) => ({ ok: false, status: 0, error }));
    if (response.ok) return response.json();
    if (response.status === 429 || response.status >= 500 || response.status === 0) { await sleep(Math.min(30000, 1000 * 2 ** attempt)); continue; }
    throw new Error(`OpenAI ${response.status}: ${(await response.text()).slice(0, 200)}`);
  }
  throw new Error('OpenAI request failed after retries');
}

const results = [];
let next = 0;
async function worker() {
  while (next < requests.length && !stop) {
    const request = requests[next++];
    const key = keyOf(request.text);
    let row = cache.get(key);
    if (!row) {
      try {
        const reply = await ask(request.text);
        meter(reply.usage);
        let body = {};
        try { body = JSON.parse(reply.choices?.[0]?.message?.content || '{}'); } catch { body = { notice: 'unparseable model output', recipes: [] }; }
        row = { key, model, text: request.text, body, usage: reply.usage || null };
        cache.set(key, row);
        appendFileSync(cachePath, `${JSON.stringify(row)}\n`);
      } catch (error) {
        results.push({ id: request.id, error: String(error.message) });
        continue;
      }
    }
    results.push({ id: request.id, body: row.body, usage: row.usage });
  }
}
await Promise.all(Array.from({ length: concurrency }, worker));
writeFileSync(path.join(outDir, `openai.${split}.jsonl`), results.map((row) => JSON.stringify(row)).join('\n') + '\n');
writeFileSync(path.join(outDir, `openai.${split}.meta.json`), JSON.stringify({ model, split, label, requested: requests.length, completed: results.filter((row) => row.body).length, errors: results.filter((row) => row.error).length, spentUsd: Number(spent.toFixed(4)), cappedEarly: stop, cap, at: new Date().toISOString() }, null, 2));
console.log(JSON.stringify({ completed: results.filter((row) => row.body).length, errors: results.filter((row) => row.error).length, spentUsd: Number(spent.toFixed(4)), cappedEarly: stop }));
