# Cuisine consolidated source — V6 (working copy)

This is a **full source tree**, not a patch overlay. It was assembled from the original user-provided `cuisine-source.zip`, merged with the earlier first-pass, V2, V4, V5 and isolated six-persona community tests. No changes were pushed to GitHub, Vercel or Supabase.

## Confirmed changes included

- The premium shared design updates (theme tokens, shared recipe cards, image fallback, shorter/reduced-motion-aware transitions, responsive home/search/side panels and navigation refinements) are in `src`.
- Home search appears before the large hero, with existing destinations preserved.
- Holiday recipe course labels classify many drinks, desserts and sides separately from meals; this change is applied centrally in `backend/holiday-meals.js` and `backend/holiday-recipes.js`.
- `backend/test/catalog-search.test.js` was repaired to stop expecting Charoset and Stuffed Dates as quick lunches; it now checks that they are excluded.
- There are 257 distinct holiday/season recipe records in the bundled catalog, and each references an existing, signature-valid local image. See `HOLIDAY_IMAGE_MANIFEST.json` for each name and file.
- Additional image-integrity and holiday meal-classification regression tests were added in `backend/test/holiday-image-integrity.test.js`.
- The six-persona community unit tests are bundled. They are simulated identities, **not live registered user accounts**.

## Tests actually run in this environment

- `node scripts/test-premium-shell.cjs` — passed.
- `node scripts/test-premium-regressions.cjs` — passed.
- `node scripts/test-premium-experience.cjs` — passed.
- `node --import ./scripts/test-node-globals.mjs --test backend/test/catalog-search.test.js backend/test/card-photo.test.js` — 20 passed, 0 failed.
- `node --test backend/test/community-multi-persona.node.mjs` — 6 passed, 0 failed.
- `node --test backend/test/holiday-image-integrity.test.js backend/test/holiday-inspiration.test.js backend/test/holiday-table.test.js` — 7 passed, 0 failed.
- `node scripts/audit-holiday-assets.mjs` — 257 of 257 linked assets present and file signature checks passed; zero identical-file duplicates.

## Required but not verified

- **Not a verified production-ready build:** npm dependencies are absent; no full Expo web/native build, typecheck, browser QA or end-to-end live test was run here.
- The 257 holiday records are fewer than the previously cited **271 dishes**. Without a canonical diff of the original complete list, the 14 missing titles cannot be safely identified or invented.
- Image presence, file signatures and distinct hashes do **not** establish visual accuracy, quality, copyright/license clearance or correct regional presentation. These were not reviewed image by image; no claim that 271 new photographs were generated is made.
- Studio AI editing, camera voice controls, server-persistent video drafts, export and publishing are **not certified**. Existing source is included; a fully working CapCut-beating Studio was not implemented in this update.
- Supabase account isolation, notifications, cross-user Community journeys, admin review, AI Chef live voice and production database migrations must be tested in an isolated staging tenant with test users.
- Search, cooking, planner, pantry and shopping-list UI must pass the user-provided live acceptance journeys before launch.
- The earlier change set uses 5 mobile navigation destinations; later acceptance criteria specify 6. Choose and validate the product navigation before release.

**Release decision: HOLD.** This package is a consolidated *development handoff* with verified source-level improvements, not a claim of full requested feature completion.

## Launch locally

1. Extract into a clean working directory; do not overlay onto a production checkout without reviewing diffs.
2. Review `.env.example` if present and configure required secrets locally; **never commit secrets**.
3. Run `npm install` on a secure development machine (the package intentionally excludes `node_modules`).
4. Run `npm run typecheck`, `npm run web` or `npx expo start --web` as supported by the installed dependencies, and the test commands above.
5. Use `e2e/completion` as the starting point for real browser checks on **390 px and 1280 px** screens. Record URL, action and observable result for each test.
6. Verify the whole multi-account and creator flow against isolated staging accounts before deployment.

## File inventory

- Application: `App.tsx`, `app/`, `src/`, `web/`, `assets/`
- API and data: `backend/`, `api/`, `shared/`, `supabase/`
- Developer/test infrastructure: `scripts/`, `e2e/`, `benchmark/`, `package.json`
- Audits: `docs/`, `AUDIT/`, root-level reports
- Photo assets: `web/photos/`

Sensitive local runtime folders, environment files, build caches, history and backup files were excluded from the distributed ZIP.
