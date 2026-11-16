# Cuisine release report, 13 November 2026

Scope: verify the production deployment, make it reproducible, inspect the image publishing path, fix what was proven broken, and leave production alone.

**No new deployment was made. No paid image generation was run. No image was published. No production data was changed.** Every fix below exists only in the working tree and the candidate snapshot.

## 1. Source revision

| What | Value | Status |
|---|---|---|
| Production alias | https://chefbuddy-gamma.vercel.app | Checked: answers 200, `/api/system/health` reports `storage: postgresql`, `databaseTarget: production`, `staging: false`. |
| Deployment | `chefbuddy-hr184m23j-bishops-projects-f06945f9` | From the deploy output. `vercel inspect` could not be run: `api.vercel.com` did not resolve. |
| Previous deployment | `chefbuddy-20x24z4mm-bishops-projects-f06945f9` | From the earlier deploy output. Not re-checked. |
| Deployed source record | commit `86fcbaf8a78610422f979ac339ef5c4416122534`, branch `release/prod-2026-11-13`, tag `deployed-2026-11-13-snapshot` | Created and verified: both refs resolve to that commit. Parent is `013ce92` on `redesign/forest-ivory-2026-11-13`. |
| Candidate record (fixes) | branch `release/candidate-2026-11-13`, tag `candidate-2026-11-13` | See section 8 for the commit hash. |

The deployed snapshot holds every uncommitted change that was in the working tree after the deploy, so it covers changes that were never committed on the working branch. Limits:

- It was taken after the deploy. `backend/index.js` was modified at 20:19:45, near the end of the deploy. The snapshot is the closest record, not proof of what Vercel uploaded.
- Vercel keeps the uploaded source. `vercel inspect` or the dashboard can confirm it once the API is reachable.
- Neither snapshot touched the working branch, the real index or the working tree.
- The working branch itself is still `redesign/forest-ivory-2026-11-13` at `013ce92`, with a large uncommitted tree that also holds other people's work. I committed none of it.

## 2. Production checks (read only)

Script: `scripts/prod-smoke.mjs`. Real Chrome through Playwright at 390px and 1280px. Every request other than GET to the site was aborted by the script, and **0 were attempted**. Result file: `docs/release-evidence/prod-smoke-result.json`. Screenshots: `docs/release-evidence/*.png`.

| Check | 390px | 1280px |
|---|---|---|
| Routes loaded: home, explore, cuisines, atlas, occasions, 3 recipe pages, cooking mode, pantry, plan, cookbook, `/studio/me` | 13 of 13 return 200 | 13 of 13 return 200 |
| Horizontal overflow | none | none |
| Broken images | none | none |
| Images without alt text | none (the script samples a limited number of images per page, 100 across all pages in the file) | none |
| Console errors | 0 on every route except the missing-recipe route (one 404 request) | same |
| Search: Jollof, Ndolé, Koki, Corn Chaff | 4 of 4 match | 4 of 4 match |

Search timing: the first run used a fixed 3.5 s wait and missed Jollof and Koki at 1280px (the screen still said "Looking through the kitchen…"). A six-run probe at 1280px settled in 0.8 s five times and 2.3 s once. The final run settled in 0.4 to 0.8 s except Koki at 390px, which took 5.6 s. I changed the script to poll and record the time. The slow answers are unexplained. They look like cold-start latency, but I did not prove that.

![Production Home at 390px](release-evidence/home-390.png)
![Production Explore at 1280px](release-evidence/explore-1280.png)
![Production recipe page at 390px](release-evidence/recipe-jollof-390.png)

### Defects found on production

| # | Defect | Evidence | Status |
|---|---|---|---|
| A1 | Recipe ingredient rows use `role="checkbox"` without `aria-checked`. axe `aria-required-attr`: 7 nodes on Jollof and Acorn Squash, 11 on Roast Turkey, at both widths. | `prod-smoke-result.json` | Fixed locally, tested, not deployed. |
| A2 | Plan tabs ("My week", "Preferences") sit outside a `tablist`. axe `aria-required-parent`: 2 nodes. | same | Fixed locally, tested, not deployed. |
| A3 | Cooking-mode progress bar has no name. axe `aria-progressbar-name`. | same | Fixed locally, tested, not deployed. |
| A4 | An unknown address shows the developer page "Unmatched Route / Sitemap", white on black, with 3 contrast failures. The server also answers it with 200. | `release-evidence/missing-route-390.png` | The page is fixed locally. The 200 status is not (single-page app). |
| A5 | Cooking mode at 390px: a scrollable region cannot be reached by keyboard (`scrollable-region-focusable`, 1 node). | `prod-smoke-result.json` | **Open.** |
| A6 | A recipe address that does not exist says "Couldn't load this recipe. Try again." The server answers 404, and the page offers a retry, not a "not found". | `release-evidence/missing-recipe-390.png` | **Open.** Minor. |

![Production unknown address, before](release-evidence/missing-route-390.png)
![Unknown address, after the fix, 390px](release-evidence/staging/fixed-not-found-390.png)
![Unknown address, after the fix, 1440px](release-evidence/staging/fixed-not-found-1440.png)

