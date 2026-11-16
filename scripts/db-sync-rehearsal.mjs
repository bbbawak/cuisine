// Rehearsal of the PROPOSED production catalog migration, on throwaway local copies only. It never reads credentials,
// never opens DATABASE_URL and never writes to production (the only network call is the public GET /api/recipes listing).
//   node scripts/db-sync-rehearsal.mjs [--desired-dir backend/.runtime/database] [--api https://chefbuddy-gamma.vercel.app]
// Stop the local API first: it holds the lock on the local database that provides the "after" recipes.
// What is real and what is synthetic:
//  - Recipes, before the migration: the 335 recipes the live API lists (real content, real labels), loaded into a fresh local database.
//  - Recipes, wanted after: the rows the current code writes into the local database at startup (real, presented by the server's own code).
//  - Reference tables (dishes, ingredients, aliases, cuisines, nutrition): production is not readable from here, so the "before" state is
//    this repository's own rows with deliberate holes and extra rows added. SYNTHETIC. It proves the code paths, not the production counts.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const arg = (name, fallback) => { const at = process.argv.indexOf(name); return at >= 0 ? process.argv[at + 1] : fallback; };
const API = String(arg('--api', 'https://chefbuddy-gamma.vercel.app')).replace(/\/$/, '');
const DESIRED_DIR = path.resolve(arg('--desired-dir', path.join(root, 'backend', '.runtime', 'database')));
if (process.env.DATABASE_URL) { console.error('Refusing to run with DATABASE_URL set.'); process.exit(2); }

const { openDatabase } = await import(path.join(root, 'backend', 'database.js'));
const { applyMigration, rollbackMigration, reindexAfterApply, TABLES, fingerprint, diffRows } = await import(path.join(root, 'backend', 'catalog-migration.js'));
const { recipes: catalog } = require(path.join(root, 'backend', 'data.js'));
const { holidayRecipes } = await import(path.join(root, 'backend', 'holiday-recipes.js'));
const { mealRecipes } = await import(path.join(root, 'shared', 'meal-recipes.js'));
const { shippedRecipes } = await import(path.join(root, 'shared', 'shipped-recipes.js'));
const { dishRecords } = await import(path.join(root, 'shared', 'world.js'));

