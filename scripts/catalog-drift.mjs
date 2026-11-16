// Read-only comparison of the recipes shipped in the app bundle with the recipes a live API lists.
// It never writes. It answers: which shipped recipes does the live database not list yet?
//   node scripts/catalog-drift.mjs [apiBase] [--json]
// apiBase defaults to production. The fix is a one-time sync that needs the production database credentials and approval:
// raise CURATED_SYNC_VERSION in backend/catalog-sync.js and start backend/index.js once, outside Vercel, with DATABASE_URL set.
import path from 'node:path';
import { createRequire } from 'node:module';
import { searchCatalog } from '../shared/catalog-search.js';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const require = createRequire(import.meta.url);
const API = (process.argv.find((arg, index) => index > 1 && /^https?:/.test(arg)) || 'https://chefbuddy-gamma.vercel.app').replace(/\/$/, '');
const { recipes } = require(path.join(root, 'backend', 'data.js'));

const bundle = searchCatalog(recipes, { q: '', mode: 'all', limit: '1000' });
const bundled = new Map(bundle.recipes.map((recipe) => [recipe.id, recipe]));

async function listed() {
  const ids = new Set();
  // The catalog search pages by offset. Its nextCursor stays empty for a plain browse, so the offset is the only way to walk the list.
  for (let offset = 0; offset < 5000; offset += 50) {
    const response = await fetch(`${API}/api/catalog/search?q=&sort=relevance&limit=50&offset=${offset}`, { headers: { 'user-agent': 'cuisine-catalog-drift' } });
    if (!response.ok) throw new Error(`${response.status} from ${API}`);
    const data = await response.json();
    for (const recipe of data.recipes || []) ids.add(recipe.id);
    if (!data.hasMore || !(data.recipes || []).length) break;
  }
  return ids;
}

const live = await listed();
const missing = [...bundled.keys()].filter((id) => !live.has(id));
const extra = [...live].filter((id) => !bundled.has(id));
const report = { api: API, bundleListedByExplore: bundled.size, liveListed: live.size, shippedButNotListedLive: missing.length, liveOnly: extra.length, missing: missing.map((id) => ({ id, title: bundled.get(id).title, cuisine: bundled.get(id).cuisine })) };
if (process.argv.includes('--json')) console.log(JSON.stringify(report, null, 2));
else {
  console.log(`${API}: bundle lists ${report.bundleListedByExplore}, live lists ${report.liveListed}.`);
  console.log(`${missing.length} shipped recipes are not listed live; ${extra.length} live recipes are not in the bundle.`);
  for (const item of report.missing) console.log(`  ${item.id}  ${item.title} (${item.cuisine})`);
}
process.exit(0);
