# Cuisine release readiness

Date 2026-11-10. **Verdict: the work in the tree is not ready to call production-ready, and production still carries a P0 that the tree fixes.** Nothing was deployed. Nothing was run against production data.

Local commit of everything below: `ac4ec09` on `recovery/production-2026-11-10`, tag `staging-verified-2026-11-10`. Production runs tag `deployed-2026-11-10`. There is still **no Git remote**.

## Decision for you first: rollback or hotfix

Production has a shipped P0: every new community post is invisible to other people (`backend/feed.js` dropped `audience`). The fix is one line and is in the tree, with the existing 11 feed tests passing.

* **Rollback**: `vercel rollback https://chefbuddy-r0nmwdwmz-bishops-projects-f06945f9.vercel.app`. The previous deployment is still Ready. It drops every other change in the deploy, and it does not repair posts already written without `audience`. I did not run it.
* **Hotfix deploy** of the tree: the tree passes 633 backend tests and 591 browser tests (details below), and also carries the timer alert fix, the onboarding flow, the country-article fix and the new `/api/health`. It also carries the search and quality changes in this report, none of which has run in production. I need your explicit approval to deploy, and I would want you to know that the web bundle in `web-build/` predates the last edits to `shared/` (the title-claim check runs on the server; the web bundle was not rebuilt).

I lean toward the hotfix after you read this file, because the failure is invisible and not harmful. If community posting matters to you today, roll back.

## Release targets from the brief

| Target | Result | Verdict |
|---|---|---|
| Critical user journeys 100% passing | 591 of 591 browser tests pass (3 viewports). **Several of the 18 journeys have no browser test**: pantry, recipe saving as its own test, creator profiles, follow and unfollow, Studio upload, captions and voiceover, publishing, a dedicated returning-user spec. The homepage redesign does not exist. Nothing was run against production. | **Not met** (not testable as stated) |
| Known P0 or P1 unresolved | P0 fixed in tree, still live in production. P1 open: precision and coverage, 117 stored recipes with doneness and heat-cue gaps, Gambian recipes and images. | **Not met** |
| Dish identification at least 98% on the reviewed benchmark | Full run: known-dish precision 78.96% dev (CI 73.1 to 84.5), 82.18% holdout. Coverage 21.6% dev, 26.3% holdout. Typo recall in the first 10 is 20.0% dev, 28.2% holdout. | **Not met** |
| Recipe schema completeness 100% | The independent validator passes 62.1% of stored recipes (catalog 78.7%, generated 49.6%) on its critical checks. A narrower schema-completeness measure was **not run**. | **Not met** |
| Dietary compliance 100% on safety-critical cases | The full run found **15 violations in 1,660 constraint requests on dev and 11 in 440 on holdout** (the earlier "0" came from a 100-query sample and was wrong). Root causes fixed (food groups such as "dairy" matched nothing; a place word blanked the rest of the query). Re-run of the category after the fix: dev 0 of 1,660, holdout **1 of 440**, not inspected because the holdout is sealed. The stored data has 11 false diet tags that the app hides on display. 2 titles claimed vegan falsely and are now flagged. | **Not met.** 0 on dev after the fix, 1 on holdout; not a 100% result. This fix is in the tree only and has not run in production, which still has the exclusion defect. |
| Broken links or images in tested journeys | No page error in 591 tests. All 17 local and 6 external image files in a 50-recipe sample load. | **Met in what was tested.** Not exhaustive. |
| Incorrect dish-image matches | **Not tested.** No review was done and no automatic check exists. | **Unknown** |
| Cached search p95 under 1 s | 1.29 s at 10 concurrent, 5.7 s at 50 (one process, noisy laptop) | **Not met** |
| Uncached retrieval p95 under 3 s | 1.24 s at 10, 5.7 s at 50 | **Met at 10, not met at 50 and above** |
| Zero duplicate generation under concurrency | One generation for 50 identical requests inside one process. Multi-instance unproven. | **Met for one process only** |

## Verified (executed, with the command and the count)

* Backend: `cd backend && npm test` : **633 passing, 0 failing** (after the exclusion fix; 604 before). The deployed tag has 14 failing in the same suite.
* Browser, staging, phone, tablet, desktop: **591 passed, 0 failed**, 17.4 minutes. After the last backend edits I re-ran the phone project for the journey specs: **29 passed**.
* Benchmark `iter-09` full run: dev 16,252 and holdout 4,369 requests. `iter-09-sample` (2,584 and 972) was an earlier subset. `iter-10-diet` re-ran the diet-allergy category after the fix (dev 1,660 constraint requests, holdout 440). Results in `CUISINE_GLOBAL_BENCHMARK.md`.
* Evidence file: 564 of 564 dishes checked, 439 source-checked, 67 page without country, 15 disambiguation, 43 not found.
* Gambia: 8 of 8 dishes found by name, 29 of 30 spellings, the country query resolves in 6 phrasings.
* Load test at 10, 50, 100 and 300 concurrent requests (one client, one process).
* Independent recipe validation of 206 stored recipes.
* Health endpoint returns 200.

## Not verified (say so to anyone who asks)

* **Live OpenAI generation**, in any form: recipe quality, repair loop, latency, tokens, cost per recipe, image generation, vision validation, and the AI-assistant benchmark categories (418 dev and 127 holdout requests). Blocked: staging has no model key and you set no spending cap.
* **Any Gambian recipe, image, saving, pantry match, grocery list, meal plan, cooking mode, timer or share** for the eight dishes. Only discovery works. Origins, variants and ingredients were not checked against credible sources.
* **Supabase**: query timing, pgvector (not built), multi-instance duplicate-generation guard.
* **Production capacity** and the production fix for `/api/catalog/coverage`.
* **Real notification and sound** for timers, and any real device.
* **Human culinary review** of any recipe or image.
* Pantry, creator profile, follow, Studio upload, captions, voiceover, publishing, as browser journeys.
* Homepage redesign (not implemented).
* The cost at 10,000, 100,000 and 1,000,000 monthly users is an **estimate on stated assumptions**, not a measurement.
* The five assistant benchmark categories (no model key); a full-set re-run of the whole benchmark after the exclusion fix (only the diet-allergy category was re-run).

## Left running on this machine

The full benchmark finished (`benchmark/results/iter-09/`). Staging API processes are still listening and I could not stop them from this session (the sandbox refused `kill`): ports 5611 (pid 61698), 5612 (pid 71876), 5613 (pid 2044) and 5614 (pid 42636). They use isolated temporary data folders, no model key and no production access. Stop them with `kill 61698 71876 2044 42636`. The Playwright staging servers on ports 5577 and 19006 exit with the test run.

## Open items by owner

You decide: rollback or hotfix, deploy approval, a spending cap for generation tests, a Git remote, and whether to remove tracked `node_modules`.

I would do next, once a cap exists: live generation tests, the cache key with language and servings, a response cache in front of search, a second evidence family, regenerating the 117 stored recipes with the validator in the loop, image-to-dish validation, the missing browser specs, and a staging Supabase project for pgvector and the duplicate-generation guard. `CUISINE_INTELLIGENCE_AUDIT.md` has the full list.
