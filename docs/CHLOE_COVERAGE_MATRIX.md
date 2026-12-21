# Chloe coverage matrix

Updated 2 December 2026, 20:51. Two percentages, kept separate. The 280-test logic suite is a local logic pass. It does not close the remaining live microphone cases, and it is not 100% end-to-end capability coverage. Production verification is still pending.

- Inventory coverage: every row below has a status. 100% of the rows in this file are inventoried.
- Verified pass rate: a row passes only when the stated layer was actually checked. Blocked and not-run rows stay in the denominator.

This file inventories 62 rows: 7 foundation lines, 20 Phase 2 cases, 8 Phase 3 cases, 6 Phase 4 checks carried from the owner report, 15 reconstructed voice-pack phases, and 6 external layers. 280 of 280 Chloe logic tests passed. That does not make a live or production row pass.

| Status | Rows |
| --- | --- |
| PASS at the logic layer, carried from a prior local spoken check or from this suite | 34 |
| PASS at the logic layer only, this suite | 15 voice-pack phases have at least one automated example; they are not full phase passes |
| BLOCKED | live microphone, live camera, retailer credentials, authorized sends, production |
| NOT RUN | 10-, 20-, 30-, and 90-minute captures; 200-search suite |
| SOURCE GAP | CHL-008–CHL-020. The named originals are not in the repo. |

Sources used: `docs/CHLOE_CAPABILITY_TRACKER.md`, `Chloe_Voice_15_Phase_Prompt_Pack.md`, and the 38-page showcase PDF `Cuisine_Concierge_Chloe_Capabilities (1).pdf`. Missing: `Chloe_AI_Agent_Complete_Capabilities_and_Chat_Examples.pdf` and `Chloe_Mic_Agent_Implementation_Prompt.md`.

## Foundation and numbered cases

| ID | Utterance or requirement | Layer checked | Status |
| --- | --- | --- | --- |
| CHL-001 | “Hey Chloe” is one greeting and no recipe lookup | Logic, `chloe-chl-001.test.js` inside the 280 | PASS locally. Live mic BLOCKED. |
| CHL-002 | “Can you hear me?” | Phase 1 test | PASS at logic layer. Live mic BLOCKED. |
| CHL-003 | “Stop talking.” | Phase 1 test. Playback was not recorded. | PASS at logic layer. Live playback BLOCKED. |
| CHL-004 | “Continue.” | Not a separate assertion in this run | NOT RUN |
| CHL-005 | Silence does not start a reply | Not observed on a live mic | NOT RUN |
| CHL-006 | Disconnect restores the same context | Logic records an eight-minute gap. A real drop was not made. | BLOCKED on a live session |
| CHL-007 | 90-minute cook | Not run | NOT RUN |
| CHL-008–CHL-020 | No original definition | Source gap | SOURCE GAP |
| CHL-021 | An unrelated question is not a dish lookup | `chloe-chl-021.test.js` | PASS at logic layer. Live mic BLOCKED. |
| CHL-022 | Answer the question that was asked | `chloe-chl-022.test.js` | PASS at logic layer. Live mic BLOCKED. |
| 023–040 | Phase 2 table in the tracker | Owner-reported typed and spoken pass, and the phase 2 file is in the 280 | PASS locally. Production NOT RUN. |
| 041–048 | Phase 3 discovery, Eru, Mbongo, Creole step | Owner-reported typed and spoken pass. This run did not repeat the microphone. | PASS locally, carried. Production NOT RUN. |
| Phase 4 | Fridge, ginger, grocery draft, Edeka receipt, coconut label, chicken photo | Owner-reported typed and spoken pass. This run did not open the camera. | PASS locally, carried. Live camera not repeated. Production NOT RUN. |

## Showcase cases

These are the user lines in the showcase PDF. A logic-suite pass is not a pass of the whole chain.

