-- ChefBuddy v1 schema. Run in the Supabase SQL editor or with the Supabase CLI.

create extension if not exists pgcrypto;

create type unit_kind as enum ('g','kg','ml','l','cup','tsp','tbsp','oz','lb','pcs','bunch','package');
create type pantry_category as enum ('produce','meat_seafood','dairy_eggs','bakery','canned','dry_goods','frozen','condiments','spices','snacks','beverages','other');
create type kitchen_location as enum ('pantry','fridge');
create type difficulty_kind as enum ('Easy','Medium','Hard');
create type recipe_source as enum ('user','ai','seed');
create type notification_kind as enum ('like','comment','follow','live','challenge','expiry');
create type chef_voice as enum ('Nala','Marco','Grandma Rose');
create type skill_kind as enum ('Beginner','Home cook','Confident');
create type live_role as enum ('host','participant','viewer');
create type folder_icon as enum ('fast_food','pizza','cafe','ice_cream','nutrition','chef_hat','pot','fork_knife','apple','cupcake','bread','noodles','egg','carrot','fish','steak','chicken','croissant','turkey','wine','bowl','cookie','rice','hamburger','sausage');

create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '',
  handle text unique,
  bio text,
  avatar_url text,
  created_at timestamptz not null default now()
);

create table follows (
  follower_id uuid not null references profiles(id) on delete cascade,
  followee_id uuid not null references profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, followee_id),
  check (follower_id <> followee_id)
);

create table pantry_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  name text not null,
  normalized_name text not null,
  quantity numeric not null check (quantity >= 0),
  unit unit_kind not null,
  category pantry_category not null default 'other',
  location kitchen_location not null default 'pantry',
  expires_on date,
  used_up_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table recipes (
  id uuid primary key default gen_random_uuid(),
  author_id uuid references profiles(id) on delete set null,
  title text not null,
  description text not null default '',
  image_url text,
  cuisine text,
  diet text[] not null default '{}',
  minutes int not null check (minutes >= 0),
  servings int not null check (servings > 0),
  difficulty difficulty_kind not null default 'Easy',
  tags text[] not null default '{}',
  is_public boolean not null default false,
  source recipe_source not null default 'user',
  nutrition jsonb,
  created_at timestamptz not null default now()
);

create table recipe_ingredients (
  id uuid primary key default gen_random_uuid(),
  recipe_id uuid not null references recipes(id) on delete cascade,
  position int not null,
  name text not null,
  normalized_name text not null,
  amount numeric,
  unit unit_kind,
  optional boolean not null default false,
  substitution text
);

create table recipe_steps (
  id uuid primary key default gen_random_uuid(),
  recipe_id uuid not null references recipes(id) on delete cascade,
  position int not null,
  text text not null,
  image_url text,
  timer_seconds int
);

create table recipe_tips (
  id uuid primary key default gen_random_uuid(),
  recipe_id uuid not null references recipes(id) on delete cascade,
  text text not null
);

create table likes (
  user_id uuid not null references profiles(id) on delete cascade,
  recipe_id uuid not null references recipes(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, recipe_id)
);
create table saves (
  user_id uuid not null references profiles(id) on delete cascade,
  recipe_id uuid not null references recipes(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, recipe_id)
);
create table ratings (
  user_id uuid not null references profiles(id) on delete cascade,
  recipe_id uuid not null references recipes(id) on delete cascade,
  stars int not null check (stars between 1 and 5),
  primary key (user_id, recipe_id)
);
create table comments (
  id uuid primary key default gen_random_uuid(),
  recipe_id uuid not null references recipes(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now()
);

create table folders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  name text not null,
  icon folder_icon not null default 'chef_hat',
  color text not null default 'brand_orange',
  created_at timestamptz not null default now()
);
create table folder_recipes (
  folder_id uuid not null references folders(id) on delete cascade,
  recipe_id uuid not null references recipes(id) on delete cascade,
  position int not null default 0,
  primary key (folder_id, recipe_id)
);

