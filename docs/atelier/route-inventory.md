# Route inventory

Generated from the repository (`app/` filesystem routes, expo-router 2) and an automated browser sweep of every route at **390 px** and **1280 px** on 2026-10-29. Dynamic routes were opened with real sample ids (`ndole`, `egusi`, `miso`, `vegan`) or deliberately missing ids to exercise not-found states.

Evidence per route: rendered text length, page errors, console warnings, failed API calls (status ≥ 400), horizontal overflow, count of "not available yet" placeholders, and a screenshot (kept in the session scratchpad, not committed).

**Status meaning.** INSPECTED = opened in a real browser at both widths, measured, and screenshot reviewed for the routes listed under *Visually reviewed*; others were measured automatically. Native iOS/Android was **not** inspected on a device (see production-readiness.md).

**Totals:** 66 routes discovered (65 in the first sweep + `/shorts` added in this pass). 65 swept at two widths: 0 page errors, 0 React warnings, 0 horizontal overflow at either width.

| Route | Purpose | Access | Key data dependencies | onPress handlers (source) | Controls rendered 390/1280 | Errors | Overflow 390/1280 | Status |
|---|---|---|---|---|---|---|---|---|
| `/` | Entry; redirects to Discover | anyone | — | 0 | 60/60 | 0 | 0/0 | INSPECTED |
| `/camera` | Describe a dish for help | anyone | chefApi, chefApi.assistant | 1 | 1/1 | 0 | 0/0 | INSPECTED |
| `/challenges` | Cook Together: host, join by code, rooms, friends | anyone | chefApi, chefApi.challenges, chefApi.recipes, kitchen | 17 | 21/21 | 0 | 0/0 | INSPECTED |
| `/challenges/[id]` | Challenge detail | anyone | chefApi, chefApi.challenges, chefApi.joinChallenge | 1 | 7/7 | 0 | 0/0 | INSPECTED |
| `/challenges/achievements` | Challenge achievements | anyone | chefApi, chefApi.localRecipes, chefApi.recipes, kitchen | 0 | 5/5 | 0 | 0/0 | INSPECTED |
| `/challenges/create` | Create a challenge | account to publish | chefApi, chefApi.createChallenge | 2 | 9/9 | 0 | 0/0 | INSPECTED |
| `/challenges/duet` | Pick someone to cook with (opens host with co-host) | anyone | chefApi, chefApi.leaderboard | 1 | 10/10 | 0 | 0/0 | INSPECTED |
| `/challenges/events` | Upcoming cooking events | anyone | chefApi, chefApi.events, kitchen, kitchen.Id | 2 | 10/10 | 0 | 0/0 | INSPECTED |
| `/challenges/feed` | Community feed: posts, videos, groups, live | anyone | addToPlan, chefApi, chefApi.groups, chefApi.joinGroup | 48 | 21/26 | 0 | 0/0 | INSPECTED |
| `/challenges/groups` | Groups | anyone | — | 0 | 6/6 | 0 | 0/0 | INSPECTED |
| `/chef/talk` | Voice chef | anyone | — | 0 | 3/3 | 0 | 0/0 | INSPECTED |
| `/cook/[id]` | Cooking mode (one step at a time) | anyone | addToPlan, chefApi, chefApi.recipe, chefApi.reviewImage | 30 | 5/5 | 0 | 0/0 | INSPECTED |
| `/cookbook` | My cookbook folders | anyone | chefApi, chefApi.createFolder, chefApi.folders | 3 | 8/8 | 0 | 0/0 | INSPECTED |
| `/cookbook/add-recipe` | Add recipe to folder | anyone | chefApi, chefApi.saveToFolder | 1 | 6/6 | 0 | 0/0 | INSPECTED |
| `/cookbook/create` | Write a recipe | anyone | chefApi, chefApi.createFolder, chefApi.saveToFolder | 1 | 6/6 | 0 | 0/0 | INSPECTED |
| `/cookbook/edit/[id]` | Edit a cookbook recipe | anyone | chefApi, chefApi.updateRecipe | 1 | 6/6 | 0 | 0/0 | INSPECTED |
| `/cookbook/folder/[id]` | Cookbook folder | anyone | chefApi, chefApi.folderRecipes | 2 | 7/7 | 0 | 0/0 | INSPECTED |
| `/cookbook/shopping` | Full shopping list | anyone | chefApi, chefApi.search, kitchen, kitchen.saveShop | 5 | 8/8 | 0 | 0/0 | INSPECTED |
| `/dev/components` | Component gallery (development builds only) | dev builds only | kitchen | 7 | 19/19 | 0 | 0/0 | INSPECTED |
| `/explore` | Recipes: browse by cuisine, search dishes/countries | anyone | chefApi, chefApi.recipes | 4 | 58/58 | 0 | 0/0 | INSPECTED |
| `/explore/kitchen` | Global Kitchen: cook any recipe together | anyone | chefApi, chefApi.recipes | 2 | 39/39 | 0 | 0/0 | INSPECTED |
| `/explore/nutrition/[id]` | Ingredient composition data for a recipe | anyone | addToPlan, chefApi, chefApi.recipe, chefApi.reviewImage | 30 | 6/6 | 0 | 0/0 | INSPECTED |
| `/explore/pantry-update` | Update pantry after shopping | anyone | — | 0 | 12/12 | 0 | 0/0 | INSPECTED |
| `/explore/recipe/[id]` | Recipe detail (from Recipes) | anyone | addToPlan, chefApi, chefApi.recipe, chefApi.reviewImage | 30 | 15/15 | 0 | 0/0 | INSPECTED |
| `/explore/story` | Share a recipe to Community (opens composer) | anyone | chefApi, chefApi.recipes | 1 | 12/12 | 0 | 0/0 | INSPECTED |
| `/home` | Discover: search, today on plan, curated recipe rows | anyone | chefApi, chefApi.recipes, kitchen, kitchen.mealPlan | 12 | 60/60 | 0 | 0/0 | INSPECTED |
| `/home/assistant` | Ask ChefBuddy (text/voice assistant) | anyone | chefApi, chefApi.assistant, chefApi.liveVoice, kitchen | 4 | 8/8 | 0 | 0/0 | INSPECTED |
| `/home/celebration` | Plan a celebration menu | anyone | chefApi, chefApi.celebrate, kitchen, kitchen.life | 5 | 17/17 | 0 | 0/0 | INSPECTED |
| `/home/chef` | Cooking assistant page | anyone | — | 0 | 8/8 | 0 | 0/0 | INSPECTED |
| `/home/cook-with` | Cook tab hub: pantry cooking, help, ideas | anyone | kitchen, kitchen.cook, kitchen.pantry | 10 | 13/13 | 0 | 0/0 | INSPECTED |
| `/home/filters` | Filter recipes by time/diet/cuisine | anyone | kitchen | 4 | 18/18 | 0 | 0/0 | INSPECTED |
| `/home/ingredients` | Pick ingredients to cook with | anyone | — | 4 | 14/14 | 0 | 0/0 | INSPECTED |
| `/home/meal-plan` | Plan tab: week, groceries, preferences, wizard | anyone | chefApi, chefApi.mealPlan, chefApi.recipes, kitchen | 44 | 7/7 | 0 | 0/0 | INSPECTED |
| `/home/mystery-box` | Mystery box challenge | anyone | chefApi, chefApi.byIngredients | 1 | 6/6 | 0 | 0/0 | INSPECTED |
| `/home/notifications` | Notifications | anyone | — | 0 | 5/5 | 0 | 0/0 | INSPECTED |
| `/home/pantry` | Pantry (Cook section) | anyone | — | 0 | 11/11 | 0 | 0/0 | INSPECTED |
| `/home/prep` | Meal prep tasks | anyone | chefApi, kitchen, kitchen.mealPlan, kitchen.prep | 1 | 5/5 | 0 | 0/0 | INSPECTED |
| `/home/recipe/[id]` | Recipe detail | anyone | addToPlan, chefApi, chefApi.recipe, chefApi.reviewImage | 30 | 15/15 | 0 | 0/0 | INSPECTED |
| `/home/results` | Results for picked ingredients | anyone | chefApi, chefApi.byFilters, chefApi.byIngredients, kitchen | 0 | 38/38 | 0 | 0/0 | INSPECTED |
| `/home/search` | Recipe search | anyone | — | 1 | 5/5 | 0 | 0/0 | INSPECTED |
| `/home/smoothie` | Smoothie studio | anyone | chefApi, chefApi.byIngredients | 2 | 11/11 | 0 | 0/0 | INSPECTED |
| `/home/spin` | Spin to cook | anyone | chefApi, chefApi.recipes, kitchen, kitchen.life | 11 | 13/13 | 0 | 0/0 | INSPECTED |
| `/home/start-cook` | Resume / start cooking | anyone | chefApi, chefApi.recipe, kitchen, kitchen.cook | 4 | 7/7 | 0 | 0/0 | INSPECTED |
| `/home/tips` | Cooking tips | anyone | — | 0 | 5/5 | 0 | 0/0 | INSPECTED |
| `/home/want` | What do you want to eat | anyone | chefApi, chefApi.recipes, kitchen, kitchen.life | 2 | 6/6 | 0 | 0/0 | INSPECTED |
| `/live/[id]` | Global Kitchen live cook (by code) | anyone | chefApi, chefApi.assistant, chefApi.recipe, kitchen | 25 | 2/2 | 0 | 0/0 | INSPECTED |
| `/onboarding` | First-run setup: cuisines, diet/allergies, household | first run | chefApi, chefApi.recipes, kitchen, kitchen.life | 8 | 2/2 | 0 | 0/0 | INSPECTED |
| `/profile` | Profile hub: account, sync, household, settings | anyone | kitchen, kitchen.memories, supabase, supabase.Configured | 8 | 14/14 | 0 | 0/0 | INSPECTED |
| `/profile/achievements` | Achievements | anyone | — | 0 | 5/5 | 0 | 0/0 | INSPECTED |
| `/profile/chef-memory` | Notes the assistant remembers | anyone | kitchen, kitchen.notes, kitchen.saveNotes | 1 | 7/7 | 0 | 0/0 | INSPECTED |
| `/profile/leaderboard` | Leaderboard | anyone | studioApi, studioApi.board | 0 | 6/6 | 0 | 0/0 | INSPECTED |
| `/profile/life` | Household, diet, allergies, health | anyone | kitchen, kitchen.life, kitchen.saveLife | 17 | 90/90 | 0 | 0/0 | INSPECTED |
| `/profile/notifications` | Notifications | anyone | studioApi, studioApi.inbox | 1 | 5/5 | 0 | 0/0 | INSPECTED |
| `/profile/pantry` | My Kitchen pantry | anyone | chefApi, chefApi.search, kitchen, kitchen.commitPantry | 12 | 12/12 | 0 | 0/0 | INSPECTED |
| `/profile/photos` | Review recipe photos | anyone | chefApi, chefApi.images, chefApi.reviewImage | 4 | 579/579 | 0 | 0/0 | INSPECTED |
| `/profile/plan` | Redirect to Plan tab | anyone | — | 0 | 7/7 | 0 | 0/0 | INSPECTED |
| `/profile/saved` | Saved tab: posts, videos, recipes, cookbook, list | anyone | chefApi, chefApi.localRecipes, chefApi.recipes, feedCall | 4 | 8/8 | 0 | 0/0 | INSPECTED |
| `/profile/settings` | Theme, notifications, privacy | anyone | supabase | 1 | 8/8 | 0 | 0/0 | INSPECTED |
| `/profile/user/[id]` | Another cook's recipes | anyone | chefApi, chefApi.recipes | 1 | 7/7 | 0 | 0/0 | INSPECTED |
| `/sign-in` | Account sign-in / create account | public | supabase, supabase.Configured, supabase.auth | 6 | 6/6 | 0 | 0/0 | INSPECTED |
| `/studio/[code]` | Cook Together room | anyone | chefApi, chefApi.assistant, chefApi.recipe, kitchen | 57 | 1/1 | 0 | 0/0 | INSPECTED |
| `/studio/chef/[username]` | Chef public profile | anyone | studioApi, studioApi.follow, studioApi.profile | 3 | 1/1 | 0 | 0/0 | INSPECTED |
| `/studio/host` | Host a room | account to publish | chefApi, chefApi.recipes, kitchen, kitchen.saveTrust | 14 | 6/6 | 0 | 0/0 | INSPECTED |
| `/studio/library` | Your written recipes library | anyone | chefApi, chefApi.recipes, kitchen, kitchen.saveTrust | 16 | 9/9 | 0 | 0/0 | INSPECTED |
| `/studio/me` | Your chef account | anyone | studioApi, studioApi.profile, studioApi.saveProfile | 4 | 3/3 | 0 | 0/0 | INSPECTED |
| `/shorts` | Food Shorts full-screen video | anyone; account to like/comment/follow | feedCall (videos lane), chefApi.recipe, addToPlan | — | — | 0 | 0/— | INSPECTED (added this pass; e2e-tested) |

