# Chloe automated test results

December 10, 2026. Local Mocha run of Chloe and voice test files with the repository test environment.

**311 passed, 0 failed, 0 pending.**

## chef-voice.test.js

| Test | Result | ms |
| --- | --- | ---: |
| AI Chef voice tells the model to be funny but not about safety, and never to guess nutrition | PASS | 1 |
| AI Chef voice counts the dishes it found and names the search | PASS | 0 |
| AI Chef voice says plainly when nothing is written, and does not claim to have a recipe | PASS | 0 |
| AI Chef voice gives the same line for the same words and offers more than one line across words | PASS | 0 |
| AI Chef voice has a line for every state and never leaves a placeholder in one | PASS | 0 |
| AI Chef voice hears walk-me-through as cooking the dish already in play, not a new search | PASS | 1 |
| AI Chef voice treats hey and hi as hellos, not dish names | PASS | 0 |
| AI Chef voice does not treat “Hey how are you doing” as a recipe search | PASS | 0 |
| AI Chef voice treats “Are you hungry?” as banter, never a meal shortlist or missing dish | PASS | 2 |
| AI Chef voice treats Done / thanks as chat, not a recipe titled Done | PASS | 0 |
| AI Chef voice recognises a safety question and answers it without a joke | PASS | 0 |

## chloe-actions.test.js

| Test | Result | ms |
| --- | --- | ---: |
| Chloe actions offers actions before a recipe is picked, then offers the current grocery decision | PASS | 1 |
| Chloe actions accepts a capability request and item dictation after transcription | PASS | 2 |
| Chloe actions names the draft before sending, reading or canceling it | PASS | 0 |
| Chloe actions can save, replay the same draft and reopen the measured list through the account route | PASS | 1 |

## chloe-barge.test.js

| Test | Result | ms |
| --- | --- | ---: |
| Chloe barge-in stops a reply when the cook talks over it | PASS | 0 |

## chloe-blueprint.test.js

