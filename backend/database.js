import { ensureAdditiveTables, shouldBootstrap, verifyRuntimeTables } from './serverless-startup.js';
import { tidyDifficulty } from '../shared/ingredient-name.js';
import { ingredientSeedTransaction } from './ingredient-seed.js';
import {normalizeSearch} from '../shared/search-suggestions.js';
import { discoverySchedule } from '../shared/discovery-picks.js';
import { hostname } from 'node:os';
import { AsyncLocalStorage } from 'node:async_hooks';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash, randomBytes } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';

// A request can ask to be measured: every database call made while its trace is active is counted and timed.
export const queryTrace = new AsyncLocalStorage();
function traced(run) {
  return async (text, params = []) => {
    const store = queryTrace.getStore();
    if (!store) return run(text, params);
    const start = performance.now();
    let result;
    try { result = await run(text, params); return result; }
    finally {
      const ms = performance.now() - start;
      store.queries += 1; store.ms += ms;
      // Size is only measured when tracing is switched on, because it serializes the rows.
      const rows = result?.rows?.length || 0;
      const bytes = process.env.CUISINE_SEARCH_TRACE && rows ? JSON.stringify(result.rows).length : 0;
      store.bytes = (store.bytes || 0) + bytes;
      store.log.push({ ms: Math.round(ms), rows, kb: Math.round(bytes / 1024), sql: String(text).replace(/\s+/g, ' ').slice(0, 90) });
    }
  };
}

import { createWorldSearch } from './world-search.js';
import pg from 'pg';
import { catalogRecord, classifications } from '../shared/catalog-model.js';
import { foldSearch, searchCatalog, parseSearchIntent, browseCountry } from '../shared/catalog-search.js';
import { filtersActive, fitsDiet, fitsFilters, fitsTime, recipeFilters } from '../shared/recipe-filters.js';
import { spreadCuisines } from '../shared/cuisine.js';
import { dishKnowledge } from '../shared/world.js';

const tables = ['cuisine_documents','cuisine_metadata','cuisine_recipes','cuisine_dishes','cuisine_facets','cuisine_recipe_facets','cuisine_auth_sessions','cuisine_media_uploads','cuisine_media_tickets','cuisine_limits','cuisine_ingestion_jobs','cuisine_ingestion_errors','cuisine_products','cuisine_ingredient_aliases','cuisine_ingredient_cuisines','cuisine_ingredient_nutrition','cuisine_ingredient_substitutions','cuisine_ingredient_sources','cuisine_ingredients','cuisine_retailers','cuisine_recipe_checks','cuisine_events','cuisine_recipe_memory','cuisine_generation_jobs','cuisine_search_terms','cuisine_recipe_dishes','cuisine_cook_sessions'];
const tablePattern = new RegExp(`(?<![.\\w])(${tables.join('|')})\\b`, 'g');
const qualify = (sql) => sql.replace(tablePattern, 'cuisine_runtime.$1');
function processAlive(pid) {
  if (!pid) return false;
  try { process.kill(Number(pid), 0); return true; }
  catch { return false; }
}
const schema = `
create table if not exists cuisine_documents(key text primary key, payload jsonb not null);
create table if not exists cuisine_search_terms(
 entity_kind text not null, entity_id text not null, term text not null, normalized text not null, term_kind text not null,
 primary key(entity_kind, entity_id, normalized)
);
create index if not exists cuisine_search_terms_trgm on cuisine_search_terms using gin(normalized gin_trgm_ops);
create index if not exists cuisine_search_terms_prefix on cuisine_search_terms(normalized text_pattern_ops);
create table if not exists cuisine_recipe_dishes(recipe_id text not null, dish_id text not null, primary key(recipe_id, dish_id));
create index if not exists cuisine_recipe_dishes_dish on cuisine_recipe_dishes(dish_id);
create table if not exists cuisine_metadata(key text primary key, value text not null);
create table if not exists cuisine_recipes(
 id text primary key, owner_id text not null default '', source text not null,
 visibility text not null, published boolean not null, doc jsonb not null,
 title_sort text not null, search_text text not null, labels text[] not null,
 diets text[] not null, meals text[] not null, difficulty text not null,
 ingredient_names text[] not null default '{}', minutes integer not null, rotation_group text not null, content_hash text not null,
 search_document tsvector generated always as (to_tsvector('simple'::regconfig, search_text)) stored
);
create index if not exists cuisine_recipe_search on cuisine_recipes using gin(search_document) where published;
create index if not exists cuisine_recipe_labels on cuisine_recipes using gin(labels) where published;
create index if not exists cuisine_recipe_order on cuisine_recipes(title_sort,id) where published;
create index if not exists cuisine_recipe_rotation on cuisine_recipes(rotation_group,id) where published;
create index if not exists cuisine_recipe_owner on cuisine_recipes(owner_id,visibility,id);
create table if not exists cuisine_dishes(
 id text primary key, name text not null, countries text[] not null, country_codes text[] not null,
 meals text[] not null, recipe_id text not null default '', aliases text[] not null default '{}', doc jsonb not null,
 source text not null default 'cuisine', source_id text not null default '', license text not null default '',
 image_url text not null default '', image_credit text not null default '', meals_verified boolean not null default false
);
alter table cuisine_dishes add column if not exists source text not null default 'cuisine';
alter table cuisine_dishes add column if not exists source_id text not null default '';
alter table cuisine_dishes add column if not exists license text not null default '';
alter table cuisine_dishes add column if not exists image_url text not null default '';
alter table cuisine_dishes add column if not exists image_credit text not null default '';
alter table cuisine_dishes add column if not exists meals_verified boolean not null default false;
create index if not exists cuisine_dish_countries on cuisine_dishes using gin(country_codes);
alter table cuisine_dishes add column if not exists search_document tsvector;
create index if not exists cuisine_dish_search on cuisine_dishes using gin(search_document);
create table if not exists cuisine_facets(kind text not null, normalized text not null, name text not null, primary key(kind,normalized));
create table if not exists cuisine_recipe_facets(recipe_id text references cuisine_recipes(id) on delete cascade, kind text not null, normalized text not null, primary key(recipe_id,kind,normalized));
create index if not exists cuisine_facet_recipes on cuisine_recipe_facets(kind,normalized,recipe_id);
create table if not exists cuisine_limits(key text not null, window_start timestamptz not null, hits integer not null, primary key(key,window_start));
create table if not exists cuisine_auth_sessions(token_hash text primary key, account_id text not null, expires_at timestamptz not null);
create table if not exists cuisine_media_uploads(path text primary key, owner_id text not null);
create table if not exists cuisine_media_tickets(token_hash text primary key,path text not null,account_id text not null,expires_at timestamptz not null);
create table if not exists cuisine_ingestion_jobs(
 id text primary key, source text not null, status text not null,
 stored integer not null default 0, published integer not null default 0,
 license text not null default '', note text not null default '', updated_at timestamptz not null default now()
);
create table if not exists cuisine_ingestion_errors(
 id text primary key, source text not null, external_id text not null default '',
 message text not null, created_at timestamptz not null default now()
);
create table if not exists cuisine_products(
 code text primary key, name text not null, brand text not null default '', quantity text not null default '',
 categories text[] not null default '{}', allergens text[] not null default '{}', ingredients text not null default '',
 sold_in text[] not null default '{}', kcal_100g double precision, protein_100g double precision, carbs_100g double precision, fat_100g double precision,
 source text not null default 'openfoodfacts', license text not null default 'ODbL', source_url text not null default ''
);
create table if not exists cuisine_ingredients(
 id text primary key, name text not null, aisle text not null default '',
 usda_fdc_id integer, usda_description text not null default '',
 kcal_100g double precision, protein_100g double precision, carbs_100g double precision, fat_100g double precision,
 source text not null, license text not null,
 external_id text not null default '', note text not null default ''
);
alter table cuisine_ingredients add column if not exists external_id text not null default '';
alter table cuisine_ingredients add column if not exists note text not null default '';
create table if not exists cuisine_ingredient_aliases(
 ingredient_id text not null, name text not null, kind text not null, primary key(ingredient_id, name)
);
create table if not exists cuisine_ingredient_cuisines(
 ingredient_id text not null, cuisine text not null, primary key(ingredient_id, cuisine)
);
create table if not exists cuisine_ingredient_nutrition(
 ingredient_id text primary key, source text not null, external_id text not null,
 calories double precision, protein double precision, carbs double precision, fat double precision
);
create table if not exists cuisine_ingredient_substitutions(
 ingredient_id text not null, substitute_id text not null, note text not null default '', primary key(ingredient_id, substitute_id)
);
create table if not exists cuisine_ingredient_sources(
 id text primary key, name text not null, license text not null default '', status text not null, note text not null default ''
);
create table if not exists cuisine_retailers(
 id text primary key, name text not null, status text not null, note text not null
);
create table if not exists cuisine_events(
 id text primary key, type text not null, actor_id text not null default '',
 entity_type text not null default '', entity_id text not null default '',
 occurred_at timestamptz not null default now()
);
alter table cuisine_events add column if not exists note text not null default '';
alter table cuisine_events add column if not exists recipe_revision text;
alter table cuisine_events add column if not exists recipe_servings integer;
create table if not exists cuisine_recipe_memory(
 cache_key text primary key, recipe_id text not null default '', status text not null default 'ready', updated_at timestamptz not null default now()
);
create table if not exists cuisine_generation_jobs(
 cache_key text primary key, status text not null, recipe_id text not null default '', claimed_at timestamptz not null default now()
);
alter table cuisine_generation_jobs add column if not exists detail text not null default '';
alter table cuisine_generation_jobs add column if not exists job_id text not null default '';
alter table cuisine_generation_jobs add column if not exists attempt integer not null default 0;
alter table cuisine_generation_jobs add column if not exists query text not null default '';
alter table cuisine_generation_jobs add column if not exists payload text not null default '';
alter table cuisine_generation_jobs add column if not exists owner_id text not null default '';
alter table cuisine_generation_jobs add column if not exists host text not null default '';
alter table cuisine_generation_jobs add column if not exists pid integer not null default 0;
create table if not exists cuisine_recipe_checks(
 recipe_id text primary key, label text not null, confidence text not null, status text not null,
 model text not null default '', evidence jsonb not null default '[]', findings jsonb not null default '[]',
 checked_at timestamptz not null default now()
);
create index if not exists cuisine_session_expiry on cuisine_auth_sessions(expires_at);
create table if not exists cuisine_cook_sessions(
 account_id text not null, recipe_id text not null, session_id text not null, status text not null default 'active',
 payload jsonb not null, version integer not null default 1, updated_at timestamptz not null default now(),
 primary key(account_id, recipe_id)
);
create index if not exists cuisine_cook_sessions_updated on cuisine_cook_sessions(account_id, updated_at desc);
alter table cuisine_cook_sessions enable row level security;
`;
const normalized = (value) => foldSearch(value).split(' ').filter(Boolean).map((word) => ({tomatoes:'tomato',potatoes:'potato',leaves:'leaf'}[word] || (word.length > 3 && word.endsWith('s') ? word.slice(0,-1) : word))).join(' ');
const hash = (value) => createHash('sha256').update(value).digest('hex');
const stores = ['accounts.json','creator-library.json','studio-sessions.json','feed.json','groups.json','generated-recipes.json','image-library.json','recommendations.json'];
const personalStores = new Set(['accounts.json','creator-library.json','studio-sessions.json','feed.json','groups.json']);
const PRODUCTION_DATABASE = 'krmxdqohgonudtllgzfm';

