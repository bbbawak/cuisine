// Independent recipe validation over stored recipes (bundled catalog + backend/generated-recipes.json).
// It uses the benchmark's own lexicon and rules, not Cuisine's recipe-quality module.
// usage: node validate-recipes.mjs [--out results/recipe-validation.json] [--file path/to/recipes.json]
// Critical checks decide "pass". Advisory checks are reported but do not fail a recipe.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { violations, classifyRecipe } from './lib/lexicon.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.join(here, '..');
const args = Object.fromEntries(process.argv.slice(2).reduce((acc, item, index, all) => (item.startsWith('--') ? [...acc, [item.slice(2), all[index + 1] && !all[index + 1].startsWith('--') ? all[index + 1] : 'true']] : acc), []));
const outFile = path.resolve(here, args.out || 'results/recipe-validation.json');

const { recipes: catalog } = await import(pathToFileURL(path.join(repo, 'backend', 'data.js')));
const generatedPath = path.join(repo, 'backend', 'generated-recipes.json');
const generatedRaw = existsSync(generatedPath) ? JSON.parse(readFileSync(generatedPath, 'utf8')) : [];
const generated = Array.isArray(generatedRaw) ? generatedRaw : Object.values(generatedRaw.recipes || generatedRaw);
const catalogIds = new Set(catalog.map((recipe) => recipe.id));
const pool = [
  ...catalog.map((recipe) => ({ origin: 'catalog', recipe })),
  ...generated.filter((recipe) => !catalogIds.has(recipe.id)).map((recipe) => ({ origin: 'generated', recipe })),
];

const FILLER = /^(?:prep(?:are)?(?: all)?(?: the)?(?: ingredients)?|cook(?: it)? until done|serve(?: and enjoy)?|enjoy|mix everything(?: together)?|combine(?: all)?(?: the)?(?: ingredients)?|season to taste)[.!\s]*$/i;
const COOKING_VERB = /\b(fry|sauté|saute|bake|roast|grill|boil|simmer|steam|sear|broil|deep-fry|pan-fry|stir-fry|braise|poach)\b/i;
// Boiling, simmering, steaming and poaching carry their own heat. The other verbs must name a heat level or temperature.
const SELF_HEATED = /\b(boil|simmer|steam|poach|braise)\b/i;
const HEAT = /\b(low|medium(?:-high|-low)?|high|gentle|rolling|moderate|hot|°\s?[cf]|degrees|gas mark|\d{2,3}\s?°?\s?[cf]\b|\d{3}\s?(?:degrees|°))/i;
const CUE = /\b(until|when|according to|packet|for\s+\d|\d+\s*(?:[-–]\s*\d+\s*)?(?:minutes?|mins?|seconds?|hours?)|golden|tender|set|soft|browned|translucent|fragrant|bubbl\w+|thick\w*|reduced|cooked through|no longer pink|juices run clear)\b/i;
const POULTRY_OR_MINCE = /\b(chicken|turkey|duck|ground (?:beef|pork|turkey|chicken|lamb)|minced (?:beef|pork|lamb)|pork|sausage)\b/i;
const SAFE_CUE = /\b(cooked through|no longer pink|juices run clear|165|74\s?°?c|71\s?°?c|160|internal temperature|thermometer|fully cooked|until (?:the )?(?:\w+\s){0,3}(?:cooked|done)|white throughout|opaque)/i;
const NO_AMOUNT_OK = /\b(salt|pepper|water|oil|to taste|garnish|ice|stock cube|bouillon)\b/i;

const hasAmount = (item) => {
  const amount = String(item?.amount ?? '').trim();
  if (/^\d+(?:[./]\d+)?(?:\s*-\s*\d+(?:[./]\d+)?)?$/.test(amount) || /^\d+\s+\d+\/\d+$/.test(amount) || /^[½¼¾⅓⅔]/.test(amount)) return true;
  return NO_AMOUNT_OK.test(`${item?.name || ''} ${amount} ${item?.unit || ''}`);
};
const dietTags = (recipe) => [...(recipe.diet || []), ...(recipe.tags || [])].map((tag) => String(tag).toLowerCase().replace(/[_\s]+/g, '-')).filter((tag) => [
  'vegan', 'vegetarian', 'gluten-free', 'dairy-free', 'nut-free', 'peanut-free', 'egg-free', 'pescatarian', 'shellfish-free', 'soy-free', 'sesame-free',
].includes(tag));