| Test | Result | ms |
| --- | --- | ---: |
| Blueprint user turns after transcription in an active call keeps all blueprint scenarios, including the four proactive examples | PASS | 0 |
| Blueprint user turns after transcription in an active call 1. Emotion and effort | PASS | 1 |
| Blueprint user turns after transcription in an active call 1. Changing plans | PASS | 1 |
| Blueprint user turns after transcription in an active call 1. Interruption and return | PASS | 0 |
| Blueprint user turns after transcription in an active call 1. Banter versus lookup | PASS | 0 |
| Blueprint user turns after transcription in an active call 1. Incomplete reference | PASS | 0 |
| Blueprint user turns after transcription in an active call 1. Cultural speech and dish names | PASS | 0 |
| Blueprint user turns after transcription in an active call 2. Fresh versus dried greens | PASS | 0 |
| Blueprint user turns after transcription in an active call 2. Explain differences between sources | PASS | 0 |
| Blueprint user turns after transcription in an active call 2. New cuisine discovery | PASS | 0 |
| Blueprint user turns after transcription in an active call 2. Authenticity and adaptations | PASS | 0 |
| Blueprint user turns after transcription in an active call 2. Explain regional recipes | PASS | 0 |
| Blueprint user turns after transcription in an active call 3. Cravings | PASS | 1 |
| Blueprint user turns after transcription in an active call 3. Time | PASS | 1 |
| Blueprint user turns after transcription in an active call 3. Variety | PASS | 0 |
| Blueprint user turns after transcription in an active call 3. Single serving | PASS | 9 |
| Blueprint user turns after transcription in an active call 3. Preference memory | PASS | 0 |
| Blueprint user turns after transcription in an active call 4. Fridge scan | PASS | 1 |
| Blueprint user turns after transcription in an active call 4. Grocery photo | PASS | 0 |
| Blueprint user turns after transcription in an active call 4. Sauce texture | PASS | 0 |
| Blueprint user turns after transcription in an active call 4. Product labels | PASS | 0 |
| Blueprint user turns after transcription in an active call 4. Chicken safety | PASS | 0 |
| Blueprint user turns after transcription in an active call 5. Check quantity | PASS | 0 |
| Blueprint user turns after transcription in an active call 5. Track usage | PASS | 0 |
| Blueprint user turns after transcription in an active call 5. Use ingredients before waste | PASS | 0 |
| Blueprint user turns after transcription in an active call 5. Storage advice | PASS | 0 |
| Blueprint user turns after transcription in an active call 5. History and missing items | PASS | 0 |
| Blueprint user turns after transcription in an active call 5. Check a full recipe | PASS | 0 |
| Blueprint user turns after transcription in an active call 6. Location setup | PASS | 1 |
| Blueprint user turns after transcription in an active call 6. Specific stores | PASS | 0 |
| Blueprint user turns after transcription in an active call 6. Single stop versus lowest total | PASS | 0 |
| Blueprint user turns after transcription in an active call 6. Budget | PASS | 0 |
| Blueprint user turns after transcription in an active call 6. Coupons | PASS | 0 |
| Blueprint user turns after transcription in an active call 6. Saved list | PASS | 0 |
| Blueprint user turns after transcription in an active call 6. Pickup cart | PASS | 0 |
| Blueprint user turns after transcription in an active call 6. Purchase approval | PASS | 0 |
| Blueprint user turns after transcription in an active call 6. Out of stock | PASS | 0 |
| Blueprint user turns after transcription in an active call 7. Beginner coaching | PASS | 0 |
| Blueprint user turns after transcription in an active call 7. Knife skills | PASS | 0 |
| Blueprint user turns after transcription in an active call 7. Completion state | PASS | 0 |
| Blueprint user turns after transcription in an active call 7. Look for doneness | PASS | 0 |
| Blueprint user turns after transcription in an active call 7. Pause and resume | PASS | 0 |
| Blueprint user turns after transcription in an active call 7. Repeat clearly | PASS | 0 |
| Blueprint user turns after transcription in an active call 7. Skill preference | PASS | 0 |
| Blueprint user turns after transcription in an active call 7. Explain why | PASS | 0 |
| Blueprint user turns after transcription in an active call 8. Thick sauce | PASS | 0 |
| Blueprint user turns after transcription in an active call 8. Oversalted soup | PASS | 0 |
| Blueprint user turns after transcription in an active call 8. Chicken browns before cooked | PASS | 0 |
| Blueprint user turns after transcription in an active call 8. Overcooked pasta | PASS | 0 |
| Blueprint user turns after transcription in an active call 8. Ingredient missing | PASS | 0 |
| Blueprint user turns after transcription in an active call 8. Fire and smoke | PASS | 0 |
| Blueprint user turns after transcription in an active call 9. Seven-day plan | PASS | 0 |
| Blueprint user turns after transcription in an active call 9. Late workday | PASS | 0 |
| Blueprint user turns after transcription in an active call 9. Leftovers | PASS | 0 |
| Blueprint user turns after transcription in an active call 9. Batch cooking | PASS | 0 |
| Blueprint user turns after transcription in an active call 9. Reminder | PASS | 0 |
| Blueprint user turns after transcription in an active call 9. Change tomorrow’s meal | PASS | 0 |
| Blueprint user turns after transcription in an active call 9. Full workweek | PASS | 0 |
| Blueprint user turns after transcription in an active call 10. Dinner plans change | PASS | 0 |
| Blueprint user turns after transcription in an active call 10. Hands-free list | PASS | 0 |
| Blueprint user turns after transcription in an active call 10. Changes en route | PASS | 0 |
| Blueprint user turns after transcription in an active call 10. Recall decisions | PASS | 0 |
| Blueprint user turns after transcription in an active call 10. Running late | PASS | 1 |
| Blueprint user turns after transcription in an active call 11. Guest count | PASS | 0 |
| Blueprint user turns after transcription in an active call 11. Allergies | PASS | 0 |
| Blueprint user turns after transcription in an active call 11. Potluck | PASS | 0 |
| Blueprint user turns after transcription in an active call 11. Invitations | PASS | 0 |
| Blueprint user turns after transcription in an active call 11. Everything hot at 6:30 | PASS | 0 |
| Blueprint user turns after transcription in an active call 11. Unexpected guest | PASS | 0 |
| Blueprint user turns after transcription in an active call 12. Peanut allergy | PASS | 0 |
| Blueprint user turns after transcription in an active call 12. More vegetables | PASS | 0 |
| Blueprint user turns after transcription in an active call 12. Protein-rich meals | PASS | 0 |
| Blueprint user turns after transcription in an active call 12. Avoid mushrooms | PASS | 0 |
| Blueprint user turns after transcription in an active call 12. Halal choices | PASS | 0 |
| Blueprint user turns after transcription in an active call 12. Mild family meal | PASS | 0 |
| Blueprint user turns after transcription in an active call 13. Upcoming guests | PASS | 0 |
| Blueprint user turns after transcription in an active call 13. Quiet mode | PASS | 0 |
| Blueprint user turns after transcription in an active call 14. Favorite recipe | PASS | 0 |
| Blueprint user turns after transcription in an active call 14. Dinner routine | PASS | 0 |
| Blueprint user turns after transcription in an active call 14. Earlier problem | PASS | 0 |
| Blueprint user turns after transcription in an active call 14. Purchase history | PASS | 0 |
| Blueprint user turns after transcription in an active call 14. Explain recommendations | PASS | 0 |
| Blueprint user turns after transcription in an active call 14. Privacy request | PASS | 0 |
| Blueprint user turns after transcription in an active call 15. Save a new recipe | PASS | 0 |
| Blueprint user turns after transcription in an active call 15. Hands-free recording | PASS | 0 |
| Blueprint user turns after transcription in an active call 15. Automatic editing | PASS | 0 |
| Blueprint user turns after transcription in an active call 15. Captions and translation | PASS | 0 |
| Blueprint user turns after transcription in an active call 15. Community post | PASS | 0 |
| Blueprint user turns after transcription in an active call 15. Find creators | PASS | 0 |
| Blueprint user turns after transcription in an active call 16. Thanksgiving | PASS | 0 |
| Blueprint user turns after transcription in an active call 16. Birthday | PASS | 0 |
| Blueprint user turns after transcription in an active call 16. Date night | PASS | 1 |
| Blueprint user turns after transcription in an active call 16. Barbecue | PASS | 0 |
| Blueprint user turns after transcription in an active call 16. Cold evening | PASS | 0 |
| Blueprint user turns after transcription in an active call 17. Budget and dinner for friends | PASS | 1 |
| Blueprint user turns after transcription in an active call 17. Plan to actual result | PASS | 0 |
| Blueprint user turns after transcription in an active call 18. What should I eat? | PASS | 1 |
| Blueprint user turns after transcription in an active call 18. Surprise me. | PASS | 0 |
| Blueprint user turns after transcription in an active call 18. Make it cheaper. | PASS | 0 |
| Blueprint user turns after transcription in an active call 18. No oven. | PASS | 0 |
| Blueprint user turns after transcription in an active call 18. No peanuts. | PASS | 0 |
| Blueprint user turns after transcription in an active call 18. I have no eggs. | PASS | 0 |
| Blueprint user turns after transcription in an active call 18. Make it for 12. | PASS | 0 |
| Blueprint user turns after transcription in an active call 18. What did we cook last week? | PASS | 1 |
| Blueprint user turns after transcription in an active call 18. How much is left? | PASS | 0 |
| Blueprint user turns after transcription in an active call 18. Save this. | PASS | 0 |
| Blueprint user turns after transcription in an active call 18. Undo that. | PASS | 0 |
| Blueprint user turns after transcription in an active call 18. I changed my mind. | PASS | 0 |
| Blueprint user turns after transcription in an active call 18. What step am I on? | PASS | 0 |
| Blueprint user turns after transcription in an active call 18. Are you listening? | PASS | 0 |
| Blueprint user turns after transcription in an active call 18. Stop talking. | PASS | 0 |
| Blueprint user turns after transcription in an active call 18. Show me. | PASS | 0 |
| Blueprint kitchen lookups distinguishes an unlogged pantry from an unreadable pantry | PASS | 0 |
| Blueprint kitchen lookups accepts the spoken ingredient after requesting clarification | PASS | 1 |
| Blueprint kitchen lookups uses the recorded amount and location, without converting grocery plans into stock | PASS | 1 |
| Blueprint kitchen lookups offers an image review for sauce consistency and product identity | PASS | 0 |
| Blueprint actions grounded in the cook’s records reads the matching stock change from last week even after an unrelated update | PASS | 1 |
| Blueprint actions grounded in the cook’s records distinguishes an explicit Studio recording request from narration | PASS | 1 |