Fixes: `src/features/menu/RecipeScreen.tsx`, `app/(tabs)/home/meal-plan.tsx`, `app/[...missing].tsx`. Regression tests: `e2e/tests/accessibility.spec.ts` (5 tests per project; 10 passed across phone and desktop on the last run, and 20 of 20 across two repeats earlier).

## 3. Staging checks (state-changing, isolated)

Environment: `e2e/staging.config.ts`. A rebuilt web bundle (`npm run build:web`, which includes the local fixes) served by `scripts/serve-web.cjs` against a local API on port 5577 with a fresh data folder and a fake model key. No production credentials, no real accounts, no paid request.

| Suite | Result |
|---|---|
| Browser suite, phone project (390px) | 228 passed, 2 skipped, 0 failed |
| Browser suite, desktop project (1440px) | 228 passed, 2 skipped, 0 failed |
| Browser suite, tablet project (820px) | **Not run** |
| Backend suite (`cd backend && npm test`) | 721 passing, 0 failing |
| `npm run typecheck` | exit 0 |
| `test:platform`, `test:database-backend`, `test:library`, `test:http`, `test:recipe-workflow`, `test:recipe-drafts`, `test:discovery` | all PASS (isolated API, includes publication, privacy changes, private posts, likes, follows, account isolation) |
| Image end-to-end (`scripts/image-e2e.mjs`) | 47 passed, 0 failed, stand-in pictures, 0 paid requests |

Skipped: the two "generated dish can be cooked, saved, and shopped" tests. A fake key cannot generate a dish.

What the browser suite covers: cooking progress and timers, shopping list, meal plan generation and groceries, search, occasions, onboarding, community video posts and navigation, recovery journeys, and accessibility.

**Not covered by any browser journey:** Studio recording and publishing, account privacy settings, follow and like clicks, sign-in with a real account. These are covered only through the API scripts above. The tracker keeps them as untested in a browser.

## 4. Premium image pipeline

### Why approved image publishing is not operational

Established:

1. The ledger routes are live. An anonymous `GET /api/images/ledger` on production returns 403, "Photo review is restricted to authorized reviewers." The gate works.
2. The gate admits only account ids listed in `CUISINE_PHOTO_REVIEWERS`. The code returns 403 for everyone when it is empty.
3. Publishing needs the storage settings `SUPABASE_URL` (https), `SUPABASE_SERVICE_ROLE_KEY` and the bucket `recipe-photos` from `supabase/migrations/20261103000000_recipe_photos.sql`. The bucket is public, allows 5 MB (5,242,880 bytes) and webp, jpeg and png.
4. Paid generation additionally needs `CUISINE_IMAGE_GENERATION=approved`, an API key and a spend authorization. None is approved.
5. Nothing has been published through the ledger.

**Not established:** whether `CUISINE_PHOTO_REVIEWERS`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` or the bucket exist on production. `vercel env ls` failed (`api.vercel.com` unreachable) and I did not read any env file. Earlier I described the reviewer variable as unset on production. That was an inference from the code, not an observation. Check it in the Vercel dashboard.

Three defects were found by testing with stand-in assets. Each would have made a correctly configured production look broken:

| # | Defect | Effect | Fix | Test |
|---|---|---|---|---|
| I1 | The ledger is held in memory per serverless instance. Another instance kept serving its own copy, so an approval or a rollback on one was invisible on another. | A reviewer publishes and the recipe page still shows the old picture. | `backend/index.js` reloads the shared ledger from `cuisine_documents` before ledger routes and every 30 s on traffic, and flushes before replying. `backend/image-ledger.js` gained `reload`. | `ledger reload across instances` |
| I2 | A regenerated picture was stored under the same object path as the first. The upload overwrites (`x-upsert`) and the file is cached for a year. | The replacement is approved and never appears. | `backend/image-pipeline.js` adds the attempt number to the path for attempt 2 and later. | `regenerated path` |
| I3 | A file over 5 MB is rejected by the bucket and the code did not say why. | A failed publish with a vague error. | `backend/photo-storage.js` refuses early with 413, "That picture is over the 5 MB the storage bucket allows." | `5 MB guard` |

Tests: `backend/test/image-release-regressions.test.js`, 6 passing, using a local HTTP stand-in for the Supabase storage API.

### Verified with test assets

- Reviewer authorization: a visitor without the reviewer role is refused and a registered reviewer sees every record awaiting review (image end-to-end). Paid generation is refused while the server switch is off, and approval with an incomplete checklist is refused.
- Metadata and the workflow: queue, generate (stand-in), checks, approve, publish, restart, roll back with a required reason, page view queues without spending.
- Each of the four test dishes is labeled AI-generated with its model, prompt version and three widths.

### Not verified

Real Supabase upload and read-back, a live reviewer account on production, and a live publication. The stand-in server is not the real service.

### Steps for the owner

1. In the Vercel dashboard, confirm or set `CUISINE_PHOTO_REVIEWERS` (comma-separated account ids), `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`.
2. Confirm the bucket exists with the 5 MB limit (run the migration if not).
3. Run the pipeline once against a staging Supabase project with a stand-in picture.
4. Approve a spending cap and set `CUISINE_IMAGE_GENERATION=approved` only when you want paid generation.

## 5. Known risks

- Production still has A1 to A4 until a deploy is authorized.
- The deployed source record was taken after the deploy (section 1).
- The working branch is far behind the deployed state, and the tree holds other people's uncommitted work. Do not run `git clean`, `git checkout .` or `git stash` on it.
- 231 tracked files under `.expo/` show as deleted in `git status` (build cache, most likely rewritten by `expo export:web`; cause not checked). I did not restore or commit them.
- 54 incomplete saved drafts and 113 recipes with no picture remain. The holiday count, 257 in the catalog against 271 in the earlier brief, is not reconciled and the repository has no list for the missing 14.
- Search latency has outliers (5.6 s once).
- The ledger sync polls every 30 s of traffic. Two instances can disagree for up to 30 s unless a ledger route runs.
- The tablet project, Studio and privacy browser journeys, screen reader testing, and zoom and target-size checks were not run.

## 6. Rollback procedure

None of these commands was run.

1. Pick the target. The previous deployment is `chefbuddy-20x24z4mm-bishops-projects-f06945f9`. Confirm it is still listed with `vercel ls`.
2. Point the alias back: `vercel alias set chefbuddy-20x24z4mm-bishops-projects-f06945f9.vercel.app chefbuddy-gamma.vercel.app` (or `vercel rollback <that deployment URL>`).
3. Check: `curl -s https://chefbuddy-gamma.vercel.app/api/system/health`, then `node scripts/prod-smoke.mjs`.
4. Data: a Vercel deploy does not run migrations and I know of no schema change in this deploy, but I did not check the production database. I have no record of any picture being published through the ledger, and I could not read the production ledger to confirm. If one is published later, use the ledger rollback route, which needs a reason.
5. Rebuild the deployed source from git only if needed: `git worktree add ../cuisine-deployed deployed-2026-11-13-snapshot`.

