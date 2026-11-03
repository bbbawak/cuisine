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


insert into recipes (id, title, description, cuisine, diet, minutes, servings, difficulty, tags, is_public, source)
select id::uuid, title, description, cuisine, diet, minutes, servings, difficulty::difficulty_kind, tags, true, 'seed'
from (values
  ('00000000-0000-4000-8000-000000000001', 'Spaghetti Aglio e Olio', 'Garlic and olive oil tossed with spaghetti.', 'Italian', array['Vegetarian'], 25, 4, 'Easy', array['quick','pasta']),
  ('00000000-0000-4000-8000-000000000002', 'Margherita Pizza', 'Tomato, mozzarella, and basil on a thin crust.', 'Italian', array[]::text[], 40, 4, 'Medium', array['pizza']),
  ('00000000-0000-4000-8000-000000000003', 'Pasta Primavera', 'Pasta with spring vegetables.', 'Italian', array['Vegetarian'], 30, 4, 'Easy', array['pasta','quick']),
  ('00000000-0000-4000-8000-000000000004', 'Ratatouille', 'Slow-cooked summer vegetables.', 'French', array['Vegan'], 60, 4, 'Medium', array['vegetarian']),
  ('00000000-0000-4000-8000-000000000005', 'French Onion Soup', 'Caramelized onions in broth with melted cheese.', 'French', array['Vegetarian'], 70, 4, 'Medium', array['soup']),
  ('00000000-0000-4000-8000-000000000006', 'Spanish Tortilla', 'Potato and egg omelette.', 'Spanish', array['Vegetarian','Gluten-Free'], 40, 4, 'Easy', array['eggs']),
  ('00000000-0000-4000-8000-000000000007', 'Greek Salad', 'Tomato, cucumber, olives, and feta.', 'Greek', array['Vegetarian','Gluten-Free'], 15, 4, 'Easy', array['quick']),
  ('00000000-0000-4000-8000-000000000008', 'Chicken Souvlaki', 'Grilled chicken with lemon and oregano.', 'Greek', array['High-Protein'], 35, 4, 'Easy', array['chicken']),
  ('00000000-0000-4000-8000-000000000009', 'Red Lentil Soup', 'Warm lentils with cumin.', 'Turkish', array['Vegan'], 40, 4, 'Easy', array['soup']),
  ('00000000-0000-4000-8000-000000000010', 'Chicken Tagine', 'Chicken braised with olives and lemon.', 'Moroccan', array[]::text[], 75, 4, 'Medium', array['stew']),
  ('00000000-0000-4000-8000-000000000011', 'Couscous Salad', 'Herbed couscous with vegetables.', 'Moroccan', array['Vegetarian'], 20, 4, 'Easy', array['quick']),
  ('00000000-0000-4000-8000-000000000012', 'Chana Masala', 'Chickpeas in a spiced tomato sauce.', 'Indian', array['Vegan'], 40, 4, 'Easy', array['spicy']),
  ('00000000-0000-4000-8000-000000000013', 'Vegetable Biryani', 'Spiced rice with mixed vegetables.', 'Indian', array['Vegetarian'], 55, 4, 'Medium', array['rice']),
  ('00000000-0000-4000-8000-000000000014', 'Lentil Dal', 'Everyday red lentil dal.', 'Indian', array['Vegan'], 30, 4, 'Easy', array['quick']),
  ('00000000-0000-4000-8000-000000000015', 'Green Curry', 'Coconut curry with vegetables.', 'Thai', array['Vegan'], 35, 4, 'Medium', array['spicy','curry']),
  ('00000000-0000-4000-8000-000000000016', 'Pad Thai', 'Rice noodles with tamarind and peanuts.', 'Thai', array[]::text[], 30, 4, 'Medium', array['noodles']),
  ('00000000-0000-4000-8000-000000000017', 'Vegetable Fried Rice', 'Rice with vegetables and egg.', 'Chinese', array['Vegetarian'], 20, 4, 'Easy', array['quick','rice']),
  ('00000000-0000-4000-8000-000000000018', 'Vegetable Stir-Fry', 'A hot pan of vegetables and garlic.', 'Chinese', array['Vegan'], 15, 4, 'Easy', array['quick']),
  ('00000000-0000-4000-8000-000000000019', 'Miso Soup', 'Miso, tofu, and green onion.', 'Japanese', array['Vegetarian'], 15, 4, 'Easy', array['soup']),
  ('00000000-0000-4000-8000-000000000020', 'Salmon Rice Bowl', 'Rice, salmon, and cucumber.', 'Japanese', array['High-Protein','Pescatarian'], 25, 4, 'Easy', array['fish']),
  ('00000000-0000-4000-8000-000000000021', 'Bibimbap', 'Rice with vegetables and a fried egg.', 'Korean', array['Vegetarian'], 30, 4, 'Medium', array['rice']),
  ('00000000-0000-4000-8000-000000000022', 'Kimchi Stew', 'Soft tofu stew with kimchi.', 'Korean', array[]::text[], 30, 4, 'Easy', array['spicy','soup']),
  ('00000000-0000-4000-8000-000000000023', 'Pho', 'Rice noodle soup with herbs.', 'Vietnamese', array[]::text[], 50, 4, 'Medium', array['noodles','soup']),
  ('00000000-0000-4000-8000-000000000024', 'Fresh Spring Rolls', 'Rice paper rolls with herbs and shrimp.', 'Vietnamese', array['Pescatarian'], 25, 4, 'Easy', array['quick']),
  ('00000000-0000-4000-8000-000000000025', 'Black Bean Tacos', 'Soft tacos with spiced black beans.', 'Mexican', array['Vegan'], 25, 4, 'Easy', array['quick']),
  ('00000000-0000-4000-8000-000000000026', 'Salsa Verde Chicken', 'Chicken simmered in green salsa.', 'Mexican', array['High-Protein','Gluten-Free'], 45, 4, 'Easy', array['chicken']),
  ('00000000-0000-4000-8000-000000000027', 'Feijoada', 'Black bean stew, served with rice.', 'Brazilian', array[]::text[], 90, 4, 'Hard', array['stew']),
  ('00000000-0000-4000-8000-000000000028', 'Cheese Bread', 'Warm cheese bread.', 'Brazilian', array['Vegetarian','Gluten-Free'], 35, 4, 'Medium', array['snack']),
  ('00000000-0000-4000-8000-000000000029', 'Burger Bowl', 'A burger plate without the bun.', 'American', array['High-Protein'], 25, 4, 'Easy', array['beef']),
  ('00000000-0000-4000-8000-000000000030', 'Avocado Toast', 'Toast with avocado and chili.', 'American', array['Vegetarian'], 10, 4, 'Easy', array['quick']),
  ('00000000-0000-4000-8000-000000000031', 'Jerk Chicken', 'Grilled chicken with allspice and thyme.', 'Caribbean', array[]::text[], 50, 4, 'Medium', array['spicy','chicken']),
  ('00000000-0000-4000-8000-000000000032', 'Rice and Peas', 'Coconut rice with kidney beans.', 'Caribbean', array['Vegan'], 40, 4, 'Easy', array['rice']),
  ('00000000-0000-4000-8000-000000000033', 'Peanut Stew', 'Stew with tomatoes and peanuts.', 'African', array['Vegan'], 45, 4, 'Medium', array['stew']),
  ('00000000-0000-4000-8000-000000000034', 'Ndole', 'Bitter greens cooked with groundnuts.', 'Cameroon', array[]::text[], 70, 4, 'Hard', array['greens']),
  ('00000000-0000-4000-8000-000000000035', 'Jollof Rice', 'Tomato rice cooked with peppers.', 'Nigeria', array['Vegan'], 50, 4, 'Medium', array['rice']),
  ('00000000-0000-4000-8000-000000000036', 'Egusi Soup', 'Ground melon-seed soup with greens.', 'Nigeria', array[]::text[], 60, 4, 'Hard', array['soup']),
  ('00000000-0000-4000-8000-000000000037', 'Groundnut Soup', 'Peanut soup with tomato.', 'Ghana', array['Vegan'], 50, 4, 'Medium', array['soup']),
  ('00000000-0000-4000-8000-000000000038', 'Waakye', 'Rice and beans cooked together.', 'Ghana', array['Vegan'], 55, 4, 'Medium', array['rice']),
  ('00000000-0000-4000-8000-000000000039', 'Poulet Moambe', 'Chicken in palm-nut sauce.', 'Congo', array[]::text[], 80, 4, 'Hard', array['chicken']),
  ('00000000-0000-4000-8000-000000000040', 'Griot', 'Fried pork with pikliz.', 'Haiti', array[]::text[], 70, 4, 'Medium', array['pork'])
) as t(id, title, description, cuisine, diet, minutes, servings, difficulty, tags);

