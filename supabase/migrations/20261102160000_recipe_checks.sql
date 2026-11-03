-- Additive. Not applied to the remote database from application boot.
-- Recipe checks are also created by the API when it opens the database.

create table if not exists cuisine_runtime.cuisine_recipe_checks(
  recipe_id text primary key,
  label text not null,
  confidence text not null,
  status text not null,
  model text not null default '',
  evidence jsonb not null default '[]',
  findings jsonb not null default '[]',
  checked_at timestamptz not null default now()
);