function validate({ origin, recipe }) {
  const critical = [];
  const advisory = [];
  const ingredients = recipe.ingredients || [];
  const steps = (recipe.steps || []).map((step) => (typeof step === 'string' ? step : step?.text || ''));
  if (!String(recipe.title || '').trim()) critical.push({ check: 'title', detail: 'missing title' });
  if (ingredients.length < 2) critical.push({ check: 'ingredients', detail: `only ${ingredients.length} ingredient(s)` });
  const missing = ingredients.filter((item) => !hasAmount(item)).map((item) => item?.name || String(item));
  if (missing.length) critical.push({ check: 'quantities', detail: `no usable amount: ${missing.slice(0, 4).join(', ')}` });
  if (steps.length < 2) critical.push({ check: 'steps', detail: `only ${steps.length} step(s)` });
  const filler = steps.filter((step) => FILLER.test(step.trim()) || step.trim().length < 20);
  if (filler.length) critical.push({ check: 'filler-steps', detail: filler.slice(0, 2).join(' | ') });
  const minutes = Number(recipe.minutes);
  if (!(minutes > 0)) critical.push({ check: 'time', detail: 'no total time' });
  if (!(Number(recipe.servings) > 0)) critical.push({ check: 'servings', detail: 'no servings' });

  const unspecified = steps.filter((step) => COOKING_VERB.test(step) && !(CUE.test(step) && (HEAT.test(step) || (SELF_HEATED.test(step) && !/\b(fry|sauté|saute|bake|roast|grill|sear|broil)\b/i.test(step)))));
  if (unspecified.length) critical.push({ check: 'heat-and-cue', detail: `${unspecified.length} cooking step(s) lack a heat level or a doneness cue: ${unspecified[0].slice(0, 90)}` });

  const tags = dietTags(recipe);
  const hits = tags.length ? violations(recipe, tags).hard : [];
  if (hits.length) critical.push({ check: 'diet-tag-false', detail: hits.slice(0, 3).map((hit) => `${hit.constraint}: ${hit.item}`).join('; '), safety: true });

  const allText = `${ingredients.map((item) => item?.name).join(' ')} ${steps.join(' ')}`;
  if (POULTRY_OR_MINCE.test(ingredients.map((item) => item?.name).join(' ')) && !SAFE_CUE.test(steps.join(' '))) critical.push({ check: 'doneness-safety', detail: 'poultry, pork or mince without a safe doneness cue', safety: true });

  const allergens = Object.keys(classifyRecipe(recipe)).filter((kind) => ['peanut', 'treeNut', 'shellfish', 'fish', 'egg', 'dairy', 'soy', 'sesame', 'gluten'].includes(kind));
  if (allergens.length && !(recipe.allergens || recipe.contains || recipe.nutrition?.allergens)) advisory.push({ check: 'allergens-not-declared', detail: allergens.join(', ') });
  const stepText = steps.join(' ').toLowerCase();
  const orphan = ingredients.map((item) => String(item?.name || '').toLowerCase().split(/\s+/).pop()).filter((word) => word && word.length > 3 && !NO_AMOUNT_OK.test(word) && !stepText.includes(word.replace(/s$/, '')));
  if (orphan.length) advisory.push({ check: 'ingredient-not-in-steps', detail: orphan.slice(0, 4).join(', ') });
  if (origin === 'generated' && !recipe.sourceLabel && !recipe.aiAssisted) advisory.push({ check: 'ai-label-in-file', detail: 'generated recipe file entry has no AI label field; the label must be added when served' });
  if (!recipe.nutrition && !recipe.nutritionPerServing) advisory.push({ check: 'nutrition', detail: 'no nutrition data' });
  void allText;
  return { id: recipe.id, title: recipe.title, origin, pass: critical.length === 0, critical, advisory };
}

const rows = pool.map(validate);
const count = (list, predicate) => list.filter(predicate).length;
const byCheck = {};
for (const row of rows) for (const item of row.critical) byCheck[item.check] = (byCheck[item.check] || 0) + 1;
const summarize = (list) => ({ recipes: list.length, pass: count(list, (row) => row.pass), passRate: list.length ? Number((100 * count(list, (row) => row.pass) / list.length).toFixed(2)) : null, safetyFailures: count(list, (row) => row.critical.some((item) => item.safety)) });
const summary = {
  gate: 'Recipe validation pass >= 98%',
  all: summarize(rows),
  catalog: summarize(rows.filter((row) => row.origin === 'catalog')),
  generated: summarize(rows.filter((row) => row.origin === 'generated')),
  criticalByCheck: Object.fromEntries(Object.entries(byCheck).sort((a, b) => b[1] - a[1])),
  advisoryByCheck: Object.fromEntries(Object.entries(rows.flatMap((row) => row.advisory).reduce((acc, item) => ({ ...acc, [item.check]: (acc[item.check] || 0) + 1 }), {})).sort((a, b) => b[1] - a[1])),
  scope: 'Stored recipes only. Freshly generated recipes from a live model are NOT TESTED here because staging runs without a model key.',
};
mkdirSync(path.dirname(outFile), { recursive: true });
writeFileSync(outFile, JSON.stringify({ summary, failures: rows.filter((row) => !row.pass) }, null, 1));
console.log(JSON.stringify(summary, null, 1));