insert into recipe_ingredients (id, recipe_id, position, name, normalized_name, amount, unit, optional, substitution) values
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000001', 0, 'onion', 'onion', 1, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000001', 1, 'garlic', 'garlic', 2, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000001', 2, 'tomato', 'tomato', 2, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000001', 3, 'oil', 'oil', 2, 'tbsp', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000002', 0, 'onion', 'onion', 1, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000002', 1, 'garlic', 'garlic', 2, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000002', 2, 'tomato', 'tomato', 2, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000002', 3, 'oil', 'oil', 2, 'tbsp', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000003', 0, 'onion', 'onion', 1, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000003', 1, 'garlic', 'garlic', 2, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000003', 2, 'tomato', 'tomato', 2, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000003', 3, 'oil', 'oil', 2, 'tbsp', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000004', 0, 'onion', 'onion', 1, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000004', 1, 'garlic', 'garlic', 2, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000004', 2, 'tomato', 'tomato', 2, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000004', 3, 'oil', 'oil', 2, 'tbsp', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000005', 0, 'onion', 'onion', 1, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000005', 1, 'garlic', 'garlic', 2, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000005', 2, 'tomato', 'tomato', 2, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000005', 3, 'oil', 'oil', 2, 'tbsp', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000006', 0, 'onion', 'onion', 1, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000006', 1, 'garlic', 'garlic', 2, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000006', 2, 'tomato', 'tomato', 2, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000006', 3, 'oil', 'oil', 2, 'tbsp', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000007', 0, 'onion', 'onion', 1, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000007', 1, 'garlic', 'garlic', 2, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000007', 2, 'tomato', 'tomato', 2, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000007', 3, 'oil', 'oil', 2, 'tbsp', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000008', 0, 'onion', 'onion', 1, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000008', 1, 'garlic', 'garlic', 2, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000008', 2, 'tomato', 'tomato', 2, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000008', 3, 'oil', 'oil', 2, 'tbsp', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000009', 0, 'onion', 'onion', 1, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000009', 1, 'garlic', 'garlic', 2, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000009', 2, 'tomato', 'tomato', 2, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000009', 3, 'oil', 'oil', 2, 'tbsp', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000010', 0, 'onion', 'onion', 1, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000010', 1, 'garlic', 'garlic', 2, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000010', 2, 'tomato', 'tomato', 2, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000010', 3, 'oil', 'oil', 2, 'tbsp', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000011', 0, 'onion', 'onion', 1, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000011', 1, 'garlic', 'garlic', 2, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000011', 2, 'tomato', 'tomato', 2, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000011', 3, 'oil', 'oil', 2, 'tbsp', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000012', 0, 'onion', 'onion', 1, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000012', 1, 'garlic', 'garlic', 2, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000012', 2, 'tomato', 'tomato', 2, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000012', 3, 'oil', 'oil', 2, 'tbsp', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000013', 0, 'onion', 'onion', 1, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000013', 1, 'garlic', 'garlic', 2, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000013', 2, 'tomato', 'tomato', 2, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000013', 3, 'oil', 'oil', 2, 'tbsp', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000014', 0, 'onion', 'onion', 1, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000014', 1, 'garlic', 'garlic', 2, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000014', 2, 'tomato', 'tomato', 2, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000014', 3, 'oil', 'oil', 2, 'tbsp', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000015', 0, 'onion', 'onion', 1, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000015', 1, 'garlic', 'garlic', 2, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000015', 2, 'tomato', 'tomato', 2, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000015', 3, 'oil', 'oil', 2, 'tbsp', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000016', 0, 'onion', 'onion', 1, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000016', 1, 'garlic', 'garlic', 2, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000016', 2, 'tomato', 'tomato', 2, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000016', 3, 'oil', 'oil', 2, 'tbsp', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000017', 0, 'onion', 'onion', 1, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000017', 1, 'garlic', 'garlic', 2, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000017', 2, 'tomato', 'tomato', 2, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000017', 3, 'oil', 'oil', 2, 'tbsp', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000018', 0, 'onion', 'onion', 1, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000018', 1, 'garlic', 'garlic', 2, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000018', 2, 'tomato', 'tomato', 2, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000018', 3, 'oil', 'oil', 2, 'tbsp', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000019', 0, 'onion', 'onion', 1, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000019', 1, 'garlic', 'garlic', 2, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000019', 2, 'tomato', 'tomato', 2, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000019', 3, 'oil', 'oil', 2, 'tbsp', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000020', 0, 'onion', 'onion', 1, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000020', 1, 'garlic', 'garlic', 2, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000020', 2, 'tomato', 'tomato', 2, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000020', 3, 'oil', 'oil', 2, 'tbsp', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000021', 0, 'onion', 'onion', 1, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000021', 1, 'garlic', 'garlic', 2, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000021', 2, 'tomato', 'tomato', 2, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000021', 3, 'oil', 'oil', 2, 'tbsp', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000022', 0, 'onion', 'onion', 1, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000022', 1, 'garlic', 'garlic', 2, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000022', 2, 'tomato', 'tomato', 2, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000022', 3, 'oil', 'oil', 2, 'tbsp', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000023', 0, 'onion', 'onion', 1, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000023', 1, 'garlic', 'garlic', 2, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000023', 2, 'tomato', 'tomato', 2, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000023', 3, 'oil', 'oil', 2, 'tbsp', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000024', 0, 'onion', 'onion', 1, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000024', 1, 'garlic', 'garlic', 2, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000024', 2, 'tomato', 'tomato', 2, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000024', 3, 'oil', 'oil', 2, 'tbsp', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000025', 0, 'onion', 'onion', 1, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000025', 1, 'garlic', 'garlic', 2, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000025', 2, 'tomato', 'tomato', 2, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000025', 3, 'oil', 'oil', 2, 'tbsp', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000026', 0, 'onion', 'onion', 1, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000026', 1, 'garlic', 'garlic', 2, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000026', 2, 'tomato', 'tomato', 2, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000026', 3, 'oil', 'oil', 2, 'tbsp', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000027', 0, 'onion', 'onion', 1, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000027', 1, 'garlic', 'garlic', 2, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000027', 2, 'tomato', 'tomato', 2, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000027', 3, 'oil', 'oil', 2, 'tbsp', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000028', 0, 'onion', 'onion', 1, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000028', 1, 'garlic', 'garlic', 2, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000028', 2, 'tomato', 'tomato', 2, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000028', 3, 'oil', 'oil', 2, 'tbsp', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000029', 0, 'onion', 'onion', 1, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000029', 1, 'garlic', 'garlic', 2, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000029', 2, 'tomato', 'tomato', 2, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000029', 3, 'oil', 'oil', 2, 'tbsp', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000030', 0, 'onion', 'onion', 1, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000030', 1, 'garlic', 'garlic', 2, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000030', 2, 'tomato', 'tomato', 2, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000030', 3, 'oil', 'oil', 2, 'tbsp', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000031', 0, 'onion', 'onion', 1, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000031', 1, 'garlic', 'garlic', 2, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000031', 2, 'tomato', 'tomato', 2, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000031', 3, 'oil', 'oil', 2, 'tbsp', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000032', 0, 'onion', 'onion', 1, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000032', 1, 'garlic', 'garlic', 2, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000032', 2, 'tomato', 'tomato', 2, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000032', 3, 'oil', 'oil', 2, 'tbsp', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000033', 0, 'onion', 'onion', 1, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000033', 1, 'garlic', 'garlic', 2, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000033', 2, 'tomato', 'tomato', 2, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000033', 3, 'oil', 'oil', 2, 'tbsp', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000034', 0, 'onion', 'onion', 1, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000034', 1, 'garlic', 'garlic', 2, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000034', 2, 'tomato', 'tomato', 2, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000034', 3, 'oil', 'oil', 2, 'tbsp', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000035', 0, 'onion', 'onion', 1, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000035', 1, 'garlic', 'garlic', 2, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000035', 2, 'tomato', 'tomato', 2, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000035', 3, 'oil', 'oil', 2, 'tbsp', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000036', 0, 'onion', 'onion', 1, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000036', 1, 'garlic', 'garlic', 2, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000036', 2, 'tomato', 'tomato', 2, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000036', 3, 'oil', 'oil', 2, 'tbsp', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000037', 0, 'onion', 'onion', 1, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000037', 1, 'garlic', 'garlic', 2, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000037', 2, 'tomato', 'tomato', 2, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000037', 3, 'oil', 'oil', 2, 'tbsp', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000038', 0, 'onion', 'onion', 1, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000038', 1, 'garlic', 'garlic', 2, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000038', 2, 'tomato', 'tomato', 2, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000038', 3, 'oil', 'oil', 2, 'tbsp', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000039', 0, 'onion', 'onion', 1, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000039', 1, 'garlic', 'garlic', 2, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000039', 2, 'tomato', 'tomato', 2, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000039', 3, 'oil', 'oil', 2, 'tbsp', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000040', 0, 'onion', 'onion', 1, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000040', 1, 'garlic', 'garlic', 2, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000040', 2, 'tomato', 'tomato', 2, 'pcs', false, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000040', 3, 'oil', 'oil', 2, 'tbsp', false, null);

