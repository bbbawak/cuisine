# Cuisine overhaul — audit and dependency map

Branch `cuisine-overhaul`. Baseline commit `9b7240a` is the app as it stood before the overhaul.
Everything below was traced in the code or tested in the browser unless it is marked **Investigate**.

## Product decisions (2 Nov 2026)

- Palette: plum and warm cream, from the mockup. Green only for ready and success states.
- Tabs: Home · Explore · Plan · Kitchen · Community. Profile opens from the avatar.
- Premium (Cuisine+): not built. A paywall needs a payment provider and store setup.
- Ratings and review counts appear only when real data exists. The mockup's "4.8 (1,240)" is not shown.

## Feature audit

| Feature | Before | Problem found | Action | Status |
| --- | --- | --- | --- | --- |
| Search | `/explore`, `/home/search` and `/home/cook-with` all rendered one `SearchScreen` | Three entry points; Cook tab stacked the Cook board on top of search, burying results | **MERGE** into Explore | Done: two routes redirect with their parameters |
| Search results | Caps of 3, 6, 24 and 50 hid matches; counts mixed recipes named after the search with ones that only mention it | Catalog looked smaller than it is | **IMPROVE** | Done: caps raised, "Show more", named vs mentions count |
| AI recipe in search | Wrote a recipe even when published recipes matched; error shown next to results | Contradictory states | **IMPROVE** | Done: only writes when nothing matched |
| Home | Full-screen video feed (Discover) | First screen often showed a text-only 1917 archive entry; no path to "what do I cook today" | **IMPROVE** | Done: Home is a start page; Discover moved to `/home/discover` and puts pictured items first |
| Cook tab | Cook board plus a copy of search | Duplicated search actions and headings | **MERGE** into Home | Done |
| Kitchen | Did not exist; pantry, grocery list and saved recipes were in three tabs | Disconnected | **BUILD** | Done: `/kitchen` hub |
| Pantry | `/profile/pantry`, `/home/pantry`, `/explore/pantry-update` render one screen | Three routes | **MERGE** | Done: `/profile/pantry` is the one pantry; the other two redirect |
| Cook with ingredients | `home/ingredients`, `home/ingredients-discovery`, `home/results`, `home/want`, `home/mystery-box` | Five overlapping flows; `want` has no links pointing to it | **MERGE** into `ingredients-discovery` | Done for `ingredients`, `results` and `mystery-box` (redirect with their ingredients). `want` (dish names → grocery list) serves a different need and is unlinked: investigate |
| Grocery list | Recipe page, pantry gap and meal plan each wrote to it | A food already listed was skipped, so a second recipe's amount was lost | **IMPROVE** | Done: one shared merge sums amounts (`shared/grocery-merge.js`) |
| Saved vs collections | `kitchen.saved` keeps ids; collections store full recipe copies | Two models; copies can go stale | **MERGE** | Investigate |
| Community, Discover, Reels | Three video surfaces (`/challenges/feed`, Discover, `/shorts`) | Overlapping | **MERGE** | Investigate: Discover recommends from Community; Reels may fold into Discover |
| AI recipe pipelines | Search writer (`writeChecked`, public) and private draft (`recipe-draft.js`) | Different prompts and checks | **MERGE** validation | Partly done: both reconcile timing and name allergens; one validator is still missing |
| Recipe images | 12 images existed but weren't linked to their recipes; 3 missing | Recipes showed placeholders | **IMPROVE** | Done: all 36 live recipes have images. Supabase storage is built but off until keys exist |
| Allergens | "Ingredient names include milk" | Vague | **IMPROVE** | Done: "Contains milk (heavy cream)" |
| Account sync | `src/lib/sync.ts` and migration exist | Off until Supabase keys are set | **BUILD** (config) | Blocked on keys |
| Premium | Mockup only | — | **SKIP** | By decision |
| Unlinked routes | `challenges/achievements`, `challenges/create`, `challenges/duet`, `chef/talk`, `home/chef`, `home/filters`, `home/want` | Nothing in the app links to them | **REMOVE** | Investigate: confirm no external links first |

## Feature dependency matrix

✅ verified in a test or browser run · ⚠️ connected in code, not tested end to end · ❌ not connected

| Feature | Connects to | State |
| --- | --- | --- |
| Search | Recipes, dishes, countries, aliases | ✅ |
| Search | Pantry readiness on results | ⚠️ shown when a pantry exists |
| Recipe | Grocery list (merged amounts) | ✅ unit tests and `recipe.spec` (1 tbsp on the list + 2 tbsp from the recipe = one line of 3 tbsp) |
| Recipe | Servings → ingredient amounts | ✅ `recipe.spec` |
| Recipe | Plan (adding also lists groceries) | ✅ `recipe.spec` |
| Plan | Cook (hand-off and marking cooked) | ✅ `plan-cook-flow.spec` |
| Plan | Grocery sync | ✅ `planning.spec`; plan rows are never merged by hand-added amounts |
| Cook mode | Session resume and stop | ✅ `plan-cook-flow.spec` |
| Cook mode | Pantry deduction after cooking | ⚠️ already built: the Finish screen proposes amounts, applies only checked rows, keys each cook so a retry cannot deduct twice, and can be undone. Not yet browser-tested |
| Pantry | Cook with what you have | ⚠️ shared `kitchen.pantry` store |
| Kitchen | Pantry, grocery list, saved recipes | ⚠️ reads the shared stores |
| Discover | Community posts and recipes | ⚠️ |
| AI generation | Search, validation, images | ⚠️ images only once storage is connected |
| Accounts | Pantry, plan and saved recipes across devices | ❌ waiting for Supabase keys |

## Next priorities (impact, effort, risk)

1. Connect Supabase: account sync and photo storage turn on with keys only. High impact, low effort, low risk.
2. Retire the unlinked routes (`challenges/achievements`, `challenges/create`, `challenges/duet`, `chef/talk`, `home/chef`, `home/filters`, `home/want`) after checking that no shared links use them. Low effort, low risk.
3. Browser-test the existing pantry deduction after cooking, including retry and undo. High impact, low effort.
4. One validator shared by both AI recipe pipelines. High impact on accuracy, medium effort.
5. Update the 11 search browser tests to the new layout so they guard search again. Low effort.
6. Fold Reels into Discover so there is one video experience. Medium effort.
