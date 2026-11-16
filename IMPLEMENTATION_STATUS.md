# Implementation status

Checkpoint: 11 November 2026. Status means what the code does now, not that every screen was retested.

## This pass

Known dishes now open their dish page before any recipe is written.

- Home search for one exact dish name, such as Githeri, goes to `/home/dish/githeri`.
- A search hit with a dish id and no recipe opens that dish page. A name with no dish id still opens preparation.
- A dish missing from the search database still has a page built from the shipped dish record.
- The dish page shows the recorded description and a separate **Prepare an AI-assisted recipe** action. That action does not start until it is pressed.
- Studio keeps the previous clip list when a clip is removed or trimmed, including the last clip, and writes that list into the on-device draft. Captions and labels that fall outside the new length are shortened or dropped. Publishing sends a request id so a retry returns the same post.
- Every season and holiday in Seasons & occasions has a suggested menu. Empty “awaiting curated recipes” collections are gone. Search for Thanksgiving, Christmas, Eid, and the other named celebrations returns those dishes and says they are suggestions, not every food people cook for the occasion. Build a menu uses that same list.

## Routes

Primary navigation is Home, Discover (`/home/discover`), Plan (`/home/meal-plan`), Community (`/challenges/feed`), and Kitchen (`/kitchen`). Profile sits beside them on a wide screen.

| Area | Location | Status |
|---|---|---|
| Onboarding | `app/onboarding.tsx` | Implemented |
| Home | `src/features/home/HomeScreen.tsx` | Implemented |
| Explore | `src/features/search/SearchScreen.tsx` | Implemented |
| Discover | `app/(tabs)/home/discover.tsx` | Implemented |
| Country dishes | `src/features/search/DishResults.tsx` | Verified earlier |
| Dish | `src/features/search/DishScreen.tsx` | Implemented |
| Recipe | `src/features/menu/RecipeScreen.tsx` | Implemented |
| Preparing a recipe | `src/features/search/GeneratedDish.tsx` | Implemented; live writing is Blocked |
| Guided cooking | `app/cook/[id].tsx` | Implemented |
| AI Cook | `app/(tabs)/home/assistant.tsx` | Implemented |
| Kitchen, pantry, groceries, plan | `app/(tabs)/kitchen`, cookbook shopping, meal plan | Implemented |
| Saved | `app/(tabs)/profile/saved.tsx` | Implemented |
| Community | `app/(tabs)/challenges/feed.tsx` | Implemented |
| Cook Together | `app/live/[id].tsx` | Implemented |
| Studio | `app/studio` | Implemented |
| Settings | `app/(tabs)/profile/settings.tsx` | Implemented |

## Shared foundation

Search, country browse, dish identity, pantry matching, and recipe resolution live under `shared/` and `backend/world-search.js`. The stored catalog is the starting set. Country pages also include dish records shipped in `shared/world.js` when the database row is older. That is not a claim that every dish in a country is listed.

## Not started as a new system

A separate normalized migration for countries, cuisines, dishes, variants, recipes, and images was not added. The current records already keep those identities apart, and a second schema would fork them.
