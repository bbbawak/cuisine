-- Packaged products stay separate from recipes. This file is not applied to the remote database from app boot.
create table if not exists cuisine_runtime.cuisine_products(
  code text primary key,
  name text not null,
  brand text not null default '',
  quantity text not null default '',
  categories text[] not null default '{}',
  allergens text[] not null default '{}',
  ingredients text not null default '',
  sold_in text[] not null default '{}',
  kcal_100g double precision,
  protein_100g double precision,
  carbs_100g double precision,
  fat_100g double precision,
  source text not null default 'openfoodfacts',
  license text not null default 'ODbL',
  source_url text not null default ''
);
