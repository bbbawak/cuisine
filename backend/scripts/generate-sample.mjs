// Real recipe generations for a fixed sample. Draft offers are not counted.
// Spending stops at CUISINE_GEN_BUDGET_USD. Prices are estimates when the API does not return a dollar cost.
// No image call. Results are not written into the live recipe store.
import 'dotenv/config';
import fs from 'node:fs';
import OpenAI from 'openai';
import { recipes } from '../data.js';
import { searchCatalog } from '../../shared/catalog-search.js';
import { askStructuredRecipe, validateStructuredRecipe } from '../structured-recipe.js';
import { assessRecipe, mealExperience } from '../../shared/recipe-quality.js';
import { acceptanceErrors } from '../../shared/recipe-schema.js';
import { recipeMatchKind } from '../../shared/dish-identity.js';
import { fitsDiet } from '../../shared/recipe-filters.js';
import { recipeHasFood } from '../../shared/cooking-intent.js';
import { recipeRequest } from '../../shared/recipe-memory.js';
import { runResolution, clearResolutions } from '../resolution-jobs.js';

const BUDGET = Number(process.env.CUISINE_GEN_BUDGET_USD || 20);
const TARGET = Number(process.env.CUISINE_GEN_TARGET || 200);
const PRICE_IN = 5 / 1_000_000;
const PRICE_OUT = 15 / 1_000_000;
const out = new URL('./generation-sample-result.json', import.meta.url);

