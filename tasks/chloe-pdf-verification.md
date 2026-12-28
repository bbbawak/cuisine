# Chloe capability PDF verification

Source: Cuisine_Concierge_Chloe_Capabilities (1).pdf, directory on page 2 and all 35 illustrated cases on pages 3–37. The PDF's prices, dialogue, and visual concepts are illustrative. Verification checks the outcome and the state behind it.

The [automated report](chloe-test-results.md) holds individual test results. **Partial** means there is relevant automated or prior local evidence, with a missing acceptance condition. **Open** means this review could not establish direct evidence for the depicted flow.

| PDF page | Case and expected outcome | Evidence and remaining check |
| ---: | --- | --- |
| 03 | Start a conversation. Hearing check plus dinner for two retains servings. | Partial. Prior live hearing check and automated turn checks. Combined live utterance and meal card for two open. |
| 04 | Switch to French while retaining the dinner and no-oven constraint. | Partial. Language and constraint logic has coverage. Exact French sequence and spoken reply open. |
| 05 | Pause, reconnect and resume the same cooking step. | Partial. Prior live Jollof recall and timer across mic mute. Actual network loss open. |
| 06 | Remember dinner time and pin the conversation. | Partial. Prior browser exposed pin controls. Saving, reload, and deletion of the preference and pin open. |
| 07 | Surprise the tired cook with a 20-minute, no-oven dinner. | Partial. Care and meal decisions exercised. Exact live card and equipment check open. |
| 08 | Find and explain the authentic fish Mbongo Tchobi. | Partial. Phase 3 and source comparison exercised. Exact grounded recipe and cooked result open. |
| 09 | Show Japanese lunches, then all Japanese dishes and creators. | Partial. Automated Japanese lunch and filtering checks. Both live collections and creator attribution open. |
| 10 | Scale chickpea bowls to five and adapt without couscous. | Partial. Prior typed scaling and automated adaptation. Exact substituted card quantities open. |
| 11 | Vegetarian bean dinner under 30 minutes, no peanuts. | Partial. Diet and constraint regression checks. Exact live card and follow-up constraints open. |
| 12 | Suggest a meal from fridge stock. | Partial. Inventory and pantry progression tested. Current household stock and displayed quantities open. |
| 13 | Recognize groceries from an image and save approved items. | Partial. Phase 4 logic and prior local reports. Current device capture and reloaded inventory open. |
| 14 | Scan a receipt and update kitchen after review. | Partial. Receipt food filtering tested. Current capture, duplicate protection, and persisted stock open. |
| 15 | Add eggs and plantains by entry, identify yogurt by barcode. | Partial. Inventory intent tested. Actual barcode lookup and combined persisted quantities open. |
| 16 | Deduct three eggs and suggest what to use up. | Partial. Use-first and inventory logic tested. Actual decrement and ranked stock after refresh open. |
| 17 | Find the closest Kroger near ZIP 30243. | Partial. Location handler exercised with fixture. Live closest store and distance open. |
| 18 | Make and save a taco list for four, omitting pantry beans. | Partial. Grocery list and confirmation checks. Exact saved household list open. |
| 19 | Compare Kroger and Walmart pickup totals near ZIP 30243. | Partial. Price ranking and no-guess checks. Both live retailer quotes open. |
| 20 | Show search progress and include Publix. | Open. Real provider activity and visible progress for the exact stores need observation. |
| 21 | Verify Kroger coupons and compare net basket cost with Walmart. | Partial. Quantity and coupon rules tested. Live eligibility and comparable totals open. |
| 22 | Offer an in-stock mozzarella replacement within $25. | Partial. Unavailable offers and budget safeguards tested. Real stock and priced replacement open. |
| 23 | Add approved items once to the Kroger pickup cart. | Partial. Approval and handoff logic tested. Authenticated receiving cart verification open. |
| 24 | Advance hands-free after completing chopping. | Partial. Cook-step logic and prior live Jollof step recall. Exact spoken advancement open. |
| 25 | Start the eight-minute pasta timer and show the onion timer. | Partial. Named timers tested. Exact live dual-timer run and alarm open. |
| 26 | Inspect sauce through the camera and ground guidance in the image. | Partial. Photo-intent and camera logic tested. Actual current-build sauce capture and answer open. |
| 27 | Rescue oversalted tomato sauce using the stated amount. | Partial. Cooking rescue logic tested. Exact quantity-specific reply and applied cook outcome open. |
| 28 | Draft five dinners for two under $65 and account for busy Tuesday. | Partial. Week-plan logic tested. Exact draft, verified ingredient prices and saved plan open. |
| 29 | Turn leftover roasted vegetables into another meal. | Partial. Leftovers handling has local evidence. Exact live recipe and portions open. |
| 30 | Draft and read back a hands-free pasta list without mushrooms. | Partial. Driving routing and list logic tested. Stationary screen-free review and approval open. |
| 31 | Plan for nine with two vegetarians and draft an invite. | Partial. Guest count and draft actions have local coverage. Exact menu and invite preview open. |
| 32 | Replace a rain-threatened cookout with an indoor plan. | Partial. Weather provider and planning logic have coverage. Exact merged indoor plan open. |
| 33 | Deliver a Friday reminder and suppress other suggestions. | Partial. Reminder and expiry logic have coverage. Actual delivery and suppression on device open. |
| 34 | Save a recipe from the cook with two onions. | Partial. Recipe draft and memory logic tested. Exact persisted recipe and edit history open. |
| 35 | Pause recording and add French captions and voiceover. | Partial. Studio editing and media checks passed. Real capture, French captions, audio, and final export open. |
| 36 | Publish a recipe video and discover the linked post. | Partial. Studio logic tested. Creator-account publication and visibility to a second account open. |
| 37 | Combine guest count, time, dairy preference, budget, and saved ZIP through pickup. | Partial. Individual routing and approval checks passed. One continuous live session with both retailers and a confirmed cart open. |

