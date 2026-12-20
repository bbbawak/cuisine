// Fills recipe cards that are on the site with no picture. Stops when the monthly image budget is used.
// node scripts/fill-visible-photos.mjs
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { breakfastRecipes } from '../backend/breakfast-recipes.js';
import { collectionRecipes } from '../backend/collection-recipes.js';
import { caribbeanRecipes } from '../backend/caribbean-recipes.js';
import { renderFoodImage, storeFoodImage, reserveImageBudget, settleImageBudget, releaseImageBudget, imageDollars } from '../backend/food-image.js';
import { unpicturedRecipes, needsPreparationPhoto } from '../shared/dish-photo-fit.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(path.join(root, 'backend/package.json'));
require('dotenv').config({ path: path.join(root, 'backend/.env'), quiet: true });
if (!process.env.OPENAI_API_KEY || !process.env.OPENAI_API_KEY.startsWith('sk-')) {
  console.error('OPENAI_API_KEY unavailable. No image was requested.');
  process.exit(1);
}
const OpenAI = require('openai');
const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY, maxRetries: 0, timeout: 180000 });
const budget = path.join(root, 'backend/.runtime/image-budget.json');
const sources = [
  path.join(root, 'backend/breakfast-recipes.js'),
  path.join(root, 'backend/collection-recipes.js'),
  path.join(root, 'backend/caribbean-recipes.js'),
];

const first = [
  'cuban-sandwich',
  'misir-wat',
  'japchae',
  'bf-us-spinach-omelette',
  'pancakes',
  'bf-mx-salsa-verde-eggs',
  'bf-mx-potato-tacos',
  'bf-gr-cheese-bread',
  'bf-eg-fried-egg-ful',
  'bf-eg-ful-chili',
  'bf-it-egg-panino',
  'bf-it-spinach-eggs',
  'bf-ng-bread-eggs',
  'bf-ht-labouyi-mayi',
  'bf-ht-sardine-plantain',
  'bf-in-omelette-toast',
  'bf-gb-rarebit',
  'bf-gb-sausage-sandwich',
  'bf-fr-yogurt',
];

const pool = [...breakfastRecipes, ...collectionRecipes, ...caribbeanRecipes];
const byId = new Map();
for (const recipe of pool) if (recipe?.id && !byId.has(recipe.id)) byId.set(recipe.id, recipe);
const held = new Set([...unpicturedRecipes, ...needsPreparationPhoto]);
const missing = [...byId.values()].filter((recipe) => recipe.id && !recipe.image && !held.has(recipe.id));
const ordered = [
  ...first.map((id) => missing.find((recipe) => recipe.id === id)).filter(Boolean),
  ...missing.filter((recipe) => !first.includes(recipe.id)),
];

function wire(id, url) {
  const needle = `id: '${id}',`;
  for (const file of sources) {
    const source = fs.readFileSync(file, 'utf8');
    const at = source.indexOf(needle);
    if (at < 0) continue;
    if (source.includes(`id: '${id}', image:`)) return file;
    const next = source.replace(needle, `id: '${id}', image: '${url}',`);
    fs.writeFileSync(file, next);
    return file;
  }
  throw new Error(`Card ${id} was not found.`);
}

const made = [];
for (const recipe of ordered) {
  const hold = reserveImageBudget(budget);
  if (!hold.ok) {
    console.log(JSON.stringify({ stopped: 'budget', dollars: hold.dollars, limit: hold.limit, made: made.length }));
    break;
  }
  try {
    const image = await renderFoodImage(client, recipe, { format: 'jpeg' });
    const dollars = imageDollars(image.usage);
    settleImageBudget(budget, dollars);
    const url = storeFoodImage(image.bytes, recipe.id, image.ext, [path.join(root, 'web')]);
    wire(recipe.id, url);
    made.push({ id: recipe.id, url, dollars, bytes: image.bytes.length });
    console.log(JSON.stringify(made.at(-1)));
  } catch (error) {
    releaseImageBudget(budget);
    const message = String(error.message || error).replace(/sk-[A-Za-z0-9_-]+/g, 'sk-…').slice(0, 240);
    console.log(JSON.stringify({ id: recipe.id, error: message }));
    if (/budget|401|403|insufficient|quota/i.test(message)) break;
  }
}
console.log(JSON.stringify({ finished: true, count: made.length }));
