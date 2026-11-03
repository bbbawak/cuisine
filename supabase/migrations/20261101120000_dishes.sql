-- Canonical dishes are separate from recipes. One dish can point at one published recipe
-- without pretending that recipe is the only way to cook it.
create table if not exists cuisine_runtime.cuisine_dishes(
  id text primary key,
  name text not null,
  countries text[] not null,
  country_codes text[] not null,
  meals text[] not null,
  recipe_id text not null default '',
  aliases text[] not null default '{}',
  doc jsonb not null,
  source text not null default 'cuisine',
  source_id text not null default '',
  license text not null default '',
  image_url text not null default '',
  image_credit text not null default '',
  meals_verified boolean not null default false
);
create index if not exists cuisine_dish_countries on cuisine_runtime.cuisine_dishes using gin(country_codes);
