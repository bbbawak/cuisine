// Read-only dry run of the one-time catalog sync. It writes nothing to any database and needs no credentials.
//   node scripts/db-sync-dry-run.mjs [apiBase]
// What it reads: the recipes this checkout would sync (backend/data.js, holiday, meal and shipped recipes) and what the live API
// serves from the database (/api/recipes has no bundled merge). It then lists what the sync code would insert, update and delete.
// It cannot see database rows the public API does not list (unpublished or private rows, ingredient tables); the report says so.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const API = (process.argv.find((arg, index) => index > 1 && /^https?:/.test(arg)) || 'https://chefbuddy-gamma.vercel.app').replace(/\/$/, '');

const { recipes: catalog } = require(path.join(root, 'backend', 'data.js'));
const { holidayRecipes } = await import(path.join(root, 'backend', 'holiday-recipes.js'));
const { mealRecipes } = await import(path.join(root, 'shared', 'meal-recipes.js'));
const { shippedRecipes } = await import(path.join(root, 'shared', 'shipped-recipes.js'));
const { CURATED_SYNC_VERSION } = await import(path.join(root, 'backend', 'catalog-sync.js'));

const fold = (text) => String(text || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

// The plan, in the order backend/index.js runs it.
const plan = [
  ...mealRecipes().map((recipe) => ({ recipe, as: 'generated', block: 'every start, outside Vercel' })),
  ...shippedRecipes().map((recipe) => ({ recipe, as: 'generated', block: 'every start, outside Vercel' })),
  ...holidayRecipes.map((recipe) => ({ recipe, as: 'generated', block: 'every start, outside Vercel' })),
  ...catalog.map((recipe) => ({ recipe, as: 'catalog', block: `when catalog_sync_version is not ${CURATED_SYNC_VERSION}` })),
];

const stored = new Map();
let cursor = '';
for (let page = 0; page < 60; page += 1) {
  const response = await fetch(`${API}/api/recipes?limit=50${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`, { headers: { 'user-agent': 'cuisine-db-sync-dry-run' } });
  if (!response.ok) throw new Error(`${response.status} from ${API}/api/recipes`);
  const data = await response.json();
  for (const recipe of data.recipes || []) stored.set(recipe.id, recipe);
  if (!data.hasMore || !data.nextCursor) break;
  cursor = data.nextCursor;
}

const signature = (recipe) => JSON.stringify([
  fold(recipe.title),
  (recipe.ingredients || []).map((item) => `${fold(item.name)}|${item.amount ?? ''}|${item.unit ?? ''}`),
  (recipe.steps || []).map((step) => fold(typeof step === 'string' ? step : step.text)),
]);

const inserts = [];
const updates = [];
const unchanged = [];
const sourceFlips = [];
const seenPlanIds = new Map();
const duplicateIdsInPlan = [];
// The same id can be written twice (first as generated, later as catalog). The later write is the one that stays.
const finalWrite = new Map();
for (const item of plan) {
  const id = item.recipe.id;
  if (seenPlanIds.has(id)) duplicateIdsInPlan.push({ id, first: seenPlanIds.get(id), second: `${item.as}/${item.recipe.title}` });
  else seenPlanIds.set(id, `${item.as}/${item.recipe.title}`);
  finalWrite.set(id, item);
}
for (const item of finalWrite.values()) {
  const id = item.recipe.id;
  const live = stored.get(id);
  if (!live) { inserts.push({ id, title: item.recipe.title, as: item.as }); continue; }
  if (live.source && live.source !== item.as) sourceFlips.push({ id, title: item.recipe.title, from: live.source, to: item.as });
  if (signature(live) === signature(item.recipe)) unchanged.push(id);
  else updates.push({ id, title: item.recipe.title, as: item.as });
}
const planIds = new Set(plan.map((item) => item.recipe.id));
const liveOnly = [...stored.values()].filter((recipe) => !planIds.has(recipe.id));
const liveOnlyBySource = liveOnly.reduce((acc, recipe) => { acc[recipe.source || 'unknown'] = (acc[recipe.source || 'unknown'] || 0) + 1; return acc; }, {});

// Duplicate handling: a plan recipe whose title matches a different live-only recipe would be listed twice after the sync.
const liveOnlyByTitle = new Map();
for (const recipe of liveOnly) { const key = fold(recipe.title); if (!liveOnlyByTitle.has(key)) liveOnlyByTitle.set(key, []); liveOnlyByTitle.get(key).push(recipe); }
const titleCollisions = [];
for (const item of finalWrite.values()) {
  const others = liveOnlyByTitle.get(fold(item.recipe.title));
  if (others?.length) titleCollisions.push({ planId: item.recipe.id, title: item.recipe.title, liveIds: others.map((recipe) => recipe.id) });
}
const planTitleCounts = new Map();
for (const item of finalWrite.values()) { const key = fold(item.recipe.title); planTitleCounts.set(key, (planTitleCounts.get(key) || 0) + 1); }
const sameTitleInPlan = [...planTitleCounts].filter(([, count]) => count > 1).map(([title, count]) => `${title} x${count}`);

const research = ['cameroon-research', 'research-records', 'Cuisine_Worldwide_Source_Research'];
const researchInPlan = plan.filter((item) => research.some((word) => JSON.stringify(item.recipe.source || '').includes(word) || String(item.recipe.id).includes('research')));

const list = (rows, map, max = 25) => rows.slice(0, max).map(map).join('\n') + (rows.length > max ? `\n- ... and ${rows.length - max} more` : '');
const report = `# Production database sync: dry run

Generated ${new Date().toISOString()} by scripts/db-sync-dry-run.mjs. **Nothing was written.** It read this checkout and \`${API}/api/recipes\` (the database's own listing, without the bundled merge). No credentials were read or used.

Sync version in code: \`${CURATED_SYNC_VERSION}\`. The sync does not run on Vercel for recipes. It runs when \`backend/index.js\` starts outside Vercel with \`DATABASE_URL\` set.

## What it would do to recipes
| Action | Count | Notes |
|---|---:|---|
| Insert (id not in the database listing) | ${inserts.length} | ${inserts.filter((row) => row.as === 'catalog').length} as source \`catalog\`, ${inserts.filter((row) => row.as === 'generated').length} as source \`generated\` |
| Update (id present, content differs by title, ingredients or steps) | ${updates.length} | the write only happens when the stored content hash differs |
| Unchanged (same title, ingredients and steps) | ${unchanged.length} | |
| Delete | 0 | the recipe sync has no delete statement; \`removeRecipe\` only touches \`community\` rows and is not called |
| Live-only, not in the sync (kept) | ${liveOnly.length} | by source: ${JSON.stringify(liveOnlyBySource)} |

Plan size: ${plan.length} writes from ${planIds.size} distinct ids (meal ${mealRecipes().length}, shipped ${shippedRecipes().length}, holiday ${holidayRecipes.length}, catalog ${catalog.length}). Database listing: ${stored.size} recipes.

### Inserts
${list(inserts, (row) => `- ${row.id} — ${row.title} (${row.as})`, 40)}

### Updates
${list(updates, (row) => `- ${row.id} — ${row.title} (${row.as})`, 40)}

### Source changes the upsert would make
The upsert sets \`source\` to the incoming value. The database lists ${JSON.stringify(Object.fromEntries([...stored.values()].reduce((map, recipe) => map.set(recipe.source || 'none', (map.get(recipe.source || 'none') || 0) + 1), new Map())))} by source. The holiday recipes are in \`data.js\` as \`catalog\` and are also written first as \`generated\`; the later \`catalog\` write wins, so rows that are \`generated\` today would be relabelled \`catalog\`. That changes how they are labelled and counted, so it needs a decision. ${sourceFlips.length} existing row(s) would change source:
${list(sourceFlips, (row) => `- ${row.id} — ${row.title}: ${row.from} -> ${row.to}`)}

## Duplicate handling
- Same id written more than once inside the plan: ${duplicateIdsInPlan.length}. The later write wins; the counts above use the final write per id. The first write of each pair is as \`generated\`, the later one as \`catalog\`.
${list(duplicateIdsInPlan, (row) => `  - ${row.id}: ${row.first} then ${row.second}`)}
- Same title under different ids inside the plan: ${sameTitleInPlan.length ? sameTitleInPlan.join('; ') : 'none'}.
- A plan recipe with the same title as a live-only recipe under another id (would show twice after the sync): ${titleCollisions.length}.
${list(titleCollisions, (row) => `  - "${row.title}": plan id ${row.planId} vs live ${row.liveIds.join(', ')}`)}
- Decision needed for each collision: keep both, or mark the live-only one with \`duplicateOf\` (a metadata change, not a delete). This script does not make that choice.

## Deletes outside recipes (cannot be counted from the public API)
- \`putIngredients\` runs \`delete from cuisine_ingredients where id not in (shipped ids)\`. Any ingredient row the shipped list lacks would be removed.
- \`putIngredientCatalog\` clears and refills \`cuisine_ingredient_aliases\`, \`cuisine_ingredient_cuisines\` and \`cuisine_ingredient_nutrition\`.
- Row counts for those tables need a read-only database query by someone with access. Ask for that before approving.

## Not in this sync
- The Cameroon research collection (59 of 975 records). Records in the plan whose id or source names it: ${researchInPlan.length}. It is not one of the four recipe sources above and no code path loads it into the database.
- Anything in \`backend/generated-recipes.json\`, community or creator recipes, accounts, sessions, saves or video: not touched.
- Rows the API does not list (unpublished or private) are not visible to this report.

## Rollback
1. Before the run: take a full snapshot (provider point-in-time restore or branch, or \`pg_dump\` of \`cuisine_recipes\`, \`cuisine_recipe_facets\`, \`cuisine_recipe_dishes\`, \`cuisine_dishes\`, \`cuisine_ingredients\`, \`cuisine_ingredient_*\`, \`cuisine_facets\` and \`cuisine_metadata\`). Record the current value: \`select value from cuisine_metadata where key='catalog_sync_version'\`.
2. Run on a copy first (a restored branch), then repeat this report against the copy and compare the counts.
3. To undo: restore those tables from the snapshot inside one transaction, then set \`catalog_sync_version\` back to the recorded value (or delete the row so the next start re-syncs).
4. Rebuild the search index after a restore (\`ensureSearch\` runs on the next start of \`backend/index.js\`).
5. Code rollback is separate: \`vercel rollback\` to the previous deployment. The database restore does not depend on it.
6. Do not start \`backend/index.js\` with \`DATABASE_URL\` set for any other reason until the sync is decided: the first block rewrites the meal, shipped and holiday recipes on every start.

## Limits
- Compared by title, ingredient and step text, not by the database's content hash (the server also normalizes records through \`present()\` before writing), so "update" may be over- or under-counted.
- The listing is what the API returns as published; the true table can hold more.
- Approval is needed before any write.
`;
fs.mkdirSync(path.join(root, 'benchmark', 'results'), { recursive: true });
fs.writeFileSync(path.join(root, 'benchmark', 'results', 'db-sync-dry-run.md'), report);
console.log(JSON.stringify({ plan: plan.length, distinctIds: planIds.size, listing: stored.size, inserts: inserts.length, updates: updates.length, unchanged: unchanged.length, deletes: 0, liveOnly: liveOnly.length, liveOnlyBySource, sourceFlips: sourceFlips.length, titleCollisions: titleCollisions.length, duplicateIdsInPlan: duplicateIdsInPlan.length, sameTitleInPlan: sameTitleInPlan.length, researchInPlan: researchInPlan.length }));