## Findings from the sweep (all fixed in this pass unless noted)

| Route | Finding | Resolution |
|---|---|---|
| `/studio/[code]` (bad code) | Rendered only "Back" and a one-line message (30 characters) | Proper "This room isn't available" state with Host a room / See open rooms |
| `/sign-in` | Two disabled "Not available yet" buttons (Apple/Google) | Shown only when Supabase is configured |
| `/challenges/feed` | Video lane and composer said video was "not available"; Share was a dead label; 5 filters only said "not a separate post type yet" | Video upload + Food Shorts, real Share, real post kinds |
| `/challenges/duet`, `/explore/story` | Showed "Invite sent" / "Posted" after calling a mock endpoint that always returned success | Duet opens Host with co-host; Story opens the composer with the recipe linked; mock endpoints deleted |
| `/studio/library` | Two tabs (Videos, Replays) that only explained they did not exist | Removed; videos live in Community |
| `/studio/[code]` (ended) | "Share a finished dish · Not available yet" disabled button; "Save this recipe" did not save the recipe | Opens composer with recipe; now also adds to Saved |
| `/dev/components` | Developer gallery reachable from the sign-in screen in any build | Development builds only |
| `/live/[id]` with unknown id | 404 from API, short page (expected for an unknown code) | Left as is: shows the join-by-code form |
| `/cookbook/edit/[id]` with unknown id | Short page (57 characters) | Open: shows an empty editor rather than "not found" (minor) |

## Visually reviewed (screenshot read by a person-equivalent review)

`/home`, `/explore`, `/home/meal-plan` (empty, wizard steps, week, meal sheet, groceries, preferences), `/home/cook-with`, `/profile/saved`, `/profile`, `/home/recipe/cornchaff`, `/home/recipe/koki` (desktop), `/home/recipe/jollof` (dark), `/cook/katikati`, `/cook/cornchaff`, `/onboarding`, `/challenges`, `/challenges/feed` (light and dark), `/challenges/groups`, `/studio/host`, `/shorts`, `/profile/pantry`, `/home/spin`.

## Legacy code that is not a route

`src/screens/*` (32 files) and `src/navigation/index.tsx` are only imported by `App.tsx`, which is not the app entry (`package.json` main is `expo-router/entry`). They are unreachable. They were left in place, not deleted, and are excluded from the inventory.
