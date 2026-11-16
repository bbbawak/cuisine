# Production database sync: migration and rollback proposal

Status: **HOLD. Nothing in this document has been run against production.** Approval is needed for each numbered gate below.

Evidence: `benchmark/results/db-sync-dry-run.md` (read-only comparison), `benchmark/results/db-sync-rehearsal.md` and `.json` (22 checks on a throwaway copy), `backend/catalog-migration.js` (the migration), `backend/test/catalog-migration.test.js` (4 tests), `docs/db-sync-preflight.sql` (read-only counts for someone with database access).

## What was wrong with the sync as written

| Finding | Where | Consequence |
|---|---|---|
| It overwrites `source` | `putRecipe` upsert `source=excluded.source` | 258 live recipes written by the generated sets would be relabelled `generated` → `catalog`. The AI filter (`source='generated'`) would stop listing them, and the record that an AI-assisted writer produced them would be gone. |
| It deletes | `putIngredients`: `delete from cuisine_ingredients where not (id = any(shipped ids))`; `putIngredientCatalog`: `delete from` the alias, cuisine and nutrition tables, then refills | Any row production holds that the repository lacks is removed. Production's counts are unknown, so the size of the loss is unknown. |
| No transaction around the whole sync | `backend/index.js` startup block | A failure halfway leaves recipes updated and reference data not, with the version marker unset, so the next start repeats it. |
| No undo | none | Only a provider restore could revert it. |
| It runs from server start | `backend/index.js` | Starting the server with `DATABASE_URL` rewrote the meal, shipped and holiday recipes on every start, outside Vercel. On Vercel a cold start upserted the curated dishes and wrote `catalog_sync_version` (this block shipped on 2026-11-13, so it most likely already ran once; the preflight query 2 confirms). |
| A duplicate title that is not a duplicate | `pepper-soup` (live, Cameroon, fish and njansang) vs `hol-pepper-soup` (new, Nigerian, chicken) | They are two different dishes. Marking the live one `duplicateOf` would hide a real Cameroonian recipe. |

## Fixes already made locally (not deployed)

1. `startupSyncAllowed()` in `backend/catalog-sync.js`. With `DATABASE_URL` set, starting the server writes nothing unless `CUISINE_STARTUP_SYNC=allow`. The embedded local database seeds itself as before. Tested in `identity-durability.test.js`. **This is not in production yet; production still has the old startup behaviour until a deploy is authorized.**
2. The migration below. It is not imported by the server.

## The proposed migration (`backend/catalog-migration.js`)

1. **One transaction.** Schema change, every write and the undo log commit together or not at all.
2. **Provenance is added, never overwritten.** New columns on `cuisine_recipes`:
   - `origin_source text`: the label the recipe first had. Set once.
   - `catalog_status text default 'none'`: `permanent` (in the shipped catalog), `bundled` (shipped with the app, not in the catalog list), `none`.
   - `provenance jsonb default '[]'`: append-only history (migration id, time, previous source and content hash, note).
   `source` keeps its current value. Generation history inside the recipe document (`aiAssisted`, `validation`, `quality`) is untouched. A recipe that was written by the generated sets and is now in the permanent catalog reads `source=generated, origin_source=generated, catalog_status=permanent`.
   Rehearsal: **0 label flips** (the existing sync flips 258). 300 recipes keep `generated` with status `permanent`, 105 are `catalog`/`catalog`/`permanent`, 21 are `generated`/`bundled`.
3. **No deletes.** Reference tables (dishes, ingredients, aliases, cuisines, nutrition, sources, retailers) get inserts and updates only. Rows only production holds are listed in the report as `wouldRemove` and kept. A removal happens only if that exact primary key is passed in `allowDestructive`, which is the separate approval in gate 5.
4. **Undo log.** `cuisine_runtime.cuisine_migration_ledger` stores a before-image of every row the migration inserted, changed or (if approved) removed. `rollbackMigration` restores exactly those rows, deletes exactly the inserted ones, repairs the search index for them with the app's own indexer, and leaves everything written since alone. Rehearsal: a recipe and a metadata row written after the migration survived the rollback, and after removing them every table matched the starting fingerprint.
5. **Dry run.** `applyMigration(..., { dryRun: true })` does the real writes inside the transaction and rolls back. Rehearsal: every table identical afterwards, and the schema change gone too.
6. **Idempotence guard.** A second run with the same migration id is refused.

Real recipe writes go through the existing `putRecipe`, so search text, labels, facets and the content hash are computed by the same code the app uses.

