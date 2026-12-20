# Chloe voice progress

Checkpoint: 30 November 2026. Not deployed.

Environment: Cuisine repo on this machine. Node tests through `backend/`. Chrome is installed. No local Cuisine web server was listening. No microphone capture was driven. Router, timer-function, and voice-session harness results are separate from a real microphone and from production.

## Commands

```
npx mocha --require ./test/test-env.js test/chloe-phase1.test.js test/chloe-phase2.test.js test/chloe-chl-001.test.js test/chloe-chl-021.test.js test/chloe-chl-022.test.js test/chloe-concierge.test.js test/chloe-transcript-repair.test.js test/live-media.test.js --timeout 10000 --exit
node --require ./test/test-env.js --test test/chloe-voice-pack.test.js test/chloe-phase1.test.js
npx mocha --require ./test/test-env.js test/grocery-prices.test.js test/grocery-deals.test.js test/chloe-concierge.test.js --timeout 15000 --exit
```

The first command: 42 passing before this checkpoint’s pack changes, then the same suites plus grocery and concierge passed again after the fixes (one concierge identity assertion was updated by returning the Mbongo dish from the pack turn, then retested). The pack file: 13 passing.

## 18-phase plan — Phase 1

Status: **BLOCKED** for microphone acceptance. Router coverage passed.

| Check | Evidence | Status |
|---|---|---|
| Mic check, banter, filler, recall, weather without a ZIP, Creole with Eru open | `backend/test/chloe-phase1.test.js` | Router pass |
| “Stop talking” keeps the dish and the caption path sends `response.cancel` plus `output_audio_buffer.clear` | Phase 1 test and `shared/voice-session-clock.js`, used by the caption handler | Harness pass. Speaker playback was not observed |
| Duplicate transcript does not start a second turn | `acceptTranscript` returns `duplicate` and the caption handler returns before tools | Harness pass |
| Capture still open at 10, 20, and 30 minutes while the connection state stays connected | `voiceCaptureStillOpen`. This does not measure a microphone | Harness pass |
| Disconnect before and after eight minutes | `resumeAfterDisconnect` at 7 minutes and at 8 minutes plus 1 millisecond | Harness pass |
| Continuous 10-, 20-, and 30-minute microphone sessions, accents, echo, background speech | Not run. No capture device was driven | Blocked |

There is no client timer that closes the microphone at eight minutes. The eight-minute value is only the reconnect message (`SESSION_GAP_MS`). The realtime client secret remains 60 minutes. That is not evidence of continuous capture.

## 15-phase pack

| Phase | Status | Evidence | Still blocked |
|---|---|---|---|
| 01 What should I eat | PASS at the router | Hearing check uses no recipe tool. “Wednesday dinner” keeps the day and meal. “Vegetarian for two, no oven” offers Red lentil soup only when that published card fits | Spoken session |
| 02 Cheaper groceries | PASS at the router for context. BLOCKED for a live shelf price | Cranberry juice, 64 ounces, Kroger and Walmart, ZIP 30253 is remembered. “How much if I walk in?” reuses that ZIP, item, and stores as in-store and did not print a dollar amount | A retailer in-store quote for that branch |
| 03 Coupons | PASS for not inventing a deal. BLOCKED for live terms | Flour at Kroger is kept and asks for a ZIP. A buy-two question with no verified offer is not applied | A current Kroger offer |
| 04 Spending | BLOCKED | No receipt or order ledger exists. Chloe refuses a total and a duplicate-import adjustment | Authorized receipt records |
| 05 Use food soon | PASS for not changing stock. BLOCKED for a confirmed pantry write | Empty pantry is reported as unconfirmed. “Half the spinach” asks which record and does not write | A saved spinach row and a confirmed update |
| 06 $20 meal | PASS for the constraint. BLOCKED for a priced basket | Dairy-free, four servings, and the $20 cap are kept. Rice on hand and beans instead of chicken do not invent a checkout total | Store prices for the basket |
| 07 Nutrition | PASS for the refusal. BLOCKED for a calculated yield | Peanut and vegetarian limits are kept. Protein is not estimated without a pinned yield | A pinned recipe with nutrition data |
| 08 Week plan | PASS at the router | Monday is a draft, Wednesday can be set alone and made vegetarian, and the week is not marked saved | The Plan screen after refresh |
| 09 Cook live | PASS for the timer function. BLOCKED for voice reconnect | A timer without minutes is not started. Rice for 10 minutes and sauce for 8 minutes are both created by the dinner timer function. Canceling sauce leaves rice running | A dropped voice session |
| 10 Camera | PASS for the limit. BLOCKED for a frame | Sauce and chicken questions do not claim a photo or doneness. Chicken guidance asks for 165°F | A consented camera frame |
| 11 Dinner party | PASS for the questions. BLOCKED for a priced schedule | Four friends asks whether the host eats too. One more guest keeps the budget, dairy-free rule, and one oven, without a new total | Store prices and equipment timing |
| 12 Nearby store | BLOCKED for a branch | “Closest Kroger?” asks for a ZIP. 30253 reports that Kroger search is not connected and does not invent an address | Kroger location credentials |
| 13 Better cook | PASS at the router | Onion dicing stays the written technique. Salty soup gets a reversible taste check and does not edit the card | A live cooking session |
| 14 Global food | PASS at the router | Bongo Chobi with fish opens Mbongo Tchobi and says fish is on the card only when the card lists it. Corn Chaff is not labeled breakfast | Spoken alias on a microphone |
| 15 Order groceries | PASS for the refusal. BLOCKED for a retailer write | Kroger cart, Instacart, and “order those groceries” do not claim a cart write or an order | Authorized Kroger cart and Instacart handoff |

## Next phase

The 15-pack router checkpoint is recorded. The next unfinished microphone work is a real 10-minute capture on a machine with a microphone, a running Cuisine app, and voice credentials. Do not treat this file as a production acceptance pass.