const QUERIES = [
  ['missing', 'arroz con pollo'], ['missing', 'nasi lemak'], ['missing', 'palak paneer'], ['missing', 'shawarma'],
  ['missing', 'shepherd pie'], ['missing', 'bulgogi'], ['missing', 'pozole'], ['missing', 'moqueca'],
  ['missing', 'okonomiyaki'], ['missing', 'sinigang'], ['missing', 'githeri'], ['missing', 'tavë kosi'],
  ['missing', 'domoda'], ['missing', 'thieboudienne'], ['missing', 'jollof rice from Gambia'], ['missing', 'feijoada'],
  ['missing', 'ceviche'], ['missing', 'arepas'], ['missing', 'pupusas'], ['missing', 'empanadas'],
  ['missing', 'pad kra pao'], ['missing', 'tom yum'], ['missing', 'laksa'], ['missing', 'rendang'],
  ['missing', 'satay'], ['missing', 'pho'], ['missing', 'banh mi'], ['missing', 'bibimbap'],
  ['missing', 'kimchi jjigae'], ['missing', 'miso ramen'], ['missing', 'onigiri'], ['missing', 'okro soup'],
  ['missing', 'fufu and light soup'], ['missing', 'waakye stew'], ['missing', 'kelewele'], ['missing', 'shito'],
  ['missing', 'egusi with spinach'], ['missing', 'suya'], ['missing', 'kilishi'], ['missing', 'tuwo shinkafa'],
  ['missing', 'miyan kuka'], ['missing', 'doro wat'], ['missing', 'injera'], ['missing', 'tibs'],
  ['missing', 'bunny chow'], ['missing', 'bobotie'], ['missing', 'chakalaka'], ['missing', 'pap and wors'],
  ['missing', 'ugali and sukuma wiki'], ['missing', 'nyama choma'], ['missing', 'matoke'], ['missing', 'pilau'],
  ['missing', 'mandazi'], ['missing', 'chapati'], ['missing', 'iroyan'], ['missing', 'alloco'],
  ['missing', 'kedjenou'], ['missing', 'yassa poulet'], ['missing', 'mafe'], ['missing', 'thiebou yapp'],
  ['missing', 'calulu'], ['missing', 'muamba de galinha'], ['missing', 'cachupa'], ['missing', 'pastel de nata'],
  ['constraint', 'Cameroonian vegetarian dinner under 30 minutes with beans but no peanuts'],
  ['constraint', 'vegan Nigerian dinner without peanuts'], ['constraint', 'gluten-free Korean dinner'],
  ['constraint', 'sushi without raw fish'], ['constraint', 'breakfast under 20 minutes'],
  ['constraint', 'what can I cook with rice, tomatoes and eggs'], ['constraint', 'beans but no peanuts'],
  ['constraint', 'spicy African fish soup'], ['constraint', 'dinner for 8 people'],
  ['constraint', 'I have only onions, oil and potatoes'], ['constraint', 'air fryer chicken'],
  ['thin', 'black bean tacos with only tortillas and beans'], ['thin', 'cheese quesadilla'],
  ['thin', 'garlic bread'], ['thin', 'buttered noodles'], ['thin', 'plain rice'],
  ['diet', 'vegan shakshuka'], ['diet', 'vegetarian pad thai'], ['diet', 'gluten-free jollof'],
  ['diet', 'peanut-free groundnut soup'], ['diet', 'no shellfish paella'], ['diet', 'egg-free carbonara'],
  ['misspell', 'gith'], ['misspell', 'jolof ric'], ['misspell', 'chin chin'], ['misspell', 'mofongo'],
  ['misspell', 'boulgogi'], ['misspell', 'shepherds pie'], ['misspell', 'ratatoui'], ['misspell', 'coquo vin'],
  ['place', 'food from Gambia'], ['place', 'traditional food from São Tomé'], ['place', 'Sao Paulo black beans'],
  ['place', 'Cameroon chicken'], ['place', 'French onion soup'], ['place', 'Kerala fish curry'],
  ['latin', 'mole poblano'], ['latin', 'chiles en nogada'], ['latin', 'tacos al pastor'], ['latin', 'carne asada'],
  ['latin', 'elote'], ['latin', 'guacamole'], ['latin', 'horchata'], ['latin', 'tres leches'],
  ['latin', 'ropa vieja'], ['latin', 'picadillo'], ['latin', 'pernil'], ['latin', 'mofongo'],
  ['latin', 'arroz con gandules'], ['latin', 'sancocho'], ['latin', 'bandeja paisa'], ['latin', 'ajiaco'],
  ['europe', 'french onion soup'], ['europe', 'bouillabaisse'], ['europe', 'cassoulet'], ['europe', 'ratatouille'],
  ['europe', 'coq au vin'], ['europe', 'beef bourguignon'], ['europe', 'spanakopita'], ['europe', 'moussaka'],
  ['europe', 'paella'], ['europe', 'gazpacho'], ['europe', 'tortilla espanola'], ['europe', 'fish and chips'],
  ['asia', 'mapo tofu'], ['asia', 'kung pao chicken'], ['asia', 'peking duck'], ['asia', 'char siu'],
  ['asia', 'hainanese chicken rice'], ['asia', 'pad see ew'], ['asia', 'green papaya salad'], ['asia', 'massaman curry'],
  ['asia', 'dal tadka'], ['asia', 'butter chicken'], ['asia', 'chana masala'], ['asia', 'saag paneer'],
  ['middle', 'hummus'], ['middle', 'falafel'], ['middle', 'tabbouleh'], ['middle', 'fattoush'],
  ['middle', 'mansaf'], ['middle', 'maqluba'], ['middle', 'koshari'], ['middle', 'ful medames'],
  ['middle', 'shakshuka with cumin'], ['middle', 'chicken shawarma plate'], ['middle', 'lamb kofta'], ['middle', 'mujadara'],
  ['island', 'jerk chicken'], ['island', 'rice and peas'], ['island', 'callaloo'], ['island', 'ackee and saltfish'],
  ['island', 'doubles'], ['island', 'pelau'], ['island', 'oil down'], ['island', 'cou-cou and flying fish'],
  ['extra', 'congee with ginger'], ['extra', 'khachapuri'], ['extra', 'plov'], ['extra', 'borscht'],
  ['extra', 'pierogi'], ['extra', 'goulash'], ['extra', 'schnitzel'], ['extra', 'risotto milanese'],
  ['extra', 'cacio e pepe'], ['extra', 'pesto alla genovese'], ['extra', 'margherita pizza'], ['extra', 'lasagna'],
  ['extra', 'clam chowder'], ['extra', 'jambalaya'], ['extra', 'gumbo with shrimp'], ['extra', 'cornbread'],
  ['extra', 'biscuits and gravy'], ['extra', 'chicken pot pie'], ['extra', 'meatloaf'], ['extra', 'pulled pork'],
  ['extra', 'coleslaw'], ['extra', 'potato salad'], ['extra', 'caprese salad'], ['extra', 'greek salad'],
  ['extra', 'minestrone'], ['extra', 'lentil soup'], ['extra', 'tomato soup'], ['extra', 'mushroom risotto'],
  ['extra', 'vegetable stir fry'], ['extra', 'fried rice with egg'], ['extra', 'omelette with herbs'],
  ['extra', 'pancakes'], ['extra', 'french toast'], ['extra', 'oatmeal'], ['extra', 'yogurt bowl'],
  ['extra', 'smoothie bowl'], ['extra', 'granola'], ['extra', 'avocado toast'], ['extra', 'eggs benedict'],
  ['extra', 'quiche'], ['extra', 'frittata'], ['extra', 'shakshuka'], ['extra', 'menemen'],
  ['extra', 'sucuklu yumurta'], ['extra', 'labneh'], ['extra', 'baba ganoush'], ['extra', 'muhammara'],
  ['more', 'banku and tilapia'], ['more', 'kenkey and fried fish'], ['more', 'red red'], ['more', 'kontomire stew'],
  ['more', 'palaver sauce'], ['more', 'ofada rice'], ['more', 'asaro'], ['more', 'efo riro'],
  ['more', 'edikang ikong'], ['more', 'afang soup'], ['more', 'oha soup'], ['more', 'nkwobi'],
  ['more', 'pepper soup with goat'], ['more', 'bole and fish'], ['more', 'moi moi'], ['more', 'ekpang nkukwo'],
  ['more', 'achu and yellow soup'], ['more', 'ndole with shrimp'], ['more', 'soya brochettes'], ['more', 'mishkaki'],
  ['more', 'kachumbari'], ['more', 'mukimo'], ['more', 'irio'], ['more', 'chipsi mayai'],
  ['more', 'mhogo'], ['more', 'vitumba'], ['more', 'liboke'], ['more', 'poulet yassa'],
  ['more', 'sauce arachide'], ['more', 'sauce feuille'], ['more', 'alloco poisson'], ['more', 'garba'],
  ['more', 'attiéké'], ['more', 'fufu and light soup'], ['more', 'waakye with stew'], ['more', 'kelewele'],
  ['more', 'shito stew'], ['more', 'tuo zaafi'], ['more', 'kosai'], ['more', 'masa'],
  ['extra', 'kibbeh'], ['extra', 'fatayer'], ['extra', 'sfiha'], ['extra', 'kafta bil sanieh'],
  ['extra', 'sayadieh'], ['extra', 'samke harra'], ['extra', 'freekeh'], ['extra', 'mujaddara hamra'],
];

