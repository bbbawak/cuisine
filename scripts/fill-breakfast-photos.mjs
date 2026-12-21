// Fills Cameroon breakfast cards that have no picture. Stops when the monthly image budget is used.
// node scripts/fill-breakfast-photos.mjs
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { breakfastRecipes } from '../backend/breakfast-recipes.js';
import { renderFoodImage, storeFoodImage, reserveImageBudget, settleImageBudget, releaseImageBudget, imageDollars } from '../backend/food-image.js';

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
const cards = path.join(root, 'backend/breakfast-recipes.js');
const first = [
  'bf-cm-banana-fritters',
  'bf-cm-green-plantain',
  'bf-cm-bouillie',
  'bf-cm-bread-tea',
  'bf-cm-avocado-egg',
  'bf-cm-potato-eggs',
  'bf-cm-pepper-beans',
];
const missing = breakfastRecipes.filter((recipe) => recipe.id.startsWith('bf-cm-') && !recipe.image);
const ordered = [
  ...first.map((id) => missing.find((recipe) => recipe.id === id)).filter(Boolean),
  ...missing.filter((recipe) => !first.includes(recipe.id)),
];
const made = [];
for (const recipe of ordered) {
  const hold = reserveImageBudget(budget);
  if (!hold.ok) {
    console.log(JSON.stringify({ stopped: 'budget', dollars: hold.dollars, limit: hold.limit, made }));
    break;
  }
  try {
    const image = await renderFoodImage(client, recipe, { format: 'jpeg' });
    const dollars = imageDollars(image.usage);
    settleImageBudget(budget, dollars);
    const url = storeFoodImage(image.bytes, recipe.id, image.ext, [path.join(root, 'web')]);
    let source = fs.readFileSync(cards, 'utf8');
    const needle = `id: '${recipe.id}',`;
    if (!source.includes(needle)) throw new Error(`Card ${recipe.id} was not found.`);
    if (!source.includes(`id: '${recipe.id}', image:`)) {
      source = source.replace(needle, `id: '${recipe.id}', image: '${url}',`);
      fs.writeFileSync(cards, source);
    }
    made.push({ id: recipe.id, url, dollars, bytes: image.bytes.length });
    console.log(JSON.stringify(made.at(-1)));
  } catch (error) {
    releaseImageBudget(budget);
    console.log(JSON.stringify({ id: recipe.id, error: String(error.message || error).slice(0, 240), made }));
    break;
  }
}
console.log(JSON.stringify({ finished: true, count: made.length }));
