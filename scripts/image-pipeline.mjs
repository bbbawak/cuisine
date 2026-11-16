// Cuisine image pipeline. Free commands: status, queue, photos, show, approve, reject, rollback.
// The only command that spends money is `generate`, and it refuses to run without --authorize-spend, a dollar cap
// for the run, and a per-picture estimate. It reads OPENAI_API_KEY from the environment only.
//
//   node scripts/image-pipeline.mjs status [--data DIR] [--rows]
//   node scripts/image-pipeline.mjs queue --ids jollof,ndole,hol-roast-turkey
//   node scripts/image-pipeline.mjs photos --ids hol-stuffed-acorn-squash   (free: licensed Commons photo, for review)
//   node scripts/image-pipeline.mjs generate --ids ... --limit 3 --max-dollars 1 --estimate 0.2 --authorize-spend
//   node scripts/image-pipeline.mjs approve RECORD_ID --reviewer NAME --checked dish,ingredients,nothing-extra,no-text,plausible,quality,label
//   node scripts/image-pipeline.mjs reject RECORD_ID --reviewer NAME --reason "shows rice that the recipe does not list"
//   node scripts/image-pipeline.mjs rollback RECIPE_ID --reviewer NAME --reason "..."
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const command = args[0];
const flag = (name, fallback = '') => { const at = args.indexOf(name); return at < 0 ? fallback : args[at + 1] ?? fallback; };
const has = (name) => args.includes(name);
const dataDir = path.resolve(flag('--data', path.join(root, 'backend')));

const { recipes: seed } = await import('../backend/data.js');
const { holidayRecipes } = await import('../backend/holiday-recipes.js');
const { createImageLedger } = await import('../backend/image-ledger.js');
const { queueRecipes, runQueue, reviewAndPublish, contentKey, checklistFor, findPhotographs } = await import('../backend/image-pipeline.js');
const { imageReport } = await import('../backend/image-report.js');
const { createImageStorage } = await import('../backend/image-files.js');
const { reviewChecklist } = await import('../shared/image-art-direction.js');

function readJson(file, fallback) { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; } }
const generated = readJson(path.join(dataDir, 'generated-recipes.json'), []);
const generatedList = Array.isArray(generated) ? generated : Object.values(generated);
const byId = new Map();
for (const recipe of [...seed, ...holidayRecipes, ...generatedList]) if (recipe?.id && !byId.has(recipe.id)) byId.set(recipe.id, recipe);
const recipes = [...byId.values()];
const ledger = createImageLedger({ file: path.join(dataDir, 'image-ledger.json') });
const libraryRecords = readJson(path.join(dataDir, 'image-library.json'), []);
const ids = flag('--ids') ? flag('--ids').split(',').map((id) => id.trim()).filter(Boolean) : null;

function print(value) { console.log(JSON.stringify(value, null, 2)); }

if (command === 'status') {
  const report = imageReport({ recipes, libraryRecords, ledger, roots: [path.join(root, 'web'), path.join(root, 'web-build')], holidayIds: holidayRecipes.map((recipe) => recipe.id) });
  const { rows, ...summary } = report;
  print({ ...summary, ledger: ledger.counts(), ledgerDollars: ledger.dollarsSpent(), ...(has('--rows') ? { rows } : {}) });
} else if (command === 'queue') {
  if (!ids && !has('--all')) throw new Error('Pass --ids a,b,c or --all.');
  print(queueRecipes({ ledger, recipes, ids, by: 'cli' }));
} else if (command === 'show') {
  print(ledger.forRecipe(args[1]));
} else if (command === 'approve') {
  const record = ledger.find(args[1]);
  if (!record) throw new Error('No such record.');
  const recipe = byId.get(record.recipeId);
  const checked = new Set(flag('--checked').split(',').filter(Boolean));
  const checklist = Object.fromEntries(checklistFor(recipe, record).map((item) => [item.id, checked.has(item.id)]));
  print(reviewAndPublish({ ledger, id: record.id, recipe, reviewer: flag('--reviewer'), decision: 'approve', checklist, notes: flag('--notes'), current: { image: recipe.image || '', source: recipe.imageSource || '' } }));
} else if (command === 'reject') {
  print(ledger.reject(args[1], { reviewer: flag('--reviewer'), reason: flag('--reason') }));
} else if (command === 'rollback') {
  print(ledger.withdraw(args[1], { by: flag('--reviewer'), reason: flag('--reason') }));
} else if (command === 'photos') {
  // Free: looks for a freely licensed photograph (Wikimedia Commons) and puts it up for review. Nothing is shown until approved.
  if (!ids && !has('--all')) throw new Error('Pass --ids a,b,c or --all.');
  const { commonsDishPhoto } = await import('../backend/commons-photo.js');
  const storage = createImageStorage({ localRoots: [path.join(root, 'web'), path.join(root, 'web-build')] });
  const fetchBytes = async (url) => {
    if (url.startsWith('/')) return fs.readFileSync(path.join(root, 'web', url));
    const response = await fetch(url, { headers: { 'User-Agent': 'CuisineApp/1.0 (recipe photographs)' } });
    if (!response.ok) throw new Error(`Photo download failed: ${response.status}`);
    return Buffer.from(await response.arrayBuffer());
  };
  print(await findPhotographs({ ledger, recipes, ids, find: commonsDishPhoto, fetchBytes, storage, limit: Number(flag('--limit', '10')), by: 'cli' }));
} else if (command === 'generate') {
  if (!has('--authorize-spend')) throw new Error('This command spends money. Pass --authorize-spend, --max-dollars and --estimate to confirm.');
  const key = process.env.OPENAI_API_KEY;
  if (!key || !key.startsWith('sk-')) throw new Error('OPENAI_API_KEY is not set in the environment. Nothing was requested.');
  const require = createRequire(path.join(root, 'backend/package.json'));
  const OpenAI = require('openai');
  const client = new OpenAI({ apiKey: key, maxRetries: 0, timeout: 180000 });
  const { renderFoodImage, reserveImageBudget, settleImageBudget, releaseImageBudget } = await import('../backend/food-image.js');
  const budgetFile = path.join(root, 'backend/.runtime/image-budget.json');
  if (ids) queueRecipes({ ledger, recipes, ids, by: 'cli' });
  const storage = createImageStorage({ localRoots: [path.join(root, 'web'), path.join(root, 'web-build')] });
  const { imageDollars } = await import('../backend/food-image.js');
  const run = await runQueue({
    ledger, recipes, storage, authorized: true, by: 'cli',
    limit: Number(flag('--limit', '1')), maxDollars: Number(flag('--max-dollars')), estimateDollars: Number(flag('--estimate')),
    render: (recipe) => renderFoodImage(client, recipe, { format: 'webp' }),
    budget: { reserve: () => reserveImageBudget(budgetFile), settle: (usage) => settleImageBudget(budgetFile, imageDollars(usage)), release: () => releaseImageBudget(budgetFile) },
  });
  print(run);
} else {
  console.log('Commands: status, queue, photos, show, approve, reject, rollback, generate. See the header of this file.');
  process.exitCode = 1;
}
