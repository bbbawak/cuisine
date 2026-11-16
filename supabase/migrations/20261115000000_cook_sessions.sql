-- Cook sessions: one row per cook and recipe so a cook can resume on another device.
-- Holds step, steps done, servings, prepared ingredients, timers (label and end time), screen preferences and timestamps.
-- Never holds audio, transcripts, photos, the pantry or allergies. Rows nobody touches for 30 days are purged on read.
-- Additive: creating this table changes nothing that already exists.
create table if not exists cuisine_runtime.cuisine_cook_sessions(
  account_id text not null,
  recipe_id text not null,
  session_id text not null,
  status text not null default 'active',
  payload jsonb not null,
  version integer not null default 1,
  updated_at timestamptz not null default now(),
  primary key(account_id, recipe_id)
);
create index if not exists cuisine_cook_sessions_updated on cuisine_runtime.cuisine_cook_sessions(account_id, updated_at desc);
-- Row level security with no policy: the browser and anonymous roles read nothing. Only the API reads and writes.
alter table cuisine_runtime.cuisine_cook_sessions enable row level security;
revoke all on cuisine_runtime.cuisine_cook_sessions from public, anon, authenticated;