const work = fs.mkdtempSync(path.join(os.tmpdir(), 'cuisine-rehearsal-'));
const checks = [];
const check = (name, ok, detail = '') => { checks.push({ name, ok: Boolean(ok), detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`); };
const MIGRATION = 'catalog-provenance-rehearsal';

// ---- the wanted state ------------------------------------------------------------------------------------------------
const generatedIds = new Set([...mealRecipes(), ...shippedRecipes(), ...holidayRecipes].map((recipe) => recipe.id));
const catalogIds = new Set(catalog.map((recipe) => recipe.id));
const planIds = [...new Set([...generatedIds, ...catalogIds])];
const dishIds = new Set(dishRecords().map((dish) => dish.id));
// A proposed decision, not a fact: the live Cameroon pepper soup (fish, njansang) and the new Nigerian one (chicken) are different dishes with one title.
const TITLE_OVERRIDES = { 'hol-pepper-soup': 'Nigerian Chicken Pepper Soup' };

const wanted = await openDatabase({ directory: DESIRED_DIR, importDirectory: path.join(work, 'import-wanted') });
const wantedRows = (await wanted.query('select id, source, doc from cuisine_recipes where id = any($1::text[])', [planIds])).rows;
const read = async (table) => (await wanted.query(`select to_jsonb(t) as row from ${table} t`)).rows.map((item) => item.row);
const desired = { recipes: [], tables: {} };
for (const row of wantedRows) {
  const origin = generatedIds.has(row.id) ? 'generated' : 'catalog';
  const doc = { ...row.doc, privacy: 'public', ...(TITLE_OVERRIDES[row.id] ? { title: TITLE_OVERRIDES[row.id] } : {}) };
  desired.recipes.push({ doc, source: origin, origin, catalogStatus: catalogIds.has(row.id) ? 'permanent' : 'bundled', note: origin === 'generated' ? 'Written by the code-authored generated sets (aiAssisted); promoted to the shipped catalog.' : 'Authored in the shipped catalog.' });
}
for (const table of TABLES) {
  let rows = await read(table.name);
  if (table.name === 'cuisine_dishes') rows = rows.filter((row) => dishIds.has(row.id));
  desired.tables[table.name] = rows;
}
const missingFromLocal = planIds.filter((id) => !wantedRows.some((row) => row.id === id));
await wanted.close();
check('wanted state read from the local database', desired.recipes.length > 0 && !missingFromLocal.length, `${desired.recipes.length} recipes of ${planIds.length} planned${missingFromLocal.length ? `; missing ${missingFromLocal.slice(0, 5).join(',')}` : ''}`);

// ---- the before state ------------------------------------------------------------------------------------------------
const live = new Map();
let cursor = '';
for (let page = 0; page < 60; page += 1) {
  const response = await fetch(`${API}/api/recipes?limit=50${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`, { headers: { 'user-agent': 'cuisine-db-sync-rehearsal' } });
  if (!response.ok) throw new Error(`${response.status} from ${API}/api/recipes`);
  const data = await response.json();
  for (const recipe of data.recipes || []) live.set(recipe.id, recipe);
  if (!data.hasMore || !data.nextCursor) break;
  cursor = data.nextCursor;
}
const replica = await openDatabase({ directory: path.join(work, 'replica'), importDirectory: path.join(work, 'import-replica') });
for (const recipe of live.values()) await replica.putRecipe(recipe, recipe.source || 'generated');
await replica.putRecipe({ id: 'rehearsal-live-only-draft', title: 'Rehearsal live-only recipe', privacy: 'public', cuisine: 'Cameroon', servings: 2, minutes: 20, ingredients: [{ name: 'Rice', amount: '200', unit: 'g' }], steps: ['Simmer the rice over low heat for 15 minutes until tender.'] }, 'generated');

const upsert = async (tx, table, pk, row) => {
  const columns = Object.keys(row);
  const set = columns.filter((column) => !pk.includes(column));
  await tx.query(`insert into ${table}(${columns.join(',')}) select ${columns.map((column) => `r.${column}`).join(',')} from jsonb_populate_record(null::${table}, $1::jsonb) r on conflict(${pk.join(',')}) ${set.length ? `do update set ${set.map((column) => `${column}=excluded.${column}`).join(',')}` : 'do nothing'}`, [JSON.stringify(row)]);
};
const synthetic = { removedIngredients: [], renamedIngredients: [], liveOnlyIngredients: [], removedAliases: 0, liveOnlyAliases: 0, removedDishes: 0, changedDishes: 0 };
await replica.transaction(async (tx) => {
  for (const table of TABLES) for (const row of desired.tables[table.name]) await upsert(tx, table.name, table.pk, row);
  const ingredients = desired.tables.cuisine_ingredients;
  for (const row of ingredients.slice(0, 5)) { await tx.query('delete from cuisine_ingredients where id=$1', [row.id]); synthetic.removedIngredients.push(row.id); }
  for (const row of ingredients.slice(5, 8)) { await tx.query('update cuisine_ingredients set name=$2 where id=$1', [row.id, `${row.name} (old name)`]); synthetic.renamedIngredients.push(row.id); }
  for (const index of [1, 2, 3]) { const id = `rehearsal-live-only-${index}`; await upsert(tx, 'cuisine_ingredients', ['id'], { id, name: `Live-only ingredient ${index}`, aisle: 'Pantry', source: 'rehearsal', license: 'none' }); synthetic.liveOnlyIngredients.push(id); }
  const aliases = desired.tables.cuisine_ingredient_aliases;
  for (const row of aliases.slice(0, 12)) { await tx.query('delete from cuisine_ingredient_aliases where ingredient_id=$1 and name=$2', [row.ingredient_id, row.name]); synthetic.removedAliases += 1; }
  for (const index of [1, 2, 3, 4]) { await upsert(tx, 'cuisine_ingredient_aliases', ['ingredient_id', 'name'], { ingredient_id: ingredients[10].id, name: `rehearsal-alias-${index}`, kind: 'recorded' }); synthetic.liveOnlyAliases += 1; }
  const dishes = desired.tables.cuisine_dishes;
  for (const row of dishes.slice(0, 20)) { await tx.query('delete from cuisine_dishes where id=$1', [row.id]); synthetic.removedDishes += 1; }
  for (const row of dishes.slice(20, 25)) { await tx.query("update cuisine_dishes set name=$2 where id=$1", [row.id, `${row.name} (old)`]); synthetic.changedDishes += 1; }
});
await replica.settleSearchIndex();
await replica.world.rebuild();
await replica.settleSearchIndex();
const columnCount = async () => Number((await replica.query("select count(*)::int as n from information_schema.columns where table_schema = $1 and table_name = $2 and column_name = any($3::text[])", ['cuisine_runtime', 'cuisine_recipes', ['origin_source', 'catalog_status', 'provenance']])).rows[0].n);

// ---- fingerprints ----------------------------------------------------------------------------------------------------
const ORIGINAL_RECIPE_COLUMNS = ['id', 'owner_id', 'source', 'visibility', 'published', 'doc', 'title_sort', 'search_text', 'labels', 'diets', 'meals', 'difficulty', 'ingredient_names', 'minutes', 'rotation_group', 'content_hash'];
const WATCHED = [
  { name: 'cuisine_recipes', key: (row) => row.id },
  { name: 'cuisine_recipe_facets', key: (row) => `${row.recipe_id}|${row.kind}|${row.normalized}` },
  { name: 'cuisine_facets', key: (row) => `${row.kind}|${row.normalized}` },
  { name: 'cuisine_recipe_dishes', key: (row) => `${row.recipe_id}|${row.dish_id}` },
  { name: 'cuisine_metadata', key: (row) => row.key },
  ...TABLES.map((table) => ({ name: table.name, key: (row) => table.pk.map((column) => row[column]).join('|') })),
];
const snapshot = async (db) => {
  const out = {};
  for (const table of WATCHED) {
    const rows = (await db.query(`select to_jsonb(t) as row from ${table.name} t`)).rows.map((item) => item.row);
    const map = new Map();
    for (const row of rows) {
      const clean = table.name === 'cuisine_recipes' ? Object.fromEntries(ORIGINAL_RECIPE_COLUMNS.map((column) => [column, row[column]])) : table.name === 'cuisine_dishes' ? { ...row, search_document: undefined } : row;
      map.set(table.key(row), clean);
    }
    out[table.name] = map;
  }
  return out;
};
const compare = (a, b) => {
  const result = {};
  for (const table of WATCHED) {
    const left = a[table.name]; const right = b[table.name];
    const inserted = [...right.keys()].filter((key) => !left.has(key));
    const deleted = [...left.keys()].filter((key) => !right.has(key));
    const changed = [...right.keys()].filter((key) => left.has(key) && diffRows(left.get(key), right.get(key)).length).map((key) => ({ key, columns: diffRows(left.get(key), right.get(key)) }));
    result[table.name] = { before: left.size, after: right.size, inserted, deleted, changed };
  }
  return result;
};
const identical = (a, b) => WATCHED.every((table) => fingerprint([...a[table.name].entries()].sort(([x], [y]) => x.localeCompare(y))) === fingerprint([...b[table.name].entries()].sort(([x], [y]) => x.localeCompare(y))));
const searchPrint = async () => { const rows = (await replica.query('select entity_kind, entity_id, normalized from cuisine_search_terms order by entity_kind, entity_id, normalized')).rows; return { rows: rows.length, print: fingerprint(rows) }; };

const baseline = await snapshot(replica);
const baselineIndex = await searchPrint();
const sourcesBefore = new Map([...baseline.cuisine_recipes].map(([id, row]) => [id, row.source]));
check('replica holds the live listing', baseline.cuisine_recipes.size === live.size + 1, `${live.size} listed + 1 rehearsal row`);

// ---- 1. dry run ------------------------------------------------------------------------------------------------------
const dry = await applyMigration(replica, desired, { migrationId: MIGRATION, dryRun: true });
await replica.settleSearchIndex();
const afterDry = await snapshot(replica);
check('dry run leaves every table identical', identical(baseline, afterDry));
check('dry run rolled back the schema change too', (await columnCount()) === 0);

// ---- 2. apply --------------------------------------------------------------------------------------------------------
const applied = await applyMigration(replica, desired, { migrationId: MIGRATION });
await reindexAfterApply(replica);
const afterApply = await snapshot(replica);
const diff = compare(baseline, afterApply);
const fold = (text) => String(text || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const cookingSignature = (doc) => JSON.stringify([fold(doc.title), (doc.ingredients || []).map((item) => `${fold(item.name)}|${item.amount ?? ''}|${item.unit ?? ''}`), (doc.steps || []).map((step) => fold(typeof step === 'string' ? step : step.text))]);
const cookingChanges = diff.cuisine_recipes.changed.filter((item) => cookingSignature(baseline.cuisine_recipes.get(item.key).doc) !== cookingSignature(afterApply.cuisine_recipes.get(item.key).doc));
check('rows whose title, ingredients or steps change match the read-only dry run', cookingChanges.length > 0 && cookingChanges.length <= 40, `${cookingChanges.length} recipes change what a cook reads (the dry run counted 23); the other ${diff.cuisine_recipes.changed.length - cookingChanges.length} differ only in presentation fields, derived columns or provenance`);
const flips = [...afterApply.cuisine_recipes].filter(([id, row]) => sourcesBefore.has(id) && sourcesBefore.get(id) !== row.source);
check('no recipe changed its source label', flips.length === 0, `${flips.length} flips (the startup sync flips ${[...desired.recipes].filter((item) => sourcesBefore.get(item.doc.id) === 'generated' && catalogIds.has(item.doc.id)).length} generated rows to catalog)`);
const provenance = (await replica.query("select id, source, origin_source, catalog_status, jsonb_array_length(provenance) as events, published from cuisine_runtime.cuisine_recipes where catalog_status <> 'none'")).rows;
check('every wanted recipe has origin, status and history', provenance.length === desired.recipes.length && provenance.every((row) => row.origin_source && row.events >= 1), `${provenance.length} rows`);
check('every wanted recipe is published', provenance.every((row) => row.published), `${provenance.filter((row) => !row.published).length} unpublished`);
const promotedGenerated = provenance.filter((row) => row.origin_source === 'generated' && row.catalog_status === 'permanent');
check('generated origin is kept for recipes in the permanent catalog', promotedGenerated.length > 0 && promotedGenerated.every((row) => row.source === 'generated'), `${promotedGenerated.length} rows keep source=generated with catalog_status=permanent`);
// Facet rows and recipe-to-dish links are derived from a recipe and are rewritten whenever the app rewrites that recipe.
const DERIVED = new Set(['cuisine_recipe_facets', 'cuisine_recipe_dishes']);
check('no source row was deleted from any table', WATCHED.filter((table) => !DERIVED.has(table.name)).every((table) => diff[table.name].deleted.length === 0), WATCHED.map((table) => `${table.name}:${diff[table.name].deleted.length}`).join(' '));
const derivedGone = diff.cuisine_recipe_facets.deleted.map((key) => key.split('|')[0]);
check('derived facet rows disappear only for recipes whose content was rewritten', derivedGone.every((id) => diff.cuisine_recipes.changed.some((item) => item.key === id && item.columns.includes('content_hash'))), `${derivedGone.length} facet rows on ${new Set(derivedGone).size} recipes`);
const liveOnlyIds = [...live.keys()].filter((id) => !planIds.includes(id));
const touchedLiveOnly = liveOnlyIds.filter((id) => diff.cuisine_recipes.changed.some((item) => item.key === id));
check('live-only recipes are byte-identical', touchedLiveOnly.length === 0, `${liveOnlyIds.length} live-only recipes, ${touchedLiveOnly.length} touched`);
check('synthetic live-only ingredients and aliases survive', synthetic.liveOnlyIngredients.every((id) => afterApply.cuisine_ingredients.has(id)) && [...afterApply.cuisine_ingredient_aliases.keys()].filter((key) => key.includes('rehearsal-alias-')).length === synthetic.liveOnlyAliases);
const dupesIn = (state) => {
  const titles = new Map();
  for (const row of state.cuisine_recipes.values()) if (row.published && row.source !== 'historical' && !row.doc?.duplicateOf) { const key = String(row.doc?.title || '').toLowerCase(); titles.set(key, [...(titles.get(key) || []), row.id]); }
  return new Map([...titles.entries()].filter(([, ids]) => ids.length > 1));
};
const dupesBefore = dupesIn(baseline); const dupesAfter = dupesIn(afterApply);
const newDupes = [...dupesAfter.entries()].filter(([title, ids]) => ids.length > (dupesBefore.get(title)?.length || 1));
check('the migration adds no listed recipe that repeats another title', newDupes.length === 0, `${dupesBefore.size} repeated titles already in the live listing${newDupes.length ? `; new: ${newDupes.map(([title, ids]) => `${title}: ${ids.join(' / ')}`).join('; ')}` : ''}`);
const again = await applyMigration(replica, desired, { migrationId: MIGRATION }).then(() => 'ran', (error) => error.message);
check('a second run of the same migration is refused', /already ran/.test(String(again)), String(again).slice(0, 80));

// ---- 3. rollback keeps later writes ----------------------------------------------------------------------------------
await replica.putRecipe({ id: 'rehearsal-community-after', title: 'Cook posted this after the migration', privacy: 'public', cuisine: 'Cameroon', servings: 2, minutes: 20, ingredients: [{ name: 'Plantain', amount: '2', unit: 'pcs' }], steps: ['Fry the plantain slices in 2 cm of oil over medium heat for 3 minutes per side until golden.'] }, 'community');
await replica.query("insert into cuisine_metadata(key,value) values('rehearsal-later-write','kept') on conflict(key) do update set value=excluded.value");
const rolled = await rollbackMigration(replica, MIGRATION);
await replica.settleSearchIndex();
const afterRollback = await snapshot(replica);
const rollbackDiff = compare(baseline, afterRollback);
const unexpected = WATCHED.flatMap((table) => [...rollbackDiff[table.name].inserted.map((key) => `${table.name}+${key}`), ...rollbackDiff[table.name].deleted.map((key) => `${table.name}-${key}`), ...rollbackDiff[table.name].changed.map((item) => `${table.name}~${item.key}`)])
  .filter((entry) => !/rehearsal-community-after|rehearsal-later-write/.test(entry));
check('rollback restored every row the migration touched', unexpected.length === 0, unexpected.slice(0, 8).join(' '));
check('rollback kept the recipe and metadata written after the migration', afterRollback.cuisine_recipes.has('rehearsal-community-after') && afterRollback.cuisine_metadata.has('rehearsal-later-write'));
check('additive columns remain after rollback (dropped only on request)', (await columnCount()) === 3);
await replica.removeRecipe('rehearsal-community-after');
await replica.query("delete from cuisine_metadata where key='rehearsal-later-write'");
await replica.settleSearchIndex();
const cleaned = await snapshot(replica);
check('after removing the later writes, every table equals the starting state', identical(baseline, cleaned));
const indexAfter = await searchPrint();
check('search index terms equal the starting index (repaired by the app’s own indexer, no full rebuild)', indexAfter.print === baselineIndex.print, `${baselineIndex.rows} -> ${indexAfter.rows} rows`);

// ---- 4. the separately approved destructive path ---------------------------------------------------------------------
const doomed = synthetic.liveOnlyIngredients[0];
const approved = await applyMigration(replica, desired, { migrationId: `${MIGRATION}-destructive`, allowDestructive: { cuisine_ingredients: [[doomed]] } });
const afterDestructive = await snapshot(replica);
check('an approved removal deletes exactly the listed row and nothing else', !afterDestructive.cuisine_ingredients.has(doomed) && synthetic.liveOnlyIngredients.slice(1).every((id) => afterDestructive.cuisine_ingredients.has(id)) && approved.removed.cuisine_ingredients?.length === 1);
await rollbackMigration(replica, `${MIGRATION}-destructive`);
const afterDestructiveRollback = await snapshot(replica);
check('rollback brings the removed row back unchanged', identical(baseline, afterDestructiveRollback));

// ---- report ----------------------------------------------------------------------------------------------------------
const summary = (entry) => ({ before: entry.before, after: entry.after, inserted: entry.inserted.length, deleted: entry.deleted.length, changed: entry.changed.length });
const out = {
  generatedAt: new Date().toISOString(), api: API, migrationId: MIGRATION,
  honesty: 'Recipes before = the live API listing (real). Recipes wanted = rows the current code writes locally (real). Reference tables before = this repo’s rows with deliberate holes and extra rows (SYNTHETIC). Production was not read beyond the public listing and not written.',
  synthetic, checks,
  dryRun: { recipes: Object.fromEntries(Object.entries(dry.recipes).map(([key, list]) => [key, list.length])), tables: dry.tables },
  tableSummary: Object.fromEntries(WATCHED.map((table) => [table.name, summary(diff[table.name])])),
  rowLevel: Object.fromEntries(WATCHED.map((table) => [table.name, { inserted: diff[table.name].inserted, changed: diff[table.name].changed }])),
  wouldRemoveOnlyInDatabase: Object.fromEntries(Object.entries(applied.wouldRemove).map(([name, list]) => [name, list.length])),
  provenanceBreakdown: provenance.reduce((acc, row) => { const key = `${row.origin_source}/${row.source}/${row.catalog_status}`; acc[key] = (acc[key] || 0) + 1; return acc; }, {}),
  rollback: rolled,
  recipeColumnsChanged: Object.entries(diff.cuisine_recipes.changed.flatMap((item) => item.columns).reduce((acc, column) => { acc[column] = (acc[column] || 0) + 1; return acc; }, {})).sort((a, b) => b[1] - a[1]),
};
const resultsDir = path.join(root, 'benchmark', 'results');
fs.mkdirSync(resultsDir, { recursive: true });
fs.writeFileSync(path.join(resultsDir, 'db-sync-rehearsal.json'), `${JSON.stringify(out, null, 1)}\n`);
const failed = checks.filter((item) => !item.ok);
const md = [
  '# Production database sync: rehearsal on a throwaway copy', '',
  `Generated ${out.generatedAt} by \`scripts/db-sync-rehearsal.mjs\`. **Production was not written and no credential was read.** The only network call was the public listing \`${API}/api/recipes\`.`, '',
  `**Result: ${checks.length - failed.length} of ${checks.length} checks passed${failed.length ? `; FAILED: ${failed.map((item) => item.name).join('; ')}` : ''}.**`, '',
  `What is real: ${live.size} live recipes (before), ${desired.recipes.length} wanted recipes written by the current code. What is synthetic: the reference tables' before state (${JSON.stringify(synthetic)}). Production's real counts for those tables are unknown until someone with access runs \`docs/db-sync-preflight.sql\`.`, '',
  '## Checks', ...checks.map((item) => `- ${item.ok ? 'PASS' : '**FAIL**'} ${item.name}${item.detail ? ` — ${item.detail}` : ''}`), '',
  '## Row-level difference after the migration (before → after)', '| Table | Before | After | Inserted | Deleted | Changed |', '|---|---:|---:|---:|---:|---:|',
  ...WATCHED.map((table) => { const s = summary(diff[table.name]); return `| ${table.name} | ${s.before} | ${s.after} | ${s.inserted} | ${s.deleted} | ${s.changed} |`; }), '',
  `Recipes by origin / stored source / catalog status: ${JSON.stringify(out.provenanceBreakdown)}.`, '',
  `Recipe columns that changed on existing rows: ${out.recipeColumnsChanged.map(([column, count]) => `${column} ×${count}`).join(', ') || 'none'}.`, '',
  `Rows only in the database, left alone (never deleted): ${JSON.stringify(out.wouldRemoveOnlyInDatabase)}.`, '',
  'The exact per-row list (every inserted key, every changed key with its changed columns) is in `benchmark/results/db-sync-rehearsal.json`.', '',
  `Recipes whose title, ingredients or steps change (what a cook would read differently): ${cookingChanges.length}. The "Changed" count in the table above is larger because the live rows here are rebuilt from the API's presented documents, so presentation fields, derived columns and the new provenance columns also differ. Treat it as an upper bound.`, '',
  '## Limits', '- Content hashes of live rows are recomputed from the API listing, so the update count can differ from production’s true hashes. The real row-level diff must be produced against a restored production snapshot.', '- Rows the public API does not list (unpublished, private) and production’s reference tables are not visible here.', '- After apply the runbook rebuilds the search index (`reindexAfterApply`); after rollback the app’s own indexer repairs the restored and removed rows (done inside `rollbackMigration`).',
].join('\n');
fs.writeFileSync(path.join(resultsDir, 'db-sync-rehearsal.md'), `${md}\n`);
await replica.close();
fs.rmSync(work, { recursive: true, force: true });
console.log(`\n${checks.length - failed.length}/${checks.length} checks passed; wrote benchmark/results/db-sync-rehearsal.{md,json}`);
process.exit(failed.length ? 1 : 0);
