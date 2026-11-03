// Disposable local PostgreSQL only: never connects to configured Supabase or user databases.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'cuisine-catalog-pg-'));
const cluster = path.join(temporary, 'cluster');
const run = (command, args) => execFileSync(command, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const sqlArgs = ['-h', temporary, '-U', os.userInfo().username, '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-At'];
let embedded;
const sql = async (text) => {
  if (!embedded) return run('psql', [...sqlArgs, '-c', text]).trim();
  // Match psql's fresh-session role for each call; individual read tests SET ROLE.
  await embedded.exec('reset role');
  return (await embedded.exec(text)).flatMap((result) => (result.rows || []).map((row) => Object.values(row).join('|'))).join('\n');
};
let started = false;
(async () => {
try {
  if (process.env.CUISINE_PGLITE_MODULE) {
    const { PGlite } = await import(process.env.CUISINE_PGLITE_MODULE);
    embedded = await PGlite.create('memory://');
  } else {
  run('initdb', ['-D', cluster, '--no-locale', '--encoding=UTF8', '--auth=trust']);
  run('pg_ctl', ['-D', cluster, '-l', path.join(temporary, 'postgres.log'), '-o', `-h '' -k ${temporary}`, '-w', 'start']);
  started = true;
  }
  await sql(`
    create role anon; create role authenticated;
    create table profiles(id uuid primary key, display_name text not null default '', handle text);
    create table recipes(id uuid primary key default gen_random_uuid(), author_id uuid references profiles,
      title text not null, description text not null default '', image_url text, cuisine text,
      diet text[] not null default '{}', minutes int not null default 0, servings int not null default 1,
      difficulty text not null default 'Easy', tags text[] not null default '{}', is_public boolean not null default false,
      source text not null default 'user', nutrition jsonb, created_at timestamptz not null default now());
    create table recipe_ingredients(id uuid primary key default gen_random_uuid(), recipe_id uuid references recipes,
      name text not null, normalized_name text not null);
    create table recipe_steps(id uuid primary key default gen_random_uuid(), recipe_id uuid references recipes, text text not null);
    alter table recipes enable row level security; alter table recipe_ingredients enable row level security;
    alter table recipe_steps enable row level security; alter table profiles enable row level security;
    create policy public_recipes on recipes for select to anon, authenticated using(is_public);
    create policy own_private on recipes for select to authenticated using(author_id = '11111111-1111-4111-8111-111111111111');
    create policy visible_ingredients on recipe_ingredients for select using(exists(select 1 from recipes where id = recipe_id));
    create policy visible_steps on recipe_steps for select using(exists(select 1 from recipes where id = recipe_id));
    create policy public_profiles on profiles for select using(true);
    grant usage on schema public to anon, authenticated;
    grant select on profiles, recipes, recipe_ingredients, recipe_steps to anon, authenticated;
  `);
  const migration = path.join(__dirname, '../supabase/migrations/20261030000000_global_catalog_search.sql');
  if (embedded) await embedded.exec(fs.readFileSync(migration, 'utf8'));
  else run('psql', [...sqlArgs, '-f', migration]);
  const owner = '11111111-1111-4111-8111-111111111111';
  await sql(`insert into profiles values('${owner}', 'Amira Kitchen', 'amira');
    insert into recipes(id, author_id, title, cuisine, cuisines, countries, aliases, diet, meals, minutes, is_public, created_at)
    values('00000000-0000-4000-8000-000000000001', '${owner}', 'Garden broth', 'Household cooking', array['Hokkien','Japanese'], array['Japan'], array['家庭のスープ'], array['vegan'], array['dinner'], 15, true, '2026-01-02');
    insert into recipes(id, title, cuisine, minutes, is_public, source, created_at) values
      ('00000000-0000-4000-8000-000000000002','Rice bowl','Newly added tradition',20,true,'seed','2026-01-01'),
      ('00000000-0000-4000-8000-000000000004','Unwritten source link','Other tradition',20,true,'seed','2026-01-04');
    insert into recipes(id,author_id,title,aliases,minutes,is_public) values
      ('00000000-0000-4000-8000-000000000003','${owner}','Private broth',array['家庭のスープ'],15,false);
    insert into recipe_ingredients(recipe_id,name,normalized_name) select id, 'Carrot','carrot' from recipes where id <> '00000000-0000-4000-8000-000000000004';
    insert into recipe_steps(recipe_id,text) select id,'Simmer the carrot until tender.' from recipes where id <> '00000000-0000-4000-8000-000000000004';`);
  const read = async (query) => (await sql(`set role authenticated; ${query}`)).split('\n').filter((line) => line !== 'SET').join('\n');
  assert.equal(await read('select count(*) from search_published_recipes()'), '2');
  assert.equal((await sql('set role anon; select count(*) from search_published_recipes()')).split('\n').at(-1), '2');
  for (const query of ['家庭のスープ', 'Amira', 'carrot', 'Newly added tradition', 'Gard'])
    assert.ok(Number(await read(`select count(*) from search_published_recipes(p_query => '${query}')`)) > 0, query);
  assert.equal(await read("select count(*) from search_published_recipes(p_collection=>'community',p_cuisine=>'Hokkien',p_diet=>'vegetarian',p_ingredients=>array['carrot'],p_minutes=>30,p_difficulty=>'Easy',p_meal=>'dinner')"), '1');
  assert.equal(await read("select count(*) from search_published_recipes(p_ingredients=>array['carrot','onion'])"), '0');
  assert.equal(await read("select count(*) from recipes where not is_public"), '1');
  assert.equal(await read("select count(*) from search_published_recipes() where not is_public"), '0');
  assert.equal(await read("select id from search_published_recipes(p_limit=>1)"), '00000000-0000-4000-8000-000000000001');
  assert.equal(await read("select id from search_published_recipes(p_before_created=>'2026-01-02',p_before_id=>'00000000-0000-4000-8000-000000000001',p_limit=>1)"), '00000000-0000-4000-8000-000000000002');
  await sql("update recipes set aliases=array['Updated alternate name'] where id='00000000-0000-4000-8000-000000000001'");
  assert.equal(await read("select count(*) from search_published_recipes(p_query=>'Updated alternate name')"), '1');
  assert.equal(await read("select count(*) from search_published_recipes(p_query=>'家庭のスープ')"), '0');
  assert.equal(await read("select count(*) from search_published_recipes(p_query=>'!!!')"), '0');
  console.log('PASS: PostgreSQL migration; public-only invoker/RLS search; Unicode and creator search; automatic reindexing; combined filters; incomplete recipe exclusion; keyset pagination.');
} finally {
  if (embedded) await embedded.close();
  if (started) run('pg_ctl', ['-D', cluster, '-m', 'fast', '-w', 'stop']);
  fs.rmSync(temporary, { recursive: true, force: true });
}
})().catch((error) => { console.error(error.message); process.exitCode = 1; });