## chloe-canvas.test.js

| Test | Result | ms |
| --- | --- | ---: |
| Chloe conversation canvas clears the old reply from view when a new turn starts and keeps history available | PASS | 0 |

## chloe-care.test.js

| Test | Result | ms |
| --- | --- | ---: |
| Chloe life care treats a worn-out evening as one easy meal, not a lecture | PASS | 1 |
| Chloe life care keeps a microwave-and-spinach night on the existing plan | PASS | 0 |
| Chloe life care does not invent a grocery total for a tight budget | PASS | 1 |
| Chloe life care asks which Cameroon dish before opening a recipe | PASS | 0 |
| Chloe life care recovers a ruined dinner without starting a new search | PASS | 0 |
| Chloe life care answers “Are you hungry?” as banter, not a recipe search | PASS | 1 |
| Chloe life care teaches a first chicken cook from the recipe, one step at a time | PASS | 0 |

## chloe-chl-001.test.js

| Test | Result | ms |
| --- | --- | ---: |
| CHL-001 natural greeting answers the example and five other greetings with one stable hello and no tools | PASS | 9 |
| CHL-001 natural greeting keeps a real cook or reconnect line instead of replacing it with a hello | PASS | 0 |
| CHL-001 natural greeting does not greet through an interruption, a correction, silence, or a cooking ask | PASS | 42 |
| CHL-001 natural greeting does not replace a failed model call with the greeting | PASS | 10 |

## chloe-chl-021.test.js

| Test | Result | ms |
| --- | --- | ---: |
| CHL-021 intent is not a recipe name keeps unrelated questions off the recipe lookup, including five variations | PASS | 86 |
| CHL-021 intent is not a recipe name answers a technique from the written guide and still opens a named dish | PASS | 24 |
| CHL-021 intent is not a recipe name does not turn a correction, a greeting, or an unknown technique into a dish | PASS | 20 |

## chloe-chl-022.test.js

| Test | Result | ms |
| --- | --- | ---: |
| CHL-022 answer the question that was asked keeps Senegal, then a different dish, a vegetarian dish, and a picture of that dish | PASS | 71 |
| CHL-022 answer the question that was asked answers a weather meal from the catalog and still asks for a ZIP for the forecast | PASS | 36 |
| CHL-022 answer the question that was asked stops talking, continues the open dish, and does not treat a hearing check as a new meal | PASS | 11 |

## chloe-concierge.test.js

| Test | Result | ms |
| --- | --- | ---: |
| Chloe concierge capabilities keeps dinner for two and a twenty-minute no-oven night on the meal picker | PASS | 2 |
| Chloe concierge capabilities switches to Haitian Creole only when asked and does not lecture | PASS | 1 |
| Chloe concierge capabilities reads the cooking step, remembers 7 PM, and does not steal a driving list | PASS | 0 |
| Chloe concierge capabilities opens Mbongo Tchobi from Bongo Chobi and does not invent a Japanese plate | PASS | 1 |
| Chloe concierge capabilities compares a named meal without inventing a price and keeps a store finder off the price path | PASS | 1 |
| Chloe concierge capabilities starts a named timer without a dinner menu | PASS | 0 |
| Chloe concierge capabilities refuses carts, invented budgets, visual doneness, and unpublished posts | PASS | 1 |
| Chloe concierge capabilities keeps coupon and stock answers conditional | PASS | 0 |

## chloe-cook-progress.test.js

| Test | Result | ms |
| --- | --- | ---: |
| spoken progress in a continuing cook accepts the squash update and carries the completed action into the next turn | PASS | 3 |
| spoken progress in a continuing cook accepts a matching update for another dish | PASS | 0 |
| spoken progress in a continuing cook keeps partial progress, negation, other ingredients and timing distinct | PASS | 0 |
| Chloe typed and spoken guided progress retains the confirmed action after a long quiet stretch and a restored session | PASS | 1 |
| Chloe missing pantry evidence keeps a failed inventory lookup out of shortage calculations | PASS | 1 |

