# Chloe verification

- [x] Add Cuisine workflow instructions and capture existing verification lessons.
- [x] Run focused Chloe and voice suites and record each result.
- [x] Run cross-feature regression checks from the capability blueprint.
- [x] Review capability coverage, check the current browser preview, and record blockers.
- [ ] Complete the full backend suite and investigate the Thanksgiving catalog smoke failure.
- [ ] Restore the local preview and complete device, retailer and production verification.

## Review — December 10, 2026

- The focused Chloe and voice run passed 311 tests. The additional cross-feature run passed 95 tests.
- The complete backend run did not produce a final summary. Its partial output includes a failed Thanksgiving inspiration check. The exact cause remains unverified.
- The browser reported that the local Jollof preview could not be reached. Both rebuild attempts stopped with ENOSPC, including the retry with caches and source maps disabled.
- The [test report](chloe-test-results.md) lists the completed tests individually and records the remaining live acceptance gaps.

## PDF review follow-up

- [x] Read the source capability directory and map PDF pages 3–37 to evidence and remaining checks.
- [x] Restore the local preview and verify frontend and backend smoke checks.
- [ ] Resolve the microphone connection in the rebuilt local preview and record the exact spoken cases.
- [ ] Complete the device and service acceptance cases in [the PDF verification matrix](chloe-pdf-verification.md).

## Release reconciliation — December 20, 2026

Expected behavior: one branch that contains all working local code plus ChatGPT's verified shopping/dining work, builds, passes tests, and deploys. No secrets in git. MealMe stays off unless a real key exists.

- [ ] Stop tracking `backend/.env` (public repo exposes OpenAI, LiveKit, ElevenLabs keys). Owner must rotate keys.
- [ ] Commit the full local working tree (≈406 untracked + 233 modified files missing from GitHub — root cause of GitHub build failure) on a new branch.
- [ ] Port ChatGPT shopping/dining work: restaurant-search, shopping-discovery, dining-intent, dining screen, unit-conversion guard, grocery intents. Keep approved palette (skip "Spatial" token rewrite).
- [ ] MealMe: no key in repo, local env or Vercel. Keep disabled; do not present mock data as live.
- [ ] Verify: tsc, backend mocha, node tests, script suites, web build, phone browser suite.
- [ ] Push branch to GitHub, deploy preview, smoke test, then production.