## Current-build smoke check

December 10, 2026. Web build main.2788c992.js completed. The isolated local backend returned healthy and the Jollof route returned HTTP 200. The in-app browser rendered Jollof Rice at step 1 of 5. After a microphone connection attempt, the panel still showed “Tap the mic to connect.” Voice startup in this browser session remains unverified. No physical voice exchange, retailer cart, reminder delivery, or publish was verified in this check.

## Current local voice verification

- Automated phase/voice acceptance: 119 focused checks passed, including phases 1–4, CHL-001/021/022, voice gating, cooking tools, timers, startup cancellation, and deadlines.
- Local browser: `/cook/jollof?chloe=1` rendered Jollof Rice in Cook Mode at step 1/5. Chloe displayed `LISTENING` with a `Stop` button.
- Local service: health/status endpoint returned HTTP 200; voice status was configured for `gpt-realtime`. A request to `/api/voice/realtime` returned HTTP 200 with a session configured for `gpt-realtime`; the returned ephemeral token was discarded without display.
- Speech service: `/api/voice/tts` returned HTTP 200 with 24,702 bytes of ElevenLabs audio for a short test phrase.
- Limits: the app screen and API calls do not prove a person’s speech was captured or that the browser played the returned audio through a physical speaker. The scripted browser harness did not start because Chrome exited with `SIGABRT`; the computer-audio recorder is unavailable in this model. Retailer, publishing, reminders, second-account visibility, physical-device audio and production cases remain open.
- Full backend suite: **1,855 passing** after localhost networking was granted. The earlier reel/media/database failures were `listen EPERM` before their assertions ran, not feature failures.
- Scripted browser harness: still blocked before the scenario starts. Both headless and headed Chrome hit macOS Crashpad Mach-port permission errors; this is a host limitation, not evidence Chloe failed.