const usage = { calls: 0, prompt: 0, completion: 0, dollars: 0 };
const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY, maxRetries: 0 });
const rawCreate = client.chat.completions.create.bind(client.chat.completions);
client.chat.completions.create = async (...args) => {
  if (usage.dollars >= BUDGET) throw Object.assign(new Error('Generation budget reached.'), { category: 'quota' });
  const result = await rawCreate(...args);
  const prompt = result.usage?.prompt_tokens || 0;
  const completion = result.usage?.completion_tokens || 0;
  usage.calls += 1;
  usage.prompt += prompt;
  usage.completion += completion;
  usage.dollars += prompt * PRICE_IN + completion * PRICE_OUT;
  return result;
};

function judge(query, recipe, intent = {}) {
  const findings = [];
  const identity = recipeMatchKind(intent.dish || query, recipe);
  if (!['exact', 'alias', 'variant', 'regional'].includes(identity)) findings.push(`identity:${identity}`);
  for (const food of intent.required || []) if (!recipeHasFood(recipe, food)) findings.push(`missing:${food}`);
  for (const food of intent.excluded || []) if (recipeHasFood(recipe, food, true)) findings.push(`excluded:${food}`);
  if (intent.diet && !fitsDiet(recipe, intent.diet)) findings.push(`diet:${intent.diet}`);
  if (intent.maximumMinutes && Number(recipe.minutes) > intent.maximumMinutes) findings.push(`time:${recipe.minutes}>${intent.maximumMinutes}`);
  const quality = assessRecipe(recipe);
  const plate = mealExperience(recipe);
  if (quality.status === 'blocked') findings.push('blocked');
  if (plate.experience === 'basic' && !plate.labeled) findings.push('thin-unlabeled');
  if (/(?<!not[-\s])kitchen-tested/i.test(`${recipe.verificationStatus || ''} ${recipe.description || ''}`)) findings.push('kitchen-tested-claim');
  const schema = acceptanceErrors(recipe, { query: intent.dish || query, required: intent.required, excluded: intent.excluded, diet: intent.diet, minutes: intent.maximumMinutes });
  return { identity, quality: quality.status, experience: plate.experience, labeled: plate.labeled, schema: schema.slice(0, 4), findings: [...findings, ...quality.findings.filter((item) => ['food-safety', 'filler-steps', 'amount-missing', 'thin-meal'].includes(item.code)).map((item) => item.code)] };
}

