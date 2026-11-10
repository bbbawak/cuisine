# Cuisine performance and cost report

Date 2026-11-10. Everything here ran on one developer laptop against an isolated local API (embedded Postgres, no model key). **No production load was generated. No OpenAI call was made, so there is no measured AI latency or AI cost.**

## What was and was not measured

| Item from the brief | Status |
|---|---|
| Cached search latency | Measured, see below. Fails the 1 s p95 target under load. |
| Uncached search latency (retrieval only) | Measured. Fails the 3 s p95 target from 50 concurrent requests up. |
| AI generation latency | **NOT TESTED** (no key, no approved spending cap). |
| Search error rate | Measured. 0% up to 100 concurrent, 40.5% at 300 (client-side connection errors, root cause not isolated). |
| Concurrent request handling | Measured at 10, 50, 100 and 300 simultaneous requests from one client. |
| Supabase query performance | **NOT TESTED.** The local database is embedded Postgres, not Supabase. Production `/api/catalog/coverage` took 11.8 to 16.1 s per call on 2026-11-10 (Phase 0 report). |
| Image loading | **NOT MEASURED** beyond the browser tests passing (no broken image in the 591 tests; no timing). |
| Cache hit rate | **NOT MEASURED** as a rate. There is no response cache on `/api/catalog/search` (see finding 1). |
| OpenAI cost per generated recipe | **NOT MEASURED.** Estimate below, with stated assumptions. |
| Duplicate generation under concurrency | Tested with 50 simultaneous identical requests in one process: one generation. **Multi-instance behavior on Supabase is unproven.** |

## Load test

Command: `node benchmark/load-test.mjs --base http://127.0.0.1:5612 --levels 10,50,100,300 --rounds 5` (raw output: `benchmark/results/load-test.json`).

Each level fires N requests at the same instant, waits for all, and repeats 5 times. The mix per 10 requests: 4 searches for known dishes (warmed first), 2 suggest calls, 1 misspelled query, 1 natural-language phrase, 2 queries that nobody asked before (retrieval only). All GETs.

| Concurrent | Requests | Errors | p50 | p95 | p99 | Throughput |
|---:|---:|---:|---:|---:|---:|---:|
| 10 | 50 | 0% | 414 ms | 1,292 ms | 1,506 ms | 7.6/s |
| 50 | 250 | 0% | 2,954 ms | 5,538 ms | 5,975 ms | 8.5/s |
| 100 | 500 | 0% | 6,032 ms | 10,869 ms | 11,379 ms | 8.7/s |
| 300 | 1,500 | 40.5% (607 `TypeError: fetch failed`) | 7,821 ms | 19,147 ms | 20,607 ms | 14.3/s |

A single request on an idle server: 20 ms for a known dish, 98 to 136 ms for a first-time dish or misspelling, about 250 ms for an unknown query or a pantry phrase (`curl`, same machine).

**Conditions that make these numbers pessimistic.** The load client ran on the same laptop. A separate long benchmark (another API process plus client) was also running. The 40.5% at 300 may partly be client or operating-system connection limits, not the server. I did not isolate that, so do not quote it as a server failure rate.

### Findings

1. **One process serves about 8 to 9 searches a second, and latency grows in step with concurrency.** The event loop is the limit: work is serialized. Known-dish searches are cheap (about 20 ms) but unknown and misspelled queries cost 100 to 250 ms of CPU each, and they dominate the mix. Cached and uncached p95 are the same at every level, so nothing is being served from a response cache.
2. **Targets missed.** Cached p95 under 1 s: **missed** (1.29 s at only 10 concurrent, 5.7 s at 50). Uncached retrieval p95 under 3 s: met at 10 concurrent (1.24 s), **missed** from 50 (5.7 s).
3. **What this does not tell us about production.** Production runs on Vercel serverless. Instances scale out, so the single-process ceiling above is not the production ceiling. Production capacity is **unknown**. I did not test it, because the brief forbids load against production data and I have no separate staging deployment.
4. A change I tried (sharing one presented copy of the catalog on the search-miss path) improved a miss from about 280 ms to about 200 ms on a noisy machine. I reverted it. The gain was small and it let photos go stale for 30 s. The real cost is in `runCatalogSearch` and correction over the vocabulary and needs a profile, not a guess.

