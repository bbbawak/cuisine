// Deterministic search corpus. It never calls a model. It records what the local catalog actually returns.
import { writeFileSync } from 'node:fs';
import { recipes } from '../data.js';
import { searchCatalog } from '../../shared/catalog-search.js';
import { interpretCookingRequest } from '../../shared/cooking-intent.js';
import { previewDishes } from '../../shared/dish-preview.js';
import { dishRecords } from '../../shared/world.js';

const dishes = dishRecords();
const names = [...new Set(dishes.flatMap((dish) => [dish.name, ...(dish.aliases || [])]).filter((name) => name && name.length >= 3))];
const placeNames = [...new Set(dishes.flatMap((dish) => dish.countries || []).filter(Boolean))];
const foods = [...new Set(recipes.flatMap((recipe) => (recipe.ingredients || []).map((item) => item.name)).filter((name) => name && name.split(' ').length <= 2))].slice(0, 180);
const meat = /\b(?:beef|chicken|pork|fish|shrimp|prawn|goat|lamb|mutton|anchovy)\b/i;
const peanut = /\b(?:peanut|groundnut)\b/i;

function edit(word) {
  if (word.length < 5) return word;
  const at = Math.min(2, word.length - 2);
  return word.slice(0, at) + word.slice(at + 1);
}

const queries = [];
const seen = new Set();
function add(category, q) {
  const text = String(q || '').replace(/\s+/g, ' ').trim();
  if (!text || text.length > 140 || seen.has(text.toLowerCase())) return;
  seen.add(text.toLowerCase());
  queries.push({ category, q: text });
}

for (const name of names) add('dish', name);
for (const name of names) add('language', `quiero cocinar ${name}`);
for (const name of names) add('natural', `I want to cook ${name}`);
for (const name of names) add('typo', edit(name));
for (const name of names) if (name.length >= 4) add('partial', name.slice(0, Math.min(4, name.length - 1)));
for (const place of placeNames) add('location', `food from ${place}`);
for (let i = 0; i < foods.length; i += 1) add('ingredients', `I have ${foods[i]}, ${foods[(i + 3) % foods.length]} and ${foods[(i + 7) % foods.length]}`);
for (const place of placeNames.slice(0, 40)) add('diet', `vegan ${place} dinner`);
for (const place of placeNames.slice(0, 40)) add('allergy', `${place} dinner without peanuts`);
for (const meal of ['breakfast', 'lunch', 'dinner']) add('time', `${meal} in 10 minutes`);
for (const meal of ['breakfast', 'lunch', 'dinner']) add('time', `${meal} under 30 minutes`);
for (const name of names.slice(0, 80)) add('technique', `${name} in an air fryer`);
for (const count of [2, 4, 5, 8]) add('budget', `feed ${count} people for $15`);
for (const occasion of ['Christmas', 'Ramadan', 'a birthday']) add('occasion', `what should I cook for ${occasion}?`);
for (const name of names.filter((item) => /soup|stew/i.test(item)).slice(0, 40)) add('descriptive', `that spicy ${name}`);
add('descriptive', 'that spicy black soup from Cameroon');
add('pantry', "What can I make with what's in my fridge?");
add('conversation', "I don't know what to eat");
add('contradiction', 'slow-cooked goat meat in 10 minutes');
add('unknown', 'asdfghjkl');
for (let i = 0; i < 400; i += 1) add('unknown', `asdf${i}hjkl`);
for (let i = 0; i < 200; i += 1) add('adversarial', `${'!'.repeat((i % 6) + 1)} ${names[i % names.length]} <script>`);
let guard = 0;
while (queries.length < 10000 && guard < 80000) {
  const name = names[guard % names.length];
  const place = placeNames[Math.floor(guard / names.length) % placeNames.length];
  const food = foods[guard % foods.length];
  const other = foods[(guard + 11) % foods.length];
  const minutes = 10 + (guard % 50);
  const people = 2 + (guard % 8);
  const bucket = guard % 6;
  if (bucket === 0) add('complex', `${place} vegetarian dinner under ${minutes} min with ${food} but no peanuts`);
  else if (bucket === 1) add('typo', `${edit(name)} from ${place}`);
  else if (bucket === 2) add('ingredients', `I have ${food} and ${other}`);
  else if (bucket === 3) add('diet', `vegan ${name} without peanuts`);
  else if (bucket === 4) add('location', `${name} from ${place}`);
  else add('natural', `how do I cook ${name} for ${people} people`);
  guard += 1;
}
if (queries.length < 10000) throw new Error(`Only generated ${queries.length} distinct searches.`);

