# Cuisine production recovery (Phase 0)

Written 2026-11-10 after the production deploy. Nothing in this phase changed production. No deploy was run. Every production request below was a GET.

## What is live

| | |
|---|---|
| Domain | https://chefbuddy-gamma.vercel.app (also https://chefbuddy-bishops-projects-f06945f9.vercel.app) |
| Current production deployment | `dpl_EHJwnWYACCJ123F4kHB7LeTECREb`, https://chefbuddy-20x24z4mm-bishops-projects-f06945f9.vercel.app, created 2026-11-10 09:42 EST, Ready |
| Previous production deployment | `dpl_2o1Q3a6FDqBjoEwfyM6pFG5EHMLP`, https://chefbuddy-r0nmwdwmz-bishops-projects-f06945f9.vercel.app, created 2026-11-09 00:00 EST, Ready |
| Preview built before it | `chefbuddy-mialszoyo-...vercel.app`, Ready, same code |
| Function | `api/server`, 115.73 MB (previous 114.94 MB), region iad1 |

## Rollback

Rollback is technically possible. The previous production deployment is still Ready on the same project and has the same function and aliases. The command is:

```
vercel rollback https://chefbuddy-r0nmwdwmz-bishops-projects-f06945f9.vercel.app
```

It was **not run**. I checked that the target exists and that the `rollback` command is available. I did not test a rollback, because that would change production. A rollback restores code only. It does not undo any data written to Supabase after the deploy.

## What was deployed

The deploy sent the working tree as it stood, not a commit. HEAD (`7bd05ce`) contained none of it. The tree showed 8,691 changed paths, but about 8,420 of those were in `node_modules` and `.expo` caches. `node_modules` is **tracked in git**, which is why its churn looked like thousands of source changes. It should be removed from the index (`git rm -r --cached node_modules`) and ignored. I did not do that here, because it rewrites a very large part of the repo.

The source delta is 258 files, 27,575 insertions and 1,288 deletions against HEAD, now committed as `130cb6c` on branch `recovery/production-2026-11-10` (tag `deployed-2026-11-10`):

| Area | Files | Origin |
|---|---:|---|
| `backend/` (code and tests) | 107 | mostly earlier uncommitted work; my changes are `index.js`, `catalog-search.js`, and the `allergen-diets`, `place-resolution` and `technique-equipment` tests plus `place-gazetteer.json` and `scripts/build-place-data.mjs` |
| `shared/` | 68 | mixed; my search changes are in `catalog-search.js`, `cooking-intent.js`, `food-discovery.js`, `recipe-filters.js`, `world.js`, and the new `country-demonyms.js` and `country-regions.js` |
| `src/` (frontend) | 46 | not mine; earlier uncommitted work |
| `benchmark/` | 42 | mine |
| `app/` | 18 | not mine |
| `e2e/`, `web/`, `scripts/`, `docs/` | 23 | mixed |

Excluded from the commit: tracked `node_modules` churn, `.expo` caches, `web-build`, and `backend/.runtime` (local data). A scan of the staged diff for API keys, Supabase service keys, JWTs and private keys found none. `.env` files and the account, feed and creator JSON files are ignored.

## Backup

* Commit `130cb6c`, branch `recovery/production-2026-11-10`, tag `deployed-2026-11-10`. The working tree was not touched. Nothing was reverted or discarded.
* Archive: `~/cuisine-backups/cuisine-as-deployed-20261110-120100.tgz`, 344,810,815 bytes, 4,989 entries, SHA-256 `7bd432d6b7a03712fd1f758735fd71d33034447ac3cf580ca2b95e5cf948bb32`. It includes `.git` and `web-build`. It excludes `node_modules` (restore with `npm install`), `.expo`, and `backend/.runtime/database`.
* `backend/.runtime/database` is a 7.5 GB local development database. It is not deployed, and I did not back it up. A first archive attempt included it and came to 5.8 GB, so I replaced it. If you need that local data, copy it separately.
* There is still **no Git remote**. Both the commit and the archive live only on this machine. Until a remote exists, a lost disk loses the history.

## Production logs

`vercel logs` for production, last 3 hours: no error-level entries, no fatal entries, no 5xx responses. Only 3 request lines exist in that window, and those are my own smoke tests. So there is almost no real traffic in the window, and the absence of errors is weak evidence.

## Production smoke tests (GET only)

| Request | Result |
|---|---|
| `/` , `/explore`, `/pantry` | 200, 9,294 B, about 0.1 s (single-page app shell) |
| `/api/catalog/suggest?q=sush` | 200, 0.25 s |
| `/api/search/dishes?q=kenya&limit=5` | 200, 0.22 s |
| `/api/recipes` | 200, 162 KB, 0.39 s |
| `/api/catalog/coverage` | 200, **11.8 s to 16.1 s** on every call |
| `/api/health` | **404**. There is no health endpoint. |
| Search for jollof, koki, nut free pad thai, lunch without an oven, food from Kenya | Behave as on staging |

Gambian dishes on production right now:

| Search | Result |
|---|---|
| domoda, yassa, supakanja, mbahal, tapalapa | a dish record, **no recipe** |
| plasas | dish record "Cassava leaf plasas", no recipe |
| cherreh | dish record "Cheereh", no recipe |
| benachin | **nothing** |
| food from Gambia | 4 dish records (Domoda, Supakanja, Mbahal, Cheereh), no recipe |

## Findings

**Correction (found later the same day, during staging tests).** An earlier version of this section said no finding rose to a rollback. That was wrong. It rested on GET-only smoke tests, which cannot see a broken write path.

0. **P0 Every new community post is invisible to other people.** `backend/feed.js` `create()` computed `audience` and then dropped it when I added `...postFoodTags(input)` to the post object. Without `audience`, For you shows nothing, and only the author can see the post. Evidence: 11 of the 14 backend tests that failed on the deployed commit (`feed.test.js`) failed for this reason. The same 14 tests fail when run in a clean worktree of tag `deployed-2026-11-10`, so this shipped. The failure closes: it does not leak private posts, because a post with no audience is visible to its author only. Posts created in production since the deploy have no `audience` stored. I did not touch production data. The fix is on the working tree (one line plus the test that already existed) and is **not deployed**.
   * Options for you: (a) roll back with the command in the Rollback section, which also drops every other change in the deploy; (b) approve a deploy of the fixed tree after staging passes. Because the failure is invisible rather than harmful, and the other 3 shipped test failures were not user-visible, I lean toward (b), but (a) is the safer posture if community posting matters today.
   * Repairing the stored posts needs your decision. Posts without `audience` cannot be told apart from a post the author meant to keep private, so I will not publish them automatically.
1. **P2 `/api/catalog/coverage` takes 12 to 16 s.** It runs `database.coverage()` on every call. I did not compare it against the previous deployment, because the old deployment URL is behind Vercel protection. Recommended: cache the result for a few minutes.
2. **P2 No health endpoint.** `/api/health` returns 404, so there is nothing for an uptime monitor to call.
3. **P2 `node_modules` is tracked in git** and a no-remote repo has no backup. Both make a future recovery harder.
4. **P2 Search suggestions took about 135 ms per keystroke on 400 recipes** (fixed on the working tree: 6 ms). Not deployed.
5. **Known gaps from the readiness report still stand.** Every Gambian dish above has no recipe. Benchmark and browser coverage appear in the other reports.

Recommendation: decide between (a) and (b) above. Do not deploy again until you approve.

## Not done

* A rollback drill (would change production).
* Any write test on production data.
* A load test (staging only).
