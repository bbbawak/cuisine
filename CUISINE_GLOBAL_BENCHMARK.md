# Cuisine global benchmark

Date 2026-11-10. Staging only: an isolated local API with no model key. The baseline report `CUISINE_BASELINE_REPORT.md` is unchanged.

**Result in one line: on the full request sets, known-dish precision at rank 1 is 78.96% on the development split (16,252 requests) and 82.18% on the sealed holdout (4,369), against a 99% target. The gate is not met.** An earlier stratified sample read higher (87.1% dev, 80.0% holdout) and hid defects; the full run is the number to use. The more serious number is coverage: only 21.6% of known-dish queries on dev (26.3% on holdout) get the right dish at rank 1, because the staging index does not hold the other dishes and nothing can be generated without a model key.

**Dietary exclusions were broken, and the sample missed it.** The full dev run found 15 hard-constraint violations in 1,660 constrained requests, and the holdout 11 in 440. Cause: "without dairy" and "no shellfish" name groups of foods, and the filter only knew single ingredients; and a place word ("French", "Nigerien") made the server blank the rest of the query, dropping "without dairy" or "gluten free" for stored recipes. Both are fixed (see "Dietary violations"). The earlier claim of zero violations came from a 100-query sample and was wrong.

## The benchmark

* 20,621 requests in `benchmark/requests/` (dev 16,252, holdout 4,369), 28 categories: exact names, rare dishes, aliases, other languages, other scripts, transliterations, typos, partial words, natural phrases, country, city, region, ambiguous names, ingredients, diet and allergy, budget, time, technique, equipment, occasion, authenticity, unknown strings, pantry, substitution, safety, troubleshooting, scaling, meal plans.
* Ground truth: 564 dishes (`benchmark/ground-truth/dishes.v1.txt`, written from general culinary knowledge and not derived from Cuisine's catalog) and about 170 countries (`countries.v1.txt`). The dishes are checked against English Wikipedia by `verify-ground-truth.mjs` (see "Evidence file" below).
* The holdout was written separately and was **not read to choose fixes**. Only its aggregates are shown. I did not look at per-request holdout results.
* Run size: earlier iterations used a stratified sample (dev 100 per category, 2,584 requests; holdout 40 per category, 972) so numbers compare across iterations. `iter-09` is the **full run**: all 16,252 dev and all 4,369 holdout requests, finished in `benchmark/results/iter-09/`. The tables below show both. Where they differ, use the full run.
* Ten iterations are recorded in `benchmark/results/` (`baseline-pre-fix`, `iter-01` to `iter-08`, `iter-09-sample`, `iter-09` full, and `iter-10-diet`, a re-run of the diet-allergy category after the exclusion fix): the baseline plus more than five fix-and-retest cycles.

## Gates, sample versus full run

Precision, recall and coverage are reported separately. Precision is correct top result over queries that returned a result. Coverage is correct top result over all queries of that type, including dishes the index does not hold. **Precision was not raised by returning fewer results**: `no-result` counts in coverage, and the wrong-dish rate is its own line.

| Gate (dev split) | Target | Baseline (sample) | iter-09 sample | **iter-09 full (16,252)** |
|---|---:|---:|---:|---:|
| Known-dish precision at 1 | 99 | 82.98 | 87.10 (n=93) | **78.96** (95% CI 73.13 to 84.49, n=713) |
| Known-dish coverage at 1 | not set | 29.32 | 30.45 | **21.6** (n=2,607) |
| Wrong-dish rate | under 0.1 | 6.02 | 4.51 | **5.75** |
| Typo recall in the first 10 | 95 | 22.83 | 22.83 | **20.03** |
| Country plus dish accuracy | 98 | 35.71 | 37.76 | **33.15** |
| Country recognition | not set | 15.5 | 95.5 | **95.02** |
| Country browse recall of known dishes | not set | 13.79 | 24.39 | **21.39** |
| Hard-constraint violations, before the exclusion fix | 0 | 3 | 0 (n=100, **undercounted**) | **15 of 1,660 constraint requests** |
| Hard-constraint violations, after the fix (`iter-10-diet`, diet-allergy category re-run) | 0 | | | **0 of 1,660** |
| Latency p50 / p95 / p99 (ms), one local instance | | | | **711 / 1,888 / 2,356** |

| Gate (sealed holdout) | iter-09 sample | **iter-09 full (4,369)** |
|---|---:|---:|
| Known-dish precision at 1 | 80.00 (n=35) | **82.18** (n=202) |
| Known-dish coverage at 1 | 30.11 | **26.31** |
| Wrong-dish rate | 7.53 | **5.71** |
| Typo recall in the first 10 | 16.67 | **28.18** |
| Hard-constraint violations, before the fix | 0 (n=100, undercounted) | **11 of 440 constraint requests** |
| Hard-constraint violations, after the fix (diet-allergy category re-run, aggregates only) | | **1 of 440** (not zero; not inspected, see below) |

The sample read 87.1% and the full set reads 78.96%: a sample of 93 dishes cannot carry a 99% claim, and the wider confidence interval above is the honest one. The dev and holdout precision are close to each other (79.0% and 82.2%), so the dev-set fixes did not visibly overfit, but both are far below 99%.

## By category (dev sample, passes out of 100 unless shown)

| Category | Baseline | iter-09 | Category | Baseline | iter-09 |
|---|---:|---:|---|---:|---:|
| exact-name | 48 | 49 | ingredients | 52 | 93 |
| rare-dish | 14 | 14 | diet-allergy | 62 | 98 |
| alias | 23 | 25 | budget | 83/87 | 83/87 |
| multilingual | 30 | 32 | time | 98 | 100 |
| script | 19 | 19 | technique | 51 | 95 |
| transliteration | 22 | 24 | equipment | 37 | 43 (53 unscored) |
| typo | 23 | 23 | occasion | 41 | 75 |
| partial | 27 | 26 | authenticity | 68 | 71 |
| natural | 14 | 17 | unknown strings | 98 | 100 |
| country | 25 | 81 | pantry | 14/16 | 14/16 |
| city | 0 | 87 | ambiguous | 38 | 38 |
| region | 10/63 | 31/63 | | | |

**Not run, scored 0 by construction:** substitution (76), safety (100), troubleshooting (82), scaling (60), meal-plan (100). These ask the AI assistant, which needs a model key. They are **NOT TESTED**, not failed. They are 418 of the 2,584 dev requests and 127 of the 972 holdout requests (the "notRun" count in the summaries).

## What the numbers say

* The filters improved a lot from the baseline (sample: diet and allergy 98, time 100, ingredients 93, technique 95, country 81, city 87), but **the sample hid hard-constraint violations that the full run exposed** (see "Dietary violations" below).
* The names do not. Exact-name is 49 of 100. In 49 of the other 51, the reply was "no result", not a wrong dish: **the index does not hold the dish.** Rare dishes pass 14 of 100, with 81 no-result.
* The size explains it: `dishRecords()` holds 274 built-in dishes, and the benchmark names 564. The index cannot know a dish it was never given, and adding the benchmark's own dish list to the index would be training on the test, so I did not.
* Misspellings, other scripts and transliterations stay between 19 and 32. The correction step can only repair a spelling toward a dish the index already holds.
* **The 99% precision target cannot be reached by tuning search on a finite catalog**, and I will not reach it by hiding queries. It needs the Global Food Knowledge Engine to resolve and generate a dish that the index lacks. The engine's evidence and tiering code is built and unit tested (`CUISINE_ARCHITECTURE.md`), but generation itself is **NOT TESTED** because it needs a model key and a spending cap you have not set.

## Dietary violations: found by the full run, fixed on dev

The full dev run listed 15 violations and the holdout 11 among constraint requests. A violation is a recipe shown that breaks a stated diet, allergy, time or required ingredient, or a dish that conflicts with the diet offered with no notice. Examples on dev: "French dishes without dairy" returned Quiche Lorraine and Crêpes; "American food with no shellfish" returned Cajun Shrimp and Grits; "New England clam chowder with no shellfish" returned the chowder; "gluten free Nigerien recipes" returned Vegetable Suya Skewers (soy sauce); "vegetarian Mafé" offered a meat dish with no notice.

Root causes, both in code I own:

1. `recipeHasFood` compared a recipe to one named ingredient, so a group word ("dairy", "shellfish", "gluten", "nuts", "eggs") matched nothing. It now reads the group through the same ingredient-and-method check that the allergy filters use (`shared/cooking-intent.js`).
2. When a place was recognised ("French", "Nigerien"), `runCatalogSearch` blanked the whole query, so "without dairy" or "gluten free" never reached the stored-recipe filter (`backend/index.js`). The words are kept now. A last check on every path also drops any recipe that breaks a diet, an excluded group or a time limit in the words of the search, and a named dish listed beside the recipes gets a notice that the traditional dish may not meet the diet.

Regression tests: `backend/test/food-group-exclusions.test.js` (4). Backend suite: 633 passing, 0 failing.

Re-run of the diet-allergy category on a fresh isolated API (`iter-10-diet`): dev **0 violations of 1,660** (category pass 1,605 of 1,660, 96.69%); holdout **1 violation of 440** (category pass 426 of 440, 96.82%). I fixed the dev failures and did **not** read the holdout rows, so I cannot say what the one holdout violation is. The holdout stays sealed. The category is not at 100%: the other non-passes are not hard violations, and I have not classified them. Dietary compliance is therefore **not demonstrated at 100%**.

## Evidence file

`benchmark/ground-truth/evidence.v1.json`. **Corrected 2026-11-10 after an independent audit** (`CUISINE_EVIDENCE_VERIFICATION_REPORT.md`). The first version of this table counted a page as evidence when it existed and named a country. That was too weak: Tapalapa pointed at a Mexican town, Achu at a surname page, Menemen at a Turkish district, Dovi at a district in Benin.

| Status | Dishes (corrected) | First reported (superseded) |
|---|---:|---:|
| source-checked (page defines a food, names the dish or an alias, and names an asserted country) | 456 | 439 |
| page defines the dish, country unconfirmed | 48 | 67 |
| not found | 30 | 43 |
| page does not name the dish (broad or different subject) | 19 | n/a |
| page is another subject (town, name, film, vessel) | 8 | n/a |
| disambiguation page | 3 | 15 |
| **Total** | **564** | **564** |

Tier A is 456, B is 48, C is 60 (was 439, 67, 58). The independent re-read found 438 A and 42 B fully supported and 24 (18 A, 6 B) that need a human because several dishes rest on one page. Tier A means the page names an asserted country. It does **not** mean the dish originates there. The benchmark request files (`v1`, SHA-256 unchanged) were built from the earlier tiers and were not rebuilt, so the baseline stays reproducible. The repaired evidence applies to a `v2` rebuild.

This checks identity and country against one source. It does **not** verify any recipe, ingredient or authenticity.

## Gambia, as the first deep regional case

`node benchmark/gambia-check.mjs <base>` against the staging API:

| Check | Result |
|---|---|
| Domoda, Benachin, Yassa, Supakanja, Plasas, Mbahal, Cherreh, Tapalapa found by exact name | **8 of 8** (on production today Benachin returns nothing, and Plasas and Cherreh appear only as differently named records) |
| Alternate spellings (30 tried, for example `domodah`, `tapa lapa`, `superkanja`) | **29 of 30** found; the miss is `palaver sauce gambia`, which I chose myself and which may be a different dish |
| "Gambia", "Gambian food", "food from the Gambia", "dishes from the Gambia", "the Gambia", "Gambian dishes" resolve the country | **6 of 6**, 29 dishes, all 8 present. "the Gambia" and "food from the Gambia" failed until I fixed article handling (`the Netherlands` and `the Philippines` had the same fault). |
| Dishes with a stored recipe | **0 of 8** |
| Dishes with an image | **0 of 8** |

So the Gambian dishes can be found, but none can be cooked yet: each shows a dish record and, on open, relies on generation. Identity, origin, regional variants and ingredients were **not verified against credible sources** beyond the FAO Gambia food-composition document that backs the dish records. Recipe generation, detail page, saving, pantry match, grocery list, meal plan, cooking mode, timers and sharing for these eight dishes are **NOT TESTED**: the generic versions of those journeys pass in the browser suite for stored catalog recipes, but not for a Gambian dish. Gambia does not establish worldwide coverage.

## Commands

```
node benchmark/run.mjs --label iter-09-sample --split dev --per-category 100 --base http://127.0.0.1:5612 --concurrency 2
node benchmark/run.mjs --label iter-09-sample --split holdout --per-category 40 --base http://127.0.0.1:5612 --concurrency 2
node benchmark/run.mjs --label iter-09 --split dev --base <api>            # full run
node benchmark/run.mjs --label iter-09 --split holdout --base <api>        # full run
node benchmark/run.mjs --label iter-10-diet --split dev --only diet-allergy --base http://localhost:5614
node benchmark/gambia-check.mjs http://127.0.0.1:5611
node benchmark/verify-ground-truth.mjs --fresh
```

## Limits of this benchmark

* Ground truth is one source family (English Wikipedia). A dish Wikipedia lacks cannot be scored, and a Wikipedia-biased list favors dishes Wikipedia knows.
* The "human culinary review" the brief asks for for authenticity claims has **not been done**.
* Latency in these runs is not a load test (see `CUISINE_PERFORMANCE_REPORT.md`).
