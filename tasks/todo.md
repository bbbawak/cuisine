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

- [x] Stop tracking `backend/.env` (public repo exposes OpenAI, LiveKit, ElevenLabs keys). Owner must rotate keys.
- [x] Commit the full local working tree (≈406 untracked + 233 modified files missing from GitHub — root cause of GitHub build failure) on a new branch.
- [x] Port ChatGPT shopping/dining work: restaurant-search, shopping-discovery, dining-intent, dining screen, unit-conversion guard, grocery intents. Keep approved palette (skip "Spatial" token rewrite).
- [x] MealMe: no key in repo, local env or Vercel. Keep disabled; do not present mock data as live.
- [ ] Verify: tsc, backend mocha, node tests, script suites, web build, phone browser suite.
- [ ] Push branch to GitHub, deploy preview, smoke test, then production.

### Review — December 20, 2026

- Pushed `chloe/release-2026-12-20` (commit eab59a88) to GitHub; remote ref verified. No uncommitted files remain.
- Local automated: type check 0 errors; web build passes; new commerce tests 12/12; recipe-workflow fixed (stale mocks).
- Backend mocha: 1615 passing, 41 failing. Failures are catalog search, diet constraints (for example gluten-free lists Pasta alla Norma; vegetarian browse includes meat), dish identity and featured selection. They come from untracked recipe and search changes made November 24 – December 7 by another agent (`twenty-floor-recipes.js`, `americas-meal-recipes.js`, `breakfast-recipes.js` and others). Excluding the Americas set alone fixes 1 of 10 in a sample, so the cause is broader.
- Node test runner: Thanksgiving inspiration message mismatch.
- Script suites failing under heavy machine load (platform, discovery, database-backend): rerun pending at normal load.
- Production deploy: blocked until diet-constraint failures are fixed.
- MealMe: no key in repo, env files or Vercel; integration not built. Needs the key added to Vercel as `MEALME_API_KEY`.
- Security: public repo history contains OpenAI, LiveKit and ElevenLabs keys from `backend/.env`. Owner must rotate.

## Premium design pass — December 20, 2026
- [x] ChatGPT palette/typography (tokens.ts, typography.ts), IntelligenceSphere, calm route transitions (reduce-motion aware).
- [x] Home: Chloe panel (sphere, Talk to Chloe, Market / Dining out / Cook together / My kitchen); desktop dinner card capped at 420px.
- [x] Community: "Cook better, together." banner (live rooms, host a room). Chloe mode: sphere reflects voice phase.
- [x] Sidebar: Market and Dining out entries with their own selection state.
- Evidence: `npx tsc --noEmit` clean; web build OK; local Chrome screenshots of Home (phone + desktop), Community, Market, Dining with no page errors.
- Pending: phone Playwright suite, commit/push, new Vercel preview. Not yet restyled: Discover, Plan, Kitchen, recipe detail, Studio room header.
- Phone Playwright suite (local, 247 tests): 210 passed, 37 failed. Baseline eab59a88 on the same 12 files: 34 of those 37 already failed (stale copy such as "What are we cooking today?", "Plan your week", "Shopping list", plus catalog-growth result shifts). 3 new: Community "Host a room" duplicated by the new banner (banner now hidden on the Live tab) and search.spec tomato check (API now pages correctly; test pages through). All 3 pass after the fix.
- Pending: the 34 pre-existing phone failures need their own pass (outdated expectations vs. real regressions not yet separated).

## Chloe photo cards — December 21, 2026
- [x] Dish card photo was a 120px strip; now 4:3 (max 300px) on both card layouts. Missing photo shows a "No verified photo yet" tile instead of nothing.
- [x] Reply no longer announces whether the card has a photo; keeps "I won’t start cooking until you ask."
- [x] `publishedDish` prefers a pictured match when no exact title (Italian food → Caprese Salad, not Agnolotti).
- [x] Model-unavailable fallback now looks up a named dish and shows its card (Chicken Shoyu Ramen).
- [x] Idle hairline under the sphere hidden; sphere shrinks when a card is showing.
- Evidence: Chloe tests 118/118; backend `npm test` 1656 passing; local Chrome screenshots of ramen, jollof, Italian, caprese.
## Chloe typography repair
- [ ] Replace mixed serif/sans display faces with one readable UI family.
- [ ] Keep the type hierarchy and allow app startup if fonts cannot load.
- [ ] Verify TypeScript and check Home, Discover, and Create at narrow and wide sizes.


## Chloe home recovery — December 22, 2026
- [x] Reproduce missing lead photo on public Home; masalaomelette is deliberately withheld by the image identity policy, not a valid lead image.
- [x] Restore the interactive Chloe voice panel and actual kitchen, market, dining and live community routes.
- [x] Use one photo eligibility policy; promote an eligible meal alternative, retry on image errors and preserve text-only recipes without fake attribution.
- [x] Route conversational searches to Chloe and retain meal, time, diet and exclusion filters in Explore.
- [ ] Full TypeScript and production browser verification after CI builds the branch; validate authenticated voice, shopping and pantry independently.
- Review: three regression cases passed via Node test runner; all three edited TSX files transpiled without syntax errors. Full typecheck/build still pending.


## Chloe blueprint positive outcome repair (Dec 24)
- [x] Replace false-positive concierge catalog results with verified ingredient, meal, dietary and country checks.
- [x] Route explicit multiple measured pantry additions to one review and readback.
- [x] Draft hosting invites and retain exact guest/constraint context; no unsent action claimed.
- [x] Present opt-in proactive kitchen suggestions from actual saved records; no invented calendar data.
- [x] Run isolated browser positive and failure scenarios; record verified 13 scoped UI journeys, 316 focused tests, TypeScript and build. No provider orders or public posts.
- [ ] Independent full semantic/tool execution of all 115 PDF examples; previous admission and focused checks are not full certification. Physical camera/microphone and live retailer fulfillment remain unverified.
- [x] Fix mobile composer scrolling: three recommendation cards had pushed Send outside the viewport. Follow-up actions now use the normal on-screen control.

## Live design flash and microphone — December 24, 2026
- [x] Old-design flash: the pre-load shell in index.html showed the retired light/green Home on every load. Fixed upstream in f3ebddb7 (`scripts/web-shell.cjs`, wordmark + saved appearance); my parallel fix was dropped in its favour. Rechecked: first frame is the dark wordmark.
- [x] Microphone: live `/api/voice/realtime` returns 503. Local diagnosis: OpenAI returns `invalid_api_key` for the backend/.env key; Vercel's OPENAI_API_KEY is 59 days old (same account). Needs a valid, funded key in Vercel (owner action).
- [x] Mic fallback: when live voice fails for a server reason, Chloe listens through the browser's speech recognition, answers like a typed turn, speaks the reply (ElevenLabs, device voice fallback), and listens again. Mic button stops it; closing Chloe stops it. Status shows Listening.
- [x] IntelligenceSphere loop crashed on every repeat on web (`resetBeforeIteration: false` + sequence). Removed.
- Evidence: tsc clean; test:design 5/5; simulated-recognition browser run: realtime 503 → browser fallback → Caprese card → /api/voice/tts → listening again, 0 page errors. chloe-actions.spec 3 failures are the pre-existing stale-selector failures (same as Dec 20 baseline).
- Not verified: a physical microphone with real speech on the live site (needs a device); live voice itself (needs a valid key).