## chloe-finish.test.js

| Test | Result | ms |
| --- | --- | ---: |
| Chloe finishes the request reads the next recipe step instead of asking what was chopped | PASS | 1 |
| Chloe finishes the request updates a saved egg count and reads the new amount back | PASS | 1 |
| Chloe finishes the request builds a taco list and leaves beans out | PASS | 108 |
| Chloe finishes the request starts the pasta timer from the timer service and reads the onion timer | PASS | 0 |
| Chloe finishes the request names five dinners without claiming the budget | PASS | 1 |
| Chloe finishes the request drafts a cook from the amount the user stated | PASS | 0 |
| Chloe finishes the request scales the chickpea card and reads the pasta list while driving | PASS | 250 |
| Chloe finishes the request prices a matched package from the shelf page | PASS | 0 |
| Chloe finishes the request suggests an indoor menu without asking for a ZIP first | PASS | 109 |

## chloe-grocery-conversation.test.js

| Test | Result | ms |
| --- | --- | ---: |
| Chloe grocery requests from conversation captures a spoken dish with its requested serving count | PASS | 0 |
| Chloe grocery requests from conversation routes Walmart and DoorDash grocery requests to the requested retailer | PASS | 0 |
| Chloe grocery requests from conversation recognizes the reported Egusi selection, ingredient question and explicit save request | PASS | 1 |
| Chloe grocery requests from conversation routes spoken Ndolé and create-list requests to measured groceries | PASS | 2 |
| Chloe grocery requests from conversation saves a reopenable, dated snapshot of measured shortages from the written Egusi card | PASS | 1 |
| Chloe grocery requests from conversation reads the pending soup amounts and admits a spoken decision without a wake word | PASS | 2 |
| Chloe grocery requests from conversation keeps the audit’s vegetable soup separate from a stale squash recipe and accepts hands-free turns | PASS | 0 |
| Chloe grocery requests from conversation distinguishes store selection from a request to see delivery choices | PASS | 0 |

## chloe-heard-dish.test.js

| Test | Result | ms |
| --- | --- | ---: |
| heard dish questions answers Cameroon, Ndole ingredients, Ndole time, Egusi, and a Ndole picture | PASS | 112 |

## chloe-inventory.test.js

| Test | Result | ms |
| --- | --- | ---: |
| Chloe conversation inventory routes a natural spoken meal question to the kitchen suggestion flow | PASS | 0 |
| Chloe conversation inventory keeps food, deadline, and yield separate in a single spoken brief | PASS | 0 |
| Chloe conversation inventory keeps negative stock corrections and the age of confirmations through a session reload | PASS | 1 |
| Chloe conversation inventory keeps rice, spinach, and unmeasured chicken from successive spoken turns | PASS | 0 |
| Chloe conversation inventory routes the reported pantry follow-up to saved inventory even with spoken lead-ins | PASS | 0 |
| Chloe conversation inventory reads a named pantry-enough ask without trailing save chatter | PASS | 0 |
| Chloe conversation inventory uses saved stock for a spoken list request even when chat has unsaved ingredients | PASS | 0 |
| Chloe conversation inventory gives live voice a fresh pantry status and leaves uncertain items out of confirmed stock | PASS | 0 |
| Chloe conversation inventory uses stocked ingredients, then keeps the remaining food after a spoken correction | PASS | 1 |
| Chloe conversation inventory distinguishes unlogged, unavailable and explicitly empty inventory | PASS | 0 |
| Chloe conversation inventory flags aging or unmeasured records and uses guest confirmations without a saved inventory | PASS | 0 |

## chloe-meal-decision.test.js

| Test | Result | ms |
| --- | --- | ---: |
| Chloe delegated meal decision resolves a cuisine-qualified request to a single published lunch with measured ingredients | PASS | 1 |
| Chloe delegated meal decision replays Bernard’s Japanese late-lunch transcript across voice, reconnect, and typing | PASS | 1 |
| Chloe delegated meal decision keeps a named cuisine as a requirement even if the catalog has no matching dishes | PASS | 0 |
| Chloe delegated meal decision carries a compound spoken correction and filters to skillet-friendly Japanese lunch | PASS | 1 |

## chloe-meal-task.test.js

| Test | Result | ms |
| --- | --- | ---: |
| Chloe tomorrow meal and grocery audit keeps a new meal, measured list, and driving readback tied to the chosen revision | PASS | 1 |
| Chloe tomorrow meal and grocery audit asks which soup when the recorded choices include two soups | PASS | 0 |

## chloe-messages-expiry.test.js

| Test | Result | ms |
| --- | --- | ---: |
| Chloe messages and pantry dates uses saved local calendar dates and skips missing or invalid dates | PASS | 0 |
| Chloe messages and pantry dates prepares a dinner message once and never calls a send handler | PASS | 0 |
| Chloe calendar placement uses the actual calendar anchor and skips dates in the past | PASS | 0 |
| Chloe calendar placement reads a natural typed request with “on Sunday” | PASS | 1 |

## chloe-pantry-progress.test.js

| Test | Result | ms |
| --- | --- | ---: |
| Chloe rice, spinach and chicken progression keeps the meal and preparation question across acknowledgments, a status check, and a reload | PASS | 2 |

## chloe-phase2.test.js

