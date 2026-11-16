// PROPOSED catalog migration. Nothing in the server imports this file and nothing here runs on start.
// It exists so the production sync can be reviewed, rehearsed on a copy, and undone. See docs/DB_SYNC_MIGRATION_PROPOSAL.md.
//
// What it does differently from the sync that runs at startup today:
//  1. One transaction. The schema change, every write and the undo log commit together or not at all.
//  2. It never overwrites `source`. A recipe keeps the label it has. New columns record where it came from
//     (`origin_source`), that it now belongs to the permanent catalog (`catalog_status`) and an append-only history
//     (`provenance`). Generation history that is already inside the recipe document is kept as it is.
//  3. It never deletes. Rows the shipped data does not list are reported, not removed. Removing any row needs a
//     separate approval and is applied only when that exact list is passed in `allowDestructive`.
//  4. Every changed row gets a before-image in `cuisine_migration_ledger`, so a rollback restores exactly those rows and
//     leaves everything written since (new community recipes, accounts, saves) alone.
import crypto from 'node:crypto';

export const LEDGER = 'cuisine_runtime.cuisine_migration_ledger';
// Qualified by name because the shared table list in database.js must not grow before the table exists in production.
// If it did, verifyRuntimeTables would stop every cold start of the old schema.
export const DDL = [
  "alter table cuisine_recipes add column if not exists origin_source text",
  "alter table cuisine_recipes add column if not exists catalog_status text not null default 'none'",
  "alter table cuisine_recipes add column if not exists provenance jsonb not null default '[]'::jsonb",
  `create table if not exists ${LEDGER}(
    migration_id text not null, seq integer not null, table_name text not null, pk jsonb not null,
    action text not null check (action in ('insert','update')), before jsonb,
    applied_at timestamptz not null default now(), primary key(migration_id, seq))`,
];
export const DDL_DOWN = [
  'alter table cuisine_recipes drop column if exists provenance',
  'alter table cuisine_recipes drop column if exists catalog_status',
  'alter table cuisine_recipes drop column if exists origin_source',
];

// Tables copied row for row from the shipped data. `skip` columns are derived by the database and are never written.
export const TABLES = [
  { name: 'cuisine_dishes', pk: ['id'], skip: [] },
  { name: 'cuisine_ingredients', pk: ['id'], skip: [] },
  { name: 'cuisine_ingredient_aliases', pk: ['ingredient_id', 'name'], skip: [] },
  { name: 'cuisine_ingredient_cuisines', pk: ['ingredient_id', 'cuisine'], skip: [] },
  { name: 'cuisine_ingredient_nutrition', pk: ['ingredient_id'], skip: [] },
  { name: 'cuisine_ingredient_sources', pk: ['id'], skip: [] },
  { name: 'cuisine_retailers', pk: ['id'], skip: [] },
];
const RECIPE_SKIP = ['search_document'];
const stable = (value) => JSON.stringify(value, (_, item) => (item && typeof item === 'object' && !Array.isArray(item) ? Object.fromEntries(Object.entries(item).sort(([a], [b]) => a.localeCompare(b))) : item));
const keyOf = (row, pk) => stable(pk.map((column) => row[column]));
const same = (a, b) => stable(a) === stable(b);

class DryRun extends Error {}

async function columnsOf(tx, table, skip = []) {
  const rows = (await tx.query(`select column_name from information_schema.columns where table_schema='cuisine_runtime' and table_name=$1 order by ordinal_position`, [table])).rows;
  return rows.map((row) => row.column_name).filter((column) => !skip.includes(column));
}

export function diffRows(before, after, ignore = []) {
  const changed = [];
  for (const column of new Set([...Object.keys(before || {}), ...Object.keys(after || {})])) {
    if (ignore.includes(column)) continue;
    if (!same(before?.[column], after?.[column])) changed.push(column);
  }
  return changed;
}