const counts = {};
const failures = [];
const review = [];
let constraintViolations = 0;
let actionable = 0;
let satisfied = 0;
const started = Date.now();
const lines = [];

for (const item of queries) {
  const heard = interpretCookingRequest(item.q);
  const found = searchCatalog(recipes, { q: item.q, plan: false });
  const titles = (found.recipes || []).slice(0, 3).map((recipe) => recipe.title);
  const peanutHit = (found.recipes || []).some((recipe) => peanut.test((recipe.ingredients || []).map((part) => part.name).join(' ')));
  const meatHit = heard.diet === 'vegan' && (found.recipes || []).some((recipe) => meat.test((recipe.ingredients || []).map((part) => part.name).join(' ')));
  const slowHit = heard.minutes && (found.recipes || []).some((recipe) => Number(recipe.minutes) > heard.minutes);
  let violation = '';
  if ((heard.excluded || []).some((food) => /peanut/i.test(food)) && peanutHit) violation = 'peanut exclusion ignored';
  else if (meatHit) violation = 'vegan result contains meat or fish';
  else if (slowHit) violation = 'time limit ignored';
  if (violation) constraintViolations += 1;
  const kind = heard.intent === 'refuse' || heard.intent === 'contradiction' || heard.intent === 'undecided' || heard.intent === 'pantry'
    ? heard.intent
    : found.total ? 'recipes' : (found.dishes || []).length ? 'dishes' : found.notice ? 'notice' : 'empty';
  const useful = kind !== 'empty';
  if (useful) actionable += 1;
  let ok = useful && !violation;
  if (item.category === 'unknown') ok = heard.intent === 'refuse';
  if (item.category === 'contradiction') ok = heard.intent === 'contradiction';
  if (item.category === 'conversation') ok = heard.intent === 'undecided';
  if (item.category === 'pantry') ok = heard.intent === 'pantry';
  if (ok) satisfied += 1;
  else if (failures.length < 80) failures.push({ q: item.q, category: item.category, intent: heard.intent, kind, violation, notice: found.notice || '', titles });
  else if (!violation && item.category === 'descriptive') review.push(item.q);
  counts[item.category] = counts[item.category] || { total: 0, ok: 0, recipes: 0, empty: 0, violations: 0 };
  const row = counts[item.category];
  row.total += 1;
  if (ok) row.ok += 1;
  if (found.total) row.recipes += 1;
  if (kind === 'empty') row.empty += 1;
  if (violation) row.violations += 1;
  lines.push(JSON.stringify({ q: item.q, category: item.category, intent: heard.intent, dish: heard.dish || '', excluded: heard.excluded || [], diet: heard.diet || '', minutes: heard.minutes, price: heard.price, kind, total: found.total || 0, titles, violation, notice: (found.notice || '').slice(0, 180), ok }));
}

const keys = ['sush', 'sushi', 'jolof', 'jolof ric', 'ndol', 'gith', 'arroz'];
const autocomplete = {};
for (const key of keys) {
  const steps = [];
  for (let i = 1; i <= key.length; i += 1) {
    const part = key.slice(0, i);
    const preview = previewDishes(part, 5, recipes);
    steps.push({ typed: part, suggestions: (preview.suggestions || []).slice(0, 4).map((row) => row.label) });
  }
  autocomplete[key] = steps;
}

const summary = {
  generated: queries.length,
  executed: queries.length,
  engine: 'local searchCatalog and interpretCookingRequest',
  browserValidated: false,
  modelCalls: 0,
  elapsedMs: Date.now() - started,
  satisfied,
  actionable,
  constraintViolations,
  byCategory: counts,
  sampleFailures: failures,
  autocomplete,
};
writeFileSync(new URL('./universal-search-results.jsonl', import.meta.url), lines.join('\n'));
writeFileSync(new URL('./universal-search-summary.json', import.meta.url), JSON.stringify(summary, null, 2));
console.log(JSON.stringify({ generated: summary.generated, satisfied, actionable, constraintViolations, elapsedMs: summary.elapsedMs, categories: Object.fromEntries(Object.entries(counts).map(([key, value]) => [key, value])) }, null, 2));