| Test | Result | ms |
| --- | --- | ---: |
| Phase 2 reasoning keeps the twenty prompts in the spoken instructions | PASS | 0 |
| Phase 2 reasoning 021 and 022 stay conversational and do not search | PASS | 2 |
| Phase 2 reasoning 023 offers a meal when the person is hungry | PASS | 8 |
| Phase 2 reasoning 023 keeps meal ideas when a dinner for two is already open | PASS | 7 |
| Phase 2 reasoning keeps the open dish when there is no list to pick from | PASS | 0 |
| Phase 2 reasoning 024 does not offer the open dinner again when the last turn has no cuisine | PASS | 3 |
| Phase 2 reasoning 024 stays in the cuisine for something else | PASS | 12 |
| Phase 2 reasoning 025 through 034 keep the subject, the choice, and the limits | PASS | 11 |
| Phase 2 reasoning 035 and 036 answer the question that was asked | PASS | 7 |
| Phase 2 reasoning 037 stays in English and 038 switches only when asked | PASS | 1 |
| Phase 2 reasoning keeps a new limit off the previously open recipe | PASS | 1 |
| Phase 2 reasoning 039 opens a published chicken and rice dish for four and does not keep Abacha | PASS | 1 |
| Phase 2 reasoning 039 does not ask again and 040 does not start cooking | PASS | 0 |

## chloe-phase3.test.js

| Test | Result | ms |
| --- | --- | ---: |
| Phase 3 recipe discovery recognizes the spoken Creole switch and acknowledges the active dish in Creole | PASS | 0 |
| Phase 3 recipe discovery 041 keeps lunch, 15 minutes, and no oven | PASS | 0 |
| Phase 3 recipe discovery 042 names missing foods and keeps the limits | PASS | 0 |
| Phase 3 recipe discovery 043 offers a different vegetarian plate without peanuts | PASS | 1 |
| Phase 3 recipe discovery 044 names the fish on the Mbongo card | PASS | 0 |
| Phase 3 recipe discovery 045 says the published Eru is not a dried-leaf recipe for four | PASS | 0 |
| Phase 3 recipe discovery 046 opens the second shown recipe and asks when there is no list | PASS | 0 |
| Phase 3 recipe discovery 047 and 048 keep the recipe, the count, and the written first step | PASS | 0 |

## chloe-phase4.test.js

| Test | Result | ms |
| --- | --- | ---: |
| Phase 4 camera asks for a new photo and does not claim a view | PASS | 0 |
| Phase 4 camera names visible fridge foods and keeps uncertain ones uncertain | PASS | 1 |
| Phase 4 camera asks for the label when an ingredient is ambiguous | PASS | 0 |
| Phase 4 camera drafts groceries with a blank quantity and does not say they are saved | PASS | 0 |
| Phase 4 camera keeps food from a receipt and leaves soap out | PASS | 0 |
| Phase 4 camera distinguishes coconut cream from coconut milk by the label text | PASS | 0 |
| Phase 4 camera asks for a thermometer and does not call the chicken cooked | PASS | 0 |

## chloe-photo-intent.test.js

| Test | Result | ms |
| --- | --- | ---: |
| Chloe’s photo check offers a still photo for the reported oil check and leaves ordinary questions in chat | PASS | 0 |
| Chloe’s photo check requires both explicit adult confirmation and permission to send | PASS | 0 |
| Chloe’s photo check keeps observable details and drops unsafe confidence from the model | PASS | 1 |

## chloe-production.test.js

| Test | Result | ms |
| --- | --- | ---: |
| Chloe production session rules answers weather during pantry and comes back without using the weather | PASS | 0 |
| Chloe production session rules keeps a hello as a greeting while a dinner and a cook are already saved | PASS | 0 |
| Chloe production session rules keeps the task across an eight-minute disconnect and after a longer gap | PASS | 0 |
| Chloe production session rules measures salt from the steak size and refuses a safety call from appearance | PASS | 1 |
| Chloe production session rules keeps the basket when a tool fails and lets a real interruption replace the reply | PASS | 0 |
| Chloe production session rules hears a cook weather, safety, or sized-steak turn and ignores a news forecast | PASS | 0 |

## chloe-return.test.js

| Test | Result | ms |
| --- | --- | ---: |
| Chloe opens with the saved cook state admits quiet-mode requests by voice and preserves explicit dinner requests | PASS | 0 |
| Chloe opens with the saved cook state answers history from finished cooks in the prior local calendar week | PASS | 1 |
| Chloe opens with the saved cook state reports the stored guided step without advancing it | PASS | 0 |
| Chloe opens with the saved cook state offers a useful starting point for new, returning, planned and completed sessions | PASS | 0 |
| Chloe opens with the saved cook state restores an instruction separately from reported progress | PASS | 1 |
| Chloe opens with the saved cook state recognizes explicit outcomes and continues a new meal request after completion | PASS | 0 |

## chloe-session.test.js

| Test | Result | ms |
| --- | --- | ---: |
| Chloe session + speech soften offers one allergy clarifying question when unknown | PASS | 0 |
| Chloe session + speech soften softens pep per soup and khach apuri for search | PASS | 1 |
| Chloe selected recipe memory keeps the recipe and servings through an unrelated turn and a storage reload | PASS | 0 |
| Chloe task refresh restores an Eru grocery preview with its exact recipe revision and no authorization to save | PASS | 0 |

## chloe-shop-list.test.js

| Test | Result | ms |
| --- | --- | ---: |
| hands-free grocery list edits adds a measured food and does not duplicate it | PASS | 1 |
| hands-free grocery list edits removes, checks off, and reads the list that was saved | PASS | 0 |
| hands-free grocery list edits refuses an invented total, coupon, sale list, pickup, and delivery | PASS | 1 |

## chloe-system.test.js

