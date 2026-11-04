-- A short log of cooking actions. It stores the action and the record id, not pantry quantities or private notes.
create table if not exists cuisine_runtime.cuisine_events(
  id text primary key,
  type text not null,
  actor_id text not null default '',
  entity_type text not null default '',
  entity_id text not null default '',
  occurred_at timestamptz not null default now()
);
