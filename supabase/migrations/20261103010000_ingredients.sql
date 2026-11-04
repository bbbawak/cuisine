-- Cooking ingredients stay separate from packaged products and from store prices.
-- This file is additive. It does not copy retailer catalogs or invent prices.
create table if not exists cuisine_runtime.cuisine_ingredients(
  id text primary key,
  name text not null,
  aisle text not null default '',
  usda_fdc_id integer,
  usda_description text not null default '',
  kcal_100g double precision,
  protein_100g double precision,
  carbs_100g double precision,
  fat_100g double precision,
  source text not null,
  license text not null
);

create table if not exists cuisine_runtime.cuisine_retailers(
  id text primary key,
  name text not null,
  status text not null,
  note text not null
);
