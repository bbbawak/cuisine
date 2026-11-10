# Cuisine intelligence audit

Date 2026-11-10. Written after the work, from what I read and ran. Where I did not inspect something, it says so.

## What exists

| Area | Current implementation | Evidence it works |
|---|---|---|
| Stack | Expo / React Native web front end, Express API (`backend/index.js`), embedded Postgres (PGlite) locally and Supabase Postgres in production, `shared/*.js` used by both sides, Vercel project `chefbuddy` | 599 backend tests pass, 591 browser tests pass |
| Dish identity | `shared/world.js` holds 274 built-in dish records (`dishRecords()`) with countries, aliases and kinds, plus `dish-families`, `dish-suggestions`, `country-demonyms`, `country-regions` | benchmark below |
| Search | `runCatalogSearch` over stored recipes, `searchCatalog` and `correctQuery` over built-in dishes, word-by-word spelling correction, joined-word retry ("tapa lapa" to Tapalapa), country, diet, time and ingredient filters | 0 hard-constraint violations in 100 constrained queries on both splits |
| External evidence | `shared/external-evidence.js`: Wikidata, Wikipedia and TheMealDB adapters in parallel, 4 s timeout each, per-host spacing and retry on 429, 24 h cache only when every adapter answered, tiering by independent source family | 2 test files, including a 50-way concurrent run; live Wikipedia and Wikidata only |
| Recipe generation | `askStructuredRecipe`, `writeChecked`, `validateRecipe`, `acceptanceErrors`; one repair on an evidence mismatch; durable job table `cuisine_generation_jobs` | tested with a stand-in model; **never run against live OpenAI** |
| Cache | Key `v2|dish|place|diet|protein|minutes[|required|excluded]` in `shared/recipe-memory.js`; in-process single flight plus a database row per key | single process only |
| Images | Image library, licensed Commons photos with credit, generated image fallback (`gpt-image-1-mini`, 25 USD a month cap in code), labels on every non-photograph | `CUISINE_IMAGE_AUDIT.md` |
| Quality gate | `shared/recipe-quality.js` `assessRecipe` | independent validator disagrees on many recipes, see validation report |

## Defects found, with status

| # | Defect | Severity | Status |
|---|---|---|---|
| 1 | New community posts invisible to others (`audience` dropped in `backend/feed.js`). It shipped to production. | P0 | **Fixed in the working tree, not deployed.** Needs your decision: rollback or hotfix (see `CUISINE_PRODUCTION_RECOVERY.md`). |
| 2 | Timer completion alert never fired (effect dependency) | P1 | Fixed in the tree, covered by 3 browser tests, not deployed |
| 3 | Known-dish precision 86% (87.1% now) against a 99% target; coverage about 30% | P1 | **Open.** Needs generation to resolve dishes the index lacks. |
| 4 | "the Gambia", "the Netherlands", "the Philippines" did not resolve as countries | P2 | Fixed, 6 tests |
| 5 | Title says "Vegan" but ingredients contain crayfish or cheese, and the gate said `pass` | P1 | Fixed in the gate (2 stored recipes now flagged). The 2 recipes are untouched. |
| 5b | Dietary exclusions ("without dairy", "no shellfish", "gluten free" with a place) returned dishes that break the limit: 15 of 1,660 constraint requests on dev, 11 of 440 on holdout in the full run | P0 | **Fixed in tree**, dev 0 of 1,660 after the fix, holdout 1 of 440 (sealed, not inspected). **Production still has it.** |
| 6 | 11 stored recipes carry a false diet tag, 14 poultry or meat recipes lack a doneness cue, 65 have a step with no heat or doneness cue | P1 | **Open** for stored recipes. The app hides the false tags when presenting. |
| 7 | `/api/catalog/coverage` took 12 to 16 s on production, no `/api/health` | P2 | Fixed in the tree (5 minute shared result, health endpoint). Production not re-measured. |
| 8 | Search throughput about 8 to 9 per second per process, no response cache | P2 | **Open**, see performance report |
| 9 | Search suggestions took about 135 ms per keystroke | P2 | Fixed (6 ms), not deployed |
| 10 | Sushi and Ramen gave wrong or missing results after the broad-dish change | P2 | Fixed (`broad` flag), 3 tests |
| 11 | Gambian dishes: Benachin returned nothing in production; none has a recipe or image | P1 | Discovery fixed (8 of 8 by name). Recipes and images **open**. |
| 12 | `node_modules` is tracked in git and no remote exists | P2 | **Open**. Commit and archive exist only on this machine. |
| 13 | Cooking mode shows the same step timer twice | P3 | Open |
| 14 | A Studio upload, captions, voiceover, creator profile, follow, publish and pantry have no browser spec | P2 | Open |

## Missing capabilities against the brief

| Brief | State |
|---|---|
| Supabase plus pgvector, vector search | **Not built.** Design only. No embedding table, no migration written, nothing applied. |
| Knowledge graph tables (regions, cuisines, variants, methods, creator recipes) | **Not built.** The dish records and aliases cover identity and country only. |
| Cache key with language, servings and generation version | **Not built.** Key is `v2`, and has none of the three. Today a Spanish or four-serving request reuses the English default. |
| Image retrieval order with creator photo first; image-to-dish validation; provenance table | **Not built** (see image audit). |
| Evidence from regional culinary sources, cookbooks, creators | **Only Wikidata and Wikipedia are live.** TheMealDB is coded but off by default pending its licence terms. Wikidata and Wikipedia count as one family, so no dish can reach "source-supported" from them alone, by design. |
| Confidence tiers Verified, Source-supported, AI-assisted, Insufficient | **Built and tested.** Only a stored reviewed recipe can be "verified". |
| Telemetry and a quality dashboard | **Not built.** No search-failure log, correction feedback, mismatch report or dashboard. The benchmark JSON files are the only record. |
| Homepage redesign | **Not implemented.** |
| Multi-instance duplicate-generation guard on Supabase | **Designed, not run.** |

## Proposed order of work

1. Decide on the P0: roll back, or approve a deploy of the fixed tree after staging.
2. Set a spending cap. Then run 20 to 50 real generations with logged tokens, and the live generation tests (`phase2-journey`, the five AI-assistant benchmark categories). Everything in the "NOT TESTED" lists waits on this.
3. Put a response cache in front of search and suggestions, and re-run the load test.
4. Cache key `v3` (language, servings, prompt version).
5. A second evidence family, starting with a licensed recipe dataset and regional sources, so that "source-supported" can happen.
6. Fix the 117 stored generated recipes by regenerating with the validator in the loop.
7. Image-to-dish validation and a provenance table.
8. pgvector and graph tables, written as a migration, tested on a staging Supabase project, never first on production.
9. Browser specs for the missing journeys.
10. Remove `node_modules` from git, add a remote.