### Row-level difference (rehearsal: 335 live recipes in, 426 wanted)

| Table | Before | After | Inserted | Deleted | Changed |
|---|---:|---:|---:|---:|---:|
| `cuisine_recipes` | 336 | 449 | 113 | 0 | 313 (22 change what a cook reads; the rest are presentation fields, derived columns and provenance) |
| `cuisine_recipe_facets` (derived) | 961 | 1301 | 359 | 19 | 0 |
| `cuisine_facets` | 93 | 113 | 20 | 0 | 0 |
| `cuisine_recipe_dishes` (derived) | 46 | 62 | 16 | 0 | 0 |

The 19 deleted facet rows belong to 19 recipes whose content was rewritten; they are re-derived. The reference-table rows are **synthetic** (production is not readable from here). The full per-row list is in `benchmark/results/db-sync-rehearsal.json`. The production-grade diff must be produced on a restored production snapshot (gate 2).

## Gates (each needs your explicit approval; none is assumed)

1. **Decide the three open questions** (below).
2. **Read-only preflight** by someone with database access: run `docs/db-sync-preflight.sql` (no writes). Send the output. This replaces the synthetic reference-table counts and shows the real `catalog_sync_version`, source mix, unpublished rows and repeated titles.
3. **Backup.** Take a provider point-in-time restore point or branch, and a `pg_dump` of: `cuisine_recipes`, `cuisine_recipe_facets`, `cuisine_recipe_dishes`, `cuisine_facets`, `cuisine_dishes`, `cuisine_ingredients`, `cuisine_ingredient_aliases`, `cuisine_ingredient_cuisines`, `cuisine_ingredient_nutrition`, `cuisine_ingredient_sources`, `cuisine_retailers`, `cuisine_metadata`, `cuisine_search_terms`. Record the preflight fingerprints beside it. Confirm a restore of that dump into an empty database opens and serves the same counts.
4. **Rehearse on the restored copy.** Run the migration against the restored copy (dry run, apply, compare, roll back, compare). Attach the output. Only then ask for approval to run on production.
5. **Destructive operations, separately.** Any removal (for example ingredients production holds that the repository lacks) is a separate list with ids, reviewed row by row, applied only through `allowDestructive`. The default run removes nothing.
6. **Run on production** in a maintenance window with the deploy that adds `startupSyncAllowed` already live, so a restart cannot repeat any write. After commit run `reindexAfterApply`. Verify with the preflight fingerprints and the smoke script, and keep the ledger for the rollback window.
7. **Rollback** (`rollbackMigration(db, id)`), then the preflight fingerprints must equal the recorded ones except for rows written since. `dropColumns` is optional and separate; the columns are additive and harmless to leave.

## Code that must change before the migration is useful

The migration deliberately keeps `source`. These readers should treat `catalog_status='permanent'` as part of the written catalog, and none of them has been changed yet:
- `written()` in the search route (`backend/index.js`) treats `source='generated'` as not written, so a permanent-catalog recipe stored as `generated` would still look unwritten to the spelling-retry logic.
- Stats that count `source='catalog'` (`catalog_recipes` in the database summary).
- Any UI label that maps `generated` to "AI-generated".

Until those are changed and tested, promoting recipes would label permanent recipes as AI-generated in the places that read `source`. That is a reason to keep the sync on hold rather than a reason to relabel.

## Open questions for you

1. **Provenance model.** Recommended: keep `source`, add `origin_source`/`catalog_status`/`provenance` (above). Alternative: set `source='catalog'` and keep the old value only in `origin_source`. The alternative changes the AI filter and the labels for 258 recipes today.
2. **Pepper Soup.** Recommended: keep both and retitle the new one "Nigerian Chicken Pepper Soup" (the rehearsal applies this and finds no new repeated title). The live recipe is not modified. Alternative: retitle the live one to "Cameroonian Pepper Soup" (modifies a live row).
3. **Four repeated titles already in the live listing** (the rehearsal found four, for example `groundnut-soup` and `groundnut-soup-2`). Not caused by the sync. Fix by `duplicateOf` or by retitling after you look at them.

## What this does not prove

- Production's reference-table counts and unpublished rows are unknown until gate 2.
- The rehearsal rebuilds live rows from the public listing, so "changed" is an upper bound.
- PGlite is not PostgreSQL on the hosted provider. Gate 4 on a restored copy of the real thing closes that gap.
- Nothing here covers the Cameroon research collection (59 of 975 records); it stays outside any sync.
