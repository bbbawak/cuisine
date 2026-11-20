# Cuisine audit coverage ledger

**Environment:** chefbuddy-gamma.vercel.app (production alias; **writes treated read-only**). Local Expo on :19007 currently returns Error page — BLOCKED for write QA until restarted.
**Devices:** desktop browser (Cursor IDE browser). Mobile emulation: NOT RUN yet.
**Started:** 2026-11-18

## Living totals

| Metric | Count |
|---|---|
| Routes discovered | 87 |
| Routes audited (mount at least) | 0 |
| Controls discovered | seeding |
| Controls tested | 0 |
| Fixes verified | 0 |
| Blockers | 1 (local web Error; prod writes) |

## Route inventory

| Route | File | Mount status |
|---|---|---|
| `/sign-in` | `app/(auth)/sign-in.tsx` | NOT RUN |
| `/challenges/[id]` | `app/(tabs)/challenges/[id].tsx` | NOT RUN |
| `/challenges/achievements` | `app/(tabs)/challenges/achievements.tsx` | NOT RUN |
| `/challenges/create` | `app/(tabs)/challenges/create.tsx` | NOT RUN |
| `/challenges/duet` | `app/(tabs)/challenges/duet.tsx` | NOT RUN |
| `/challenges/events` | `app/(tabs)/challenges/events.tsx` | NOT RUN |
| `/challenges/feed` | `app/(tabs)/challenges/feed.tsx` | NOT RUN |
| `/challenges/groups` | `app/(tabs)/challenges/groups.tsx` | NOT RUN |
| `/challenges` | `app/(tabs)/challenges/index.tsx` | NOT RUN |
| `/cookbook/add-recipe` | `app/(tabs)/cookbook/add-recipe.tsx` | NOT RUN |
| `/cookbook/ai-recipe` | `app/(tabs)/cookbook/ai-recipe.tsx` | NOT RUN |
| `/cookbook/collections` | `app/(tabs)/cookbook/collections.tsx` | NOT RUN |
| `/cookbook/create` | `app/(tabs)/cookbook/create.tsx` | NOT RUN |
| `/cookbook/edit/[id]` | `app/(tabs)/cookbook/edit/[id].tsx` | NOT RUN |
| `/cookbook/folder/[id]` | `app/(tabs)/cookbook/folder/[id].tsx` | NOT RUN |
| `/cookbook` | `app/(tabs)/cookbook/index.tsx` | NOT RUN |
| `/cookbook/shopping` | `app/(tabs)/cookbook/shopping.tsx` | NOT RUN |
| `/explore` | `app/(tabs)/explore/index.tsx` | NOT RUN |
| `/explore/kitchen` | `app/(tabs)/explore/kitchen.tsx` | NOT RUN |
| `/explore/nutrition/[id]` | `app/(tabs)/explore/nutrition/[id].tsx` | NOT RUN |
| `/explore/pantry-update` | `app/(tabs)/explore/pantry-update.tsx` | NOT RUN |
| `/explore/recipe/[id]` | `app/(tabs)/explore/recipe/[id].tsx` | NOT RUN |
| `/explore/story` | `app/(tabs)/explore/story.tsx` | NOT RUN |
| `/home/ask` | `app/(tabs)/home/ask.tsx` | NOT RUN |
| `/home/assistant` | `app/(tabs)/home/assistant.tsx` | NOT RUN |
| `/home/atlas` | `app/(tabs)/home/atlas.tsx` | NOT RUN |
| `/home/celebration` | `app/(tabs)/home/celebration.tsx` | NOT RUN |
| `/home/chef` | `app/(tabs)/home/chef.tsx` | NOT RUN |
| `/home/cook-with` | `app/(tabs)/home/cook-with.tsx` | NOT RUN |
| `/home/cook` | `app/(tabs)/home/cook.tsx` | NOT RUN |
| `/home/cuisines` | `app/(tabs)/home/cuisines.tsx` | NOT RUN |
| `/home/discover` | `app/(tabs)/home/discover.tsx` | NOT RUN |
| `/home/dish/[id]` | `app/(tabs)/home/dish/[id].tsx` | NOT RUN |
| `/home/dishes` | `app/(tabs)/home/dishes.tsx` | NOT RUN |
| `/home/filters` | `app/(tabs)/home/filters.tsx` | NOT RUN |
| `/home` | `app/(tabs)/home/index.tsx` | NOT RUN |
| `/home/ingredients-discovery` | `app/(tabs)/home/ingredients-discovery.tsx` | NOT RUN |
| `/home/ingredients` | `app/(tabs)/home/ingredients.tsx` | NOT RUN |
| `/home/meal-plan` | `app/(tabs)/home/meal-plan.tsx` | NOT RUN |
| `/home/meal` | `app/(tabs)/home/meal.tsx` | NOT RUN |
| `/home/mystery-box` | `app/(tabs)/home/mystery-box.tsx` | NOT RUN |
| `/home/notifications` | `app/(tabs)/home/notifications.tsx` | NOT RUN |
| `/home/occasions` | `app/(tabs)/home/occasions.tsx` | NOT RUN |
| `/home/pantry` | `app/(tabs)/home/pantry.tsx` | NOT RUN |
| `/home/prep` | `app/(tabs)/home/prep.tsx` | NOT RUN |
| `/home/preparing` | `app/(tabs)/home/preparing.tsx` | NOT RUN |
| `/home/recipe/[id]` | `app/(tabs)/home/recipe/[id].tsx` | NOT RUN |
| `/home/results` | `app/(tabs)/home/results.tsx` | NOT RUN |
| `/home/search` | `app/(tabs)/home/search.tsx` | NOT RUN |
| `/home/smoothie` | `app/(tabs)/home/smoothie.tsx` | NOT RUN |
| `/home/spin` | `app/(tabs)/home/spin.tsx` | NOT RUN |
| `/home/start-cook` | `app/(tabs)/home/start-cook.tsx` | NOT RUN |
| `/home/tips` | `app/(tabs)/home/tips.tsx` | NOT RUN |
| `/home/want` | `app/(tabs)/home/want.tsx` | NOT RUN |
| `/kitchen` | `app/(tabs)/kitchen/index.tsx` | NOT RUN |
| `/profile/achievements` | `app/(tabs)/profile/achievements.tsx` | NOT RUN |
| `/profile/chef-memory` | `app/(tabs)/profile/chef-memory.tsx` | NOT RUN |
| `/profile/discovery` | `app/(tabs)/profile/discovery.tsx` | NOT RUN |
| `/profile` | `app/(tabs)/profile/index.tsx` | NOT RUN |
| `/profile/leaderboard` | `app/(tabs)/profile/leaderboard.tsx` | NOT RUN |
| `/profile/life` | `app/(tabs)/profile/life.tsx` | NOT RUN |
| `/profile/notifications` | `app/(tabs)/profile/notifications.tsx` | NOT RUN |
| `/profile/pantry` | `app/(tabs)/profile/pantry.tsx` | NOT RUN |
| `/profile/photos` | `app/(tabs)/profile/photos.tsx` | NOT RUN |
| `/profile/plan` | `app/(tabs)/profile/plan.tsx` | NOT RUN |
| `/profile/saved-posts` | `app/(tabs)/profile/saved-posts.tsx` | NOT RUN |
| `/profile/saved` | `app/(tabs)/profile/saved.tsx` | NOT RUN |
| `/profile/settings` | `app/(tabs)/profile/settings.tsx` | NOT RUN |
| `/profile/tastes` | `app/(tabs)/profile/tastes.tsx` | NOT RUN |
| `/profile/user/[id]` | `app/(tabs)/profile/user/[id].tsx` | NOT RUN |
| `/[...missing]` | `app/[...missing].tsx` | NOT RUN |
| `/admin/coverage` | `app/admin/coverage.tsx` | NOT RUN |
| `/camera` | `app/camera.tsx` | NOT RUN |
| `/chef/talk` | `app/chef/talk.tsx` | NOT RUN |
| `/cook/[id]` | `app/cook/[id].tsx` | NOT RUN |
| `/dev/components` | `app/dev/components.tsx` | NOT RUN |
| `/dev/directions` | `app/dev/directions.tsx` | NOT RUN |
| `/` | `app/index.tsx` | NOT RUN |
| `/live/[id]` | `app/live/[id].tsx` | NOT RUN |
| `/onboarding` | `app/onboarding.tsx` | NOT RUN |
| `/shorts` | `app/shorts.tsx` | NOT RUN |
| `/studio/[code]` | `app/studio/[code].tsx` | NOT RUN |
| `/studio/chef/[username]` | `app/studio/chef/[username].tsx` | NOT RUN |
| `/studio/create` | `app/studio/create.tsx` | NOT RUN |
| `/studio/host` | `app/studio/host.tsx` | NOT RUN |
| `/studio/library` | `app/studio/library.tsx` | NOT RUN |
| `/studio/me` | `app/studio/me.tsx` | NOT RUN |

