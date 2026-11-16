# Production database sync: rehearsal on a throwaway copy

Generated 2026-11-16T06:15:24.765Z by `scripts/db-sync-rehearsal.mjs`. **Production was not written and no credential was read.** The only network call was the public listing `https://chefbuddy-gamma.vercel.app/api/recipes`.

**Result: 22 of 22 checks passed.**

What is real: 335 live recipes (before), 426 wanted recipes written by the current code. What is synthetic: the reference tables' before state ({"removedIngredients":["banana","banana-leaves","beans","beef-sirloin","berries"],"renamedIngredients":["bitterleaf","black-beans","black-eyed-beans"],"liveOnlyIngredients":["rehearsal-live-only-1","rehearsal-live-only-2","rehearsal-live-only-3"],"removedAliases":12,"liveOnlyAliases":4,"removedDishes":20,"changedDishes":5}). Production's real counts for those tables are unknown until someone with access runs `docs/db-sync-preflight.sql`.

## Checks
- PASS wanted state read from the local database — 426 recipes of 426 planned
- PASS replica holds the live listing — 335 listed + 1 rehearsal row
- PASS dry run leaves every table identical
- PASS dry run rolled back the schema change too
- PASS rows whose title, ingredients or steps change match the read-only dry run — 22 recipes change what a cook reads (the dry run counted 23); the other 291 differ only in presentation fields, derived columns or provenance
- PASS no recipe changed its source label — 0 flips (the startup sync flips 258 generated rows to catalog)
- PASS every wanted recipe has origin, status and history — 426 rows
- PASS every wanted recipe is published — 0 unpublished
- PASS generated origin is kept for recipes in the permanent catalog — 300 rows keep source=generated with catalog_status=permanent
- PASS no source row was deleted from any table — cuisine_recipes:0 cuisine_recipe_facets:19 cuisine_facets:0 cuisine_recipe_dishes:0 cuisine_metadata:0 cuisine_dishes:0 cuisine_ingredients:0 cuisine_ingredient_aliases:0 cuisine_ingredient_cuisines:0 cuisine_ingredient_nutrition:0 cuisine_ingredient_sources:0 cuisine_retailers:0
- PASS derived facet rows disappear only for recipes whose content was rewritten — 19 facet rows on 19 recipes
- PASS live-only recipes are byte-identical — 22 live-only recipes, 0 touched
- PASS synthetic live-only ingredients and aliases survive
- PASS the migration adds no listed recipe that repeats another title — 4 repeated titles already in the live listing
- PASS a second run of the same migration is refused — Migration catalog-provenance-rehearsal already ran. Roll it back first.
- PASS rollback restored every row the migration touched
- PASS rollback kept the recipe and metadata written after the migration
- PASS additive columns remain after rollback (dropped only on request)
- PASS after removing the later writes, every table equals the starting state
- PASS search index terms equal the starting index (repaired by the app’s own indexer, no full rebuild) — 696 -> 696 rows
- PASS an approved removal deletes exactly the listed row and nothing else
- PASS rollback brings the removed row back unchanged

## Row-level difference after the migration (before → after)
| Table | Before | After | Inserted | Deleted | Changed |
|---|---:|---:|---:|---:|---:|
| cuisine_recipes | 336 | 449 | 113 | 0 | 313 |
| cuisine_recipe_facets | 961 | 1301 | 359 | 19 | 0 |
| cuisine_facets | 93 | 113 | 20 | 0 | 0 |
| cuisine_recipe_dishes | 46 | 62 | 16 | 0 | 0 |
| cuisine_metadata | 2 | 2 | 0 | 0 | 0 |
| cuisine_dishes | 270 | 290 | 20 | 0 | 5 |
| cuisine_ingredients | 2117 | 2122 | 5 | 0 | 3 |
| cuisine_ingredient_aliases | 302 | 314 | 12 | 0 | 0 |
| cuisine_ingredient_cuisines | 7133 | 7133 | 0 | 0 | 0 |
| cuisine_ingredient_nutrition | 6 | 6 | 0 | 0 | 0 |
| cuisine_ingredient_sources | 7 | 7 | 0 | 0 | 0 |
| cuisine_retailers | 3 | 3 | 0 | 0 | 0 |

Recipes by origin / stored source / catalog status: {"generated/generated/permanent":300,"catalog/catalog/permanent":105,"generated/generated/bundled":21}.

Recipe columns that changed on existing rows: doc ×313, content_hash ×313, meals ×177, search_text ×61, labels ×19, ingredient_names ×8, minutes ×4, title_sort ×2, diets ×1.

Rows only in the database, left alone (never deleted): {"cuisine_dishes":0,"cuisine_ingredients":3,"cuisine_ingredient_aliases":4,"cuisine_ingredient_cuisines":0,"cuisine_ingredient_nutrition":0,"cuisine_ingredient_sources":0,"cuisine_retailers":0}.

The exact per-row list (every inserted key, every changed key with its changed columns) is in `benchmark/results/db-sync-rehearsal.json`.

Recipes whose title, ingredients or steps change (what a cook would read differently): 22. The "Changed" count in the table above is larger because the live rows here are rebuilt from the API's presented documents, so presentation fields, derived columns and the new provenance columns also differ. Treat it as an upper bound.

## Limits
- Content hashes of live rows are recomputed from the API listing, so the update count can differ from production’s true hashes. The real row-level diff must be produced against a restored production snapshot.
- Rows the public API does not list (unpublished, private) and production’s reference tables are not visible here.
- After apply the runbook rebuilds the search index (`reindexAfterApply`); after rollback the app’s own indexer repairs the restored and removed rows (done inside `rollbackMigration`).
