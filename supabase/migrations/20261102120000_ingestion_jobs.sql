-- Additive ledger of what was imported and why other datasets were not.
-- This file is not applied to the remote database from the app boot.
create table if not exists cuisine_runtime.cuisine_ingestion_jobs(
  id text primary key,
  source text not null,
  status text not null,
  stored integer not null default 0,
  published integer not null default 0,
  license text not null default '',
  note text not null default '',
  updated_at timestamptz not null default now()
);
