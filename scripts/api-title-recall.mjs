// Types the exact title of every listed recipe into the real HTTP search route and checks the recipe is in the first three.
//   node scripts/api-title-recall.mjs --api http://localhost:5556 [--every 1]
// The in-process search and the route the app calls merge different stores, so both have to be checked. Read-only.
import { createRequire } from 'node:module';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const require = createRequire(import.meta.url);
const args = process.argv.slice(2);
const option = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
const api = option('--api', 'http://localhost:5556').replace(/\/$/, '');
const every = Math.max(1, Number(option('--every', 1)) || 1);

const { recipes } = require(path.join(root, 'backend', 'data.js'));
const { searchCatalog } = await import('../shared/catalog-search.js');
const listed = searchCatalog(recipes, { q: '', mode: 'all', limit: '1000' }).recipes.filter((_, index) => index % every === 0);

const missed = [];
for (const recipe of listed) {
  const found = await (await fetch(`${api}/api/catalog/search?mode=all&limit=12&q=${encodeURIComponent(recipe.title)}`, { signal: AbortSignal.timeout(60000) })).json();
  const ids = (found.recipes || []).map((item) => item.id);
  if (!ids.slice(0, 3).includes(recipe.id)) missed.push(`${recipe.title} -> ${ids.slice(0, 3).join(', ') || 'nothing'}`);
}
console.log(`${listed.length} titles through ${api}; not in the first three: ${missed.length}`);
for (const line of missed.slice(0, 40)) console.log(`  ${line}`);
process.exit(missed.length ? 1 : 0);