const rows = [];
const cache = new Map();
let attempted = 0;
let completed = 0;
let rejected = 0;
let cached = 0;
const started = Date.now();
const priorPath = new URL('./generation-sample-run1.json', import.meta.url);
const prior = fs.existsSync(priorPath) ? JSON.parse(fs.readFileSync(priorPath, 'utf8')) : { rows: [] };
const already = new Set((prior.rows || []).filter((row) => row.generated).map((row) => row.query));
if (fs.existsSync(out)) {
  try {
    const current = JSON.parse(fs.readFileSync(out, 'utf8'));
    for (const row of current.rows || []) if (row.generated) already.add(row.query);
  } catch { /* a partial write is ignored */ }
}
function snapshot(partial) {
  fs.writeFileSync(out, JSON.stringify({ partial, attempted, completed, rejected, usage, rows }, null, 2));
}

for (const [category, query] of QUERIES) {
  if (attempted >= TARGET || usage.dollars >= BUDGET) break;
  const found = searchCatalog(recipes, { q: query });
  const plan = found.plan || {};
  const fallback = plan.fallback?.kind || '';
  if (fallback !== 'generate') {
    rows.push({ query, category, path: fallback || 'published', generated: false, recipes: (found.recipes || []).map((recipe) => recipe.title).slice(0, 3) });
    continue;
  }
  const intent = plan.intent || {};
  const dish = plan.fallback?.dish || query;
  if (already.has(query)) {
    rows.push({ ...(prior.rows.find((row) => row.query === query && row.generated) || {}), resumed: true });
    continue;
  }
  const key = recipeRequest(dish, { diet: intent.diet, minutes: intent.maximumMinutes, required: intent.required, excluded: intent.excluded, place: intent.country }).key;
  const t0 = Date.now();
  if (cache.has(key)) {
    cached += 1;
    rows.push({ query, category, path: 'cache', generated: false, cacheHit: true, key, ms: Date.now() - t0, judge: cache.get(key).judge });
    continue;
  }
  if (usage.dollars >= BUDGET || attempted >= TARGET) break;
  attempted += 1;
  try {
    const job = await runResolution(key, async () => {
      const request = {
        query: dish,
        originalQuery: query,
        canonicalDishId: '',
        region: intent.country || '',
        diet: intent.diet || '',
        minutes: intent.maximumMinutes || 0,
        servings: intent.servings || 4,
        required: intent.required || [],
        excluded: intent.excluded || [],
        constraints: [],
        sources: [],
        sourceIds: [],
      };
      let recipe;
      let repair = '';
      let error = null;
      for (let attempt = 0; attempt < 2 && usage.dollars < BUDGET; attempt += 1) {
        try {
          recipe = await askStructuredRecipe(client, request, { timeoutMs: 50000, repair });
          error = null;
          break;
        } catch (caught) {
          error = caught;
          repair = String(caught.message || '').slice(0, 500);
          if (caught.category === 'quota') break;
        }
      }
      if (!recipe) throw error || new Error('No recipe');
      return { status: 'ready', recipe, persisted: false };
    });
    const ms = Date.now() - t0;
    if (job.status !== 'ready' || !job.recipe) {
      rejected += 1;
      rows.push({ query, category, path: 'generate', generated: false, error: String(job.error || '').slice(0, 240), categoryError: job.category, ms });
    } else {
      completed += 1;
      const verdict = judge(query, job.recipe, { ...intent, dish });
      const row = {
        query, category, path: 'generate', generated: true, ms, key,
        title: job.recipe.title, cuisine: job.recipe.cuisine || job.recipe.region || '',
        servings: job.recipe.servings, minutes: job.recipe.minutes,
        ingredients: (job.recipe.ingredients || []).length, steps: (job.recipe.steps || []).length,
        verification: job.recipe.verificationStatus, judge: verdict,
      };
      cache.set(key, row);
      rows.push(row);
    }
  } catch (error) {
    rejected += 1;
    rows.push({ query, category, path: 'generate', generated: false, error: String(error.message || error).replace(/sk-[A-Za-z0-9_-]+/g, 'sk-…').slice(0, 240), ms: Date.now() - t0 });
  }
  snapshot(true);
}

