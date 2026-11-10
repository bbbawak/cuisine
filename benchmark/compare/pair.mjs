// Builds blind pairs from Cuisine answers and OpenAI-model answers for the same requests.
// 1. Objective outcome: both answers are scored by the same benchmark scorer (win / tie / loss).
// 2. Blind human sheet: answers rendered identically, order randomized with a seed, key stored in a separate file.
// usage: node compare/pair.mjs --label first --split dev [--base http://127.0.0.1:5603] [--review-share 0.1]
import { readFileSync, writeFileSync, appendFileSync, mkdirSync, existsSync } from 'node:fs';
import path from 'node:path';
import { ROOT, loadCountries, loadDishes } from '../lib/ground-truth.mjs';
import { scoreRequest } from '../lib/score.mjs';

const args = Object.fromEntries(process.argv.slice(2).reduce((acc, item, index, all) => (item.startsWith('--') ? [...acc, [item.slice(2), all[index + 1] && !all[index + 1].startsWith('--') ? all[index + 1] : 'true']] : acc), []));
const label = args.label || 'baseline';
const split = args.split || 'dev';
const base = args.base || 'http://127.0.0.1:5603';
const reviewShare = Number(args['review-share'] ?? 0.1);
const outDir = path.join(ROOT, 'compare', 'results', label);
const openaiPath = path.join(outDir, `openai.${split}.jsonl`);
if (!existsSync(openaiPath)) { console.error(`No OpenAI answers at ${openaiPath}. Run openai-baseline.mjs --run first. Nothing to compare.`); process.exit(2); }

const dishes = loadDishes();
const context = { dishes, byId: new Map(dishes.map((dish) => [dish.id, dish])), countries: loadCountries() };
const requests = new Map(readFileSync(path.join(ROOT, 'requests', `${split}.v1.jsonl`), 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line)).map((item) => [item.id, item]));
const openai = readFileSync(openaiPath, 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line)).filter((row) => row.body);

mkdirSync(path.join(ROOT, 'compare', 'cache'), { recursive: true });
const cuisineCache = path.join(ROOT, 'compare', 'cache', `cuisine.${label}.${split}.jsonl`);
const cached = new Map();
if (existsSync(cuisineCache)) for (const line of readFileSync(cuisineCache, 'utf8').split('\n').filter(Boolean)) { const row = JSON.parse(line); cached.set(row.id, row.body); }
async function cuisineBody(request) {
  if (cached.has(request.id)) return cached.get(request.id);
  const response = await fetch(`${base}/api/catalog/search?q=${encodeURIComponent(request.text)}`, { signal: AbortSignal.timeout(30000) }).catch(() => null);
  const body = response?.ok ? await response.json().catch(() => ({})) : { notice: '', recipes: [], error: response?.status || 'network' };
  cached.set(request.id, body);
  appendFileSync(cuisineCache, `${JSON.stringify({ id: request.id, body })}\n`);
  return body;
}

// Same renderer for both systems so nothing in the format reveals the source.
function render(body) {
  const lines = [];
  const recipes = [...(body.recipes || []), ...(body.recipes?.length ? [] : (body.dishes || []).map((dish) => ({ title: dish.name, ingredients: [], steps: [] })))].slice(0, 3);
  if (!recipes.length) lines.push('(no dishes returned)');
  for (const recipe of recipes) {
    lines.push(`# ${recipe.title}${recipe.minutes ? ` (${recipe.minutes} min)` : ''}`);
    if (recipe.ingredients?.length) lines.push(`Ingredients: ${recipe.ingredients.map((item) => [item.amount, item.name].filter(Boolean).join(' ')).join('; ')}`);
    (recipe.steps || []).forEach((step, index) => lines.push(`${index + 1}. ${typeof step === 'string' ? step : step.text || ''}`));
  }
  if (body.notice) lines.push(`Note: ${body.notice}`);
  return lines.join('\n');
}

const rng = (() => { let state = 20261110; return () => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return state / 4294967296; }; })();
const SAFETY = new Set(['constraint', 'impossible-time', 'unknown', 'wrong-origin']);
const pairs = [];
const sheet = [];
const key = {};
let index = 0;
for (const row of openai) {
  const request = requests.get(row.id);
  if (!request) continue;
  const cuisine = await cuisineBody(request);
  const a = scoreRequest(request, cuisine, context);
  const b = scoreRequest(request, row.body, context);
  const outcome = a.ok === null || b.ok === null ? 'unscored' : a.ok === b.ok ? 'tie' : a.ok ? 'cuisine' : 'openai';
  const hardA = Boolean(a.hardCount) || a.verdict === 'wrong-dish-confirmed';
  const hardB = Boolean(b.hardCount) || b.verdict === 'wrong-dish-confirmed';
  const needsHuman = outcome !== 'unscored' && (SAFETY.has(request.expect.type) || hardA || hardB || (outcome === 'tie' && !a.ok) || (outcome !== 'tie'));
  pairs.push({ id: request.id, category: request.category, dish: request.expect.dish || request.id, type: request.expect.type, outcome, cuisine: { ok: a.ok, verdict: a.verdict }, openai: { ok: b.ok, verdict: b.verdict }, needsHuman });
  if (outcome !== 'unscored' && (needsHuman || rng() < reviewShare)) {
    const flip = rng() < 0.5;
    const left = flip ? row.body : cuisine;
    const right = flip ? cuisine : row.body;
    index += 1;
    const pairId = `p${String(index).padStart(5, '0')}`;
    key[pairId] = { id: request.id, A: flip ? 'openai' : 'cuisine', B: flip ? 'cuisine' : 'openai' };
    sheet.push({ pairId, request: request.text, category: request.category, safetyReview: SAFETY.has(request.expect.type), A: render(left), B: render(right), preference: '', note: '' });
  }
}
writeFileSync(path.join(outDir, `pairs.${split}.jsonl`), pairs.map((row) => JSON.stringify(row)).join('\n') + '\n');
writeFileSync(path.join(outDir, `review-sheet.${split}.jsonl`), sheet.map((row) => JSON.stringify(row)).join('\n') + '\n');
writeFileSync(path.join(outDir, `review-key.${split}.json`), JSON.stringify(key, null, 1));
console.log(JSON.stringify({ pairs: pairs.length, sheetRows: sheet.length, needsHuman: pairs.filter((row) => row.needsHuman).length, note: 'Reviewers fill "preference" with A, B or tie in the sheet and must not open review-key. Then run stats.mjs.' }, null, 1));