| Page | Utterance | Expected visible result | Status |
| --- | --- | --- | --- |
| 3 | “Can you hear me? I need dinner for two.” | Hearing check, then a dinner for two | Logic greeting and hearing checks pass. The combined live turn was NOT RUN. |
| 4 | “On fait quoi pour le dîner ? Sans four, s’il te plaît.” | French reply, no oven | French switch is covered in phase tests. This exact line was NOT RUN. |
| 5 | “I’m back. What step was I on?” | Restores the step | Logic recall passes. A real reconnect was NOT RUN. |
| 6 | “Remember that we eat around seven, and pin this recipe conversation.” | Saved memory the cook can see | NOT RUN against saved account state. |
| 7 | “I’m exhausted. Surprise me. Twenty minutes, no oven.” | One short no-oven meal | Phase 2 mood and time logic pass. This exact line was NOT RUN in the UI. |
| 8 | “How do I make Bongo Chobi with fish?” | Mbongo Tchobi, fish version | Phase 3 owner pass. Not repeated in the browser this evening. |
| 9 | “Show me Japanese lunches.” | Japanese lunch results | NOT RUN in the browser. |
| 10 | “Make the chickpea bowls for five. I don’t have couscous.” | Scaled recipe, couscous called out | NOT RUN. |
| 11 | “Vegetarian bean dinner under 30 minutes, no peanuts.” | Those limits stay | Phase 2 multi-limit logic passes. This line was NOT RUN in the UI. |
| 12 | “What can I make with what’s in my fridge?” | Uses My Kitchen | Phase 3 “use what I have” was an owner pass. Not repeated. |
| 13 | “Add these groceries to my kitchen.” | Review before save | Phase 4 owner pass for a fridge photo. Live camera NOT RUN this evening. |
| 14 | “Scan this receipt and update my kitchen.” | Receipt lines reviewed, no silent kitchen write | Phase 4 owner pass for the Edeka receipt. Not repeated. |
| 15 | “Add six eggs and two plantains.” | One approved write | NOT RUN against My Kitchen. |
| 16 | “I used three eggs. What should I use up next?” | One deduction, then a suggestion | NOT RUN against saved inventory. |
| 17 | “Find the closest Kroger. ZIP 30243.” | A real branch | BLOCKED. No Kroger credentials were used. |
| 18 | “Make a taco list for four and skip the beans I already have.” | A list, not an order | List logic exists. This line was NOT RUN in the UI. |
| 19 | “Compare Walmart and Kroger for taco night in 30243.” | Branch, pack, and time | BLOCKED on retailer credentials. |
| 20 | “Show me the sites you’re checking.” | The sites actually queried | NOT RUN. |
| 21 | “Any Kroger coupons for taco night?” | Terms and a separate conditional total | BLOCKED on offer evidence. |
| 22 | “They’re out of mozzarella. Can I still keep the basket under $25?” | Missing price stays visible | BLOCKED on live prices. |
| 23 | “Put those groceries in my Kroger cart for pickup.” | A verified cart write, once | BLOCKED. No cart write was attempted. |
| 24 | “I’m done chopping. What next?” | The next written step | Hands-free logic is in the suite. A live cook was NOT RUN. |
| 25 | “Set an eight-minute timer for pasta and show my onion timer.” | Two independent timers | NOT RUN on a live session. |
| 26 | “Does this sauce look right?” | Uncertainty, then a next step | Live camera NOT RUN. |
| 27 | “My tomato sauce is too salty.” | A practical fix | NOT RUN through the assistant UI. |
| 28 | “Plan five dinners for two under $65. Tuesdays are busy.” | Dated plan in the cook’s timezone | NOT RUN against the meal plan. |
| 29 | “I have leftover roasted vegetables from yesterday.” | A second meal from leftovers | NOT RUN. |
| 30 | “I’m driving. Make a grocery list for pasta tonight and leave off mushrooms.” | A short list, no visual purchase | NOT RUN. |
| 31 | “Eight guests plus me, Saturday at six. Two are vegetarian. Draft an invite.” | A draft, not a sent message | NOT RUN. Sending is BLOCKED without an authorized recipient. |
| 32 | “We planned a backyard cookout, but it might rain.” | An indoor plan | Weather still asks for a ZIP in the phase tests. This line was NOT RUN. |
| 33 | “Remind me Friday at five… No other suggestions this week.” | One reminder, then quiet mode | NOT RUN. |
| 34 | “Save what I just cooked as my recipe.” | A saved recipe from the session | NOT RUN. |
| 35 | “Pause recording. Add French captions and a voiceover.” | A preview, not a public post | BLOCKED. No Studio test account. |
| 36 | “Post my sauce video with the recipe.” | An approved publication | BLOCKED. No authorized publish. |
| 37 | “Four friends are coming. I have one hour and $70.” | Recipe, kitchen, prices, plan, cart review | BLOCKED at the retailer step. The full chain was NOT RUN. |

## Occasions photographs

| Surface | What was checked | Status |
| --- | --- | --- |
| Occasion cards | Square frames. Covers for celebrations, seasons, and gatherings use a table plate of that card’s featured recipe. | PASS on the local preview earlier this evening, phone and a 565px width. |
| Thanksgiving birds and first centerpieces | 14 plates wired to the recipe image, dry brine through prime rib. The replacement local preview and the recipe API responded, including the updated Dry-Brined Turkey plate. | Local logic and API pass. The turkey image in the Occasions UI is the next check, on mobile and on desktop. That screen check was not run. |
| Remaining occasion recipes | 264 of 322 still use the earlier picture inside the square frame. | UNRESOLVED. |

Production deployment was not requested and was not run.
