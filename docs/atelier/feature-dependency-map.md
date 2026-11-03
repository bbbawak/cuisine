# Feature dependency map

How the features share data. One rule throughout: **one canonical record per thing** (a recipe id from the catalog, one meal plan, one shopping list), reached through one shared function rather than per-screen copies.

## Architecture in one paragraph

Expo SDK 49 app with expo-router 2 (file routes in `app/`), React Native Web for the browser build. Device state lives in AsyncStorage through `src/lib/kitchen.ts`; every write goes through `src/lib/sync.ts` `store()`, which also queues it for Supabase sync when signed in. The API is an Express server (`backend/index.js`) with JSON-file stores (feed, studio sessions, accounts, groups, creator library, photo library, generated recipes), a static catalog (`backend/data.js`), and OpenAI for recipe generation and the assistant. Live video uses LiveKit. Supabase holds auth and, once keys exist, the synced kitchen state.

## Shared modules and who uses them

| Module | Owns | Used by |
|---|---|---|
| `backend/data.js` | Catalog recipes (33) with prep/cook/wait times and meal slots | Every recipe surface, planner, feed recipe check |
| `backend/timing.js` | Step-duration parsing; total time from written split or steps | `present()` (all recipe API responses), planner, integrity tests |
| `backend/planner.js` | Week generation: allergy screen, time limits, weekend days, meal slots, no same-day repeats, no soak on day 1 | `POST /api/mealplan/generate` |
| `backend/feed.js` | Posts, kinds, photos, videos, likes, comments, reports, visibility | Feed, Food Shorts, Saved |
| `src/lib/plan.ts` | Week shape, dates (plan starts today), meal slots, `addToPlan` | Plan tab, recipe page, Food Shorts, feed, Discover Today card |
| `src/lib/planGroceries.ts` | Grocery aggregation, scaling, `scaleAmount`, sync that preserves hand edits | Plan tab, recipe page servings, `addToPlan` |
| `src/lib/time.ts` | `formatMinutes`, `cardTime`, `stepMinutes` | All recipe cards, recipe page, cooking mode timers |
| `src/lib/feed.ts` | Post type, kinds, `feedCall` | Feed, Food Shorts, Saved |
| `src/lib/media.ts` | Video pick + upload, share links, video URLs | Feed composer, Food Shorts, feed cards |
| `src/lib/photo.ts` | Photo pick on web and phones | Recipe photo offers, posts, library |
| `src/lib/sync.ts` | Local-first writes, Supabase upsert/pull | `kitchen.ts` (all user data) |
| `src/lib/safety.ts` | Allergen/diet matching | Planner picker, onboarding, household |

## Cross-feature journeys and the single path each uses

```
Food Shorts video ─ Cook this ─▶ recipe sheet ─▶ Recipe page ─▶ Add to plan ─▶ addToPlan ─▶ plan + syncPlanGroceries ─▶ Plan › Groceries
                                     │                              │
                                     └─ Start cooking ─▶ /cook/:id ◀┴─ Plan › meal › Start cooking ◀─ Discover › Today › Cook
Feed post (recipeId from catalog) ─ Cook this ─▶ /explore/recipe/:id (same RecipeScreen)
Recipe page ─ Cook together ─▶ /studio/host?recipe=:id ─▶ room ─ ended ─▶ Share your finished dish ─▶ composer with the same recipe
Onboarding / Plan wizard ─ allergies ─▶ household `life` ─▶ planner screening, picker hiding, assistant context
```

Verified that the same recipe id survives the Shorts → recipe → plan → groceries → cooking path (community.spec, recipe.spec).

## Known duplication left in place

| Duplicate | Why it stays | Risk |
|---|---|---|
| Feed `grocery()` adds missing items itself instead of going through the plan | It is a “just buy this recipe” action, not planning | Low; it de-duplicates by name |
| `/explore/recipe/:id` and `/home/recipe/:id` | Same component (`RecipeScreen`); two paths keep the right tab highlighted | None |
| `src/screens/*` legacy screens | Unreachable (not in expo-router) | Confusion only; candidates for deletion with owner approval |