// Local account and feed files are this computer's data. A new database does not copy them
// unless a person opts in, and the production database never receives that copy.
export function shouldImportStore(name, env = process.env) {
  if (!personalStores.has(name)) return true;
  if (String(env.DATABASE_URL || '').includes(PRODUCTION_DATABASE)) return false;
  return env.CUISINE_IMPORT_PERSONAL === '1';
}

export async function openDatabase({ directory, connectionString, importDirectory, existingOnly = false }) {
  let engine; let query; let transaction; let lease; let lockFile;
  if (connectionString) {
    const address = new URL(connectionString);
    for (const name of ['sslmode','sslcert','sslkey','sslrootcert']) address.searchParams.delete(name);
    const local = ['localhost','127.0.0.1','::1'].includes(address.hostname);
    const serverless = existingOnly || Boolean(process.env.VERCEL);
    const caFile = path.join(path.dirname(fileURLToPath(import.meta.url)), 'supabase-ca.pem');
    const ssl = local ? false : {rejectUnauthorized:true, ...(fs.existsSync(caFile) ? {ca:fs.readFileSync(caFile)} : {})};
    // Community opens several signed-in requests together. One connection makes the later
    // session checks time out and look like a signed-out user.
    // Supabase session mode allows 15 clients for the whole project. Each Vercel instance keeps one client and returns it when idle. Ending the pool would make the next request on that instance fail.
    engine = new pg.Pool({ connectionString: address.toString(), ssl, max: serverless ? 1 : 10, connectionTimeoutMillis: 8000, idleTimeoutMillis: serverless ? 1000 : 10000, allowExitOnIdle: false });
    // A long-lived lock fits one local API. Serverless instances come and go, so they share the hosted database.
    if (!serverless) {
      lease=await engine.connect();
      const locked=await lease.query('select pg_try_advisory_lock(721462839) as locked');
      if(!locked.rows[0].locked){lease.release();await engine.end();throw new Error('Another API already owns this database.');}
    }
    query = traced((text, params = []) => engine.query(qualify(text), params));
    transaction = async (work) => { const client=await engine.connect(); try { await client.query('begin'); const value=await work({query:(text,params=[])=>client.query(qualify(text),params)}); await client.query('commit'); return value; } catch(error) { await client.query('rollback'); throw error; } finally {client.release();} };
  } else {
    fs.mkdirSync(directory,{recursive:true,mode:0o700});
    lockFile=path.join(directory,'cuisine-writer.lock');
    if(fs.existsSync(lockFile)){const pid=Number(fs.readFileSync(lockFile,'utf8'));try{process.kill(pid,0);throw new Error('Another API already owns this database.');}catch(error){if(error.code!=='ESRCH')throw error;fs.unlinkSync(lockFile);}}
    fs.writeFileSync(lockFile,String(process.pid),{flag:'wx',mode:0o600});
    try{engine = await PGlite.create(directory, { extensions: { pg_trgm } });}catch(error){fs.unlinkSync(lockFile);throw error;}
    query = traced((text, params = []) => engine.query(qualify(text), params));
    transaction = (work) => engine.transaction((tx)=>work({query:(text,params=[])=>tx.query(qualify(text),params)}));
  }
  let recipeChanges = 0;
  const closeEngine = async () => {
    if (connectionString && engine) await engine.end().catch(() => {});
    else if (engine) {
      try { await engine.close(); } catch { /* the lock removal below still has to run */ }
      if (lockFile && fs.existsSync(lockFile)) fs.unlinkSync(lockFile);
    }
  };
  const bootstrap = !existingOnly && shouldBootstrap({hosted:Boolean(connectionString),serverless:Boolean(process.env.VERCEL)});
  try {
  if (bootstrap) {
  await query('create schema if not exists cuisine_runtime');
  await query('revoke all on schema cuisine_runtime from public');
  // Move this development installation's earlier tables without rewriting records.
  for (const table of connectionString ? [] : tables) {
    const legacy=await query('select to_regclass($1) as old, to_regclass($2) as current',[`public.${table}`,`cuisine_runtime.${table}`]);
    if(legacy.rows[0].old&&!legacy.rows[0].current)await query(`alter table public.${table} set schema cuisine_runtime`);
  }
  // Fuzzy dish search needs pg_trgm. Supabase allows it; PGlite loads it above.
  await query('create extension if not exists pg_trgm');
  if (connectionString) await query(schema); else await engine.exec(qualify(schema));
  await query(`update cuisine_dishes set search_document = to_tsvector('simple', coalesce(name, '') || ' ' || array_to_string(aliases, ' ')) where search_document is null`);
  await query('revoke all on all tables in schema cuisine_runtime from public');
  } else { if (!existingOnly) await ensureAdditiveTables(query); await verifyRuntimeTables(query,tables); }
  } catch (error) {
    await closeEngine();
    throw error;
  }
  const world = createWorldSearch({ query, transaction });
  // Search index updates run just after each write, outside its transaction, so a nested write never waits on itself.
  let indexing = Promise.resolve();
  const queueIndex = (work) => { indexing = indexing.then(() => new Promise((resolve) => setImmediate(resolve))).then(work).catch((error) => console.error('Search index update failed:', error.message)); return indexing; };
  const db = {
    engine: connectionString ? 'postgresql' : 'postgresql-local', query, transaction,
    world,
    searchWorld: (q, options) => indexing.then(() => world.search(q, options)),
    ensureSearch: () => world.ensure(),
    settleSearchIndex: () => indexing,
    close: async () => {if(connectionString){if(lease){await lease.query('select pg_advisory_unlock(721462839)');lease.release();}await engine.end();}else{await engine.close();if(lockFile&&fs.existsSync(lockFile))fs.unlinkSync(lockFile);}},
    async consumeLimit(key,limit,seconds,windowTime=Date.now()){const windowStart=new Date(Math.floor(windowTime/(seconds*1000))*seconds*1000).toISOString();const row=await query('insert into cuisine_limits values($1,$2,1) on conflict(key,window_start) do update set hits=cuisine_limits.hits+1 where cuisine_limits.hits<$3 returning hits',[key,windowStart,limit]);return row.rows.length>0;},
    async saveDocument(key,payload) { await query('insert into cuisine_documents values($1,$2::jsonb) on conflict(key) do update set payload=excluded.payload',[key,JSON.stringify(payload)]); },
    async document(key) { return (await query('select payload from cuisine_documents where key=$1',[String(key)])).rows[0]?.payload || null; },
    async documentsLike(prefix) { return (await query('select payload from cuisine_documents where key like $1 order by key limit 200',[`${String(prefix).replace(/[\\%_]/g,'')}%`])).rows.map((row)=>row.payload); },
    async documents() { return new Map((await query('select key,payload from cuisine_documents')).rows.map((row)=>[row.key,row.payload])); },
    async dishes() { return (await query('select doc from cuisine_dishes')).rows.map((row) => row.doc); },
    async homePicks(limit = 24) {
      const cap = Math.min(48, Math.max(1, Math.floor(Number(limit) || 48)));
      const rows = await query("select doc from cuisine_recipes where published and source <> 'historical' and jsonb_array_length(coalesce(doc->'steps','[]'::jsonb)) >= 1 and jsonb_array_length(coalesce(doc->'ingredients','[]'::jsonb)) >= 1 and coalesce(doc->'ingredients'->0->>'amount','') <> '' order by title_sort, id limit $1", [cap]);
      return rows.rows.map((row) => row.doc);
    },
    async productCount() { return Number((await query('select count(*)::int as count from cuisine_products')).rows[0].count); },
    async ingredientCount() { return Number((await query('select count(*)::int as count from cuisine_ingredients')).rows[0].count); },
    async ingredientCatalogCounts() {
      const row = (await query(`select
        (select count(*)::int from cuisine_ingredients) as ingredients,
        (select count(*)::int from cuisine_ingredient_aliases) as aliases,
        (select count(*)::int from cuisine_ingredient_cuisines) as cuisines,
        (select count(*)::int from cuisine_ingredient_nutrition) as nutrition,
        (select count(*)::int from cuisine_ingredient_substitutions) as substitutions,
        (select count(*)::int from cuisine_ingredient_sources) as sources`)).rows[0];
      return {
        ingredients: Number(row.ingredients),
        aliases: Number(row.aliases),
        cuisines: Number(row.cuisines),
        nutrition: Number(row.nutrition),
        substitutions: Number(row.substitutions),
        sources: Number(row.sources),
      };
    },
    async putIngredients(items) {
      const rows = items.filter((item) => item.id && item.name);
      if (!rows.length) return;
      await ingredientSeedTransaction(transaction, Boolean(connectionString), async (tx) => {
        for (let start = 0; start < rows.length; start += 40) {
          const batch = rows.slice(start, start + 40);
          const width = 13;
          const values = batch.map((_, index) => `(${Array.from({ length: width }, (__, column) => `$${index * width + column + 1}`).join(',')})`).join(',');
          const params = batch.flatMap((item) => [item.id, item.name, item.aisle || '', item.usdaFdcId || null, item.usdaDescription || '', item.per100g?.calories ?? null, item.per100g?.protein ?? null, item.per100g?.carbs ?? null, item.per100g?.fat ?? null, item.source, item.license, item.externalId || '', item.note || '']);
          await tx.query(`insert into cuisine_ingredients(id,name,aisle,usda_fdc_id,usda_description,kcal_100g,protein_100g,carbs_100g,fat_100g,source,license,external_id,note) values ${values} on conflict(id) do update set name=excluded.name,aisle=excluded.aisle,usda_fdc_id=excluded.usda_fdc_id,usda_description=excluded.usda_description,kcal_100g=excluded.kcal_100g,protein_100g=excluded.protein_100g,carbs_100g=excluded.carbs_100g,fat_100g=excluded.fat_100g,source=excluded.source,license=excluded.license,external_id=excluded.external_id,note=excluded.note`, params);
        }
        await tx.query('delete from cuisine_ingredients where not (id = any($1::text[]))', [rows.map((item) => item.id)]);
      });
    },
    async recipeMemory(key) {
      return (await query('select recipe_id, status from cuisine_recipe_memory where cache_key=$1', [String(key || '').slice(0, 200)])).rows[0] || null;
    },
    async rememberRecipe(key, recipeId, status = 'ready') {
      await query(`insert into cuisine_recipe_memory(cache_key, recipe_id, status, updated_at) values($1,$2,$3,now())
        on conflict(cache_key) do update set recipe_id=excluded.recipe_id, status=excluded.status, updated_at=now()`,
      [String(key || '').slice(0, 200), String(recipeId || '').slice(0, 120), status === 'failed' ? 'failed' : 'ready']);
    },
    async enqueueGeneration(key, record = {}) {
      const id = String(key || '').slice(0, 200);
      const jobId = String(record.jobId || '').slice(0, 80);
      const queryText = String(record.query || '').slice(0, 300);
      const payload = String(record.payload || '').slice(0, 4000);
      const ownerId = String(record.ownerId || '').slice(0, 80);
      const inserted = await query(`insert into cuisine_generation_jobs(cache_key, status, recipe_id, claimed_at, job_id, query, payload, owner_id) values($1,'queued','',now(),$2,$3,$4,$5) on conflict(cache_key) do nothing returning cache_key`, [id, jobId, queryText, payload, ownerId]);
      if (inserted.rows.length) return { state: 'queued' };
      const job = (await query('select status, recipe_id, detail, claimed_at, attempt, host, pid from cuisine_generation_jobs where cache_key=$1', [id])).rows[0];
      if (job?.status === 'ready' && job.recipe_id) return { state: 'ready', recipeId: job.recipe_id };
      const age = job?.claimed_at ? Date.now() - new Date(job.claimed_at).getTime() : 15000;
      const dead = job?.host === hostname() && Number(job?.pid) > 0 && !processAlive(job.pid);
      if (job?.status === 'claimed' && age < 15000 && !dead) return { state: 'running' };
      if (Number(job?.attempt || 0) >= 3) return { state: 'failed', detail: job?.detail || '', attempt: Number(job.attempt || 0) };
      await query(`update cuisine_generation_jobs set status='queued', job_id=case when $2='' then job_id else $2 end, query=case when $3='' then query else $3 end, payload=case when $4='' then payload else $4 end, owner_id=case when $5='' then owner_id else $5 end, claimed_at=now(), pid=0 where cache_key=$1 and status<>'ready'`, [id, jobId, queryText, payload, ownerId]);
      return { state: 'queued' };
    },
    async claimGeneration(key) {
      const id = String(key || '').slice(0, 200);
      const inserted = await query(`insert into cuisine_generation_jobs(cache_key, status, recipe_id, claimed_at, attempt, host, pid) values($1,'claimed','',now(),1,$2,$3) on conflict(cache_key) do nothing returning cache_key`, [id, hostname(), process.pid]);
      if (inserted.rows.length) return 'claimed';
      const job = (await query('select status, recipe_id, claimed_at, attempt, host, pid, detail from cuisine_generation_jobs where cache_key=$1', [id])).rows[0];
      if (job?.status === 'ready' && job.recipe_id) return { ready: job.recipe_id };
      const age = job?.claimed_at ? Date.now() - new Date(job.claimed_at).getTime() : 15000;
      const dead = job?.host === hostname() && Number(job?.pid) > 0 && !processAlive(job.pid);
      const stale = job?.status === 'queued' || job?.status === 'failed' || age >= 15000 || dead;
      if (!stale) return 'wait';
      if (Number(job?.attempt || 0) >= 3) return { failed: true, detail: job?.detail || 'The recipe service took too long. Try again.' };
      const took = await query(`update cuisine_generation_jobs set status='claimed', recipe_id='', claimed_at=now(), attempt=attempt+1, host=$2, pid=$3
        where cache_key=$1 and status<>'ready' and attempt<3 and (status in ('queued','failed') or claimed_at < now() - interval '15 seconds' or (host=$2 and pid=$4)) returning cache_key`, [id, hostname(), process.pid, Number(job?.pid) || 0]);
      return took.rows.length ? 'claimed' : 'wait';
    },
    async renewGeneration(key) {
      await query(`update cuisine_generation_jobs set claimed_at=now() where cache_key=$1 and status='claimed' and host=$2 and pid=$3`, [String(key || '').slice(0, 200), hostname(), process.pid]);
    },
    async finishGeneration(key, recipeId) {
      await query(`insert into cuisine_generation_jobs(cache_key, status, recipe_id, claimed_at) values($1,'ready',$2,now())
        on conflict(cache_key) do update set status='ready', recipe_id=excluded.recipe_id, detail='', pid=0, claimed_at=now()`,
      [String(key || '').slice(0, 200), String(recipeId || '').slice(0, 120)]);
    },
    async reopenGeneration(key) {
      await query(`delete from cuisine_generation_jobs where cache_key=$1 and status<>'ready' and (status='failed' or (attempt>=3 and (pid=0 or claimed_at < now() - interval '15 seconds')))`, [String(key || '').slice(0, 200)]);
    },
    async failGeneration(key, detail = '') {
      await query(`update cuisine_generation_jobs set status='failed', recipe_id='', detail=$2, claimed_at=now(), pid=0 where cache_key=$1 and status<>'ready' and (pid=0 or (host=$3 and pid=$4))`, [String(key || '').slice(0, 200), String(detail || '').slice(0, 500), hostname(), process.pid]);
    },
    async generationJob(key) {
      const id = String(key || '').slice(0, 200);
      return (await query(`select cache_key, status, recipe_id, detail, claimed_at, attempt, query, payload, job_id, owner_id, host, pid from cuisine_generation_jobs where cache_key=$1 or job_id=$1 order by claimed_at desc limit 1`, [id])).rows[0] || null;
    },
    async recoverableGenerations() {
      const rows = await query(`select cache_key as key, status, recipe_id as "recipeId", detail, query, payload, job_id as "jobId", attempt, host, pid, extract(epoch from claimed_at)*1000 as "claimedAt" from cuisine_generation_jobs where attempt < 3 and ((status='queued' and claimed_at < now() - interval '2 seconds') or (status='claimed' and claimed_at < now() - interval '15 seconds') or (status='claimed' and host=$1 and pid<>0 and pid<>$2))`, [hostname(), process.pid]);
      return rows.rows.filter((row) => row.status !== 'claimed' || Date.now() - Number(row.claimedAt) >= 15000 || (row.host === hostname() && !processAlive(row.pid)));
    },
    async putEvent(event) {
      await query('insert into cuisine_events(id,type,actor_id,entity_type,entity_id,note,recipe_revision,recipe_servings) values($1,$2,$3,$4,$5,$6,$7,$8) on conflict(id) do nothing', [event.id, event.type, event.actorId, event.entityType, event.entityId, String(event.note || '').slice(0, 500), event.recipeRevision ?? null, event.recipeServings ?? null]);
    },
    async putIngredientCatalog({ aliases = [], cuisines = [], nutrition = [], sources = [] }) {
      const text = (value, max) => String(value || '').replace(/\u0000/g, '').trim().slice(0, max);
      await ingredientSeedTransaction(transaction, Boolean(connectionString), async (tx) => {
        await tx.query('delete from cuisine_ingredient_aliases');
        await tx.query('delete from cuisine_ingredient_cuisines');
        await tx.query('delete from cuisine_ingredient_nutrition');
        for (const source of sources) await tx.query('insert into cuisine_ingredient_sources(id,name,license,status,note) values($1,$2,$3,$4,$5) on conflict(id) do update set name=excluded.name,license=excluded.license,status=excluded.status,note=excluded.note', [source.id, source.name, source.license || '', source.status, source.note || '']);
        for (let start = 0; start < aliases.length; start += 80) {
          const batch = aliases.slice(start, start + 80).map((row) => ({ ingredientId: text(row.ingredientId, 80), name: text(row.name, 80), kind: ['same', 'context', 'recorded'].includes(row.kind) ? row.kind : 'recorded' })).filter((row) => row.ingredientId && row.name);
          if (!batch.length) continue;
          const values = batch.map((_, index) => `($${index * 3 + 1},$${index * 3 + 2},$${index * 3 + 3})`).join(',');
          await tx.query(`insert into cuisine_ingredient_aliases(ingredient_id,name,kind) values ${values} on conflict(ingredient_id, name) do update set kind=excluded.kind`, batch.flatMap((row) => [row.ingredientId, row.name, row.kind]));
        }
        for (const row of cuisines) await tx.query('insert into cuisine_ingredient_cuisines(ingredient_id,cuisine) values($1,$2) on conflict do nothing', [text(row.ingredientId, 80), text(row.cuisine, 80)]);
        for (const row of nutrition) await tx.query('insert into cuisine_ingredient_nutrition(ingredient_id,source,external_id,calories,protein,carbs,fat) values($1,$2,$3,$4,$5,$6,$7) on conflict(ingredient_id) do update set source=excluded.source,external_id=excluded.external_id,calories=excluded.calories,protein=excluded.protein,carbs=excluded.carbs,fat=excluded.fat', [row.ingredientId, row.source, row.externalId, row.calories, row.protein, row.carbs, row.fat]);
      });
    },
    async putRetailers(stores) {
      for (const store of stores) await query('insert into cuisine_retailers(id,name,status,note) values($1,$2,$3,$4) on conflict(id) do update set name=excluded.name,status=excluded.status,note=excluded.note', [store.id, store.name, store.status, store.note]);
    },
    async productsLike(word, limit = 40) {
      const term = String(word || '').toLowerCase().replace(/[^a-z0-9]+/g, '');
      if (term.length < 3) return [];
      const rows = await query('select code,name,brand,quantity,source_url from cuisine_products where lower(name) like $1 limit $2', [`%${term}%`, Math.min(40, Math.max(1, Number(limit) || 40))]);
      return rows.rows;
    },
    async product(code) {
      const row = (await query('select code,name,brand,quantity,categories,allergens,ingredients,sold_in,kcal_100g,protein_100g,carbs_100g,fat_100g,source_url from cuisine_products where code=$1', [code])).rows[0];
      if (!row) return null;
      const number = (value) => value == null || value === '' ? null : Number(value);
      return { code: row.code, name: row.name, brand: row.brand, quantity: row.quantity, categories: row.categories || [], allergens: row.allergens || [], ingredients: row.ingredients || '', soldIn: row.sold_in || [], kcal100g: number(row.kcal_100g), protein100g: number(row.protein_100g), carbs100g: number(row.carbs_100g), fat100g: number(row.fat_100g), sourceUrl: row.source_url };
    },
    async putProducts(products) {
      const unique = [];
      const seen = new Set();
      for (let index = products.length - 1; index >= 0; index -= 1) {
        if (seen.has(products[index].code)) continue;
        seen.add(products[index].code);
        unique.push(products[index]);
      }
      unique.reverse();
      if (!unique.length) return;
      const width = 15;
      const values = unique.map((_, index) => `(${Array.from({ length: width }, (__, column) => `$${index * width + column + 1}`).join(',')})`).join(',');
      const text = (value) => String(value || '').replace(/\u0000/g, '');
      const list = (value) => (Array.isArray(value) ? value : []).map((item) => text(item)).filter(Boolean);
      const params = unique.flatMap((product) => [text(product.code), text(product.name), text(product.brand), text(product.quantity), list(product.categories), list(product.allergens), text(product.ingredients), list(product.soldIn), product.kcal100g, product.protein100g, product.carbs100g, product.fat100g, 'openfoodfacts', 'ODbL', text(product.sourceUrl)]);
      await query(`insert into cuisine_products(code,name,brand,quantity,categories,allergens,ingredients,sold_in,kcal_100g,protein_100g,carbs_100g,fat_100g,source,license,source_url) values ${values} on conflict(code) do update set name=excluded.name,brand=excluded.brand,quantity=excluded.quantity,categories=excluded.categories,allergens=excluded.allergens,ingredients=excluded.ingredients,sold_in=excluded.sold_in,kcal_100g=excluded.kcal_100g,protein_100g=excluded.protein_100g,carbs_100g=excluded.carbs_100g,fat_100g=excluded.fat_100g,source=excluded.source,license=excluded.license,source_url=excluded.source_url`, params);
    },
    async recordIngestion(job) {
      await query(`insert into cuisine_ingestion_jobs(id,source,status,stored,published,license,note,updated_at)
        values($1,$2,$3,$4,$5,$6,$7,now())
        on conflict(id) do update set source=excluded.source,status=excluded.status,stored=excluded.stored,published=excluded.published,license=excluded.license,note=excluded.note,updated_at=now()`,
      [job.id, job.source, job.status, job.stored || 0, job.published || 0, job.license || '', job.note || '']);
    },
    async ingestionJobs() { return (await query('select id,source,status,stored,published,license,note,updated_at from cuisine_ingestion_jobs order by id')).rows; },
    async recordIngestionError(entry) {
      const source = String(entry.source || '').slice(0, 80);
      const externalId = String(entry.externalId || '').slice(0, 120);
      const message = String(entry.message || '').replace(/\u0000/g, '').slice(0, 500);
      const id = String(entry.id || `${source}:${externalId || 'batch'}`).slice(0, 200);
      await query(`insert into cuisine_ingestion_errors(id,source,external_id,message) values($1,$2,$3,$4)
        on conflict(id) do update set message=excluded.message, created_at=now()`, [id, source, externalId, message]);
    },
    async putCheck(recipeId, validation) {
      const record = validation && typeof validation === 'object' ? validation : {};
      await query(`insert into cuisine_recipe_checks(recipe_id,label,confidence,status,model,evidence,findings,checked_at)
        values($1,$2,$3,$4,$5,$6::jsonb,$7::jsonb,now())
        on conflict(recipe_id) do update set label=excluded.label, confidence=excluded.confidence, status=excluded.status, model=excluded.model, evidence=excluded.evidence, findings=excluded.findings, checked_at=now()`,
      [String(recipeId), String(record.label || ''), String(record.confidence || ''), String(record.status || ''), String(record.model || ''), JSON.stringify(record.sources || []), JSON.stringify(record.findings || [])]);
    },
    async ingestionErrors(limit = 20) {
      return (await query('select id,source,external_id,message,created_at from cuisine_ingestion_errors order by created_at desc limit $1', [Math.min(50, Math.max(1, Number(limit) || 20))])).rows;
    },
    async coverage() {
      const rows = await query(`select code,
        count(*)::int as dishes,
        count(*) filter (where recipe_id <> '')::int as with_recipe,
        count(*) filter (where recipe_id = '')::int as missing_recipe,
        count(*) filter (where image_url <> '')::int as with_image
        from cuisine_dishes cross join lateral unnest(country_codes) as code
        group by code`);
      const totals = (await query(`select
        (select count(*)::int from cuisine_dishes) as dishes,
        (select count(*)::int from cuisine_dishes where recipe_id <> '') as with_recipe,
        (select count(*)::int from cuisine_dishes where recipe_id = '') as missing_recipe,
        (select count(*)::int from cuisine_dishes where image_url <> '') as with_image,
        (select count(*)::int from cuisine_recipes where published and source = 'catalog') as catalog_recipes,
        (select count(*)::int from cuisine_recipes where source = 'historical') as names_only,
        (select count(*)::int from cuisine_recipes where published and source = 'community') as community_published`)).rows[0];
      return { rows: rows.rows, totals };
    },
    async searchDishes(q, limit = 12) {
      const terms = foldSearch(q).split(' ').filter((word) => word && !word.includes("'"));
      if (!terms.length) return [];
      const rows = await query('select doc from cuisine_dishes where search_document @@ $1::tsquery order by name limit $2', [terms.map((word) => `'${word}':*`).join(' & '), Math.min(500, Math.max(1, Number(limit) || 12))]);
      return rows.rows.map((row) => row.doc);
    },
    async upsertDishes(dishes) {
      await transaction(async (tx) => {
        for (const dish of dishes) {
          const current = (await tx.query('select doc from cuisine_dishes where id=$1', [dish.id])).rows[0]?.doc;
          const next = { ...dish };
          if (current?.image && !next.image) { next.image = current.image; next.imageCredit = current.imageCredit || ''; next.imageSource = current.imageSource || 'photograph'; }
          if (current?.recipeId && !next.recipeId) next.recipeId = current.recipeId;
          if (current?.wikidataId && !next.wikidataId) next.wikidataId = current.wikidataId;
          await tx.query(`insert into cuisine_dishes(id,name,countries,country_codes,meals,recipe_id,aliases,doc,source,source_id,license,image_url,image_credit,meals_verified,search_document)
            values($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9,$10,$11,$12,$13,$14,to_tsvector('simple', $2 || ' ' || array_to_string($7::text[], ' ')))
            on conflict(id) do update set name=excluded.name,countries=excluded.countries,country_codes=excluded.country_codes,meals=excluded.meals,recipe_id=excluded.recipe_id,aliases=excluded.aliases,doc=excluded.doc,source=excluded.source,source_id=excluded.source_id,license=excluded.license,image_url=excluded.image_url,image_credit=excluded.image_credit,meals_verified=excluded.meals_verified,search_document=excluded.search_document`,
          [next.id, next.name, next.countries || [], next.countryCodes || [], next.meals || [], next.recipeId || '', next.aliases || [], JSON.stringify(next), next.source || 'cuisine', next.sourceId || next.wikidataId || '', next.license || '', next.image || '', next.imageCredit || '', Boolean(next.mealsVerified)]);
        }
      });
      queueIndex(() => world.indexDishes(dishes));
    },
    async issueSession(accountId) { const token=randomBytes(32).toString('base64url'); await query("insert into cuisine_auth_sessions values($1,$2,now()+interval '30 days')",[hash(token),accountId]); return token; },
    async session(token) { if (!token || token.length>200) return null; return (await query('select account_id from cuisine_auth_sessions where token_hash=$1 and expires_at>now()',[hash(token)])).rows[0]?.account_id || null; },
    async registerMedia(mediaPath,ownerId){await query('insert into cuisine_media_uploads values($1,$2) on conflict do nothing',[mediaPath,ownerId]);},
    async ownsMedia(mediaPath,ownerId){return Boolean((await query('select 1 from cuisine_media_uploads where path=$1 and owner_id=$2',[mediaPath,ownerId])).rows.length);},
    async mediaTicket(mediaPath,accountId){const token=randomBytes(24).toString('base64url');await query("delete from cuisine_media_tickets where expires_at<now()");await query("insert into cuisine_media_tickets values($1,$2,$3,now()+interval '1 hour')",[hash(token),mediaPath,accountId]);return token;},
    async mediaViewer(token,mediaPath){if(!token||String(token).length>100)return null;return (await query('select account_id from cuisine_media_tickets where token_hash=$1 and path=$2 and expires_at>now()',[hash(String(token)),mediaPath])).rows[0]?.account_id||null;},
    async revokeSession(token) { if(token) await query('delete from cuisine_auth_sessions where token_hash=$1',[hash(token)]); },
    // Goes up with every recipe write, so a remembered search is not shown after one.
    recipeChanges: () => recipeChanges,
    async putRecipe(input, source='community', client=null, { insertOnly = false } = {}) {
      recipeChanges += 1;
      const recipe = catalogRecord(input,source); const labels=classifications(recipe);
      const published=(source==='catalog'||input.privacy==='public')&&recipe.ingredients.length>0&&recipe.steps.length>0;
      const aliases=[...(recipe.aliases||[]),...(source==='catalog' ? dishKnowledge(recipe.id)?.names || [] : [])];
      const document={...recipe,aliases}; const contentHash=hash(JSON.stringify(document));
      const text=normalized([normalizeSearch(recipe.ingredients.map(item=>item.name).join(' ')),recipe.title,recipe.description,recipe.author,...Object.values(labels).flat(),...aliases,...recipe.tags,...recipe.diet,...recipe.ingredients.map((item)=>item.name)].join(' '));
      const write=async(tx)=>{
        const updated=await tx.query(`insert into cuisine_recipes(id,owner_id,source,visibility,published,doc,title_sort,search_text,labels,diets,meals,difficulty,minutes,rotation_group,content_hash,ingredient_names)
          values($1,$2,$3,$4,$5,$6::jsonb,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)
          on conflict(id) ${insertOnly ? 'do nothing' : 'do update set owner_id=excluded.owner_id,source=excluded.source,visibility=excluded.visibility,published=excluded.published,doc=excluded.doc,title_sort=excluded.title_sort,search_text=excluded.search_text,labels=excluded.labels,diets=excluded.diets,meals=excluded.meals,difficulty=excluded.difficulty,minutes=excluded.minutes,rotation_group=excluded.rotation_group,content_hash=excluded.content_hash,ingredient_names=excluded.ingredient_names where cuisine_recipes.content_hash<>excluded.content_hash'} returning id`,
          [recipe.id,recipe.ownerId||'',source,input.privacy||'public',published,JSON.stringify(document),foldSearch(recipe.title),text,Object.values(labels).flat().map(foldSearch),recipe.diet.map(foldSearch),recipe.meals||[],foldSearch(tidyDifficulty(recipe.difficulty)),recipe.minutes,foldSearch(labels.regions[0]||recipe.cuisine||'unclassified'),contentHash,recipe.ingredients.map((item)=>normalized(item.name))]);
        if(!updated.rows.length)return false;
        await tx.query('delete from cuisine_recipe_facets where recipe_id=$1',[recipe.id]);
        for(const[kind,names]of Object.entries(labels))for(const name of names){const key=foldSearch(name);if(!key)continue;await tx.query('insert into cuisine_facets values($1,$2,$3) on conflict(kind,normalized) do nothing',[kind,key,name]);await tx.query('insert into cuisine_recipe_facets values($1,$2,$3) on conflict do nothing',[recipe.id,kind,key]);}
        return true;
      };
      const written = client ? await write(client) : await transaction(write);
      if (written || !insertOnly) queueIndex(() => world.indexRecipe(document, published));
      return document;
    },
    async recipe(id, allowPrivate=false) {return (await query(`select doc from cuisine_recipes where id=$1 ${allowPrivate?'':'and published'}`,[id])).rows[0]?.doc||null;},
    async removeRecipe(id) {recipeChanges += 1;await query("delete from cuisine_recipes where id=$1 and source='community'",[id]);queueIndex(() => world.removeRecipe(id));},
    async library(viewer, approved=[]) {
      const rows=(await query("select doc from cuisine_recipes where source='community' and (owner_id=$1 or (visibility='followers' and owner_id=any($2::text[]))) order by title_sort,id",[viewer.personId||'',approved])).rows;
      return rows.map((row)=>row.doc);
    },
    async directory({q='',kind='',offset=0,limit=12}={}) {
      const values=[`%${foldSearch(q)}%`,String(kind),Math.max(0,Number(offset)||0),Math.min(200,Math.max(1,Number(limit)||12))+1];
      const rows=(await query(`select f.kind,f.name,f.normalized from cuisine_facets f where f.normalized like $1 and ($2='' or f.kind=$2)
        and exists(select 1 from cuisine_recipe_facets j join cuisine_recipes r on r.id=j.recipe_id where j.kind=f.kind and j.normalized=f.normalized and r.published)
        order by f.normalized,f.kind offset $3 limit $4`,values)).rows;
      return {version:2,entries:rows.slice(0,values[3]-1).map((row)=>({key:`${row.kind}:${row.normalized}`,kind:row.kind,name:row.name,recipeIds:[]})),hasMore:rows.length===values[3]};
    },
    async historicalNames(labels) {
      const keys = [...new Set((labels || []).map((label) => foldSearch(label)).filter(Boolean))].slice(0, 8);
      if (!keys.length) return [];
      const rows = await query(`select doc->>'title' as title, doc->>'cuisine' as cuisine from cuisine_recipes where published and source='historical' and labels && $1::text[] order by title_sort limit 8000`, [keys]);
      const seen = new Set();
      const names = [];
      for (const row of rows.rows) {
        const name = String(row.title || '').trim();
        const key = foldSearch(name);
        if (!name || seen.has(key)) continue;
        seen.add(key);
        names.push({ name, cuisine: row.cuisine || '', source: 'historical', recipeId: '' });
      }
      return names;
    },
    async pantryCandidates(names=[]) {
      const tokens=[...new Set(names.flatMap(name=>normalized(name).split(' ')).filter(word=>word.length>=3))].slice(0,100);
      const params=tokens.length?[tokens.map(word=>`'${word}':*`).join(' | ')]:[];
      const rows=(await query(`select doc from cuisine_recipes where published and source<>'historical' ${tokens.length?'and search_document @@ $1::tsquery':''} order by ${tokens.length?'ts_rank_cd(search_document,$1::tsquery) desc,':''}title_sort,id limit 251`,params)).rows;
      return {recipes:rows.slice(0,250).map(row=>row.doc),limited:rows.length>250};
    },
    async search(options={}) {
      options = parseSearchIntent(options);
      if (options.unsupportedConstraints.length) return { ...searchCatalog([], options), hasMore: false, version: 2 };
      const {q='',cuisine='',diet='',diets=[],time=0,difficulty='',meal='',source='',ingredients='',country='',sort='relevance'}=options;
      const values=[];const param=(value)=>{values.push(value);return `$${values.length}`;}; const where=['published'];
      const place=browseCountry(q, country);
      if(country&&!place)return {recipes:[],total:0,suggestions:[],hasMore:false,version:2};
      if(place)where.push(`labels && ${param([foldSearch(place.name), foldSearch(q)].filter((name, index, list) => name && list.indexOf(name) === index))}::text[]`);
      const terms=(!country&&place)?'':normalized(normalizeSearch(q));
      if(String(q).trim()&&!terms&&!place)where.push('false');
      if(terms)where.push(`search_document @@ ${param(terms.split(' ').map((word)=>`'${word}':*`).join(' & '))}::tsquery`);
      if(cuisine)where.push(`labels @> ${param([foldSearch(cuisine)])}::text[]`);
      if(Number(time)>0)where.push(`minutes>0 and minutes<=${param(Number(time))}`);
      if(difficulty)where.push(`difficulty=${param(foldSearch(difficulty))}`);
      if(meal)where.push(`meals @> ${param([String(meal)])}::text[]`);
      if(source==='generated'||source==='ai')where.push(`source='generated'`);
      else if(source==='chef')where.push(`source='community' and doc->>'chefVerified'='true'`);
      else if(source)where.push(`source=${param(String(source))}`);
      // Archive names and drafts without amounts stay out of ordinary recipe results.
      // They remain available through the historical name directory.
      if(source!=='historical')where.push(`source<>'historical' and jsonb_array_length(coalesce(doc->'steps','[]'::jsonb))>=1 and jsonb_array_length(coalesce(doc->'ingredients','[]'::jsonb))>=1 and coalesce(doc->'ingredients'->0->>'amount','')<>''`);
      for(const ingredient of String(ingredients).split(',').map((item)=>item.trim()).filter(Boolean)) {
        const tokens=normalized(ingredient);if(!tokens){where.push('false');continue;}
        where.push(`exists(select 1 from unnest(ingredient_names) ingredient where to_tsvector('simple',ingredient) @@ ${param(tokens.split(' ').map((word)=>`'${word}':*`).join(' & '))}::tsquery)`);
      }
      const constraint=where.join(' and ');const constraintValues=[...values];
      const limit=Math.min(options.all===true?1000:50,Math.max(1,Math.floor(Number(options.limit)||12)));const offset=Math.max(0,Math.floor(Number(options.offset)||0));
      // Diet follows the ingredient list, and time follows the written total and any longer step.
      // A stored diet label does not put meat, fish, or unlabeled broth into a vegetarian result.
      const chosenFilters=recipeFilters({avoid:options.avoid,creator:options.creator,ai:options.ai,tested:options.tested});
      if(diet||diets.length||Number(time)>0||filtersActive(chosenFilters)){
        const rows=(await query(`select doc from cuisine_recipes where ${constraint} and source<>'historical' order by title_sort,id`,values)).rows;
        let docs=rows.map((row)=>row.doc).filter((doc)=>fitsDiet(doc,diet)&&diets.every(value=>fitsDiet(doc,value))&&fitsFilters(doc,chosenFilters)&&fitsTime(doc,time));
        const needle=foldSearch(q);
        if(sort==='fastest')docs.sort((a,b)=>(Number(a.minutes)||2147483647)-(Number(b.minutes)||2147483647)||String(a.title).localeCompare(String(b.title)));
        else if(sort==='alphabetical')docs.sort((a,b)=>String(a.title).localeCompare(String(b.title)));
        else if(needle)docs.sort((a,b)=>{const score=(recipe)=>foldSearch(recipe.title)===needle?0:foldSearch(recipe.title).startsWith(needle)?1:2;return score(a)-score(b)||String(a.title).localeCompare(String(b.title));});
        else docs=spreadCuisines(docs);
        const fingerprint=hash(JSON.stringify({q,cuisine,diet,diets,time,difficulty,meal,source,ingredients,country,sort,filters:chosenFilters,mode:'checked-filters'}));
        let start=offset;
        if(options.cursor){let cursor;try{cursor=JSON.parse(Buffer.from(String(options.cursor),'base64url').toString());}catch{throw Object.assign(new Error('Invalid search page.'),{status:400});}if(cursor.fingerprint!==fingerprint||!Number.isInteger(cursor.offset)||cursor.offset<0)throw Object.assign(new Error('Search changed. Start from the first page.'),{status:400});start=cursor.offset;}
        const hasMore=start+limit<docs.length;
        return {version:2,recipes:docs.slice(start,start+limit),total:docs.length,hasMore,nextCursor:hasMore?Buffer.from(JSON.stringify({fingerprint,offset:start+limit})).toString('base64url'):null,suggestions:[],countries:[],country:place?{code:place.code,name:place.name}:null,dishes:[]};
      }
      const total=Number((await query(`select count(*)::int as count from cuisine_recipes where ${constraint}`,values)).rows[0].count);
      if(options.discover){
        const groups=(await query(`select rotation_group,count(*)::int as count from cuisine_recipes where ${constraint} group by rotation_group`,values)).rows;
        const slots=discoverySchedule(groups.map((row)=>row.rotation_group),{limit,seed:String(options.discover)});
        const recipes=[];
        for(const slot of slots){const group=groups.find((row)=>row.rotation_group===slot.key);const result=await query(`select doc from cuisine_recipes where ${constraint} and rotation_group=$${values.length+1} order by id offset $${values.length+2} limit 1`,[...values,slot.key,slot.visits%Number(group.count)]);if(result.rows[0])recipes.push(result.rows[0].doc);}
        return {version:2,recipes,total,hasMore:false,nextCursor:null,suggestions:[],countries:[],country:null,dishes:[]};
      }
      const needle=foldSearch(q);
      if(!needle && sort!=='fastest' && sort!=='alphabetical' && source!=='historical'){
        const all=await query(`select doc from cuisine_recipes where ${constraint} and source<>'historical' order by title_sort,id`,values);
        const spread=spreadCuisines(all.rows.map((row)=>row.doc));
        const fingerprint=hash(JSON.stringify({q,cuisine,diet,time,difficulty,meal,source,ingredients,country,sort,mode:'spread'}));
        let start=offset;
        if(options.cursor){
          let cursor;try{cursor=JSON.parse(Buffer.from(String(options.cursor),'base64url').toString());}catch{throw Object.assign(new Error('Invalid search page.'),{status:400});}
          if(cursor.fingerprint!==fingerprint||!Number.isInteger(cursor.offset)||cursor.offset<0)throw Object.assign(new Error('Search changed. Start from the first page.'),{status:400});
          start=cursor.offset;
        }
        const hasMore=start+limit<spread.length;
        return {version:2,recipes:spread.slice(start,start+limit),total:spread.length,hasMore,nextCursor:hasMore?Buffer.from(JSON.stringify({fingerprint,offset:start+limit})).toString('base64url'):null,suggestions:[],countries:[],country:place?{code:place.code,name:place.name}:null,dishes:[]};
      }
      const titleRank=sort==='fastest'?`case when minutes>0 then minutes else 2147483647 end`:sort==='alphabetical'?'0':needle?`case when title_sort=${param(needle)} then 0 when title_sort like ${param(needle+'%')} then 1 when title_sort like ${param('%'+needle+'%')} then 2 else 3 end`:'0';
      // Relevance first, then how complete the recipe is. Where a recipe came from is never a ranking
      // advantage by itself; archive dish names without a written method sort after real recipes.
      const quality=`(case when source='historical' then 3 when jsonb_array_length(coalesce(doc->'ingredients','[]'::jsonb))>=3 and jsonb_array_length(coalesce(doc->'steps','[]'::jsonb))>=3 and minutes>0 then 0 when jsonb_array_length(coalesce(doc->'steps','[]'::jsonb))>=2 then 1 else 2 end)`;
      // A published catalog recipe outranks an AI draft of the same search. Origin is still labeled on the card.
      const catalogFirst=sort==='fastest'||sort==='alphabetical'?'0':`case when source='generated' then 4 else 0 end`;
      // Among equal matches, the title that carries more of the asked words comes first ("pepper with goat meat" opens Peppered Goat Meat before Goat Pepper Soup).
      const askedWords=[...new Set(needle.split(' ').filter((word)=>word.length>=3&&!['with','and','the','for','from','without'].includes(word)))].slice(0,6);
      const missingWords=askedWords.length?`(${askedWords.length}-(${askedWords.map((word)=>`(case when title_sort like ${param('%'+word+'%')} then 1 else 0 end)`).join('+')}))`:'0';
      const rank=sort==='fastest'||sort==='alphabetical'?titleRank:`(${titleRank})*3+${quality}*2+${catalogFirst}+${missingWords}`;
      const fingerprint=hash(JSON.stringify({q,cuisine,diet,time,difficulty,meal,source,ingredients,country,sort}));
      if(options.cursor){let cursor;try{cursor=JSON.parse(Buffer.from(String(options.cursor),'base64url').toString());}catch{throw Object.assign(new Error('Invalid search page.'),{status:400});}if(cursor.fingerprint!==fingerprint||!Number.isInteger(cursor.rank)||typeof cursor.title!=='string'||typeof cursor.id!=='string')throw Object.assign(new Error('Search changed. Start from the first page.'),{status:400});where.push(`(${rank},title_sort,id)>(${param(cursor.rank)},${param(cursor.title)},${param(cursor.id)})`);}
      const rows=(await query(`select doc,title_sort,id,${rank} as rank from cuisine_recipes where ${where.join(' and ')} order by rank,title_sort,id ${options.cursor?'':`offset ${param(offset)}`} limit ${param(limit+1)}`,values)).rows;
      const selected=rows.slice(0,limit);const last=selected.at(-1);
      // How many matches carry every searched word in their name, so "soup" can be told apart
      // from recipes that only mention soup in an ingredient or description.
      const nameWords=needle.split(' ').filter((word)=>word.length>1);
      const named=nameWords.length?Number((await query(`select count(*)::int as count from cuisine_recipes where ${constraint} and ${nameWords.map((_,index)=>`title_sort like $${constraintValues.length+index+1}`).join(' and ')}`,[...constraintValues,...nameWords.map((word)=>`%${word}%`)])).rows[0].count):total;
      return {version:2,recipes:selected.map((row)=>row.doc),total,named,hasMore:rows.length>limit,nextCursor:rows.length>limit&&last?Buffer.from(JSON.stringify({fingerprint,rank:last.rank,title:last.title_sort,id:last.id})).toString('base64url'):null,suggestions:[],countries:[],country:place?{code:place.code,name:place.name}:null,dishes:[]};
    }
  };
  const imported=(await query("select value from cuisine_metadata where key='legacy-import'")).rows.length;
  if(bootstrap && !imported){
    await transaction(async(tx)=>{
      for(const name of stores){if(!shouldImportStore(name))continue;const file=path.join(importDirectory,name);if(!fs.existsSync(file))continue;const payload=JSON.parse(fs.readFileSync(file,'utf8'));await tx.query('insert into cuisine_documents values($1,$2::jsonb) on conflict do nothing',[name,JSON.stringify(payload)]);if(name==='creator-library.json')for(const recipe of payload.recipes||[])await db.putRecipe(recipe,'community',tx);}
      await tx.query("insert into cuisine_metadata values('legacy-import','complete')");
    });
  }
  const recommendations = path.join(importDirectory, 'recommendations.json');
  if (bootstrap && fs.existsSync(recommendations) && !(await query("select 1 from cuisine_documents where key='recommendations.json'")).rows.length) {
    await query('insert into cuisine_documents values($1,$2::jsonb) on conflict do nothing', ['recommendations.json', JSON.stringify(JSON.parse(fs.readFileSync(recommendations, 'utf8')))]);
  }
  // Difficulty words outside Easy/Medium/Hard ("Moderate" from AI drafts) are stored as the filter's own values.
  if (!existingOnly) await query("update cuisine_recipes set difficulty = case when difficulty in ('moderate','intermediate') then 'medium' when difficulty in ('beginner','simple') then 'easy' else 'hard' end where difficulty in ('moderate','intermediate','beginner','simple','advanced','difficult','challenging')").catch(() => undefined);
  if (bootstrap) await world.ensure().catch((error) => console.error('Search index could not be built:', error.message));
  return db;
}
