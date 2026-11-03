-- Prepared for the existing Supabase schema. No cuisine allow-list and no new
-- public visibility grants: existing recipe/ingredient/profile RLS remains in force.
alter table public.recipes
  add column legacy_id text,
  add column cuisines text[] not null default '{}',
  add column countries text[] not null default '{}',
  add column regions text[] not null default '{}',
  add column traditions text[] not null default '{}',
  add column cooking_styles text[] not null default '{}',
  add column aliases text[] not null default '{}',
  add column equipment text[] not null default '{}',
  add column meals text[] not null default '{}',
  add column origin_note text,
  add column origin_sources text[] not null default '{}',
  add column prep_minutes integer check (prep_minutes >= 0),
  add column cook_minutes integer check (cook_minutes >= 0),
  add column wait_minutes integer check (wait_minutes >= 0);

-- Preserve the existing classification without fabricating geography or timings.
update public.recipes set cuisines = array[cuisine] where nullif(btrim(cuisine), '') is not null;

create function public.catalog_document(title text, description text, cuisine text,
  cuisines text[], countries text[], regions text[], traditions text[], styles text[],
  aliases text[], tags text[], diets text[], equipment text[])
returns tsvector language sql immutable parallel safe set search_path = pg_catalog as $$
  select to_tsvector('simple'::regconfig,
    coalesce(title, '') || ' ' || coalesce(description, '') || ' ' || coalesce(cuisine, '') || ' ' ||
    coalesce(array_to_string(cuisines || countries || regions || traditions || styles || aliases || tags || diets || equipment, ' '), ''));
$$;

alter table public.recipes add column search_document tsvector generated always as
  (public.catalog_document(title, description, cuisine, cuisines, countries, regions,
    traditions, cooking_styles, aliases, tags, diet, equipment)) stored;
create function public.catalog_keys(labels text[]) returns text[]
language sql immutable parallel safe set search_path = pg_catalog as $$
  select coalesce(array_agg(distinct lower(btrim(label))), '{}'::text[])
    from unnest(labels) label where nullif(btrim(label), '') is not null;
$$;
alter table public.recipes
  add column classification_keys text[] generated always as
    (public.catalog_keys(array[cuisine] || cuisines || countries || regions || traditions || cooking_styles)) stored,
  add column diet_keys text[] generated always as (public.catalog_keys(diet)) stored;
create unique index recipes_global_legacy on public.recipes(legacy_id) where legacy_id is not null;
create index recipes_global_search on public.recipes using gin(search_document) where is_public;
create index recipes_global_order on public.recipes(created_at desc, id desc) where is_public;
create index recipes_global_classifications on public.recipes using gin(classification_keys) where is_public;
create index recipes_global_diets on public.recipes using gin(diet_keys) where is_public;
create index ingredients_global_search on public.recipe_ingredients using gin
  (to_tsvector('simple'::regconfig, normalized_name || ' ' || name));
create index ingredients_global_recipe on public.recipe_ingredients(recipe_id);
create index steps_global_recipe on public.recipe_steps(recipe_id);
create index profiles_global_search on public.profiles using gin
  (to_tsvector('simple'::regconfig, display_name || ' ' || coalesce(handle, '')));

-- Keyset pagination, not an ever-growing offset. Request the next page using the
-- last row's created_at/id. PostgREST can embed ingredients/steps for this record set.
create function public.search_published_recipes(
  p_query text default '', p_cuisine text default '', p_diet text default '',
  p_minutes integer default 0, p_difficulty text default '', p_meal text default '',
  p_ingredients text[] default '{}', p_collection text default '',
  p_before_created timestamptz default null, p_before_id uuid default null,
  p_limit integer default 12)
returns setof public.recipes language sql stable security invoker
set search_path = pg_catalog, public as $$
  with input as (
    select nullif(btrim(left(coalesce(p_query, ''), 200)), '') as text,
      plainto_tsquery('simple'::regconfig, left(coalesce(p_query, ''), 200)) as parsed
  ), query as (
    select text, case when numnode(parsed) > 0
      then to_tsquery('simple'::regconfig, parsed::text || ':*') else null end as term from input
  ), matches as (
    select r.id from public.recipes r cross join query q where r.is_public and r.search_document @@ q.term
    union
    select i.recipe_id from public.recipe_ingredients i cross join query q
      where to_tsvector('simple'::regconfig, i.normalized_name || ' ' || i.name) @@ q.term
    union
    select r.id from public.recipes r join public.profiles p on p.id = r.author_id cross join query q
      where r.is_public and to_tsvector('simple'::regconfig, p.display_name || ' ' || coalesce(p.handle, '')) @@ q.term
  )
  select r.* from public.recipes r cross join query q
  where r.is_public
    and exists (select 1 from public.recipe_ingredients i where i.recipe_id = r.id)
    and exists (select 1 from public.recipe_steps s where s.recipe_id = r.id and btrim(s.text) <> '')
    and (q.text is null or r.id in (select id from matches))
    and (nullif(p_cuisine, '') is null or r.classification_keys @> array[lower(btrim(p_cuisine))])
    and (nullif(p_diet, '') is null or r.diet_keys &&
      case when lower(p_diet) = 'vegetarian' then array['vegetarian','vegan'] else array[lower(btrim(p_diet))] end)
    and (coalesce(p_minutes, 0) <= 0 or (r.minutes > 0 and r.minutes <= p_minutes))
    and (nullif(p_difficulty, '') is null or lower(r.difficulty::text) = lower(p_difficulty))
    and (nullif(p_meal, '') is null or p_meal = any(r.meals))
    and not exists (select 1 from unnest(coalesce(p_ingredients, '{}')) required
      where btrim(required) <> '' and not exists (select 1 from public.recipe_ingredients i where i.recipe_id = r.id
        and to_tsvector('simple'::regconfig, i.normalized_name || ' ' || i.name) @@ plainto_tsquery('simple'::regconfig, required)))
    and (nullif(p_collection, '') is null or (p_collection = 'community' and r.source::text = 'user' and r.author_id is not null))
    and (p_before_created is null or (r.created_at, r.id) < (p_before_created, p_before_id))
  order by r.created_at desc, r.id desc
  limit greatest(1, least(coalesce(p_limit, 12), 50));
$$;
revoke all on function public.search_published_recipes from public;
grant execute on function public.search_published_recipes to anon, authenticated;
