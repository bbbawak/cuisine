# Cuisine global benchmark

Date 2026-11-10. Staging only: an isolated local API with no model key. The baseline report `CUISINE_BASELINE_REPORT.md` is unchanged.

**Result in one line: known-dish precision at rank 1 is 87.1% on the development split and 80.0% on the sealed holdout, against a 99% target. The gate is not met.** The more serious number is coverage: only about 30% of known-dish queries get the right dish at rank 1, because the staging index does not hold the other dishes and nothing can be generated without a model key.

## The benchmark

* 20,621 requests in `benchmark/requests/` (dev 16,252, holdout 4,369), 28 categories: exact names, rare dishes, aliases, other languages, other scripts, transliterations, typos, partial words, natural phrases, country, city, region, ambiguous names, ingredients, diet and allergy, budget, time, technique, equipment, occasion, authenticity, unknown strings, pantry, substitution, safety, troubleshooting, scaling, meal plans.
* Ground truth: 564 dishes (`benchmark/ground-truth/dishes.v1.txt`, written from general culinary knowledge and not derived from Cuisine's catalog) and about 170 countries (`countries.v1.txt`). The dishes are checked against English Wikipedia by `verify-ground-truth.mjs` (see "Evidence file" below).
* The holdout was written separately and was **not read to choose fixes**. Only its aggregates are shown. I did not look at per-request holdout results.
* Run size for this report: the same stratified sample as every earlier iteration so numbers compare: dev 100 per category (2,584 requests) and holdout 40 per category (972). A run of all 16,252 dev requests was started and abandoned after roughly 5,000 because it takes over two hours on this machine. **It did not finish, so there is no full-set result.** The 3,556 requests below exceed the 1,000-query minimum.
* Nine iterations are recorded in `benchmark/results/` (`baseline-pre-fix`, `iter-01` to `iter-08`, `iter-09-sample`): that is the baseline plus at least five fix-and-retest cycles.

## Gates, three runs

Precision, recall and coverage are reported separately. Precision is correct top result over queries that returned a result. Coverage is correct top result over all queries of that type, including dishes the index does not hold. **Precision was not raised by returning fewer results**: `no-result` counts in coverage, and the wrong-dish rate is its own line.

| Gate (dev split) | Target | Baseline | iter-08 | iter-09 |
|---|---:|---:|---:|---:|
| Known-dish precision at 1 (n=93 dishes) | 99 | 82.98 | 86.02 | **87.10** (95% CI 80.2 to 93.6) |
| Known-dish coverage at 1 (n=266) | not set | 29.32 | 30.08 | **30.45** |
| Wrong-dish rate | under 0.1 | 6.02 | 4.89 | **4.51** (2.26 in iter-08 confirmed against ground truth) |
| Typo recall in the first 10 | 95 | 22.83 | 22.83 | **22.83** |
| Country plus dish accuracy | 98 | 35.71 | 37.76 | **37.76** |
| Country recognition | not set | 15.5 | 95.0 | **95.5** |
| Country browse recall of known dishes | not set | 13.79 | 24.39 | **24.39** |
| Hard-constraint violations (diet, allergy, time, required ingredient) | 0 | 3 | 0 | **0** (n=100) |

| Gate (sealed holdout) | Baseline | iter-09 |
|---|---:|---:|
| Known-dish precision at 1 (n=35) | 78.79 | **80.00** (CI 60.5 to 97.0) |
| Known-dish coverage at 1 (n=93) | 27.96 | **30.11** |
| Wrong-dish rate | 7.53 | **7.53** |
| Typo recall in the first 10 | 16.67 | **16.67** |
| Hard-constraint violations | 1 | **0** |

The holdout precision sample is 35 dishes. Its confidence interval is wide, so "80%" and "87%" are not distinguishable. The holdout is worse than dev on wrong-dish rate (7.5% against 4.5%), which is the usual gap between data you fixed against and data you did not.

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

* The filters work: diet and allergy 98, time 100, ingredients 93, technique 95, country 81, city 87, and **zero hard-constraint violations** in 100 constrained queries on both splits. Those are real gains from the baseline.
* The names do not. Exact-name is 49 of 100. In 49 of the other 51, the reply was "no result", not a wrong dish: **the index does not hold the dish.** Rare dishes pass 14 of 100, with 81 no-result.
* The size explains it: `dishRecords()` holds 274 built-in dishes, and the benchmark names 564. The index cannot know a dish it was never given, and adding the benchmark's own dish list to the index would be training on the test, so I did not.
* Misspellings, other scripts and transliterations stay between 19 and 32. The correction step can only repair a spelling toward a dish the index already holds.
* **The 99% precision target cannot be reached by tuning search on a finite catalog**, and I will not reach it by hiding queries. It needs the Global Food Knowledge Engine to resolve and generate a dish that the index lacks. The engine's evidence and tiering code is built and unit tested (`CUISINE_ARCHITECTURE.md`), but generation itself is **NOT TESTED** because it needs a model key and a spending cap you have not set.

## Evidence file

`benchmark/ground-truth/evidence.v1.json`, rerun in the foreground with `--fresh`, atomic writes and checkpoints (`verify-ground-truth.mjs`); the previous file is kept as `evidence.v1.prev.json`.

| Status | Dishes |
|---|---:|
| source-checked (English Wikipedia page exists, is not a disambiguation, names an asserted country or demonym) | 439 |
| page exists, country unconfirmed | 67 |
| disambiguation page | 15 |
| not found | 43 |
| **Total** | **564** |

This checks identity and country against one source. It does **not** verify any recipe, ingredient or authenticity, and the file says so in its `limits`. The 125 dishes outside "source-checked" need manual review or a second source. The A, B and C tiers live in `dishes.v1.txt`; I did not re-derive them.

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
node benchmark/gambia-check.mjs http://127.0.0.1:5611
node benchmark/verify-ground-truth.mjs --fresh
```

## Limits of this benchmark

* Ground truth is one source family (English Wikipedia). A dish Wikipedia lacks cannot be scored, and a Wikipedia-biased list favors dishes Wikipedia knows.
* The "human culinary review" the brief asks for for authenticity claims has **not been done**.
* Latency in these runs is not a load test (see `CUISINE_PERFORMANCE_REPORT.md`).