insert into recipe_steps (id, recipe_id, position, text, image_url, timer_seconds) values
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000001', 0, 'Prep the onion, garlic, and tomato.', null, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000001', 1, 'Cook everything gently until it smells ready.', null, 600),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000001', 2, 'Taste, then serve Spaghetti Aglio e Olio.', null, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000002', 0, 'Prep the onion, garlic, and tomato.', null, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000002', 1, 'Cook everything gently until it smells ready.', null, 600),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000002', 2, 'Taste, then serve Margherita Pizza.', null, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000003', 0, 'Prep the onion, garlic, and tomato.', null, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000003', 1, 'Cook everything gently until it smells ready.', null, 600),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000003', 2, 'Taste, then serve Pasta Primavera.', null, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000004', 0, 'Prep the onion, garlic, and tomato.', null, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000004', 1, 'Cook everything gently until it smells ready.', null, 600),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000004', 2, 'Taste, then serve Ratatouille.', null, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000005', 0, 'Prep the onion, garlic, and tomato.', null, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000005', 1, 'Cook everything gently until it smells ready.', null, 600),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000005', 2, 'Taste, then serve French Onion Soup.', null, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000006', 0, 'Prep the onion, garlic, and tomato.', null, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000006', 1, 'Cook everything gently until it smells ready.', null, 600),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000006', 2, 'Taste, then serve Spanish Tortilla.', null, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000007', 0, 'Prep the onion, garlic, and tomato.', null, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000007', 1, 'Cook everything gently until it smells ready.', null, 600),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000007', 2, 'Taste, then serve Greek Salad.', null, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000008', 0, 'Prep the onion, garlic, and tomato.', null, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000008', 1, 'Cook everything gently until it smells ready.', null, 600),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000008', 2, 'Taste, then serve Chicken Souvlaki.', null, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000009', 0, 'Prep the onion, garlic, and tomato.', null, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000009', 1, 'Cook everything gently until it smells ready.', null, 600),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000009', 2, 'Taste, then serve Red Lentil Soup.', null, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000010', 0, 'Prep the onion, garlic, and tomato.', null, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000010', 1, 'Cook everything gently until it smells ready.', null, 600),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000010', 2, 'Taste, then serve Chicken Tagine.', null, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000011', 0, 'Prep the onion, garlic, and tomato.', null, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000011', 1, 'Cook everything gently until it smells ready.', null, 600),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000011', 2, 'Taste, then serve Couscous Salad.', null, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000012', 0, 'Prep the onion, garlic, and tomato.', null, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000012', 1, 'Cook everything gently until it smells ready.', null, 600),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000012', 2, 'Taste, then serve Chana Masala.', null, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000013', 0, 'Prep the onion, garlic, and tomato.', null, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000013', 1, 'Cook everything gently until it smells ready.', null, 600),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000013', 2, 'Taste, then serve Vegetable Biryani.', null, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000014', 0, 'Prep the onion, garlic, and tomato.', null, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000014', 1, 'Cook everything gently until it smells ready.', null, 600),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000014', 2, 'Taste, then serve Lentil Dal.', null, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000015', 0, 'Prep the onion, garlic, and tomato.', null, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000015', 1, 'Cook everything gently until it smells ready.', null, 600),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000015', 2, 'Taste, then serve Green Curry.', null, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000016', 0, 'Prep the onion, garlic, and tomato.', null, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000016', 1, 'Cook everything gently until it smells ready.', null, 600),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000016', 2, 'Taste, then serve Pad Thai.', null, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000017', 0, 'Prep the onion, garlic, and tomato.', null, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000017', 1, 'Cook everything gently until it smells ready.', null, 600),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000017', 2, 'Taste, then serve Vegetable Fried Rice.', null, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000018', 0, 'Prep the onion, garlic, and tomato.', null, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000018', 1, 'Cook everything gently until it smells ready.', null, 600),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000018', 2, 'Taste, then serve Vegetable Stir-Fry.', null, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000019', 0, 'Prep the onion, garlic, and tomato.', null, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000019', 1, 'Cook everything gently until it smells ready.', null, 600),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000019', 2, 'Taste, then serve Miso Soup.', null, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000020', 0, 'Prep the onion, garlic, and tomato.', null, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000020', 1, 'Cook everything gently until it smells ready.', null, 600),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000020', 2, 'Taste, then serve Salmon Rice Bowl.', null, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000021', 0, 'Prep the onion, garlic, and tomato.', null, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000021', 1, 'Cook everything gently until it smells ready.', null, 600),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000021', 2, 'Taste, then serve Bibimbap.', null, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000022', 0, 'Prep the onion, garlic, and tomato.', null, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000022', 1, 'Cook everything gently until it smells ready.', null, 600),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000022', 2, 'Taste, then serve Kimchi Stew.', null, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000023', 0, 'Prep the onion, garlic, and tomato.', null, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000023', 1, 'Cook everything gently until it smells ready.', null, 600),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000023', 2, 'Taste, then serve Pho.', null, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000024', 0, 'Prep the onion, garlic, and tomato.', null, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000024', 1, 'Cook everything gently until it smells ready.', null, 600),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000024', 2, 'Taste, then serve Fresh Spring Rolls.', null, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000025', 0, 'Prep the onion, garlic, and tomato.', null, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000025', 1, 'Cook everything gently until it smells ready.', null, 600),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000025', 2, 'Taste, then serve Black Bean Tacos.', null, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000026', 0, 'Prep the onion, garlic, and tomato.', null, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000026', 1, 'Cook everything gently until it smells ready.', null, 600),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000026', 2, 'Taste, then serve Salsa Verde Chicken.', null, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000027', 0, 'Prep the onion, garlic, and tomato.', null, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000027', 1, 'Cook everything gently until it smells ready.', null, 600),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000027', 2, 'Taste, then serve Feijoada.', null, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000028', 0, 'Prep the onion, garlic, and tomato.', null, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000028', 1, 'Cook everything gently until it smells ready.', null, 600),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000028', 2, 'Taste, then serve Cheese Bread.', null, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000029', 0, 'Prep the onion, garlic, and tomato.', null, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000029', 1, 'Cook everything gently until it smells ready.', null, 600),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000029', 2, 'Taste, then serve Burger Bowl.', null, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000030', 0, 'Prep the onion, garlic, and tomato.', null, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000030', 1, 'Cook everything gently until it smells ready.', null, 600),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000030', 2, 'Taste, then serve Avocado Toast.', null, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000031', 0, 'Prep the onion, garlic, and tomato.', null, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000031', 1, 'Cook everything gently until it smells ready.', null, 600),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000031', 2, 'Taste, then serve Jerk Chicken.', null, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000032', 0, 'Prep the onion, garlic, and tomato.', null, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000032', 1, 'Cook everything gently until it smells ready.', null, 600),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000032', 2, 'Taste, then serve Rice and Peas.', null, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000033', 0, 'Prep the onion, garlic, and tomato.', null, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000033', 1, 'Cook everything gently until it smells ready.', null, 600),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000033', 2, 'Taste, then serve Peanut Stew.', null, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000034', 0, 'Prep the onion, garlic, and tomato.', null, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000034', 1, 'Cook everything gently until it smells ready.', null, 600),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000034', 2, 'Taste, then serve Ndole.', null, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000035', 0, 'Prep the onion, garlic, and tomato.', null, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000035', 1, 'Cook everything gently until it smells ready.', null, 600),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000035', 2, 'Taste, then serve Jollof Rice.', null, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000036', 0, 'Prep the onion, garlic, and tomato.', null, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000036', 1, 'Cook everything gently until it smells ready.', null, 600),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000036', 2, 'Taste, then serve Egusi Soup.', null, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000037', 0, 'Prep the onion, garlic, and tomato.', null, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000037', 1, 'Cook everything gently until it smells ready.', null, 600),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000037', 2, 'Taste, then serve Groundnut Soup.', null, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000038', 0, 'Prep the onion, garlic, and tomato.', null, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000038', 1, 'Cook everything gently until it smells ready.', null, 600),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000038', 2, 'Taste, then serve Waakye.', null, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000039', 0, 'Prep the onion, garlic, and tomato.', null, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000039', 1, 'Cook everything gently until it smells ready.', null, 600),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000039', 2, 'Taste, then serve Poulet Moambe.', null, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000040', 0, 'Prep the onion, garlic, and tomato.', null, null),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000040', 1, 'Cook everything gently until it smells ready.', null, 600),
  (gen_random_uuid(), '00000000-0000-4000-8000-000000000040', 2, 'Taste, then serve Griot.', null, null);