| Test | Result | ms |
| --- | --- | ---: |
| Chloe system and kitchen context exports the memory-aware Chloe system as the chef persona | PASS | 0 |
| Chloe system and kitchen context formats pantry vs purchase clues without inventing stock | PASS | 0 |
| Chloe system and kitchen context honors ingredient exclusions for fallback meals and rejects unknown timing under a deadline | PASS | 1 |
| Chloe system and kitchen context supports the tired tortillas conversation shape in routing | PASS | 10 |
| Chloe system and kitchen context picks bean tacos over holiday roasts when tired | PASS | 2 |
| Chloe system and kitchen context acceptance: microwave + no store + use-up spinach, then pivot without tortillas | PASS | 2 |
| Chloe system and kitchen context routes cooking-gone-wrong to troubleshoot | PASS | 0 |

## chloe-transcript-repair.test.js

| Test | Result | ms |
| --- | --- | ---: |
| Chloe transcript repair answers a hearing check and a later hey without a recipe search | PASS | 0 |
| Chloe transcript repair keeps Senegalese food when the cook asks for something else | PASS | 11 |
| Chloe transcript repair stops a rejected dish instead of continuing it | PASS | 1 |
| Chloe transcript repair shows a missing soup as a labeled draft and does not start cooking | PASS | 1850 |
| Chloe transcript repair asks for a ZIP before looking for a store, and does not invent a price | PASS | 8 |
| Chloe transcript repair uses a place forecast for McDonough and reports a provider failure without a fake temperature | PASS | 33 |
| Chloe transcript repair answers the open cooking step and a milk deal without opening the kitchen | PASS | 15 |
| Chloe transcript repair names the nearest Kroger for a ZIP and does not switch to the open recipe | PASS | 12 |
| Chloe transcript repair does not claim a Kroger order was placed | PASS | 0 |

## chloe-voice-gate.test.js

| Test | Result | ms |
| --- | --- | ---: |
| Chloe voice gate (hands-free listening) admits a contextual request to save the measured grocery list | PASS | 0 |
| Chloe voice gate (hands-free listening) admits a request to switch from the microphone to typing | PASS | 0 |
| Chloe voice gate (hands-free listening) admits a Phase 2 correction and a misheard dish name during playback | PASS | 1 |
| Chloe voice gate (hands-free listening) admits a long direct cooking question with restarts and filters nearby conversation | PASS | 0 |
| Chloe voice gate (hands-free listening) does not treat assent or an unexplained weekday as a brunch decision | PASS | 0 |
| Chloe voice gate (hands-free listening) accepts natural planning and cooking follow-ups without a wake word | PASS | 1 |
| Chloe voice gate (hands-free listening) keeps spoken confirmations, serving answers, and corrections in the open conversation | PASS | 0 |
| Chloe voice gate (hands-free listening) allows a cook to repeat an option after playback without letting speaker bleed through | PASS | 0 |
| Chloe voice gate (hands-free listening) accepts short answers to the question Chloe just asked | PASS | 1 |
| Chloe voice gate (hands-free listening) rejects unfinished and background transcripts — stay silent | PASS | 1 |
| Chloe voice gate (hands-free listening) accepts mic checks, meal advice, and corn cravings | PASS | 0 |
| Chloe voice gate (hands-free listening) only dispatches recipe lookup with clear retrieval intent | PASS | 0 |
| Chloe voice gate (hands-free listening) routes Nvidia / hear / eat / corn / street corn correctly end to end | PASS | 10 |
| Chloe voice gate (hands-free listening) merges short speech fragments | PASS | 1 |
| Chloe voice gate (hands-free listening) cuts in on real speech, not TTS echo or filler | PASS | 0 |
| Chloe voice gate (hands-free listening) stays silent on side conversation; answers related cut-ins | PASS | 0 |
| Chloe voice gate (hands-free listening) strips Chloe TTS bleed so her words never become a You turn | PASS | 1 |
| Chloe voice gate (hands-free listening) routes clean Italian soup asks to pasta e fagioli without account | PASS | 12 |
| Chloe voice gate (hands-free listening) accepts short planning and shopping follow-ups without a wake word | PASS | 0 |
| Chloe voice gate (hands-free listening) admits a short greeting with speech-to-text punctuation without treating it as a dish | PASS | 1 |
| Chloe voice gate (hands-free listening) recognizes grocery approval and serving corrections without interpreting them as dish names | PASS | 0 |
| Chloe voice gate (hands-free listening) keeps a cook interrupt and a bare wait while Chloe is open | PASS | 1 |

## chloe-voice-stage1.test.js

| Test | Result | ms |
| --- | --- | ---: |
| admits the hearing check once for a Jollof cook and uses the local voice reply | PASS | 2 |
| Chloe mic Stage 1 routing recalls the open recipe and zero-based cooking step from a spoken turn | PASS | 0 |
| Chloe mic Stage 1 routing admits ZIP price talk and remember answers without a wake word | PASS | 0 |
| Chloe mic Stage 1 routing routes recipe, pantry, and grocery list asks to trusted Stage 1 lookup | PASS | 2 |
| Chloe mic Stage 1 routing recognizes grocery price intents and spoken confirmations | PASS | 0 |

## chloe-weather.test.js

