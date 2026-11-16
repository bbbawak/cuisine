-- READ-ONLY preflight for the production catalog migration. Run it as a read-only role against a restored COPY or, if no copy exists yet,
-- against production inside `begin read only; ... rollback;`. It contains no insert, update, delete or DDL.
-- Send the output back. It replaces the guesses in benchmark/results/db-sync-rehearsal.md with real counts.
-- Tables live in the cuisine_runtime schema.

begin read only;

-- 1. Row counts and a content fingerprint per table. Keep this output: it is the "before" the rollback test compares against.
select 'cuisine_recipes' as table_name, count(*) as rows, md5(string_agg(id||':'||source||':'||content_hash, ',' order by id)) as fingerprint from cuisine_runtime.cuisine_recipes
union all select 'cuisine_recipe_facets', count(*), md5(string_agg(recipe_id||kind||normalized, ',' order by recipe_id,kind,normalized)) from cuisine_runtime.cuisine_recipe_facets
union all select 'cuisine_facets', count(*), md5(string_agg(kind||normalized||name, ',' order by kind,normalized)) from cuisine_runtime.cuisine_facets
union all select 'cuisine_recipe_dishes', count(*), md5(string_agg(recipe_id||dish_id, ',' order by recipe_id,dish_id)) from cuisine_runtime.cuisine_recipe_dishes
union all select 'cuisine_dishes', count(*), md5(string_agg(id||':'||doc::text, ',' order by id)) from cuisine_runtime.cuisine_dishes
union all select 'cuisine_ingredients', count(*), md5(string_agg(id||':'||name||':'||coalesce(kcal_100g::text,''), ',' order by id)) from cuisine_runtime.cuisine_ingredients
union all select 'cuisine_ingredient_aliases', count(*), md5(string_agg(ingredient_id||name||kind, ',' order by ingredient_id,name)) from cuisine_runtime.cuisine_ingredient_aliases
union all select 'cuisine_ingredient_cuisines', count(*), md5(string_agg(ingredient_id||cuisine, ',' order by ingredient_id,cuisine)) from cuisine_runtime.cuisine_ingredient_cuisines
union all select 'cuisine_ingredient_nutrition', count(*), md5(string_agg(ingredient_id||source||external_id, ',' order by ingredient_id)) from cuisine_runtime.cuisine_ingredient_nutrition
union all select 'cuisine_ingredient_sources', count(*), md5(string_agg(id||name||status, ',' order by id)) from cuisine_runtime.cuisine_ingredient_sources
union all select 'cuisine_retailers', count(*), md5(string_agg(id||name||status, ',' order by id)) from cuisine_runtime.cuisine_retailers
union all select 'cuisine_search_terms', count(*), md5(string_agg(entity_kind||entity_id||normalized, ',' order by entity_kind,entity_id,normalized)) from cuisine_runtime.cuisine_search_terms;

-- 2. The catalog sync version on record. If it already equals curated-2026-11-11, the startup dish sync already ran in production.
select key, value from cuisine_runtime.cuisine_metadata where key in ('catalog_sync_version','search_index_version');

-- 3. Recipes by source, published state and visibility (includes rows the public API never lists).
select source, visibility, published, count(*) from cuisine_runtime.cuisine_recipes group by 1,2,3 order by 1,2,3;

-- 4. Rows the migration would leave alone because the shipped data does not list them (supply the id list from the rehearsal JSON to filter further).
select source, count(*) as only_in_database_if_not_shipped from cuisine_runtime.cuisine_recipes where source not in ('historical') group by 1;

-- 5. Repeated listed titles already in production (the rehearsal found four in the public listing).
select lower(doc->>'title') as title, count(*) as copies, array_agg(id order by id) as ids
from cuisine_runtime.cuisine_recipes
where published and source <> 'historical' and coalesce(doc->>'duplicateOf','') = ''
group by 1 having count(*) > 1 order by copies desc, title;

-- 6. Does production already have the provenance columns or the ledger (a half-applied earlier attempt)?
select column_name from information_schema.columns where table_schema='cuisine_runtime' and table_name='cuisine_recipes' and column_name in ('origin_source','catalog_status','provenance');
select to_regclass('cuisine_runtime.cuisine_migration_ledger') as ledger_table;

-- 7. Database size and free headroom for the undo log (about 1 MB for this migration; the table is small).
select pg_size_pretty(pg_database_size(current_database())) as database_size;

rollback;
