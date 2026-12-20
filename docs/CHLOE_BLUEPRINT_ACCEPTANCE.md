# Chloe blueprint acceptance record

November 23, 2026. The PDF contains 115 scenarios across 18 sections. A checked box requires the expected outcome through the user-facing app. Local evidence is recorded below.

| Check | Evidence |
| --- | --- |
| Full backend regression | 1,468 local checks passed. TypeScript and diff checks passed. The load test reached its configured breaking-point measurement at 300 concurrent creators: 261 accepted, 39 failed. |
| Voice input after transcription | The app previously discarded user speech in 30 of the 111 scenarios with user dialogue. All 127 transcribed user turns now pass the active-call filter. Four proactive scenarios have no user turn. |
| My Kitchen | Local checks cover stored amounts, missing records, malformed storage, unavailable reads, ingredient clarifications and dated inventory changes. |
| Camera and Studio | Local checks cover requests to review a sauce or product label and intentional requests to record. Camera capture and the resulting media still need a device run. |
| Search and cooking | Required ingredients constrain the candidate pool before ranking. The goat preparation tests verify three distinct results. Eru checks follow the six-serving MAGGI Cameroon version. Breakfast timing tests include soaking and fermentation. |
| Physical voice | The host reports no audio devices. Both Chrome for Testing and Google Chrome exited before opening the prerecorded-input browser test. End-of-speech timing, spoken replies and long-session recovery remain unmeasured. |
| Published read-only checks | Home loaded. The Eru recipe endpoint returned six servings and nine ingredients. The pickup price lookup for mozzarella in ZIP 30253 returned six nearby Kroger stores and reported that the full pickup total was unverified. |
| External actions | A saved basket, an OAuth redirect and an accepted retailer cart write are different outcomes. This run did not verify a shopper cart, paid order, recipient delivery, calendar event or public post. |

The fixture is in `backend/test/fixtures/chloe-blueprint-dialogues.json`. Run `npm test` in `backend` and `npm run typecheck` in the repository root. The per-scenario checklist below stays open until the result is observed through the app.

## Actions preview

The local Chloe header includes **Actions**. “What can you do?” opens it. “What did you do for me?” reads the latest confirmed operations from this conversation. A saved grocery receipt opens the corresponding list. A store selection leads to retailer review.

| Local app journey | Observed result |
| --- | --- |
| Start without a recipe, enter two onions, one bag of rice, and spinach, then approve | The guest list stored all three ingredients with the stated quantities, and the shopping screen reopened the same list after reload. |
| Fail the guest storage write, then approve again | The draft stayed available and the retry saved exactly one list using its original ID. |
| Ask for butternut squash soup for one, then select Save missing ingredients | The list used the selected recipe and contained nine measured lines for one serving. |
| Ask about rice, ask how much remains, then confirm 100 g used | The app read 400 g of jasmine rice, remembered the ingredient, and stored 300 g after approval. Recent actions recorded the update. |
| Leave one saved list in the conversation, create a different draft and ask for Kroger | The selected store and new list ID opened together after approval. No retailer cart write was exercised. |

All five journeys ran against the compiled local app in a simulated browser DOM. The backend regression passed 1,472 checks. The full Chrome and Chromium headless executables could not launch in this environment. Chromium reported macOS denied its Mach port registration. Physical audio, production deployment and signed-in checkout remain open.

## How to verify each section

The local test names below are in `backend/test`. The final column describes the additional observation needed before signing off each section.

| Section | Local checks to inspect | Remaining acceptance evidence |
| --- | --- | --- |
| 1. Conversation | chloe-voice-gate, chloe-session | Actual microphone, interruptions, silence and timing across a continuous cook |
| 2. Global recipes | recipe-sources, recipe-source-comparison | Misspelled held-out dish, independent source comparison and a real cook following that revision |
| 3. Recommendations | chloe-meal-decision, chloe-meal-task | Preference changes reflected in speech and visible meal cards after reconnect |
| 4. Camera | chloe-photo-intent | Submitted phone images, uncertain detections, permission denial and corrections |
| 5. My Kitchen | chloe-blueprint, chloe-inventory, chloe-pantry-progress | Confirmed changes visible to the same household after refresh |
| 6. Groceries | chloe-grocery-conversation, grocery-prices, grocery-checkout | Approved package appears once in the shopper cart; sandbox confirmation for order submission |
| 7. Cooking guidance | chloe-cook-progress, cook-guide, cook-timer | Long quiet stretch with an actual mic, followed by step recovery and an audible timer |
| 8. Cooking rescue | chloe-production, chloe-cook-progress | An interrupted cook can apply the recovery advice and continue at the correct step |
| 9. Meal planning | week-plan-agent | Voice draft, individual swap, confirmation and persisted plan in the calendar |
| 10. Driving | chloe-production, chloe-grocery-conversation | Stationary hands-free rehearsal of readback, correction and approval with the screen untouched |
| 11. Household | household-notes, household-timer-phases | Shared prep assignments and delivery visible to the intended household member |
| 12. Diet and allergies | allergen-diets, discovery-dietary-regressions | An allergy correction persists through the actual recipe, grocery products and substitutions |
| 13. Proactive help | chloe-messages-expiry, chloe-return | Timely delivery on a device and suppression when the user opts out |
| 14. Memory and controls | chloe-return, chloe-session, recipe-memory | Cross-session recall, correction, deletion and separation between users |
| 15. Studio | studio-edit, studio-media, studio-workflow-http | Real footage and narration through recording, caption review, export and creator publication |
| 16. Calendar and weather | chloe-weather, week-plan-agent | Authorized schedule and current forecast used for the correct place and date |
| 17. Multi-tool tasks | live-tools, grocery-list-routes, grocery-handoff | Continuous voice session with real records, partial failures and safe retries |
| 18. Everyday commands | chloe-blueprint, chloe-voice-gate | Every command produces its expected outcome in context, including undo and silence |