## Changes made

* `GET /api/health`: cheap, touches no dish table. Verified: returns `{"ok":true,...}`.
* `GET /api/catalog/coverage` and the directory call now share one `database.coverage()` result for 5 minutes (stale-while-revalidate up to 20 minutes, concurrent callers share one query, a failed refresh never becomes an unhandled rejection). On the empty local database the second call took 1.8 ms. **The 12 to 16 s production figure is not re-measured. The fix is not deployed.**
* Search suggestions: 138 ms to 6 ms per keystroke on 400 recipes (earlier in this work, unit measured).

## Search benchmark latency

From `benchmark/run.mjs`, single local instance. Sample run (concurrency 2, overlapping other jobs): dev p50 433 ms, p95 869 ms, p99 1,141 ms. **Full dev run (16,252 requests, concurrency 6): p50 711 ms, p95 1,888 ms, p99 2,356 ms.** The diet-allergy re-run after the exclusion fix (dev, 1,660 requests): p50 656 ms, p95 1,660 ms, p99 2,041 ms. These runs share the laptop with other work, so they are not a load test. The full-run figure supersedes the sample's.

## Cost model (estimate, not a measurement)

No model call was made, so **every number below rests on assumptions you should replace**:

* Per new dish: one generation call (3,000 tokens in, 1,800 out), one validation call (2,200 in, 400 out), and 25% of recipes need one repair plus a re-validation (3,500 in, 1,800 out, then 2,200 in, 400 out). These token counts are my guesses from the prompt and schema sizes, not logged usage.
* Prices are **placeholders** to show sensitivity, per million tokens in/out: low 0.15/0.60, middle 1/4, high 2.5/10. The repo uses `gpt-4o-mini` as the light model and a model named `gpt-6.1-sol` for recipes (`backend/openai-models.js`). I did not look up their prices.
* One generated image per new dish at an assumed 0.01 USD. The code already caps image spending at 25 USD a month.
* Traffic: 30 searches per active user per month. The share of searches that name a dish nobody asked before falls with scale (2%, 1%, 0.5%) because the cache fills. This is an assumption. No real traffic data exists (production logs showed 3 requests in 3 hours).

| Monthly active users | Searches / month | New dish generations / month | Text at 0.15/0.60 | Text at 1/4 | Text at 2.5/10 | Images |
|---:|---:|---:|---:|---:|---:|---:|
| 10,000 | 300,000 | 6,000 | 16 USD | 106 USD | 264 USD | 60 USD |
| 100,000 | 3,000,000 | 30,000 | 79 USD | 529 USD | 1,322 USD | 300 USD |
| 1,000,000 | 30,000,000 | 150,000 | 397 USD | 2,644 USD | 6,609 USD | 1,500 USD |

Cost per generated recipe under those assumptions: 0.0026 USD, 0.0176 USD and 0.0441 USD at the three price points (text only).

Model spend is small next to the serving problem. At 1 million users, 30 million searches a month is about 12 per second on average and perhaps 100 per second at a peak. At the measured 8 to 9 uncached-heavy searches a second per process, that is a lot of instances unless known-dish answers are cached in front of the process. That, not OpenAI, is the first thing to fix. Hosting, Supabase, storage and video costs are **not estimated**.

## Remaining work

1. Put a response cache (HTTP cache headers plus a CDN or an in-process LRU keyed by normalized query) in front of `/api/catalog/search` and `/api/catalog/suggest`, then re-run this load test.
2. Profile the search-miss path (`runCatalogSearch`, `correctQuery`).
3. Run the same load test against a staging deployment with a Supabase project, with a fixed budget, before any claim about production capacity.
4. With an approved spending cap, run 20 to 50 real generations to replace every assumption above.