insert into challenges (id, title, description, starts_on, ends_on, reward_badge, reward_points, difficulty, rule) values
  ('10000000-0000-4000-8000-000000000001', '7-Day Vegan Challenge', 'Plant-based for a week.', current_date, current_date + 7, 'Vegan Chef Badge', 0, 'Easy', '{"kind":"diet","diet":"Vegan","days":7}'),
  ('10000000-0000-4000-8000-000000000002', 'Global Cuisine Tour', 'A dish from a different country each day for 5 days.', current_date, current_date + 5, 'World Traveler Badge', 0, 'Medium', '{"kind":"cuisines","days":5}'),
  ('10000000-0000-4000-8000-000000000003', 'Smoothie Marathon', 'Create and share smoothies.', current_date, current_date + 14, 'Blender Master Badge', 0, 'Easy', '{"kind":"smoothies"}'),
  ('10000000-0000-4000-8000-000000000004', 'Weekend Pasta Master', 'Pasta from scratch.', current_date, current_date + 2, null, 500, 'Medium', '{"kind":"tag","tag":"pasta"}'),
  ('10000000-0000-4000-8000-000000000005', 'Duet Challenge', 'Cook on camera with a friend.', current_date, current_date + 14, 'Duet Star Badge', 0, 'Medium', '{"kind":"duet"}');

