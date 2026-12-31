# Chloe verification

## Current verification pass

Expected behavior: Chloe’s voice starts against the current cook state, keeps the live Realtime session configured for `gpt-realtime`, returns real speech audio, and continues to respect recipe/cooking context. A passing fixture is recorded separately from a browser, physical-device, or production result.

- [x] Review current lessons and the 35-case PDF verification matrix before testing.
- [x] Run the focused phase, CHL, voice, cooking-tool, timer, voice-deadline and microphone-startup checks: **119 passing**.
- [x] Run TypeScript check: `npm run typecheck` passed.
- [x] Run design token checks: `npm run test:design` passed, **5/5**.
- [x] Check local preview: Jollof cook route returned HTTP 200 and rendered Cook Mode step 1/5; Chloe showed `LISTENING` and the stop control. The conversation also displayed “I caught sound but couldn’t make out the words.” Source tracing shows that message comes from a failed or empty transcript and returns without starting a spoken response; the actual words the mic received remain unverified.
- [x] Check local service status: API and local database ready; voice configured for `gpt-realtime`.
- [x] Request a live Realtime client session from the local API: HTTP 200, model `gpt-realtime`. The ephemeral token was not displayed or saved.
- [x] Request real ElevenLabs speech audio from the local API: HTTP 200, 24,702 audio bytes returned.
- [x] Finish the complete backend suite after granting localhost networking: **1,855 passing**. The earlier `listen EPERM` failures were sandbox restrictions before assertions ran.
- [ ] Run `scripts/chloe-voice-check.cjs` in a supported browser. Headless and headed Chrome both abort before the scenario; the crash log points to denied macOS Crashpad Mach-port access. Added an opt-in `HEADLESS=0` mode, but this host restriction still blocks the harness.
- [ ] Verify real speech entering the microphone and audible Chloe playback on a physical device. The current computer-audio capture tool reports that this model does not support audio input; `LISTENING` and returned TTS bytes do not prove the physical audio path.
- [ ] Complete the remaining device, retailer, publishing, reminder and production cases in [the PDF verification matrix](chloe-pdf-verification.md). Those external actions need their receiving service or a second account to confirm the result.

### Review

The focused voice/capability checks, all 1,855 backend checks, local screen, Realtime session issuance, and TTS generation passed. The previous backend errors were caused by blocked localhost listeners and disappeared when network permission was granted. No backend product defect was reproduced. The scripted browser harness remains blocked by macOS Crashpad Mach-port access, and physical audio or production behavior is not certified.

## Follow-up repair plan

- [x] Read repo instructions and reproduce the Chrome harness crash with both installed Chrome builds, headless and headed. The crash is in macOS Crashpad startup (`bootstrap_check_in` permission denied), before any test scenario.
- [x] Re-run the previously failing backend files with localhost networking: **22 passing**. Confirmed every reported `listen EPERM` was environmental.
- [x] Re-run the complete backend suite: **1,855 passing**. No backend product failure was reproduced.
- [x] Add an opt-in visible-browser mode to the voice harness for hosts where headless startup is unavailable; this host still blocks Chrome’s Crashpad Mach-port startup.
- [x] Record results and remaining physical-device/production checks below and in the PDF matrix.
- [ ] Verify real speech entering the microphone and audible Chloe playback on a physical device, then complete the retailer, publishing, reminder, second-account and production cases in the PDF matrix.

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

