# Cuisine fix history

Each row: what failed, the root cause found, the fix, and the test that now guards it. All fixes are in the working tree. **None is deployed.** The tree is on branch `recovery/production-2026-11-10`; production runs tag `deployed-2026-11-10`.

## Validation cycles

| Cycle | Run | Result |
|---|---|---|
| 0 Baseline | `benchmark/results/baseline-pre-fix`, backend suite on the deployed commit | Precision 82.98% dev, 14 backend failures on the deployed code |
| 1 to 8 | `iter-01` to `iter-08` (earlier sessions) | Precision 86.02% dev at iter-08, country recognition 15.5% to 95%, hard-constraint violations 3 to 0, p50 latency 4,577 ms to 345 ms |
| 9 | `iter-09-sample`, backend 599 pass, browser 591 pass, load test, validators | Precision 87.10% dev, 80.00% holdout |

Cycles 1 to 8 were run before this session's summary began. Their per-cycle fix notes are in the earlier reports (`CUISINE_UNIVERSAL_SEARCH_AUDIT.md`, `CUISINE_2M_SEARCH_READINESS.md`, `CUISINE_BASELINE_REPORT.md`) and the raw results are in `benchmark/results/`. I have not re-derived them here.

## Fixes in this stretch

| # | Failure | Root cause | Fix | Guard |
|---|---|---|---|---|
| 1 | 11 of 14 backend failures: new posts invisible (P0) | `audience` dropped from the post object in `backend/feed.js` when `postFoodTags` was spread in | restored `audience` | `feed.test.js` (existing) |
| 2 | 3 backend failures: Sushi, Ramen, a Sushi record | A single-word dish name that is really a family hid its own page | `broad` flag on dish records (`shared/world.js`, `dish-families.js`), suggestion filter in `dish-suggestions.js`, test premises moved to bakso and tteokbokki | `dish-suggestions.test.js`, `dish-families.test.js` |
| 3 | Ingredient-ranking test timed out; 138 ms per keystroke | Per-query work repeated per candidate in `search-suggestions.js` | hoisted tokens, memoized place and closeness checks (about 6 ms) | existing suggestion tests |
| 4 | Wikipedia and Wikidata answered 429 during verification | Calls fired in a burst | host spacing and `Retry-After` retry | `external-evidence.test.js` |
| 5 | `verify-ground-truth.mjs` killed mid-run could corrupt `evidence.v1.json` | Direct write, no checkpoint | atomic temp-file write, `--fresh`, previous file kept as `evidence.v1.prev.json`, exit code 2 if incomplete | rerun produced 564 of 564 records |
| 6 | Timer completion alert never fired | Alert effect depended on `timers`, which does not change at zero | one-second tick state in `RecipeScreen.tsx` | `cooking-timer.spec.ts` x3 viewports |
| 7 | Every browser test redirected to `/onboarding` | The `pageErrors` fixture (which also sets the onboarded flag) was not automatic | `{ auto: true }` in `e2e/tests/fixtures.ts` | `navigation.spec.ts:51` and all specs |
| 8 | "tapa lapa" found nothing | Two-word spelling of a one-word dish | joined-word retry accepted only if the top result's name or alias equals the joined spelling | `gambia-check.mjs`: 29 of 30 spellings |
| 9 | "the Gambia", "food from the Gambia", "the Netherlands" did not resolve | `matchCountry` required the exact name | leading "the" is tolerated (`shared/world.js`) | `country-article.test.js` (6) |
| 10 | "Vegan Eru Delight" (crayfish) passed the gate | Gate checked the diet tag only, not the title | `diet-title` critical finding for vegan, vegetarian, gluten-free, nut-free titles | `diet-title-claims.test.js` (5); 2 of 206 stored recipes flagged, 0 false positives |
| 11 | `/api/catalog/coverage` 12 to 16 s on production; no health endpoint | Query run on every call | 5 minute shared result with single flight; `GET /api/health` | health checked by hand (200); coverage second call 1.8 ms on the local database |
| 12 | Six search specs, three recipe and planning specs failed | Stale expectations after the Explore redesign and quantity display change | specs rewritten to the current screens, intent kept (see E2E report for each) | the same specs, 591 of 591 pass |
| 13 | Gambian dishes: Benachin, Plasas, Mbahal missing or misnamed | not in the dish records | Mbahal, Benachin and Plasas records with the FAO source | `gambia-check.mjs` 8 of 8 |

## Tried and reverted

* Sharing one presented copy of the catalog on the search-miss path. A miss went from about 280 ms to about 200 ms on a noisy machine, photos could be 30 s stale, so I reverted it. The real cost is elsewhere.

## Found and not fixed

* 11 stored recipes with false diet tags, 14 with no poultry doneness cue, 65 steps without a heat or doneness cue (validation report).
* One process serves about 8 to 9 searches a second (performance report).
* The same timer shown twice in cooking mode.
* Missing browser specs for pantry, creator profiles, follow, Studio upload, captions, voiceover and publishing.

## Process mistakes worth knowing

* Phase 0 first said there was no regression. That was wrong; I corrected `CUISINE_PRODUCTION_RECOVERY.md` after the backend tests showed the feed fault.
* I started `node backend/index.js` once without the isolated environment. No listener remained afterward, and I did not repeat it.
* A full 16,252-request benchmark run was started by mistake instead of the 2,584-request sample, and could not be stopped from this session. See "Left running" in `CUISINE_RELEASE_READINESS.md`.
