# Cuisine baseline report (Phase 1)

Measured on 2026-11-10 before any fix. The code under test was served from the untouched tree on a local staging instance (`:5601`, bundled database, `OPENAI_API_KEY` empty, so no model calls and no cost).

## What was verified about the earlier audit

| Claim or assumption | Finding |
|---|---|
| The API on `:5556` runs the current code | It did not. It was started earlier and was stale. It was left running and untouched. All measurements use a fresh instance on `:5601`. |
| The audit's numbers can be reproduced from its artifacts | They could not. The artifacts in the repo did not match what the audit reported. |
| The audit corpus is an independent test | It was circular. Its expectations were derived from the catalog it tested. A catalog cannot fail a test written from the catalog. |
| The test suite is green | It was not. 15 backend tests were failing before any change. |
| Search is fast | A warm request took about 2 s on the original code. |
| Known dishes are found | `suya` returned Soya, because the spell-corrector treated one stored dish as a misspelling of another. |

## How the baseline was measured

* Benchmark `v1`: 20,621 requests across 25 categories, 564 dishes, 171 countries, 6 continents. Ground truth was written by hand with Wikipedia evidence tiers A/B/C (439/67/58 dishes). The benchmark does not read the catalog.
* Split: 16,252 dev and 4,369 holdout, by `sha1("cuisine-holdout-v1:" + dishId) mod 5`. The holdout is never used to choose a fix.
* Sample run: 100 requests per category from dev (2,584 requests, 2,117 scored) and 40 per category from holdout (972 requests, 825 scored). The sampler is deterministic. The full 20,621 were not run.
* The scored set is smaller than the request set because assistant-type categories (substitution, safety, troubleshooting, scaling, meal plan: 418 dev requests) need a model and were not run.

## Baseline results (original code, dev sample, n = 100 per category)

| Metric | Baseline | Target |
|---|---|---|
| Known-dish Precision@1 (among answered, n = 94) | 82.98% | at least 99% |
| Known-dish Coverage@1 (all asked, n = 266) | 29.32% | not a gate |
| Wrong-dish rate | 6.02% | under 0.1% |
| Typo Recall@10 | 22.83% | at least 95% |
| Country + dish accuracy | 35.71% | at least 98% |
| Country recognition | 15.5% | not a gate |
| Hard constraint violations | 3 of 100 | 0 |
| Search latency p50 / p95 | 4.6 s / 7.9 s | p95 under 500 ms under a specified load |

Latency caveat: the baseline run took 4,475 s with concurrency 2 on a developer laptop that was also running other work. It is a contended number. It shows the order of magnitude, not a staging result.

Per-category pass rate, baseline holdout sample: country 30%, city 0%, region 23.5%, ingredients 47.5%, diet and allergy 57.5%, technique 52.5%, occasion 36.8%, exact name 42.5%, alias 20%, typo 17.5%.

Raw files: `benchmark/results/baseline-pre-fix/`.

## One safety finding at baseline

`fitsDiet` trusted a recipe's stored `diet` label for allergen limits. A recipe labeled Nut-Free that listed peanut butter passed a nut-free search. Pad Thai with peanut butter was returned for "nut free". This was the highest-priority fix.

## Honest reading

The largest dish-identity loss is not a ranking problem. Most identity failures are "no result": the dish is not in the catalog or the dish table. Whether an AI fallback can fill that gap is NOT TESTED, because staging has no model key and no paid run was approved.