## Control ledger

| Route | Entry point | Role | Device | Control | Expected result | Actual result | Persistence / 2nd account | Evidence | Status |
|---|---|---|---|---|---|---|---|---|---|
| /home | direct | signed-out | desktop | Route mount | Home renders with search + shelves |  |  |  | NOT RUN |
| /home | primary nav | signed-out | desktop | Search box | Submit opens Explore/results for query |  |  |  | NOT RUN |
| /home | Home shelf | signed-out | desktop | Dinner tonight. 353 easy dinners | Explore dinner results ~353 |  |  |  | NOT RUN |
| /home | Home shelf | signed-out | desktop | See all 353 Tonight made easy | Same collection/count as label |  |  |  | NOT RUN |
| /home | Home shelf | signed-out | desktop | Cameroon country card | Cameroon dishes; cookable vs named reconciled |  |  |  | NOT RUN |
| /home | Home footer | signed-out | desktop | Community feed link | Opens /challenges/feed |  |  |  | NOT RUN |
| /home | Home footer | signed-out | desktop | Groups link | Opens groups |  |  |  | NOT RUN |
| /home | Home footer | signed-out | desktop | Live rooms link | Opens live discovery/rooms |  |  |  | NOT RUN |
| /home | Home footer | signed-out | desktop | Leaderboard link | Opens leaderboard |  |  |  | NOT RUN |
| /explore | primary nav | signed-out | desktop | NL vegetarian dinner beans no peanuts no oven | Page mounts; chips Dinner/Vegetarian/No peanuts/No oven/With beans; exclusions honored |  |  |  | NOT RUN |
| /explore | search | signed-out | desktop | Pizza Fries | Recipe or generation path works |  |  |  | NOT RUN |
| /explore | search | signed-out | desktop | Bitterleaf Soup | Catalog recipe opens; cook quantities consistent |  |  |  | NOT RUN |
| /explore | search | signed-out | desktop | Okro Soup | Loads; shellfish avoid excludes shrimp/crayfish |  |  |  | NOT RUN |
| /challenges/feed | More/Home | signed-out | desktop | Community feed mount | Feed renders or sign-in gate |  |  |  | NOT RUN |
| /studio/create | primary nav | signed-out | desktop | Studio create mount | Create/import UI or sign-in |  |  |  | NOT RUN |
| /kitchen | primary nav | signed-out | desktop | My Kitchen mount | Kitchen/pantry UI |  |  |  | NOT RUN |
| `/home/cook` | More | signed-out | desktop | Start cooking | Opens destination |  |  |  | NOT RUN |
| `/home/assistant` | More | signed-out | desktop | Ask Cuisine Chef | Opens destination |  |  |  | NOT RUN |
| `/home/meal-plan` | More | signed-out | desktop | Meal plan | Opens destination |  |  |  | NOT RUN |
| `/cookbook/shopping` | More | signed-out | desktop | Groceries | Opens destination |  |  |  | NOT RUN |
| `/home/atlas` | More | signed-out | desktop | Countries & cuisines | Opens destination |  |  |  | NOT RUN |
| `/home/occasions` | More | signed-out | desktop | Occasions | Opens destination |  |  |  | NOT RUN |
| `/home/discover` | More | signed-out | desktop | Clips | Opens destination |  |  |  | NOT RUN |
| `/challenges/feed` | More | signed-out | desktop | Community | Opens destination |  |  |  | NOT RUN |
| `/cookbook?section=saved` | More | signed-out | desktop | Saved recipes | Opens destination |  |  |  | NOT RUN |
| `/cookbook` | More | signed-out | desktop | Collections | Opens destination |  |  |  | NOT RUN |
| `/profile` | More | signed-out | desktop | Profile | Opens destination |  |  |  | NOT RUN |
| `/home/notifications` | More | signed-out | desktop | Notifications | Opens destination |  |  |  | NOT RUN |
| `/sign-in` | direct URL | signed-out | desktop | Hard-load page | Renders without blank root |  |  |  | NOT RUN |
| `/challenges/[id]` | direct URL | signed-out | desktop | Hard-load page | Renders without blank root |  |  |  | NOT RUN |
| `/challenges/achievements` | direct URL | signed-out | desktop | Hard-load page | Renders without blank root |  |  |  | NOT RUN |
| `/challenges/create` | direct URL | signed-out | desktop | Hard-load page | Renders without blank root |  |  |  | NOT RUN |
| `/challenges/duet` | direct URL | signed-out | desktop | Hard-load page | Renders without blank root |  |  |  | NOT RUN |
| `/challenges/events` | direct URL | signed-out | desktop | Hard-load page | Renders without blank root |  |  |  | NOT RUN |
| `/challenges/feed` | direct URL | signed-out | desktop | Hard-load page | Renders without blank root |  |  |  | NOT RUN |
| `/challenges/groups` | direct URL | signed-out | desktop | Hard-load page | Renders without blank root |  |  |  | NOT RUN |
| `/challenges` | direct URL | signed-out | desktop | Hard-load page | Renders without blank root |  |  |  | NOT RUN |
| `/cookbook/add-recipe` | direct URL | signed-out | desktop | Hard-load page | Renders without blank root |  |  |  | NOT RUN |
| `/cookbook/ai-recipe` | direct URL | signed-out | desktop | Hard-load page | Renders without blank root |  |  |  | NOT RUN |
| `/cookbook/collections` | direct URL | signed-out | desktop | Hard-load page | Renders without blank root |  |  |  | NOT RUN |
| `/cookbook/create` | direct URL | signed-out | desktop | Hard-load page | Renders without blank root |  |  |  | NOT RUN |
| `/cookbook/edit/[id]` | direct URL | signed-out | desktop | Hard-load page | Renders without blank root |  |  |  | NOT RUN |
| `/cookbook/folder/[id]` | direct URL | signed-out | desktop | Hard-load page | Renders without blank root |  |  |  | NOT RUN |
| `/cookbook` | direct URL | signed-out | desktop | Hard-load page | Renders without blank root |  |  |  | NOT RUN |
| `/cookbook/shopping` | direct URL | signed-out | desktop | Hard-load page | Renders without blank root |  |  |  | NOT RUN |
| `/explore` | direct URL | signed-out | desktop | Hard-load page | Renders without blank root |  |  |  | NOT RUN |
| `/explore/kitchen` | direct URL | signed-out | desktop | Hard-load page | Renders without blank root |  |  |  | NOT RUN |
| `/explore/nutrition/[id]` | direct URL | signed-out | desktop | Hard-load page | Renders without blank root |  |  |  | NOT RUN |
| `/explore/pantry-update` | direct URL | signed-out | desktop | Hard-load page | Renders without blank root |  |  |  | NOT RUN |
| `/explore/recipe/[id]` | direct URL | signed-out | desktop | Hard-load page | Renders without blank root |  |  |  | NOT RUN |
| `/explore/story` | direct URL | signed-out | desktop | Hard-load page | Renders without blank root |  |  |  | NOT RUN |
| `/home/ask` | direct URL | signed-out | desktop | Hard-load page | Renders without blank root |  |  |  | NOT RUN |
| `/home/assistant` | direct URL | signed-out | desktop | Hard-load page | Renders without blank root |  |  |  | NOT RUN |
| `/home/atlas` | direct URL | signed-out | desktop | Hard-load page | Renders without blank root |  |  |  | NOT RUN |
| `/home/celebration` | direct URL | signed-out | desktop | Hard-load page | Renders without blank root |  |  |  | NOT RUN |
| `/home/chef` | direct URL | signed-out | desktop | Hard-load page | Renders without blank root |  |  |  | NOT RUN |
| `/home/cook-with` | direct URL | signed-out | desktop | Hard-load page | Renders without blank root |  |  |  | NOT RUN |
| `/home/cook` | direct URL | signed-out | desktop | Hard-load page | Renders without blank root |  |  |  | NOT RUN |
| `/home/cuisines` | direct URL | signed-out | desktop | Hard-load page | Renders without blank root |  |  |  | NOT RUN |
| `/home/discover` | direct URL | signed-out | desktop | Hard-load page | Renders without blank root |  |  |  | NOT RUN |
| `/home/dish/[id]` | direct URL | signed-out | desktop | Hard-load page | Renders without blank root |  |  |  | NOT RUN |
| `/home/dishes` | direct URL | signed-out | desktop | Hard-load page | Renders without blank root |  |  |  | NOT RUN |
| `/home/filters` | direct URL | signed-out | desktop | Hard-load page | Renders without blank root |  |  |  | NOT RUN |
| `/home` | direct URL | signed-out | desktop | Hard-load page | Renders without blank root |  |  |  | NOT RUN |
| `/home/ingredients-discovery` | direct URL | signed-out | desktop | Hard-load page | Renders without blank root |  |  |  | NOT RUN |
| `/home/ingredients` | direct URL | signed-out | desktop | Hard-load page | Renders without blank root |  |  |  | NOT RUN |
| `/home/meal-plan` | direct URL | signed-out | desktop | Hard-load page | Renders without blank root |  |  |  | NOT RUN |
| `/home/meal` | direct URL | signed-out | desktop | Hard-load page | Renders without blank root |  |  |  | NOT RUN |
| `/home/mystery-box` | direct URL | signed-out | desktop | Hard-load page | Renders without blank root |  |  |  | NOT RUN |
| `/home/notifications` | direct URL | signed-out | desktop | Hard-load page | Renders without blank root |  |  |  | NOT RUN |
| `/home/occasions` | direct URL | signed-out | desktop | Hard-load page | Renders without blank root |  |  |  | NOT RUN |
| `/home/pantry` | direct URL | signed-out | desktop | Hard-load page | Renders without blank root |  |  |  | NOT RUN |
| `/home/prep` | direct URL | signed-out | desktop | Hard-load page | Renders without blank root |  |  |  | NOT RUN |
| `/home/preparing` | direct URL | signed-out | desktop | Hard-load page | Renders without blank root |  |  |  | NOT RUN |
| `/home/recipe/[id]` | direct URL | signed-out | desktop | Hard-load page | Renders without blank root |  |  |  | NOT RUN |
| `/home/results` | direct URL | signed-out | desktop | Hard-load page | Renders without blank root |  |  |  | NOT RUN |
| `/home/search` | direct URL | signed-out | desktop | Hard-load page | Renders without blank root |  |  |  | NOT RUN |
| `/home/smoothie` | direct URL | signed-out | desktop | Hard-load page | Renders without blank root |  |  |  | NOT RUN |
| `/home/spin` | direct URL | signed-out | desktop | Hard-load page | Renders without blank root |  |  |  | NOT RUN |
| `/home/start-cook` | direct URL | signed-out | desktop | Hard-load page | Renders without blank root |  |  |  | NOT RUN |
| `/home/tips` | direct URL | signed-out | desktop | Hard-load page | Renders without blank root |  |  |  | NOT RUN |
| `/home/want` | direct URL | signed-out | desktop | Hard-load page | Renders without blank root |  |  |  | NOT RUN |
| `/kitchen` | direct URL | signed-out | desktop | Hard-load page | Renders without blank root |  |  |  | NOT RUN |
| `/profile/achievements` | direct URL | signed-out | desktop | Hard-load page | Renders without blank root |  |  |  | NOT RUN |
| `/profile/chef-memory` | direct URL | signed-out | desktop | Hard-load page | Renders without blank root |  |  |  | NOT RUN |
| `/profile/discovery` | direct URL | signed-out | desktop | Hard-load page | Renders without blank root |  |  |  | NOT RUN |
| `/profile` | direct URL | signed-out | desktop | Hard-load page | Renders without blank root |  |  |  | NOT RUN |
| `/profile/leaderboard` | direct URL | signed-out | desktop | Hard-load page | Renders without blank root |  |  |  | NOT RUN |
| `/profile/life` | direct URL | signed-out | desktop | Hard-load page | Renders without blank root |  |  |  | NOT RUN |
| `/profile/notifications` | direct URL | signed-out | desktop | Hard-load page | Renders without blank root |  |  |  | NOT RUN |
| `/profile/pantry` | direct URL | signed-out | desktop | Hard-load page | Renders without blank root |  |  |  | NOT RUN |
| `/profile/photos` | direct URL | signed-out | desktop | Hard-load page | Renders without blank root |  |  |  | NOT RUN |
| `/profile/plan` | direct URL | signed-out | desktop | Hard-load page | Renders without blank root |  |  |  | NOT RUN |
| `/profile/saved-posts` | direct URL | signed-out | desktop | Hard-load page | Renders without blank root |  |  |  | NOT RUN |
| `/profile/saved` | direct URL | signed-out | desktop | Hard-load page | Renders without blank root |  |  |  | NOT RUN |
| `/profile/settings` | direct URL | signed-out | desktop | Hard-load page | Renders without blank root |  |  |  | NOT RUN |
| `/profile/tastes` | direct URL | signed-out | desktop | Hard-load page | Renders without blank root |  |  |  | NOT RUN |
| `/profile/user/[id]` | direct URL | signed-out | desktop | Hard-load page | Renders without blank root |  |  |  | NOT RUN |
| `/[...missing]` | direct URL | signed-out | desktop | Hard-load page | Renders without blank root |  |  |  | NOT RUN |
| `/admin/coverage` | direct URL | signed-out | desktop | Hard-load page | Renders without blank root |  |  |  | NOT RUN |
| `/camera` | direct URL | signed-out | desktop | Hard-load page | Renders without blank root |  |  |  | NOT RUN |
| `/chef/talk` | direct URL | signed-out | desktop | Hard-load page | Renders without blank root |  |  |  | NOT RUN |
| `/cook/[id]` | direct URL | signed-out | desktop | Hard-load page | Renders without blank root |  |  |  | NOT RUN |
| `/dev/components` | direct URL | signed-out | desktop | Hard-load page | Renders without blank root |  |  |  | NOT RUN |
| `/dev/directions` | direct URL | signed-out | desktop | Hard-load page | Renders without blank root |  |  |  | NOT RUN |
| `/` | direct URL | signed-out | desktop | Hard-load page | Renders without blank root |  |  |  | NOT RUN |
| `/live/[id]` | direct URL | signed-out | desktop | Hard-load page | Renders without blank root |  |  |  | NOT RUN |
| `/onboarding` | direct URL | signed-out | desktop | Hard-load page | Renders without blank root |  |  |  | NOT RUN |
| `/shorts` | direct URL | signed-out | desktop | Hard-load page | Renders without blank root |  |  |  | NOT RUN |
| `/studio/[code]` | direct URL | signed-out | desktop | Hard-load page | Renders without blank root |  |  |  | NOT RUN |
| `/studio/chef/[username]` | direct URL | signed-out | desktop | Hard-load page | Renders without blank root |  |  |  | NOT RUN |
| `/studio/create` | direct URL | signed-out | desktop | Hard-load page | Renders without blank root |  |  |  | NOT RUN |
| `/studio/host` | direct URL | signed-out | desktop | Hard-load page | Renders without blank root |  |  |  | NOT RUN |
| `/studio/library` | direct URL | signed-out | desktop | Hard-load page | Renders without blank root |  |  |  | NOT RUN |
| `/studio/me` | direct URL | signed-out | desktop | Hard-load page | Renders without blank root |  |  |  | NOT RUN |