// `desired`: { recipes: [{ doc, source, origin, catalogStatus, note }], tables: { cuisine_dishes: [row, ...], ... } }
// `source` is the label a NEW row is stored with. An existing row keeps its own.
export async function applyMigration(db, desired, { migrationId, now = new Date().toISOString(), dryRun = false, allowDestructive = {} } = {}) {
  if (!migrationId) throw new Error('A migration id is required.');
  const report = { migrationId, dryRun, recipes: { insert: [], update: [], provenanceOnly: [] }, tables: {}, wouldRemove: {}, removed: {} };
  const run = async (tx) => {
    for (const sql of DDL) await tx.query(sql);
    if ((await tx.query(`select 1 from ${LEDGER} where migration_id=$1 limit 1`, [migrationId])).rows.length) throw new Error(`Migration ${migrationId} already ran. Roll it back first.`);
    let seq = 0;
    const remember = async (table, pk, action, before) => tx.query(`insert into ${LEDGER}(migration_id,seq,table_name,pk,action,before) values($1,$2,$3,$4::jsonb,$5,$6::jsonb)`, [migrationId, seq += 1, table, JSON.stringify(pk), action, before ? JSON.stringify(before) : null]);
    const image = async (table, idColumn, id) => (await tx.query(`select to_jsonb(t) as row from ${table} t where ${idColumn}=$1`, [id])).rows[0]?.row || null;

    const facetKeysBefore = new Set((await tx.query('select kind,normalized from cuisine_facets')).rows.map((row) => stable([row.kind, row.normalized])));
    // Recipes: the real putRecipe computes every derived column, so search, filters and facets stay exactly as the app builds them.
    for (const item of desired.recipes) {
      const id = item.doc.id;
      const before = await image('cuisine_recipes', 'id', id);
      const event = { migration: migrationId, at: now, event: before ? 'joined-permanent-catalog' : 'added-to-permanent-catalog', from: before ? { source: before.source, content_hash: before.content_hash } : null, origin: before?.origin_source || before?.source || item.origin, note: item.note || '' };
      const write = before ? before.source : item.source;
      // The facet rows are derived from the recipe and are deleted with it, so the before-image carries them.
      const facets = before ? (await tx.query('select kind,normalized from cuisine_recipe_facets where recipe_id=$1 order by kind,normalized', [id])).rows : [];
      // putRecipe only writes when the content hash differs, and it cannot change the label because the same label is passed back.
      await db.putRecipe(item.doc, write, tx);
      const written = await image('cuisine_recipes', 'id', id);
      const contentChanged = !before || before.content_hash !== written.content_hash;
      await remember('cuisine_recipes', [id], before ? 'update' : 'insert', before ? { ...before, _facets: facets } : null);
      await tx.query(`update cuisine_recipes set origin_source=coalesce(origin_source,$2), catalog_status=$3, provenance=provenance||$4::jsonb where id=$1`, [id, before?.source || item.origin || write, item.catalogStatus || 'permanent', JSON.stringify([event])]);
      const after = await image('cuisine_recipes', 'id', id);
      const columns = diffRows(before, after, RECIPE_SKIP);
      const row = { id, title: item.doc.title, source: after.source, columns };
      if (!before) report.recipes.insert.push(row);
      else if (contentChanged) report.recipes.update.push(row);
      else report.recipes.provenanceOnly.push(row);
    }

    // putRecipe may add new facet names (a new region, a new cooking style). They are recorded so a rollback removes them too.
    for (const row of (await tx.query('select kind,normalized from cuisine_facets')).rows) {
      if (!facetKeysBefore.has(stable([row.kind, row.normalized]))) await remember('cuisine_facets', [row.kind, row.normalized], 'insert', null);
    }

    // Reference tables: insert what is missing, update what differs, report what is only in the database. Never delete here.
    for (const table of TABLES) {
      const rows = desired.tables?.[table.name];
      if (!rows) continue;
      const columns = await columnsOf(tx, table.name, table.skip);
      const live = new Map((await tx.query(`select to_jsonb(t) as row from ${table.name} t`)).rows.map((item) => [keyOf(item.row, table.pk), item.row]));
      const summary = { insert: 0, update: 0, unchanged: 0, changedColumns: {} };
      const seen = new Set();
      for (const row of rows) {
        const key = keyOf(row, table.pk);
        seen.add(key);
        const current = live.get(key);
        // Only the columns the wanted row names are written. A column it leaves out keeps the stored value, or the table default on insert.
        const named = columns.filter((column) => column in row && row[column] !== undefined);
        const next = Object.fromEntries(named.map((column) => [column, row[column]]));
        if (current && !diffRows(current, { ...current, ...next }).length) { summary.unchanged += 1; continue; }
        const set = named.filter((column) => !table.pk.includes(column));
        await remember(table.name, table.pk.map((column) => row[column]), current ? 'update' : 'insert', current);
        await tx.query(`insert into ${table.name}(${named.join(',')}) select ${named.map((column) => `r.${column}`).join(',')} from jsonb_populate_record(null::${table.name}, $1::jsonb) r on conflict(${table.pk.join(',')}) ${set.length ? `do update set ${set.map((column) => `${column}=excluded.${column}`).join(',')}` : 'do nothing'}`, [JSON.stringify(next)]);
        if (current) { summary.update += 1; for (const column of diffRows(current, { ...current, ...next })) summary.changedColumns[column] = (summary.changedColumns[column] || 0) + 1; }
        else summary.insert += 1;
      }
      report.tables[table.name] = summary;
      const only = [...live.entries()].filter(([key]) => !seen.has(key)).map(([, row]) => table.pk.map((column) => row[column]));
      report.wouldRemove[table.name] = only;
      const approved = new Set((allowDestructive[table.name] || []).map((pk) => stable([].concat(pk))));
      const removing = only.filter((pk) => approved.has(stable(pk)));
      for (const pk of removing) {
        const row = live.get(stable(pk));
        await remember(table.name, pk, 'update', row); // the before-image restores a deleted row through the same path
        await tx.query(`delete from ${table.name} where ${table.pk.map((column, index) => `${column}=$${index + 1}`).join(' and ')}`, pk);
      }
      if (removing.length) report.removed[table.name] = removing;
    }
    if (dryRun) throw new DryRun('dry run');
    return report;
  };
  try { return await db.transaction(run); }
  catch (error) { if (error instanceof DryRun) return report; throw error; }
}