## Latest-main sync and typed Chloe action routing — December 25, 2026
- [x] Fetched GitHub: newest code is the default branch `cursor/cuisine-companion-first-journey-38ae` (aa06456c, PRs #52–57), a strict superset of `review/chloe-integrated-review` (9ce4d038). Local had no unique commits; switched to it.
- [x] Confirmed the browser-mic fallback (now generation-guarded upstream) and the sphere loop fix survive. Simulated Chrome recognition (final result): realtime fails → browser listens → Caprese card → /api/voice/tts → listening again, 0 page errors.
- [x] Bug: the idle starter card “Make a grocery list” only matched the on-device route when phrased “Help me make a grocery list”, so with the model unavailable it answered “I couldn’t answer that just now.” Broadened the on-device match (make/start/create a grocery or shopping list).
- [x] Bug: “Save missing ingredients” (the former Actions label, now typed/spoken) was read as a dish name. `groceryFollowUp` now accepts it with or without “the”; unit cases added.
- [x] chloe-actions.spec updated to the current UI: Keyboard opens the composer, the Actions menu is replaced by typed requests, confirmation is Chloe’s spoken line, the saved list is reopened from Grocery Lists. Third case uses a published dish (Jollof Rice) because the offline staging API cannot generate unpublished recipes. 3/3 pass.
- Evidence: tsc clean; test:design 5/5; backend 1,850 passing before this change (rerun pending below); chloe-actions phone 3/3.
- Pending: full phone e2e rerun; physical microphone on a device; live Realtime (needs a valid OpenAI key in Vercel); MealMe live quotes (needs MEALME_API_KEY).

## Chloe shopping/dining patch and full voice capability pass — December 26, 2026
- [x] `chloe-shopping-dining (2).patch` compared with latest main: restaurant search, Instacart retailer discovery, dining intent, unit conversion fix, Kroger ZIP/fulfillment carry-over and the Dining/Market screens are already integrated (newer CommerceScreen/MealMe design). Patch tests: 7/8 passed as-is.
- [x] Ported the missing routing: “Find nearby grocery stores” (asks for a ZIP, then lists Instacart retailers), “I want grocery delivery”, “Grocery delivery from Walmart”, pickup/delivery for Kroger; one named item kept (“two pounds of chicken” → chicken, not “chicken to my instacart”, also in the signed-in commerce parser). Patch tests merged into `shopping-discovery.test.js`: 8/8 + commerce case.
- [x] Chloe reads ingredient amounts in the cook’s chosen units (same conversion as the recipe page).
- [x] Capability sweep (typed, local, valid model key) found and fixed:
  - unnamed timers (“Set a timer for 10 minutes”, “set a 5 minute timer”, “How much time is left?”, “Cancel the timer”, “Set a timer” asks for a time);
  - “Next step / Go back / Repeat that / Step 3” after “How do I make …” (previously no step memory outside Cook mode);
  - servings chosen (“Make it for 2”) were reset to the recipe default when the dish was named again;
  - “How much are eggs near 30253?” / “What do eggs cost …” were not price requests; “How much do I need/does it take/is it” no longer are;
  - pantry items kept “in my fridge” in the name; “a bag of rice” is now rice, 1 bag;
  - after an allergy disclosure, restaurant search and nearby-store lookup are allowed (no dish suggestion, no purchase); planning stays blocked by design;
  - “What should I cook?” offered the first three alphabetical dishes; now three different cuisines, rotating daily;
  - spoken dining kept a trailing period in the city (“Atlanta.”);
  - spoken price questions were answered by the small-talk route (“That’s not a recipe request”).
- Evidence: tsc clean; Chloe/grocery/price unit suites 448 passing; typed sweep 23/23 capabilities correct; real-audio voice (macOS speech into Chrome fake mic → OpenAI Realtime) for recipe, how-to, next step, timer, price and restaurant search all correct, 0 page errors; chloe-actions + cooking-timer phone e2e 6/6; plan-cook-flow 3 failures are the pre-existing stale selectors.
- Not available locally: Instacart retailer key (`INSTACART_RETAILERS_API_KEY`, store list returns “not connected”), Google Places key (restaurant results), MealMe key. Physical-device microphone still pending.

## Dec 27 — MealMe live key (local only)

- [x] Key stored only in gitignored `backend/.env` (MEALME_DISCOVERY_ENABLED=1, MEALME_DISCOVERY_API=v2, MEALME_CHECKOUT_PREVIEW_ENABLED=1). Not in Vercel, not in git.
- [x] Account check (live API): environment `live`, `apiCallsFree: true`, `apiCallPriceCents: 0`, billing stage `add_card` (no card), balance 0.
- [x] Local API, signed-in test user: `/api/commerce/discovery/readiness` → ready.
- [x] Restaurant search ZIP 30303 "italian" → real orderable stores (Nonna's Table, Sarpino's, …).
- [x] Grocery search ZIP 30303: "Kroger" → 3 Kroger stores (orderable false); "" → Gopuff + Kroger; "eggs" → 0 (store search matches store names, not products). First grocery call returned `unavailable` once; repeat succeeded.
- [x] Menu preview Nonna's Table "pasta" → 26 items with real prices (e.g. Caesar $11.99).
- [x] Quote preview — user chose "show quotes, no ordering". Before the change the app returned "unavailable" by design: live MealMe quotes carry `realOrder: true` and the adapter refuses them. Direct quote-only call (`/v2/orders/quote`) returned subtotal 1199, tax 147, delivery 199, service 249, total 1794 USD; account afterwards: dailyOrders usedCents 0, firstOrderAt null — no order placed. Changed adapter: `realOrder:true` accepted as a live quote (`liveQuote:true`, `orderPlacementEnabled:false`); any `orderId`/`order` in the response is still refused. Local API retest: Caesar at Nonna's Table total $17.94 (subtotal 11.99, tax 1.47, delivery 1.99, service 2.49); account still usedCents 0, firstOrderAt null.
- [x] v2 one-line store address now parsed to city/state only (Kroger - Glenwood → Atlanta, GA).
- [ ] Known gap: product-level grocery search not wired (store search only).
- Evidence type: local API + live provider. Production: pending (key not in Vercel).

## Dec 27 — "Chloe doesn't respond" (Mac Chrome, stays on LISTENING)

- Live site, fake-audio Chrome: Chloe heard a recorded egg-price question and answered with store prices (server path OK).
- Live site, Chrome on the real Mac mic: realtime connected, LISTENING, but mic peak level 0 — exact digital silence, no transcript, no reply. (This harness's own mic access is blocked by macOS, so it can't prove the user's cause; it does reproduce the symptom.)
- Gap: Chloe gave no sign that her input was silent. Fix in `src/lib/voiceTransport.web.ts` + `ChloeMode.tsx`: after 8 s of exact zeros on an enabled, running track, emit `microphone.silent` with the device label; Chloe names the mic and says how to switch; `microphone.sound` clears it.
- Verified on local build: note shows "I can't hear anything from “MacBook Pro Microphone (Built-in)”…", voice stays LISTENING. `tsc` clean.
- [ ] Commit/push/production deploy — blocked on permission.
- [ ] Physical check on the user's Mac Chrome: mic selection (address-bar mic icon, chrome://settings/content/microphone) and macOS Privacy & Security › Microphone › Google Chrome.
- Follow-up (same day): user saw "I heard “Угу, ок..” Which dish did you mean?" then "I caught sound but couldn’t make out the words", and "still not working".
  - Live site, Chrome with fake audio at 0 / −20 / −35 dB: question transcribed word for word and answered each time → volume alone is not the cause; server path OK.
  - Gate check (`admitChloeAudio`): everyday requests ("Hello", "What should I cook tonight?", "How much are eggs?") are admitted; garbled transcripts ("Enebahanan.") are ignored silently.
  - Fix: two unclear live turns in a row (empty, foreign-script noise, failed/stalled transcription, or ignored garble) switch Chloe to Chrome's SpeechRecognition with a note; browser mode now keeps listening ~1 min (6 no-speech retries) instead of giving up after 2.
  - Verified locally: mumble ×2 → `switch-to-browser-voice` + note. Blocked: Playwright Chrome's SpeechRecognition never returns words from fake audio, so the browser-recognizer leg is unverified here; needs the user's real Chrome.
  - Still pending: user's `window.__chloeVoice` log from their Chrome.
- Nine-request spoken sweep (Chrome fake audio from `say`, 16 s gaps). Live before fix: 7 pass; dinner ideas all alphabetical "A" titles; "eggs near 30303" transcribed as "$30,303" so Chloe re-asked for a ZIP. Fixed: whole-catalog discover seed per ask; `normalizeSpokenZip` after location words. Local after fix: 9/9 (hear-check, varied ideas, jollof step 1, next step, 5-min timer, time left, egg prices near 30303, milk+bread added, Italian in Atlanta → Dining). Backend 464 passing (chloe/voice/grocery/zip/price).
- Dec 27 user-question sweep (44 typed questions + 9 spoken; list and results in `tasks/chloe-user-questions.md`). Live before: 19 failures, mostly food questions with no dish name answered "That's not a recipe request", plus "show me Nigerian food" crashing the agent, store finding sent to the sign-in basket, a garbled fridge reply, and an allergy gate that refused list additions and "what should I make tonight". Fixed: `food_question` intent goes to the model; cuisine "show me" asks become ideas; store finding skips the basket; trailing "what can I cook?" splits from the foods; allergy gate passes named list items, prices and general questions, and maps "what should I make" to a screened pick; prompt pins recipe time/amounts to get_recipe and USDA storage/doneness; Markdown stripped from replies. Local after: all AI-dependent questions correct (jollof 65 min, rice 3–4 days). Backend 1865 passing; tsc clean. Open: Instacart retailer key missing; week plan via chat only.
- Dec 27 owner's real-kitchen transcript: Chloe answered room talk ("Is it no? Mm.", "What is the Saturday."), replied in Korean with invented simmer times, answered "What should I cook?" with "no ingredients logged", and "Угу, ок." got "Which dish did you mean?". Cause: my earlier tests used clear speech in a quiet room only. Fixed: voice session and live replies are English-only and may not invent cook times; voice speech reaches the model only when it is food/cooking/shopping/planning talk or names Chloe (`foodTalk`), otherwise silence; browser speech path gets the same noise and room-talk filters; bare "what should I cook?" means today; "find a (grocery) store" phrasings reach the store finder, which falls back to Kroger's store locator when no Instacart key; "check my orders" says plainly no orders are placed (ordering is off). Room recording test (Daniel voice for other people, Milena for Russian, 12 lines): local 7/7 requests right, 6/6 room lines silent. Backend 574 passing in related suites; tsc clean. Pending: live store list with Kroger keys; owner's real mic.

## Dec 27 (evening) — Room-talk filter also silenced cooking follow-ups

Expected behavior: while a recipe is active, short follow-ups that name no food ("Do I cover it?", "How much water?", "I burned it", "Now what?") get an answer about that dish. Room talk stays silent, and the same phrases with no recipe open stay silent.

- [x] Live site check: commit dbc8a03d is deployed (Dec 27, 4:13 PM); `/api/shopping/retailers?zip=30303` returns 8 Kroger stores in production.
- [x] Cause 1: `foodTalk` (added in dbc8a03d) dropped any sentence without a food word, even mid-cook. Fix: `cookFollowUp` whole-sentence patterns, accepted by voice only while a recipe is active.
- [x] Cause 2: the reply's own instructions replace the voice session's, so Chloe lost the open recipe and asked "What are you cooking right now?" with Jollof open. Fix: `shared/chloe-cook-facts.js` puts the recipe, step and servings back.
- Evidence, local build, real speech audio in Chrome with live voice, before the cause 2 fix: "How much water?", "Do I cover it?", "Now what?", "I think I burned it", "Can you repeat that?" were answered; "What about work switch here?" and "How long is the drive?" were silent; with no recipe open, "How much water?" and "I burned it" were silent.
- Evidence, automated: `tsc` clean; design 5/5; backend 1,874 passed and 1 failed (`job-recovery`, ECONNRESET under parallel load; it then passed 3/3 alone).
- [x] Spoken check of the cause 2 fix, after OpenAI credit returned: "Do I cover it?" and "How much water?" were answered from the open Jollof recipe. "Now what?" was misheard once in the last run.
- [ ] Commit, push and deploy: waiting for the owner.
- [ ] Physical microphone check on the owner's Mac.

## Dec 27 (night) — End-to-end kit, first slice: budgets, lost requests, invented prices

Expected behavior: a budget for home dinners is answered with real shelf prices or a plain statement that there are none. Requests for a whole week, eating out, order status and "repeat that" reach the right place, typed and spoken. Nothing is ordered.

- [x] `shared/budget-dinners.js`, `backend/budget-dinners.js`, `POST /api/shopping/budget-dinners`: written dinners, one merged list, whole packages, Kroger shelf prices, read only. Guests may use it, with hourly limits.
- [x] Chloe asks for a missing ZIP or number of people and remembers the request (`handleLifeAsk`). `shared/chloe-asks.js` holds the phrase checks.
- [x] Dollar amounts the model writes on its own are removed (`withoutInventedPrices`), unless the cook said them or a web lookup was cited.
- [x] Kroger matching no longer prices raw chicken as lunchmeat.
- [x] Week planning waits at most 6 seconds for the 2,091-recipe catalog (about 42 requests), then uses the app's bundled dinners.
- [ ] Real Kroger prices: pending. The Kroger keys exist only in Vercel, so local runs use made-up shelf data ("TEST Kroger"). Check in production after deployment.
- [ ] Restaurant search in production: blocked. It returns 503 until the MealMe key is added to Vercel.
- [ ] Real checkout, delivery tracking, refunds and table reservations: not built. The owner chose quotes only; these need a payment method on MealMe, an order ledger and a booking provider.
- [x] Also fixed from the conversation runs: "Add eggs, milk and bread" saved "eggs milk" as one food; "What's on my grocery list?" asked for a ZIP; "Got any coupons" was read as bought; "Not chicken, fish" was searched as a dish.
- Evidence, typed, local build with made-up shelf data: 41 conversations, with failures repeated two at a time after fixes. Covers budgets, week plan and save, lists, allergy, payment attempts, privacy, food safety, repeat, order status.
- Evidence, spoken, real speech audio with live voice, same local build: $65 for three dinners with a spoken ZIP; whole week for four; "Where is my order?"; "What did you say?"; "What is on my grocery list?". Room talk stayed silent.
- Not covered in this slice: account ownership between two signed-in users, physical phones, offline recovery, and the remaining kits.
- Evidence, automated, final code: backend 1,895 passed, 0 failed (four parts); `tsc` clean; design 5/5; web build OK.
- [ ] Commit, push, deploy, and add the MealMe key and settings to Vercel: waiting for the owner.

## Orders, missions and readiness report (December 28, 2026)

Expected behavior: an order can only move through server-checked states, is sent at most once per approval, and can't be sent at all until a payment provider exists. Chloe answers the fifteen shopper missions without inventing a price, booking or order.

- [x] Saved orders with ten states, exact approval, one submission, lookup of unclear results, refunds and signed updates.
- [x] Chloe answers order questions from saved orders, and handles emergencies, parties, low stock, an empty kitchen, extra guests and named-day plans.
- [x] Fifteen mission tests, two-account security tests, a 100-at-once speed test, browser tests, CI, settings check, and documents.
- [x] Search speed: slowest 5% of a 100-person burst went from 66 seconds with 99 failed requests to about 9 seconds with none.
- [ ] That burst still misses the 1-second target.
- [ ] Approval screen, payment provider, reservations, phone tests, and live-site checks. See the [readiness report](../docs/CHLOE_PRODUCTION_READINESS_REPORT.md).

- [x] Full browser suite: 214 passed, 42 failed. Compared with 98dd3b79: no failure was traced to this work. Details are in the readiness report.
- [x] Final run from a clean copy of 9b16a8d7 with no settings file, plus the test command fix below: server tests 2,017 passed, 0 failed; Chloe browser tests 10 of 10; types and design clean; search burst still misses its target (7.1 seconds).
- [x] Fixed: the server stopped at startup when the OpenAI key was missing.
- [x] Fixed: the test command did not count 14 files (80 tests) written for Node's own test tool. A file that runs no tests now fails.
- [ ] Update the out-of-date browser tests (old labels, recipes no longer on the first page, community tests without a database).
- [ ] Find why a cook who finished setup is sometimes sent to onboarding from the page-not-found screen. It happens on 98dd3b79 too (2 of 6 tries).

### Review

Automated checks used made-up stores, prices and cards on one computer. Nothing was pushed, deployed, ordered or charged.

## Apple-style redesign (2026-12-28)

Expected behavior: every page uses one look (white and light gray, Inter, one blue, large headlines, soft tiles) and content moves in as you scroll. Features, saved data and saved light/dark choices stay as they were.

- [x] Shared colors, type, spacing, cards, headings and top bar. Light is the default for people who never chose.
- [x] Scroll effects on the web for every page except cooking, live, camera, studio, shorts, chef, Discover and Chloe. They stay off when the device asks for reduced motion. Phone apps get the look, not the scroll effects.
- [x] New Home, and a flatter recipe page with a large title.
- [x] Local checks: type check, design 5/5, startup tests, integration 105, security 54, missions 15, Chloe browser tests 10/10, production web build.
- [x] Unit: 1,835 passed and 8 failed while the computer was overloaded. The same six files passed alone (49/49).
- [x] Update the startup tests to the new default. `scripts/test-web-shell-browser.cjs` still reports one extra reload, and it does on the earlier commit as well.
- [x] Redesign `72a2ddf2` is live: all four GitHub checks passed, `dpl_FSTP4dWX1TXGAt8GCTr9GjqJYBgx`, 12 live pages with no page errors.
- [x] Live bug found by the older browser tests: Enter on rice, beef, pasta and other food words opened an unrelated dish. Fixed in `afcb3694`, live as `dpl_AyRJ1e7jaMvuTSrYrr1mxZZhMSDo`; rice, beef, potato, pasta, eggs and jellof checked on the live site.
- [x] Older browser tests now match the current screens. One still fails: posting a video from the composer, which moved to the reel maker.
- [x] Each search takes about half the time; 20 searches gave identical answers. Server tests: unit 1,844, integration 105, security 54, missions 15.
- [ ] 20 different searches at once for 100 users: slowest 5% take 4.2 s (was about 7 s). The goal is 1 s, so the test still fails.
- [ ] First search after the server starts: about 15 s on this computer, about 6 s on the live site.
- [ ] The first weekly plan on an idle server loads every recipe and can take about 20 s.

Production before this: `e8474b19` as `dpl_3ZJHwHBP9d7ctzWdZ6h5iKQFZAEx`. The version before that is `dpl_CHuTaAPuewCBU77Ebkyv9quFdEq2`.

## Reels, phone app and Chloe's voice — December 28, 2026

Expected behavior: a cook can post a reel, the phone apps have the scroll effects and can be built, and Chloe does not get stuck in silence.

- [x] Reel browser test (local fixture for the database and storage; real routes, ffmpeg, review and playback code): upload, private preview, consent, review, play, save, reopen, withdraw.
- [x] Saved reels appear in Saved posts & reels. Likes and comments are still not stored for reviewed reels, so the buttons are hidden.
- [x] Chloe retries live voice once after a slow or failed connection. Checked with recorded speech in Chrome, locally with a forced failure and on the live site without one.
- [x] Phone scroll effects (`src/kit/ScrollMotion.tsx`). Both phone bundles compile. Looked at in a browser with the phone code switched on, not on a phone.
- [x] Checks: unit 1,847 of 1,848 (one 15 ms timing test failed on an overloaded computer, then passed 5 of 5 alone), integration 105, security 54, missions 15, browser 205 of 207 with the 2 Duet failures fixed and rerun.
- [x] Live: `dpl_7FhPb6vistTo369Z978K1caKVPvY`. Roll back to `dpl_DhvVa5SHKgNpgHTpVjjvStrePYde`.
- [x] Android app: the `Phone app` check on GitHub builds it, installs it on an emulator, opens Home and scrolls it without a crash. It is signed with the test key, so it can be installed directly but not published on Google Play. Not tried on a real phone.
- [ ] iPhone app: needs the owner's Expo and Apple sign-in. LiveKit's start-up call is also missing from the iPhone app. Not started.
- [ ] Posting a reel on the live site: not tried, because it creates real data that a reviewer must handle.
- [ ] Chloe on the owner's own microphone and speakers: only the owner can confirm.

## Chloe keeps one language and keeps the screen on — December 29, 2026

Report: Chloe changes language at random, goes off, and the screen goes dark after a moment.

- [x] One reply language per conversation (`shared/chloe-language.js`). It changes only on a plain request, survives later turns, and starts in English each visit. "Switch to French toast" is a dish.
- [x] "Speak English", "English please", "stop changing languages" and similar all return to English, and the open voice session is told.
- [x] A live reply that drifts out of English is stopped and said once more in English.
- [x] Checked wording is read aloud exactly. Before, the voice model could answer by itself and drop the checked recipe.
- [x] The screen stays awake while Chloe is connecting, listening or talking, on the web and in the phone apps, and may sleep when she is paused or closed.

Evidence
- Local, real voice service, recorded questions: checked recipes read word for word; "Switch to French toast" answered in English; French only after "Continue in French"; English again after "Speak English".
- Local, real Chrome on macOS: `pmset` listed "Blink Wake Lock" (NoDisplaySleep) while she was open and it was released on Stop. No dark frame in the recordings of opening, talking and closing (light theme).
- Unit 1,853, integration 105, security 54, missions 15, type check and design checks pass.
- Not checked: a real phone, and the drift stop against a real drifting reply (only its detector is tested; none drifted in these runs).
- Browser suite: 240 of 256 passed. Two planner tests assumed today is Monday; fixed and rerun (6 of 6). `live-recovery` (12): needs an API on port 5556; with one, 7 of 15 pass and 8 fail, and the same three checks fail on the live site without this change. `phase2-journey` (2): the phone run failed twice waiting for the AI draft (the first showed the app refusing a changed region), and the desktop run waited for a "Next step" button in cooking mode.
- [ ] Repair the old `live-recovery` and `phase2-journey` tests.
- [x] Released with the owner's yes: `dpl_ByoCFLwF7aY9sPF3m1vfmCiJ8uzW` (commit 57de62f1, all nine GitHub checks passed). Roll back to `dpl_7FhPb6vistTo369Z978K1caKVPvY`. On the live site, with recorded questions: English answers, checked recipes read word for word, French only when asked, and macOS showed the display kept on until Chloe was closed.

## Long spoken test and conversation gaps — December 30, 2026

- [x] Production, spoken audio, phone-sized Chrome, two conversations of about 3.5 minutes: English throughout, display kept on throughout, still answering after more than two minutes of silence.
- [x] Four faults found there: silence while a missing recipe is written; "Thank you. What should I serve with it?" ignored; "How do I boil eggs?" answered with a glossary entry; "chicken and rice" answered with three fixed dishes.
- [x] Fixed. Unit 1,858, integration 105, security 54, missions 15, design checks, type check and 10 Chloe browser tests pass. Integration and security ran before the last edit, which only changed when Chloe announces the wait.
- [x] Local spoken audio: all four now answer sensibly. The slow recipe was simulated.
- [x] Screen lock comes back after it is dropped and the page returns (simulated event, not a real app switch).
- [x] Released December 31, 2026 (UTC): commit `012439c3`, live `dpl_txbhxkmiwttpy4B2n61tr1RheGHp`. All 9 GitHub checks passed first. Rollback: `dpl_ByoCFLwF7aY9sPF3m1vfmCiJ8uzW`.
- [x] Production, spoken audio after release: boil eggs, chicken and rice, steak, and "Thank you. What should I serve with it?" all answered; display kept on. The recipe-writing line was not tried on production, because it publishes a recipe.
- [ ] Physical iPhone and Android checks are pending: no phone or simulator is available on this Mac.
- Note: the production test caused Cuisine to write and publish one AI recipe, "French-Style Butter Croissants" (`recipe-0653532d3b7338d56f6bbb6e`).