| Test | Result | ms |
| --- | --- | ---: |
| Chloe interruptions and grounded answers answers a correction with the local next-day forecast and preserves the active cook | PASS | 2 |
| Chloe interruptions and grounded answers answers a clock or arithmetic interruption without consuming cooking instructions | PASS | 5 |
| Chloe interruptions and grounded answers handles a weather ZIP after pantry conversation without running grocery lookup on the agent endpoint | PASS | 18 |
| Chloe interruptions and grounded answers carries the requested hour through a ZIP prompt and selects the local hourly forecast | PASS | 1 |
| Chloe interruptions and grounded answers rejects stale data and provider failures | PASS | 0 |
| Chloe interruptions and grounded answers rejects playback containing the wake name and keeps decimal measurements intact | PASS | 0 |

## voice-deadlines.test.js

| Test | Result | ms |
| --- | --- | ---: |
| Chloe voice deadlines detects a missing transcript even when an earlier transcript arrives late | PASS | 1 |
| Chloe voice deadlines clears playback and transcription checks after the matching event or disconnect | PASS | 0 |

## voice-startup.test.js

| Test | Result | ms |
| --- | --- | ---: |
| Chloe microphone startup cancels while the browser permission prompt is still waiting and stops a late track | PASS | 0 |
| Chloe microphone startup stops waiting when microphone permission never returns and releases a late track | PASS | 21 |
| Chloe microphone startup returns a captured device and preserves a browser permission error | PASS | 0 |
| Chloe microphone startup sends the local offer once candidates are gathered and still sends a partial offer on a slow network | PASS | 17 |
| Chloe microphone startup cancels offer gathering without an SDP | PASS | 0 |

## Live capability status

| Capability | Evidence and remaining acceptance |
| --- | --- |
| Conversation, interruptions, step recall and silence | Prior local transcript evidence exists. Continuous physical microphone and speaker verification remains open. |
| Voice endurance and reconnect | Prior browser timer survived a manual mic restart. Actual network-drop recovery and 10-, 20-, 30- and 90-minute runs remain open. |
| Haitian Creole and weather | Focused regression tests passed. The earlier current-weather voice turn passed. Spoken hourly and Creole-with-timer retests remain open. |
| Global recipes, recommendations, cooking rescue, nutrition and allergies | Local logic checks passed. Independent recipe evidence and an end-to-end cook with applied changes remain open. |
| Camera and My Kitchen | Local intent, inventory, and approval logic passed. Current-build phone capture and confirmed household persistence remain open. |
| Groceries | Local conversation and approval checks passed. Live location-specific prices, stock, coupons, cart writes and order confirmation require retailer responses. |
| Planning, calendar, memory and proactive help | Local session and planning logic has coverage. Authorized calendar writes, cross-device persistence and notification delivery remain open. |
| Driving, hosting, studio and multi-tool flows | Local routing and action checks have coverage. Stationary hands-free use, household delivery, real studio publication, and integration-side confirmation remain open. |
| Production | Current build has no production acceptance evidence from this run. |

The 18-section [blueprint acceptance checklist](../docs/CHLOE_BLUEPRINT_ACCEPTANCE.md) describes the live evidence for each section. The [capability tracker](../docs/CHLOE_CAPABILITY_TRACKER.md) retains historical results and identifiers.

## Cross-feature automated checks

**95 passed, 0 failed, 0 pending.**