insert into badges (id, name, description, icon, target) values
  ('20000000-0000-4000-8000-000000000001', 'Rising Star', '10,000 followers', 'star', 10000),
  ('20000000-0000-4000-8000-000000000002', 'Recipe Maven', '50 recipes', 'book', 50),
  ('20000000-0000-4000-8000-000000000003', 'Healthy Eating', '25 recipes under 500 calories', 'heart', 25),
  ('20000000-0000-4000-8000-000000000004', 'Global Tastes', 'Recipes from 10 cuisines', 'globe', 10),
  ('20000000-0000-4000-8000-000000000005', 'Plant Power', '100 vegan recipes', 'leaf', 100),
  ('20000000-0000-4000-8000-000000000006', 'Influencer', '25,000 followers', 'megaphone', 25000),
  ('20000000-0000-4000-8000-000000000007', 'Quick Meals', '50 recipes under 30 minutes', 'clock', 50),
  ('20000000-0000-4000-8000-000000000008', 'Noodle Master', '25 noodle recipes', 'noodles', 25),
  ('20000000-0000-4000-8000-000000000009', 'Spice King', '30 spicy recipes', 'flame', 30),
  ('20000000-0000-4000-8000-00000000000a', 'Umami Expert', '50 savory recipes', 'bowl', 50),
  ('20000000-0000-4000-8000-00000000000b', 'Video Star', '20 recipe videos over 10,000 views', 'video', 20),
  ('20000000-0000-4000-8000-00000000000c', 'Master Chef', 'Unlock every other badge', 'crown', 11);

insert into groups (id, name, description, tags) values
  ('30000000-0000-4000-8000-000000000001', 'Neighborhood Cooks', 'Cooks sharing seasonal meals nearby.', array['local','seasonal','sustainable']),
  ('30000000-0000-4000-8000-000000000002', 'Pasta Club', 'From dough to sauce, together.', array['italian','pasta','techniques']);

insert into events (id, group_id, title, starts_at, location) values
  ('40000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', 'Saturday market cookout', now() + interval '7 days', 'City market'),
  ('40000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000002', 'Fresh pasta night', now() + interval '10 days', 'Community kitchen');
