-- One ingredient, many regional names. Packaged products stay in cuisine_products.
-- FAO, EuroFIR, and FoodOn are not imported here. Substitutions are not invented.
alter table cuisine_runtime.cuisine_ingredients add column if not exists external_id text not null default '';
alter table cuisine_runtime.cuisine_ingredients add column if not exists note text not null default '';

create table if not exists cuisine_runtime.cuisine_ingredient_aliases(
  ingredient_id text not null,
  name text not null,
  kind text not null,
  primary key(ingredient_id, name)
);

create table if not exists cuisine_runtime.cuisine_ingredient_cuisines(
  ingredient_id text not null,
  cuisine text not null,
  primary key(ingredient_id, cuisine)
);

create table if not exists cuisine_runtime.cuisine_ingredient_nutrition(
  ingredient_id text primary key,
  source text not null,
  external_id text not null,
  calories double precision,
  protein double precision,
  carbs double precision,
  fat double precision
);

create table if not exists cuisine_runtime.cuisine_ingredient_substitutions(
  ingredient_id text not null,
  substitute_id text not null,
  note text not null default '',
  primary key(ingredient_id, substitute_id)
);

create table if not exists cuisine_runtime.cuisine_ingredient_sources(
  id text primary key,
  name text not null,
  license text not null default '',
  status text not null,
  note text not null default ''
);