create table cook_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  recipe_id uuid not null references recipes(id) on delete cascade,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  step_notes jsonb not null default '{}',
  tip_note_ids uuid[] not null default '{}'
);
create table cook_events (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null unique references cook_sessions(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  changes jsonb not null,
  undone_at timestamptz,
  created_at timestamptz not null default now()
);

create table challenges (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text not null,
  image_url text,
  starts_on date,
  ends_on date,
  reward_badge text,
  reward_points int not null default 0,
  difficulty difficulty_kind,
  rule jsonb not null default '{}',
  created_by uuid references profiles(id) on delete set null
);
create table challenge_members (
  challenge_id uuid not null references challenges(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  joined_at timestamptz not null default now(),
  progress int not null default 0,
  completed_at timestamptz,
  primary key (challenge_id, user_id)
);

create table groups (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text not null default '',
  tags text[] not null default '{}',
  image_url text
);
create table group_members (
  group_id uuid not null references groups(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  primary key (group_id, user_id)
);
create table events (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references groups(id) on delete cascade,
  title text not null,
  starts_at timestamptz not null,
  location text
);
create table event_rsvps (
  event_id uuid not null references events(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  primary key (event_id, user_id)
);

create table badges (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  description text not null,
  icon text not null,
  target int
);
create table user_badges (
  user_id uuid not null references profiles(id) on delete cascade,
  badge_id uuid not null references badges(id) on delete cascade,
  progress int not null default 0,
  unlocked_at timestamptz,
  primary key (user_id, badge_id)
);
create table scores (
  user_id uuid not null references profiles(id) on delete cascade,
  week_start date not null,
  points int not null default 0,
  primary key (user_id, week_start)
);

create table notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  type notification_kind not null,
  title text not null,
  body text not null,
  target jsonb,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create table chef_memory (
  user_id uuid primary key references profiles(id) on delete cascade,
  voice chef_voice not null default 'Nala',
  allergies text[] not null default '{}',
  dislikes text[] not null default '{}',
  skill skill_kind not null default 'Home cook',
  updated_at timestamptz not null default now()
);
create table meal_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  goals text,
  days int not null check (days between 1 and 14),
  preferences text,
  plan jsonb not null,
  to_buy jsonb,
  created_at timestamptz not null default now()
);
create table mystery_cache (
  user_id uuid not null references profiles(id) on delete cascade,
  ingredients_hash text not null,
  diet text not null default '',
  recipe_id uuid not null references recipes(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, ingredients_hash, diet)
);
create table live_sessions (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null references profiles(id) on delete cascade,
  recipe_id uuid not null references recipes(id) on delete cascade,
  livekit_room text not null,
  current_step int not null default 0,
  timer jsonb,
  status text not null default 'live',
  started_at timestamptz not null default now()
);
create table live_members (
  session_id uuid not null references live_sessions(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  role live_role not null,
  primary key (session_id, user_id)
);
create table live_comments (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references live_sessions(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now()
);

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', split_part(coalesce(new.email, 'cook'), '@', 1)));
  insert into chef_memory (user_id) values (new.id);
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.notify_like()
returns trigger language plpgsql security definer set search_path = public as $$
declare owner uuid;
begin
  select author_id into owner from recipes where id = new.recipe_id;
  if owner is not null and owner <> new.user_id then
    insert into notifications (user_id, type, title, body, target)
    values (owner, 'like', 'New like', 'Someone liked your recipe.', jsonb_build_object('recipe_id', new.recipe_id));
  end if;
  return new;
end;
$$;
create trigger likes_notify after insert on likes for each row execute function public.notify_like();

create or replace function public.notify_comment()
returns trigger language plpgsql security definer set search_path = public as $$
declare owner uuid;
begin
  select author_id into owner from recipes where id = new.recipe_id;
  if owner is not null and owner <> new.user_id then
    insert into notifications (user_id, type, title, body, target)
    values (owner, 'comment', 'New comment', left(new.body, 140), jsonb_build_object('recipe_id', new.recipe_id));
  end if;
  return new;
end;
$$;
create trigger comments_notify after insert on comments for each row execute function public.notify_comment();

create or replace function public.notify_follow()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into notifications (user_id, type, title, body, target)
  values (new.followee_id, 'follow', 'New follower', 'Someone followed you.', jsonb_build_object('user_id', new.follower_id));
  return new;
end;
$$;
create trigger follows_notify after insert on follows for each row execute function public.notify_follow();

create or replace function public.notify_live_tag()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.role = 'participant' then
    insert into notifications (user_id, type, title, body, target)
    values (new.user_id, 'live', 'You were tagged', 'A friend tagged you to cook along.', jsonb_build_object('session_id', new.session_id));
  end if;
  return new;
end;
$$;
create trigger live_tag_notify after insert on live_members for each row execute function public.notify_live_tag();

create or replace function public.notify_challenge_progress()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.progress is distinct from old.progress then
    insert into notifications (user_id, type, title, body, target)
    values (new.user_id, 'challenge', 'Challenge update', 'Your challenge progress moved forward.', jsonb_build_object('challenge_id', new.challenge_id));
  end if;
  return new;
end;
$$;
create trigger challenge_progress_notify after update on challenge_members for each row execute function public.notify_challenge_progress();

alter table profiles enable row level security;
alter table follows enable row level security;
alter table pantry_items enable row level security;
alter table recipes enable row level security;
alter table recipe_ingredients enable row level security;
alter table recipe_steps enable row level security;
alter table recipe_tips enable row level security;
alter table likes enable row level security;
alter table saves enable row level security;
alter table ratings enable row level security;
alter table comments enable row level security;
alter table folders enable row level security;
alter table folder_recipes enable row level security;
alter table cook_sessions enable row level security;
alter table cook_events enable row level security;
alter table challenges enable row level security;
alter table challenge_members enable row level security;
alter table groups enable row level security;
alter table group_members enable row level security;
alter table events enable row level security;
alter table event_rsvps enable row level security;
alter table badges enable row level security;
alter table user_badges enable row level security;
alter table scores enable row level security;
alter table notifications enable row level security;
alter table chef_memory enable row level security;
alter table meal_plans enable row level security;
alter table mystery_cache enable row level security;
alter table live_sessions enable row level security;
alter table live_members enable row level security;
alter table live_comments enable row level security;

create policy profiles_read on profiles for select using (true);
create policy profiles_update on profiles for update using (id = auth.uid()) with check (id = auth.uid());
create policy profiles_insert on profiles for insert with check (id = auth.uid());

create policy follows_read on follows for select using (true);
create policy follows_write on follows for insert with check (follower_id = auth.uid());
create policy follows_delete on follows for delete using (follower_id = auth.uid());

create policy pantry_all on pantry_items for all using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy recipes_read on recipes for select using (is_public or author_id = auth.uid());
create policy recipes_insert on recipes for insert with check (author_id = auth.uid());
create policy recipes_update on recipes for update using (author_id = auth.uid()) with check (author_id = auth.uid());
create policy recipes_delete on recipes for delete using (author_id = auth.uid());

create policy ingredients_read on recipe_ingredients for select using (
  exists (select 1 from recipes r where r.id = recipe_id and (r.is_public or r.author_id = auth.uid()))
);
create policy ingredients_write on recipe_ingredients for all using (
  exists (select 1 from recipes r where r.id = recipe_id and r.author_id = auth.uid())
) with check (
  exists (select 1 from recipes r where r.id = recipe_id and r.author_id = auth.uid())
);
create policy steps_read on recipe_steps for select using (
  exists (select 1 from recipes r where r.id = recipe_id and (r.is_public or r.author_id = auth.uid()))
);
create policy steps_write on recipe_steps for all using (
  exists (select 1 from recipes r where r.id = recipe_id and r.author_id = auth.uid())
) with check (
  exists (select 1 from recipes r where r.id = recipe_id and r.author_id = auth.uid())
);
create policy tips_read on recipe_tips for select using (
  exists (select 1 from recipes r where r.id = recipe_id and (r.is_public or r.author_id = auth.uid()))
);
create policy tips_write on recipe_tips for all using (
  exists (select 1 from recipes r where r.id = recipe_id and r.author_id = auth.uid())
) with check (
  exists (select 1 from recipes r where r.id = recipe_id and r.author_id = auth.uid())
);

create policy likes_read on likes for select using (true);
create policy likes_write on likes for insert with check (user_id = auth.uid());
create policy likes_delete on likes for delete using (user_id = auth.uid());
create policy saves_read on saves for select using (user_id = auth.uid());
create policy saves_write on saves for insert with check (user_id = auth.uid());
create policy saves_delete on saves for delete using (user_id = auth.uid());
create policy ratings_read on ratings for select using (true);
create policy ratings_write on ratings for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy comments_read on comments for select using (true);
create policy comments_write on comments for insert with check (user_id = auth.uid());
create policy comments_delete on comments for delete using (user_id = auth.uid());

create policy folders_all on folders for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy folder_recipes_all on folder_recipes for all using (
  exists (select 1 from folders f where f.id = folder_id and f.user_id = auth.uid())
) with check (
  exists (select 1 from folders f where f.id = folder_id and f.user_id = auth.uid())
);

create policy sessions_all on cook_sessions for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy cook_events_all on cook_events for all using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy challenges_read on challenges for select using (true);
create policy challenges_insert on challenges for insert with check (created_by = auth.uid());
create policy members_read on challenge_members for select using (true);
create policy members_write on challenge_members for insert with check (user_id = auth.uid());
create policy members_update on challenge_members for update using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy groups_read on groups for select using (true);
create policy group_members_read on group_members for select using (true);
create policy group_members_write on group_members for insert with check (user_id = auth.uid());
create policy group_members_delete on group_members for delete using (user_id = auth.uid());
create policy events_read on events for select using (true);
create policy rsvps_read on event_rsvps for select using (true);
create policy rsvps_write on event_rsvps for insert with check (user_id = auth.uid());
create policy rsvps_delete on event_rsvps for delete using (user_id = auth.uid());

create policy badges_read on badges for select using (true);
create policy user_badges_read on user_badges for select using (true);
create policy scores_read on scores for select using (true);

create policy notifications_read on notifications for select using (user_id = auth.uid());
create policy notifications_update on notifications for update using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy memory_all on chef_memory for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy plans_all on meal_plans for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy mystery_all on mystery_cache for all using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy live_read on live_sessions for select using (true);
create policy live_insert on live_sessions for insert with check (host_id = auth.uid());
create policy live_update on live_sessions for update using (host_id = auth.uid()) with check (host_id = auth.uid());
create policy live_members_read on live_members for select using (true);
create policy live_members_write on live_members for insert with check (user_id = auth.uid());
create policy live_comments_read on live_comments for select using (true);
create policy live_comments_write on live_comments for insert with check (user_id = auth.uid());

insert into storage.buckets (id, name, public)
values ('photos', 'photos', false)
on conflict (id) do nothing;

create policy photos_own on storage.objects for all
  using (bucket_id = 'photos' and auth.uid()::text = (storage.foldername(name))[1])
  with check (bucket_id = 'photos' and auth.uid()::text = (storage.foldername(name))[1]);
