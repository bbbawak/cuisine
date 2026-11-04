-- Worldwide dish search. Additive: no existing table or record changes.
-- cuisine_search_terms: one row per dish name, dish alias, recipe title or recipe alias, folded for matching
--   (lowercase, accents removed). Built from cuisine_dishes and published cuisine_recipes by the API.
-- cuisine_recipe_dishes: which canonical dish each published recipe cooks, so one dish lists many recipes.
create extension if not exists pg_trgm;

create table if not exists cuisine_runtime.cuisine_search_terms(
  entity_kind text not null,   -- 'dish' or 'recipe'
  entity_id text not null,
  term text not null,          -- the name as written, with accents
  normalized text not null,    -- folded form used for matching
  term_kind text not null,     -- 'name', 'title' or 'alias'
  primary key(entity_kind, entity_id, normalized)
);
create index if not exists cuisine_search_terms_trgm on cuisine_runtime.cuisine_search_terms using gin(normalized gin_trgm_ops);
create index if not exists cuisine_search_terms_prefix on cuisine_runtime.cuisine_search_terms(normalized text_pattern_ops);

create table if not exists cuisine_runtime.cuisine_recipe_dishes(
  recipe_id text not null,
  dish_id text not null,
  primary key(recipe_id, dish_id)
);
create index if not exists cuisine_recipe_dishes_dish on cuisine_runtime.cuisine_recipe_dishes(dish_id);

-- Same access rule as the rest of cuisine_runtime: only the API's server role reads these tables.
revoke all on cuisine_runtime.cuisine_search_terms from public;
revoke all on cuisine_runtime.cuisine_recipe_dishes from public;
alter table cuisine_runtime.cuisine_search_terms enable row level security;
alter table cuisine_runtime.cuisine_recipe_dishes enable row level security;
