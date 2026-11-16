// Inventory of every recipe picture, with a class and a replacement priority. Free: it reads files and the ledger,
// and never calls an image service. Writes docs/CUISINE_IMAGE_MANIFEST.json and prints a summary.
//   node scripts/image-inventory.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { recipes: seed } = await import('../backend/data.js');
const { holidayRecipes } = await import('../backend/holiday-recipes.js');
const { createImageLedger } = await import('../backend/image-ledger.js');
const { imageReport } = await import('../backend/image-report.js');

const readJson = (file, fallback) => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; } };
const generated = readJson(path.join(root, 'backend/generated-recipes.json'), []);
const byId = new Map();
for (const recipe of [...seed, ...holidayRecipes, ...(Array.isArray(generated) ? generated : Object.values(generated))]) if (recipe?.id && !byId.has(recipe.id)) byId.set(recipe.id, recipe);
const recipes = [...byId.values()];
const ledger = createImageLedger({ file: path.join(root, 'backend/image-ledger.json') });
const report = imageReport({ recipes, libraryRecords: readJson(path.join(root, 'backend/image-library.json'), []), ledger, roots: [path.join(root, 'web'), path.join(root, 'web-build')], holidayIds: holidayRecipes.map((recipe) => recipe.id) });

// Where a picture is seen first. Taken from the screens' own lists so the order follows the product.
const source = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const HOME = ['hol-roast-turkey', 'ndole', 'jollof', 'egusi'];
const EXPLORE = (source('src/features/search/ExploreKitchen.tsx').match(/const PLATES = \[([^\]]+)\]/)?.[1] || '').match(/'([^']+)'/g)?.map((id) => id.slice(1, -1)) || [];
const COUNTRY_COVERS = (source('src/features/home/HomeScreen.tsx').match(/const HOME_PLACES = \[[\s\S]*?\];/)?.[0] || '').match(/id: '([^']+)'/g)?.map((item) => item.slice(5, -1)) || [];
const holiday = new Set(holidayRecipes.map((recipe) => recipe.id));

// A file used by several recipes belongs to one of them at most; the others show a different dish.
const owner = new Map();
for (const group of report.sharedFiles || []) {
  const base = group.find((id) => byId.get(id)?.image && !/[-_](pudding|stir|bowl|vegan|spicy|gluten|classic|savory|stew|delight|kick|sauce)/.test(id)) || group[0];
  for (const id of group) owner.set(id, base);
}

function classify(row) {
  if (ledger.publishedFor(row.id)) return 'approved';
  if (!row.url) return 'missing';
  if (row.onDisk === false) return 'broken-file';
  if (owner.has(row.id) && owner.get(row.id) !== row.id) return 'likely-incorrect';
  if (row.provenance === 'photograph-uncredited') return 'unverified-license';
  return 'unverified';
}

function tier(id, cls) {
  if (HOME.includes(id)) return 1;
  if (EXPLORE.includes(id)) return 2;
  if (holiday.has(id)) return 3;
  if (COUNTRY_COVERS.includes(id)) return 4;
  if (['missing', 'broken-file', 'likely-incorrect'].includes(cls)) return 5;
  return 6;
}

const rows = report.rows.map((row) => {
  const cls = classify(row);
  return { id: row.id, title: row.title, class: cls, priority: tier(row.id, cls), image: row.url || null, source: row.source || null, provenance: row.provenance, sharesFileWith: owner.has(row.id) ? owner.get(row.id) : null, holiday: holiday.has(row.id) };
}).sort((a, b) => a.priority - b.priority || a.id.localeCompare(b.id));

const count = (key, list = rows) => list.reduce((acc, row) => ({ ...acc, [row[key]]: (acc[row[key]] || 0) + 1 }), {});
const manifest = {
  generatedAt: new Date().toISOString(),
  note: 'No picture has been reviewed by a person yet, so none is "approved". "unverified" means a picture exists and has not been checked against its recipe.',
  totals: { recipes: rows.length, withPicture: rows.filter((row) => row.image).length, byClass: count('class'), byPriority: count('priority') },
  priorities: { 1: 'Home', 2: 'Explore and search plates', 3: 'Holiday collections', 4: 'Country covers', 5: 'Missing, broken or likely incorrect', 6: 'Remaining catalog' },
  ledger: ledger.counts(),
  queue: rows.filter((row) => row.class !== 'approved').map(({ id, priority, class: cls }) => ({ id, priority, class: cls })),
  rows,
};
fs.mkdirSync(path.join(root, 'docs'), { recursive: true });
fs.writeFileSync(path.join(root, 'docs/CUISINE_IMAGE_MANIFEST.json'), `${JSON.stringify(manifest, null, 2)}\n`);
console.log(JSON.stringify(manifest.totals, null, 2));