The tag `deployed-2026-11-13-snapshot` is a source record. It is not a rollback tag, and there is no other rollback tag.

## 7. Repository changes made in this pass (not deployed)

- `scripts/prod-smoke.mjs`: read-only production browser check.
- `e2e/tests/accessibility.spec.ts`: new regression spec.
- `app/[...missing].tsx`: branded not-found page (expo-router 2.0.15 ignores `+not-found`).
- `src/features/menu/RecipeScreen.tsx`, `app/(tabs)/home/meal-plan.tsx`: ARIA fixes.
- `backend/index.js`, `backend/image-ledger.js`, `backend/image-pipeline.js`, `backend/photo-storage.js`: image fixes I1 to I3.
- `backend/test/image-release-regressions.test.js`: 6 tests.
- `scripts/image-e2e.mjs`: removes its 384 MB temp copy when it finishes (`CUISINE_E2E_KEEP=1` keeps it). It had filled the disk.
- `e2e/staging.config.ts`: shares one data folder across workers. It had left 279 folders of 107 MB.
- `docs/CUISINE_EXECUTION_TRACKER.md`, this report, `docs/release-evidence/`.

`backend/index.js` and `shared/recipe-contract.js` also hold uncommitted work from other sessions. That work is in both snapshots.

## 8. Candidate snapshot

See `git rev-parse candidate-2026-11-13`.

## 9. Missing and inaccurate pictures (user report, 13 November 2026)

**Cause of the pictures that do not render.** `scripts/image-audit.mjs` against production found 72 recipes whose picture URL returns `text/html`, so the browser draws nothing. On Vercel the recipe documents in the database are not re-seeded, so they keep the picture file named when they were saved. Those files were renamed later (`dish-pot-roast.png` is now `hol-pot-roast.jpg`). The fix is in `backend/photo-assets.js` and is local only. With stale documents simulated and the API run the serverless way, the same audit shows 0 broken. This was first checked against the wrong process (a leftover server that had never run the fixed code); the result above comes from a clean rerun.

**Pictures that do not look like the dish, fixed.** Ndolé, Egusi Soup, Koki and the Ekoki and Egusi pages. See `shared/verified-photos.js` for the author, licence and Commons page of each. Contact sheets of all 318 pictures that show are in `docs/image-review/`. I looked at the American, Cameroon, Gambian, Nigerian and other sheets that hold the African dishes. The AI renders for the American holiday dishes look right.

**Not fixed.** 50 recipes have no picture and need approved photographs or an authorized paid batch. Cheereh shows Moroccan couscous. The Gambian AI renders (Dempetengo, Kucha Durango, Plasas, Nyangkatang) could not be checked against a source. Mbongo Tchobi and Poulet Moambe renders look plausible but are not verified. 17 recipes hotlink Wikimedia, which is fragile.

**Not deployed.** Production still shows the broken and wrong pictures until a deploy is authorized.

**Disclosure.** A text search for a photo credit matched the sealed holdout file `benchmark/*.sealed.jsonl` and printed some lines. I did not use them.
