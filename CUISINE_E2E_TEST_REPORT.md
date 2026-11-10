# Cuisine E2E test report

Run 2026-11-10 against local staging: the production web bundle (`web-build`) served by `scripts/serve-web.cjs`, calling an isolated API (own data folder, `OPENAI_API_KEY` empty, rate limit scaled). Nothing touched production or real accounts. Every test signs up its own throwaway account.

## Result

Command (from `e2e/`):

```
npx playwright test -c staging.config.ts --timeout=45000 community-navigation community.spec cooking-timer navigation onboarding plan-cook-flow planning recipe search
```

**591 passed, 0 failed, 0 flaky, 0 skipped, 17.4 minutes.** Projects: phone 390x844 (touch), tablet 820x1180, desktop 1440x900. 197 tests per project.

| Spec | Tests per project | What it proves |
|---|---:|---|
| `navigation` | 165 | Every route renders at 390, 768 and 1280 px without a page error or React warning. The five tabs open and mark the active tab. |
| `search` | 11 | Discovery at three widths, misspelling suggestions, Enter on a misspelling opens the right dish, ingredient search, bounded result pages (12 a page, next page, query change resets), failure shows retry, combined filters persist while the query changes, cuisine directory, suggestions lead to full results, an ingredient filter that matches nothing names the constraint and clears. |
| `recipe` | 5 | Overnight soak counted in time, servings scale as kitchen fractions, cooking mode timer, add to plan adds groceries, shopping choices merge. |
| `cooking-timer` | 3 | Pause holds the time, resume continues, reset restores the full time. A finished timer says so, raises an alert, notifies once, can be extended or dismissed. A running timer survives a reload. |
| `planning` | 3 | A generated week has breakfast, lunch and dinner with no repeat in a day. Groceries follow the plan and keep hand edits, ticks and manual items. A weekday time limit keeps weekday dinners short. |
| `plan-cook-flow` | 3 | Plan hands a meal to Cook and completion marks only that slot. Cook can stop without touching the plan. One shopping checklist. |
| `community` | 3 | A video post links a catalog recipe, plays in Cooking Reels and keeps its place. The server refuses fake videos and recipes that are not in the catalog. A bad room code explains itself. |
| `community-navigation` | 3 | Community gives each activity one home at 390 and 1280 px. Legacy links reach the matching section. |
| `onboarding` | 1 | First run asks four short questions and allergies hide matching dishes. |

The timer tests use `page.clock`, so they check logic, not real elapsed time or a real notification permission prompt.

## Failures found on the way, with root cause and fix

| Failure | Root cause | Fix | Regression test |
|---|---|---|---|
| Timer completion alert never fired | The alert effect in `RecipeScreen.tsx` depended on `timers`, which does not change when a timer reaches zero. | Added a one-second tick to the effect dependencies. | `cooking-timer.spec.ts` (3 tests) |
| New first-run redirect sent every test to `/onboarding` | The `pageErrors` fixture, which also set the "already onboarded" flag, only ran when a test asked for it. | Made the fixture automatic (`{ auto: true }`). The redirect itself is correct for a real first visit. | `navigation.spec.ts:51`, every other spec |
| 11 backend feed tests (shipped P0) | `backend/feed.js` dropped `audience` from new posts. | Restored the field. | existing `feed.test.js` |
| `search.spec` (6 tests) | Stale: the Explore screen was redesigned (chips read "30 min or less", the directory moved to `/home/cuisines`, a misspelling now opens the dish, cards hold save and cook buttons so button counts tripled). | Specs rewritten to the current screen, each keeping its original intent. The ingredient-match check moved to the API the screen uses because the screen shows 12 a page. | the same specs |
| `recipe.spec` servings | Stale: counted food now reads "1½ Onion", never "1 pcs Onion" (by design in `shared/quantity-display.js`). | Test expects the new label and still forbids "pcs Onion". | same |
| `planning.spec` weekday limit | Stale labels: "Under 30 min" is now "30 min or less" and the second group is "Days with a different limit". | Updated labels. | same |

I changed the expected text in stale specs. I did not remove an assertion's purpose, but a reviewer should read the `search.spec.ts` diff, because "the UI changed" is exactly the argument that can hide a regression.

## Not tested by a browser

| Journey from the brief | Status |
|---|---|
| New user onboarding | Tested (1 test). Not tested: the four questions' effect on Home beyond allergies. |
| Homepage discovery | Only through the route sweep and `search` discovery tests. The homepage redesign is **not implemented**, so there is nothing new to test. |
| Recipe saving | **No dedicated spec.** Adding a recipe to the plan is tested; saving to a collection is not. |
| Pantry management | **No spec.** Only unit tests in `backend/test` and `src/lib`. |
| Grocery list | Tested through planning and recipe specs. |
| Creator profiles, follow and unfollow | **No spec.** |
| Studio video upload | Community video post tested. A Studio upload with captions and voiceover is **not tested**. |
| AI captions and voiceovers | **Not tested.** Needs a model key. |
| Recipe publishing | **No spec.** |
| Returning-user session | Covered only by the timer reload test. No dedicated spec. |
| Real timer notification and sound | **Not tested.** Needs a real device or browser permission. |
| Production | **Not tested.** No browser test was run against production. |
| `phase2-journey.spec.ts` | Needs a model key (it generates Khachapuri). In the last phone-project run after the exclusion fix, the whole phone project ran including it: **199 passed, 2 failed**. The 2 failures are this spec's phone and desktop tests, which stop at "The recipe service is not configured" because staging has no key. That matches the earlier "not run" status, but I did not re-run them against the pre-fix code to prove it. They are **NOT TESTED**, not passed. |

## Known UX defect, not fixed

On a step with a wait, cooking mode shows the same timer twice (in the step and again in the "Check this step" card). Both start the same timer. It is harmless but confusing. The test uses `.first()`.

## Evidence

The console log of the run is `/tmp/e2e-final.log` (not committed), and `e2e/test-results-staging/` holds a screenshot for every test. That run used `--reporter=list,json`, so it did not rewrite `e2e/report-staging/` or `e2e/staging-results.json`; those files are from an earlier, smaller run and should not be read as this result. The two earlier partial runs are superseded.