| Test | Result |
| --- | --- |
| offers a Sam’s Club list transfer only when Instacart confirms local coverage | PASS |
| keeps a nearby store lookup moving through a spoken ZIP and a short coupon follow-up | PASS |
| distinguishes an ambiguous 2-for ad from an explicit minimum purchase | PASS |
| allergen and exclusion diets follow the written ingredients does not trust a diet label over a named allergen | PASS |
| allergen and exclusion diets follow the written ingredients keeps a recipe that has none of the allergen, including plant versions and look-alike words | PASS |
| allergen and exclusion diets follow the written ingredients reads allergens in the method as well as the ingredient list | PASS |
| allergen and exclusion diets follow the written ingredients never returns Pad Thai for a nut-free search and says why another dish is shown | PASS |
| allergen and exclusion diets follow the written ingredients does not return a stored recipe with dairy or egg for dairy-free and egg-free searches | PASS |
| allergen and exclusion diets follow the written ingredients shows a diet label only when the written recipe agrees with it | PASS |
| Chloe cook-along adapts butternut squash soup from speech, constraints, and work already done | PASS |
| Chloe cook-along opens the recipe only when asked | PASS |
| Chloe cook-along rejects a model outline that restarts prep | PASS |
| Chloe cook-along keeps the same step when the model is slow or contradicts the cook | PASS |
| Chloe cook-along cooks one bowl when they are tired and it is just them, then teaches and waits | PASS |
| Chloe cook-along explains, repeats, and writes the whole recipe as three different replies | PASS |
| Chloe cook-along keeps the step when they interrupt to say the onion is already soft | PASS |
| Chloe cook-along moves one step ahead when they already did the current action | PASS |
| Chloe cook-along answers the other kitchen jobs without a community or recipe tool | PASS |
| persistent cooking timer keeps a deadline when the step changes or the session is restored | PASS |
| persistent cooking timer pauses, resumes and extends without losing elapsed time | PASS |
| Cook Mode timer retries preserves the deadline for repeated named timers after reload | PASS |
| Cook Mode timer retries keeps one stable manual timer when the same purpose is requested again | PASS |
| dietary result accuracy excludes named cheeses from vegan even if the recipe label claims vegan | PASS |
| dietary result accuracy excludes shellfish and fish varieties from vegetarian results | PASS |
| dietary result accuracy excludes wheat forms and ambiguous packaged sauces from gluten-free results | PASS |
| dietary result accuracy requires an explicit vegetarian or vegan form for ambiguous curry paste | PASS |
| dietary result accuracy retains explicitly gluten-free forms without ignoring another wheat ingredient | PASS |
| dietary result accuracy never returns mozzarella for a combined natural-language vegan search | PASS |
| dietary result accuracy does not erase a negated diet when another positive diet is extracted | PASS |
| grocery page composition renders store selection once when the page owns checkout | PASS |
| grocery page composition keeps the empty list message without inserting another checkout | PASS |
| Instacart grocery list handoff sends only grocery details and preserves measured and unparsed amounts | PASS |
| Instacart grocery list handoff rejects empty carts and fails clearly without provider credentials | PASS |
| Instacart grocery list handoff refuses a non-Instacart URL and does not proxy a failed provider response | PASS |
| Instacart ZIP coverage offers named lists only for returned stores in that ZIP | PASS |
| Instacart ZIP coverage makes no coverage claim for invalid ZIPs or inaccessible retailer data | PASS |
| grocery handoff offers a copy for every store when no retailer is connected | PASS |
| grocery handoff turns on Review cart and a shopping list only for the connections that exist | PASS |
| grocery handoff recognizes the store id Chloe already sends | PASS |
| grocery price talk prices the current preview or unchecked items from the exact saved grocery list | PASS |
| grocery price talk names orange juice and the stores, then repeats that search | PASS |
| grocery price talk asks for a ZIP before comparing stores | PASS |
| grocery price talk reuses a permission-saved ZIP and asks before remembering a new one | PASS |
| grocery price talk does not speak a price the store did not send | PASS |
| grocery price talk reports only a location and a price the retailer response contained | PASS |
| household notes by age reads ages typed in years, months or weeks | PASS |
| household notes by age warns about honey and salt only for babies under 12 months | PASS |
| household notes by age phrases notes conditionally when a child has no age | PASS |
| household notes by age flags whole nuts and round foods for under-5s but not nut butter | PASS |
| household notes by age covers raw fish, runny eggs, liver and alcohol in pregnancy | PASS |
| household notes by age includes adults over 65 for raw and undercooked foods only | PASS |
| household notes by age says nothing for an adult-only household | PASS |
| authored cooking timer phases retains risotto onion and rice phases separately | PASS |
| authored cooking timer phases retains paella vegetable and tomato phases separately | PASS |
| authored cooking timer phases parses compound and ranged hours as complete durations | PASS |
| authored cooking timer phases does not turn stirring frequency or a total summary into a second cooking phase | PASS |
| authored cooking timer phases keeps conditional follow-up explicit instead of silently combining its time | PASS |
| live voice tools gives the live model the same validated tool list and says how they behave | PASS |
| live voice tools runs tool calls only after the voice response completes | PASS |
| live voice tools reads, moves a step and starts a timer through the table | PASS |
| live voice tools never claims a confirm action is done | PASS |
| live voice tools refuses unknown actions, extra arguments, bad ids and broken JSON, and changes nothing | PASS |
| live voice tools will not move a step or start a timer when Cook Mode is not open | PASS |
| live voice tools answers My Kitchen only through the device, and reports a failure plainly | PASS |
| live voice tools answers each call once and returns the result as the two events the model needs | PASS |
| Chloe photo requests offers a photo without starting a cook session or claiming to capture anything | PASS |
| Chloe photo requests asks for visible cues and keeps temperature separate from photo observations | PASS |
| recipe memory treats spelling and word order as one request, and keeps countries and diets apart | PASS |
| recipe memory does not turn a food name into a country | PASS |
| recipe memory covers dishes that are not on a fixed list | PASS |
| recipe memory refuses a private recipe and a diet the ingredients contradict | PASS |
| recipe memory keeps a rice dish separate from the ingredient it contains | PASS |
| recipe memory keeps natural language time limits in the job identity | PASS |
| recipe memory excludes follower-only and unrelated records from public reuse | PASS |
| recipe memory runs one generation for simultaneous identical requests, and allows a retry after failure | PASS |
| reviewed source ingredient comparison scales yields, converts compatible units and counts a syndication once | PASS |
| reviewed source ingredient comparison keeps forms, optional ingredients and incompatible measurement families apart | PASS |
| recipe source rights keeps research scrapes out of the public catalog | PASS |
| recipe source rights allows the sources whose rights are already settled | PASS |
| cooking video edit builds shot prompts from the written recipe | PASS |
| cooking video edit splits one clip into two ranges of the same footage | PASS |
| cooking video edit keeps clip order and does not invent steps | PASS |
| cooking video edit rejects a composition that is not a real upload | PASS |
| audio-preserving render joins two clips and keeps an audio stream | PASS |
| Cuisine Studio media helpers recognises audio from its bytes, not its name | PASS |
| Cuisine Studio media helpers cuts pauses and keeps the sound around them | PASS |
| Cuisine Studio media helpers picks the busiest windows in order, up to the target length | PASS |
| Cuisine Studio media helpers places transcribed lines on the finished timeline, allowing for transitions | PASS |
| Cuisine Studio media helpers accepts the new composition settings and rejects unknown ones | PASS |
| Cuisine Studio rendering with ffmpeg finds the pause in a clip | PASS |
| Cuisine Studio rendering with ffmpeg renders transitions, captions, animated labels, narration and ducked music into one video | PASS |
| Chloe Week Plan agent parses a three-meal week with Friday for one | PASS |
| Chloe Week Plan agent routes save, move, and when-asks through chef turns | PASS |
| Chloe Week Plan agent does not treat idea-only week questions as saves | PASS |
| Chloe Week Plan agent moves Eru and keeps Friday servings at one | PASS |