// Restores exactly the rows this migration touched. Rows written since are untouched.
export async function rollbackMigration(db, migrationId, { dropColumns = false } = {}) {
  const result = { migrationId, restored: 0, deleted: 0 };
  // Search terms and recipe-to-dish links are derived and are written outside the migration's transaction by the app's own indexer.
  // They are repaired afterwards with the same indexer, for exactly the rows that were restored or removed.
  const index = { recipesRestored: [], recipesRemoved: [], dishesRestored: [], dishesRemoved: [] };
  await db.transaction(async (tx) => {
    const entries = (await tx.query(`select seq,table_name,pk,action,before from ${LEDGER} where migration_id=$1 order by seq desc`, [migrationId])).rows;
    if (!entries.length) throw new Error(`Nothing recorded for ${migrationId}.`);
    const pkOf = (table) => (table === 'cuisine_recipes' ? ['id'] : table === 'cuisine_facets' ? ['kind', 'normalized'] : TABLES.find((item) => item.name === table).pk);
    for (const entry of entries) {
      const pk = pkOf(entry.table_name);
      const where = pk.map((column, index) => `${column}=$${index + 1}`).join(' and ');
      if (entry.action === 'insert') {
        await tx.query(`delete from ${entry.table_name} where ${where}`, entry.pk);
        result.deleted += 1;
        if (entry.table_name === 'cuisine_recipes') index.recipesRemoved.push(entry.pk[0]);
        if (entry.table_name === 'cuisine_dishes') index.dishesRemoved.push(entry.pk[0]);
        continue;
      }
      const skip = entry.table_name === 'cuisine_recipes' ? RECIPE_SKIP : [];
      const columns = (await columnsOf(tx, entry.table_name, skip));
      const present = columns.filter((column) => column in entry.before);
      const { _facets: facets = [], ...image } = entry.before;
      await tx.query(`delete from ${entry.table_name} where ${where}`, entry.pk);
      await tx.query(`insert into ${entry.table_name}(${present.join(',')}) select ${present.map((column) => `r.${column}`).join(',')} from jsonb_populate_record(null::${entry.table_name}, $1::jsonb) r`, [JSON.stringify(image)]);
      for (const facet of facets) await tx.query('insert into cuisine_recipe_facets(recipe_id,kind,normalized) values($1,$2,$3) on conflict do nothing', [entry.pk[0], facet.kind, facet.normalized]);
      result.restored += 1;
      if (entry.table_name === 'cuisine_recipes') index.recipesRestored.push(entry.pk[0]);
      if (entry.table_name === 'cuisine_dishes') index.dishesRestored.push(entry.pk[0]);
    }
    await tx.query(`delete from ${LEDGER} where migration_id=$1`, [migrationId]);
    if (dropColumns) for (const sql of DDL_DOWN) await tx.query(sql);
  });
  await reindexRows(db, index);
  return result;
}

async function reindexRows(db, { recipesRestored = [], recipesRemoved = [], dishesRestored = [], dishesRemoved = [] }) {
  const world = db.world;
  for (const id of recipesRemoved) await world.removeRecipe(id);
  for (const id of recipesRestored) {
    const row = (await db.query('select doc, published from cuisine_recipes where id=$1', [id])).rows[0];
    if (row) await world.indexRecipe(row.doc, row.published);
  }
  for (const id of dishesRemoved) await db.query("delete from cuisine_search_terms where entity_kind='dish' and entity_id=$1", [id]);
  if (dishesRestored.length) {
    const docs = (await db.query('select doc from cuisine_dishes where id = any($1::text[])', [dishesRestored])).rows.map((row) => row.doc);
    await world.indexDishes(docs);
  }
}

// After a committed migration: rebuild the search index so the dishes it wrote are searchable. Recipes are indexed by putRecipe itself.
export async function reindexAfterApply(db) {
  await db.settleSearchIndex();
  await db.world.rebuild();
  await db.settleSearchIndex();
}

export const fingerprint = (rows) => crypto.createHash('sha256').update(stable(rows)).digest('hex').slice(0, 16);
