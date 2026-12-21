# Chloe implementation matrix

The 36 screens in `design-references/chloe-screens/` are the visual direction. A row is not complete until that state is reachable in Chloe and its actions use real Cuisine data.

| Screen | File | What is live | Status |
| --- | --- | --- | --- |
| 01 Idle | 01-idle.png | Porcelain canvas, “chloe.”, History, close, silk wave, “I’m here.”, “Just talk.”, camera, mic, keyboard. Earlier talk stays in History. | In progress |
| 02 Listening | 02-listening.png | Live transcript quote and a forest waveform while the microphone is actually on. | In progress |
| 03 Thinking | 03-thinking.png | “Thinking” plus the real status line. No invented progress. | In progress |
| 04 Response | 04-response.png | The current spoken or written answer replaces the bubble list. Recipe, grocery, and cook panels still use the earlier cards. | In progress |
| 05 History | 05-history.png | History opens the real transcript. Search, pin, delete, copy, and a new conversation work on that transcript. | In progress |
| 06 Active task | 06-active-task.png | A paused cook shows Resume, Finished, and Dismiss. The live cook step shows the real instruction and progress. | In progress |
| 07 Shopping request | 07-shopping-request.png | Grocery intent still runs through the existing voice and grocery tools. No dedicated request screen. | Not started |
| 08 Product results | 08-product-results.png | Real quotes render with a price only when one exists. Missing prices stay “Check price”. The grid in the mockup is not the layout. | Partial |
| 09 Store comparison | 09-store-comparison.png | Nearby places and Kroger or Flipp links when a real quote has them. No invented basket totals. | Partial |
| 10 Deals | 10-deals-coupons.png | An advertised price is labeled unverified. No coupon is invented. | Partial |
| 11 Cart review | 11-cart-review.png | A saved Cuisine list shows each line, the amount, and Check price until a price was entered. The subtotal uses only entered prices. It is not a store cart. | Partial |
| 12 Cart confirmation | 12-cart-confirmation.png | A saved Cuisine list says it was saved. It does not claim a store order. | Partial |
| 13 Recipe recommendation | 13-recipe-recommendation.png | Welcome recipe cards open the real recipe. They are not the editorial carousel in the mockup. | Partial |
| 14 Recipe details | 14-recipe-details.png | Opens the real recipe page. Chloe does not yet render that page inside the voice canvas. | Partial |
| 15 Live cooking | 15-live-cooking.png | The open cook shows the real step, progress, and instruction. No generated pan photo. | In progress |
| 16 Timer | 16-timer.png | Dinner timers are real and can be cancelled. They are text rows, not the ring in the mockup. Alerts need the tab open. | Partial |
| 17 Camera help | 17-camera-help.png | Camera and photo pick call the existing photo read. It does not claim doneness or food safety from a picture. | Partial |
| 18 Cooking recovery | 18-cooking-recovery.png | Spoken corrections stay on the current step through the cook guide. No separate recovery screen. | Partial |
| 19 Kitchen overview | 19-kitchen-overview.png | A pantry answer shows Refrigerator, Freezer, Pantry, Spices, and Drinks with the account’s counts. Open lists the foods stored there. | Partial |
| 20 Storage inventory | 20-storage-inventory.png | Inventory editing stays on Kitchen. | Not started |
| 21 Add groceries | 21-add-groceries.png | AddGroceries opens from the fridge scan with photo, upload, and typed items. | Partial |
| 22 Recognition results | 22-recognition-results.png | The existing review step edits recognized foods before save. | Partial |
| 23 Storage confirmation | 23-storage-confirmation.png | A successful pantry save is spoken. A failed save is not announced as saved. | Partial |
| 24 Use soon | 24-use-soon.png | Not a Chloe screen. Freshness on Kitchen is unchanged. | Not started |
| 25 Weekly plan | 25-weekly-plan.png | A week draft can be applied to the real plan. The canvas is still a text review. | Partial |
| 26 Budget plan | 26-budget-plan.png | No budget screen. Costs are not invented. | Not started |
| 27 Nutrition | 27-nutrition.png | Nutrition stays on the recipe page. Chloe does not draw a chart from estimates. | Not started |
| 28 Spending | 28-spending.png | No spending history is invented. | Not started |
| 29 Household | 29-household.png | A message is shown and sent only after Send. Nothing is sent by the draft alone. | Partial |
| 30 Dinner party | 30-dinner-party.png | Guest and occasion planning stays on Occasions. | Not started |
| 31 Global discovery | 31-global-discovery.png | Discover is the destination page. Chloe does not embed that map. | Not started |
| 32 Refine results | 32-refine-results.png | A new constraint starts the next turn. Results are not yet edited in place. | Not started |
| 33 Resume and pin | 33-resume-pin.png | Resume cooking is live. Pin is not. | Partial |
| 34 Memory settings | 34-memory-settings.png | Household, diet, and chef memory remain on Profile. | Not started |
| 35 Nearby markets | 35-nearby-markets.png | Directions open for a real place label. Stores are not invented. | Partial |
| 36 Smart responses | 36-smart-responses.png | Confirmations, missing voice, and honest failures use the existing notes. Not the three-card sample layout. | Partial |

Life care: a worn-out evening, a named dollar budget, missing food from home, a ruined dinner, and a first-time cook are routed in `shared/chloe-care.js`. The budget path refuses an invented grocery total. Cameroon asks for Ndole, Eru, or Koki before opening a catalog recipe. A matching voice turn asks the Cuisine agent and can show the returned recipe cards. Recurring Sunday plans, spending charts, and background monitoring are not running.

Voice: a new spoken reply waits until the response already in progress ends, then speaks. `create_response` and `interrupt_response` stay on. A 45-minute call was not run in this pass.

Do not mark a row Complete from this file alone.
