// Deployments use the existing hosted schema/catalog. Initial provisioning and imports
// run outside request startup; cold starts must not rewrite shared reference tables.
// New empty tables are created in place so a deploy can add them without a catalog rewrite.
export function shouldBootstrap({hosted,serverless}) { return !hosted || !serverless; }
export const additiveStatements = [
 "alter table cuisine_events add column if not exists note text not null default ''",
 "create table if not exists cuisine_recipe_memory(cache_key text primary key, recipe_id text not null default '', status text not null default 'ready', updated_at timestamptz not null default now())",
 "create table if not exists cuisine_generation_jobs(cache_key text primary key, status text not null, recipe_id text not null default '', claimed_at timestamptz not null default now())",
 "alter table cuisine_generation_jobs add column if not exists detail text not null default ''",
 "alter table cuisine_generation_jobs add column if not exists job_id text not null default ''",
 "alter table cuisine_generation_jobs add column if not exists attempt integer not null default 0",
 "alter table cuisine_generation_jobs add column if not exists query text not null default ''",
 "alter table cuisine_generation_jobs add column if not exists payload text not null default ''",
 "alter table cuisine_generation_jobs add column if not exists owner_id text not null default ''",
 "alter table cuisine_generation_jobs add column if not exists host text not null default ''",
 "alter table cuisine_generation_jobs add column if not exists pid integer not null default 0",
 "create table if not exists cuisine_cook_sessions(account_id text not null, recipe_id text not null, session_id text not null, status text not null default 'active', payload jsonb not null, version integer not null default 1, updated_at timestamptz not null default now(), primary key(account_id, recipe_id))",
 "create index if not exists cuisine_cook_sessions_updated on cuisine_cook_sessions(account_id, updated_at desc)",
 "alter table cuisine_cook_sessions enable row level security",
];
export async function ensureAdditiveTables(query) {
 for (const sql of additiveStatements) await query(sql);
}
export async function verifyRuntimeTables(query,tables) {
 const result=await query('select name, to_regclass(name) as relation from unnest($1::text[]) as required(name)',[tables.map(name=>'cuisine_runtime.'+name)]);
 if(result.rows.some(row=>!row.relation))throw new Error('The hosted database requires provisioning before this API can start.');
}