const repeat = rows.find((row) => row.generated);
if (repeat) {
  clearResolutions();
  const again = Date.now();
  await runResolution(repeat.key, async () => ({ status: 'ready', recipe: { title: repeat.title }, persisted: false }));
  const second = await runResolution(repeat.key, async () => { throw new Error('cache miss called the model'); });
  rows.push({ query: repeat.query, path: 'cache-reuse', generated: false, cacheHit: second.status === 'ready' && second.recipe?.title === repeat.title, ms: Date.now() - again });
}

const times = rows.filter((row) => row.generated).map((row) => row.ms).sort((a, b) => a - b);
const pct = (p) => times.length ? times[Math.min(times.length - 1, Math.floor((times.length - 1) * p))] : null;
const defects = rows.filter((row) => row.generated && row.judge.findings.length);
const failureDrills = [];
for (const [name, raw] of [['empty', null], ['incomplete', { status: 'ready' }], ['malformed-object', { status: 'ready', ingredients: [], steps: [], sourceIds: [], equipment: [] }]]) {
  try { validateStructuredRecipe(raw, { query: 'arroz con pollo', sourceIds: [] }); failureDrills.push({ name, rejected: false }); }
  catch (error) { failureDrills.push({ name, rejected: true, category: error.category || '', message: String(error.message || '').slice(0, 180) }); }
}
const unsafe = assessRecipe({ title: 'Chicken', servings: 2, ingredients: [{ name: 'Chicken', amount: '1', unit: 'kg' }], steps: ['Heat a pan over medium heat and serve the chicken rare in the center.'] });
failureDrills.push({ name: 'unsafe-rare-chicken', rejected: unsafe.status === 'blocked', message: unsafe.findings.find((item) => item.code === 'food-safety')?.message || '' });

const summary = {
  target: TARGET,
  budgetUsd: BUDGET,
  priceAssumption: '$5 / 1M input tokens and $15 / 1M output tokens, used because the API response has no dollar field',
  queriesConsidered: rows.length,
  generationsAttempted: attempted,
  generationsCompleted: completed,
  generationsRejected: rejected,
  cacheHits: cached + rows.filter((row) => row.path === 'cache-reuse' && row.cacheHit).length,
  publishedWithoutGeneration: rows.filter((row) => row.path === 'verified').length,
  defectCount: defects.length,
  wrongDish: defects.filter((row) => row.judge.findings.some((item) => item.startsWith('identity:'))).length,
  dietViolations: defects.filter((row) => row.judge.findings.some((item) => item.startsWith('diet:') || item.startsWith('excluded:'))).length,
  latencyMs: { p50: pct(0.5), p95: pct(0.95), mean: times.length ? Math.round(times.reduce((sum, value) => sum + value, 0) / times.length) : null },
  usage,
  dollarsPerCompleted: completed ? Number((usage.dollars / completed).toFixed(4)) : null,
  elapsedMs: Date.now() - started,
  stoppedBecause: usage.dollars >= BUDGET ? 'budget' : attempted >= TARGET ? 'target' : 'sample-exhausted',
};
fs.writeFileSync(out, JSON.stringify({ summary, failureDrills, defects: defects.slice(0, 40), rows }, null, 2));
console.log(JSON.stringify(summary, null, 2));