## 1. Natural conversation and human understanding

- [ ] Emotion and effort
- [ ] Changing plans
- [ ] Interruption and return
- [ ] Banter versus lookup
- [ ] Incomplete reference
- [ ] Cultural speech and dish names

## 2. Accurate global recipes

- [ ] Fresh versus dried greens
- [ ] Explain differences between sources
- [ ] New cuisine discovery
- [ ] Authenticity and adaptations
- [ ] Explain regional recipes

## 3. Intelligent meal recommendations

- [ ] Cravings
- [ ] Time
- [ ] Variety
- [ ] Single serving
- [ ] Preference memory

## 4. Camera and visual intelligence

- [ ] Fridge scan
- [ ] Grocery photo
- [ ] Sauce texture
- [ ] Product labels
- [ ] Chicken safety

## 5. Pantry, fridge, freezer and kitchen history

- [ ] Check quantity
- [ ] Track usage
- [ ] Use ingredients before waste
- [ ] Storage advice
- [ ] History and missing items
- [ ] Check a full recipe

## 6. ZIP-code grocery prices, lists and orders

- [ ] Location setup
- [ ] Specific stores
- [ ] Single stop versus lowest total
- [ ] Budget
- [ ] Coupons
- [ ] Saved list
- [ ] Pickup cart
- [ ] Purchase approval
- [ ] Out of stock

## 7. Hands-free cooking guidance

- [ ] Beginner coaching
- [ ] Knife skills
- [ ] Completion state
- [ ] Look for doneness
- [ ] Pause and resume
- [ ] Repeat clearly
- [ ] Skill preference
- [ ] Explain why

## 8. Cooking rescue and troubleshooting

- [ ] Thick sauce
- [ ] Oversalted soup
- [ ] Chicken browns before cooked
- [ ] Overcooked pasta
- [ ] Ingredient missing
- [ ] Fire and smoke

## 9. Weekly food planning and schedules

- [ ] Seven-day plan
- [ ] Late workday
- [ ] Leftovers
- [ ] Batch cooking
- [ ] Reminder
- [ ] Change tomorrow’s meal
- [ ] Full workweek

## 10. Voice-first driving and busy-day support

- [ ] Dinner plans change
- [ ] Hands-free list
- [ ] Changes en route
- [ ] Recall decisions
- [ ] Running late

## 11. Household, guests and hosting

- [ ] Guest count
- [ ] Allergies
- [ ] Potluck
- [ ] Invitations
- [ ] Everything hot at 6:30
- [ ] Unexpected guest

## 12. Nutrition, allergies and personal preferences

- [ ] Peanut allergy
- [ ] More vegetables
- [ ] Protein-rich meals
- [ ] Avoid mushrooms
- [ ] Halal choices
- [ ] Mild family meal

## 13. Proactive help without intrusiveness

- [ ] Upcoming guests
- [ ] Tomorrow’s frozen chicken
- [ ] Vegetables to use
- [ ] Variety
- [ ] Busy calendar
- [ ] Quiet mode

## 14. Memory, personalization and control

- [ ] Favorite recipe
- [ ] Dinner routine
- [ ] Earlier problem
- [ ] Purchase history
- [ ] Explain recommendations
- [ ] Privacy request

## 15. Recipe creators, video and community

- [ ] Save a new recipe
- [ ] Hands-free recording
- [ ] Automatic editing
- [ ] Captions and translation
- [ ] Community post
- [ ] Find creators

## 16. Calendar, weather and special occasions

- [ ] Thanksgiving
- [ ] Birthday
- [ ] Date night
- [ ] Barbecue
- [ ] Cold evening

## 17. Advanced multi-tool agent behavior

- [ ] Budget and dinner for friends
- [ ] Plan to actual result

## 18. Everyday commands Chloe must recognize

- [ ] What should I eat?
- [ ] Surprise me.
- [ ] Make it cheaper.
- [ ] No oven.
- [ ] No peanuts.
- [ ] I have no eggs.
- [ ] Make it for 12.
- [ ] What did we cook last week?
- [ ] How much is left?
- [ ] Save this.
- [ ] Undo that.
- [ ] I changed my mind.
- [ ] What step am I on?
- [ ] Are you listening?
- [ ] Stop talking.
- [ ] Show me.

## Evidence needed for each live pass

Record the user utterance, actual transcript, current recipe revision, tool invoked, returned data, visible and spoken responses, and the saved outcome. Verify any cart or outgoing message in the receiving service. Use a sandbox for order submission. A catalog match needs independent recipe evidence.
