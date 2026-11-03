-- Coverage support for the existing dish and recipe tables.
-- This file is not applied to the remote database from app boot.
-- Recipes stay in cuisine_recipes. This does not create a second catalog.

create table if not exists cuisine_runtime.cuisine_ingestion_errors(
  id text primary key,
  source text not null,
  external_id text not null default '',
  message text not null,
  created_at timestamptz not null default now()
);

alter table cuisine_runtime.cuisine_dishes add column if not exists search_document tsvector;

create index if not exists cuisine_dish_search on cuisine_runtime.cuisine_dishes using gin(search_document);
