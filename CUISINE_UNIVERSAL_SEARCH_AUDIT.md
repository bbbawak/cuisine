# Cuisine universal search audit

Date: 2026-11-09. Local API on port 5556 and the Expo web app on port 19006. Nothing was deployed.

Success means a person can type a reasonable food request in their own words, get a relevant and understandable response, and continue toward cooking. A wrong dish is a failure. A recipe that breaks a hard diet or allergy is a critical failure. An HTTP 200 response, or an offer to write an AI draft, is not a success.

## What was executed

| Check | Count | Where |
| --- | ---: | --- |
| Distinct queries generated and executed | 10,000 | Local `searchCatalog` and `interpretCookingRequest`. No model calls. |
| Browser journeys | 11 searches on the running homepage and Explore, plus one opened recipe | Phone-width viewport, about 337px. |
| Recipe fulfillment through Cook, Save, and Grocery | 1 stored recipe opened | Greek Yogurt Bowl. Cooking was not started. |
| Paid generations in the 200-query fulfillment phase | 0 of 200 | Not started. No spending cap was approved for that phase. |

The 10,000 queries were not validated in a browser. Autocomplete keystrokes in the corpus used the local suggestion function. The live dropdown was checked for `sush`, `jolof ric`, `githeri`, and the Spanish arroz con pollo sentence.

The local corpus took 1,150,675 ms. That is about 115 ms per query inside the process. It is not a measured browser or network latency, and it is not a p95.

## Accuracy of the 10,000 local queries

The scorer marks a query useful when it returns a matching recipe, a known dish, or an honest notice, and when a special request is recognized: an unknown string is refused, a contradiction is refused, an undecided cook is asked a question, and a pantry question is sent to the pantry. An empty result with no explanation counts as not useful. A diet, allergy, or time violation counts as not useful.

5,627 of 10,000 were useful by that rule. 5,628 were actionable, including one empty result that still offered a next step. One query violated a hard diet. That query was fixed after the corpus finished and was rechecked on the live API.

| Category | Queries | Useful | Returned recipes | Empty with no explanation | Violations |
| --- | ---: | ---: | ---: | ---: | ---: |
| Known dish names | 324 | 320 | 48 | 4 | 0 |
| Another language | 324 | 311 | 37 | 13 | 0 |
| Natural sentences | 432 | 427 | 63 | 5 | 0 |
| Misspellings | 2,665 | 501 | 66 | 2,164 | 0 |
| Partial words | 277 | 178 | 41 | 99 | 0 |
| Place plus dish | 2,559 | 481 | 72 | 2,078 | 0 |
| Ingredient lists | 210 | 210 | 7 | 0 | 0 |
| Diet | 94 | 93 | 13 | 0 | 1 |
| Allergy | 40 | 40 | 14 | 0 | 0 |
| Time | 6 | 6 | 4 | 0 | 0 |
| Technique | 80 | 80 | 0 | 0 | 0 |
| Budget | 4 | 4 | 0 | 0 | 0 |
| Occasion | 3 | 3 | 0 | 0 | 0 |
| Descriptive | 12 | 12 | 6 | 0 | 0 |
| Pantry | 1 | 1 | 0 | 0 | 0 |
| Conversation | 1 | 1 | 0 | 0 | 0 |
| Contradiction | 1 | 1 | 0 | 0 | 0 |
| Unknown | 401 | 401 | 0 | 0 | 0 |
| Adversarial | 200 | 191 | 37 | 9 | 0 |
| Combined constraints | 2,366 | 2,366 | 0 | 0 | 0 |

Most of the misses are misspellings and “a dish from a country that does not cook it.” Those return nothing and do not explain the gap. That is a real remaining limit. The scorer does not treat silence as a success.

Four known dishes returned nothing: Fish and chips, Green fig and saltfish, Biscuits and gravy, and Gravy and biscuits. Fish and chips is already protected from opening Oven Fish and Chips. It has no stored recipe of its own.

## The 20 representative searches

| Search | Result |
| --- | --- |
| I want to cook ndolé | Parsed as Ndole. Local search returns both stored Ndole recipes. The browser submit was not recorded. |
| githeri | The live dropdown shows Githeri, Kenya, and no recipe yet. It was not opened, because opening it starts generation. |
| jolof ric | Jollof is suggested. The last confirmed dropdown also still showed an AI-assisted row for the misspelled text. |
| sush | While typing, before Search, the dropdown showed Sushi, Japan, and no recipe yet. |
| food from Gambia | Local dishes associated with Gambia are Jollof and Groundnut soup. There is no stored Gambia-only recipe. This was not clicked in the browser. |
| São Paulo street food | Local result is empty and says Cuisine does not have a stored street-food list for this place. It was not submitted in the browser, because that query can still ask the model for versions. |
| I have eggs, tomatoes and onions | The browser opened ingredient discovery with those three foods checked. |
| What can I make with what's in my fridge? | The browser opened the saved pantry. |
| breakfast in 10 minutes | One match: Greek Yogurt Bowl, 5 minutes. Recipes over 10 minutes stay behind a separate control. |
| vegan Nigerian dinner | Local result is empty and says no saved recipe meets every part. It was not submitted in the browser after the guard. A diet is set, so the model-gap path does not run. |
| dinner without peanuts | 71 recipes. None of the returned ingredient lists contain peanut or groundnut. The browser page did not show Groundnut, Suya, Ndole, or Kung Pao. |
| Cameroonian vegetarian dinner under 30 min with beans but no peanuts | Empty, with the notice that no constraint was dropped. Auto-writing is blocked. The plan may still offer a draft the cook has to press. |
| feed 5 people for $15 | Empty. The page says Cuisine does not store prices, so it cannot promise a meal under $15. Nothing starts writing. |
| what should I cook for Christmas? | Empty. The API says Cuisine does not store Christmas menus. |
| crispy chicken in an air fryer | Empty. No saved recipe is written for an air fryer. |
| that spicy black soup from Cameroon | One match: Mbongo Tchobi. Corn Chaff, Koki, Butternut squash soup, and Tomato soup are not returned. |
| quiero cocinar arroz con pollo | The dropdown shows Arroz con pollo, Spain and Peru, no recipe yet. The whole Spanish sentence is not offered as a draft. It was not opened. |
| I don't know what to eat | Stays on the homepage and asks what the person feels like. |
| slow-cooked goat meat in 10 minutes | Stays on the homepage and explains that the timing is unrealistic. |
| asdfghjkl | Stays on the homepage and says no food was recognized. |

## Constraint violations

The corpus found one: `vegan Coq au vin without peanuts` returned Coq au Vin, which contains chicken thighs and bacon. The notice only said peanuts were left out.

Cause: a known dish with an exclusion was rewritten to the dish name before search. The diet word was dropped. The database result was then kept because it did not contain peanuts.

Fix: the rewritten search keeps the diet and the time. The response drops any recipe that fails the diet or the time. If nothing remains, the notice says no saved recipe meets every part and no constraint was dropped.

Recheck on the live API: total 0, no titles, and that notice. Peanut-free dinner still returns 71 recipes and 0 peanut or groundnut ingredient hits.

Earlier in the same work, two other silent failures were fixed before the corpus:

- A price or Christmas search with no remaining food words returned the whole catalog plus a notice. It now returns nothing and the notice.
- “that spicy black soup from Cameroon” returned Butternut squash soup and Tomato soup because the country was dropped and database results were placed in front of the local match. It now returns only Mbongo Tchobi.

## Autocomplete

Checked in the browser, phone width:

- `sush` shows Sushi before Search. The suggestion API also returns sushi burrito, sushi pizza, and Salmon Nigiri Sushi from dishes already in the database.
- `jolof ric` shows Jollof. It also still showed an AI-assisted row named for the misspelling in the last confirmed dropdown. A later code change is meant to hide that row when a shown dish shares the first four letters. That last change was not rechecked in the browser.
- The Spanish sentence shows Arroz con pollo and does not offer to generate the whole sentence.
- `githeri` shows Githeri.

Local keystroke samples, not the live dropdown: `sush` and `jolof` resolve toward Sushi and Jollof as the letters grow. The completed word `arroz` ranked Waakye, Biryani, Kabuli pulao, and Nasi goreng, and did not list Arroz con pollo, while `arr` did list it. A single letter is broad. Keyboard arrows, Escape, stale responses, and a separate mobile keyboard were not tested. The phone-width viewport was used for the journeys above.

## Recipe fulfillment

Phase 5, 200 searches through generate, open, cook, save, and grocery, was not run. Unexecuted generation is not counted as success.

One stored recipe was opened in the browser: Greek Yogurt Bowl. It has amounts, a 5 minute total, steps, and an allergen line for milk and tree nuts. It was already saved. Start cooking was not pressed, because another cooking session was already in progress. Groceries were not added.

Two model calls happened earlier, before the guards, and did not publish a recipe:

- “that spicy black soup from Cameroon” asked the cook to choose Mbongo tchobi or another Cameroonian soup.
- “feed 5 people for $15” proposed cuisine versions. After the guard, the same search returns no versions and the price notice.

## Browser journeys

Completed on the running app:

- Undecided cook, nonsense, and the 10-minute goat contradiction stay on the homepage with the right explanation.
- Fridge opens the saved pantry.
- Eggs, tomatoes, and onions open ingredient discovery with those foods checked.
- Peanut-free dinner opens Explore and does not show the peanut dishes checked on the page.
- Breakfast in 10 minutes opens the yogurt bowl, and the recipe page has ingredients, time, and steps.
- Black soup, after the API fix, shows only Mbongo Tchobi and does not start writing.
- The budget search shows the price notice, zero matches, and does not start writing.

Not clicked, on purpose: Sushi, Githeri, Arroz con pollo, and São Paulo street food. Those can start generation or a model proposal.

## Fixes and regression tests

- Parser understands a fridge, an undecided cook, Spanish, Portuguese, and French lead-ins, a bare dollar amount, and “feed N people.”
- Catalog search explains an empty price, occasion, street-food, or technique request and does not fill the list by dropping the constraint.
- A described soup keeps the country and requires the soup word in the description, so “black” does not match “black-eyed.”
- The database merge keeps the local match when a country or a constraint is present.
- A price, occasion, diet, exclusion, time, or technique search does not call the style or cuisine-version model.
- A price, occasion, or unmatched technique with no published recipe is explained. It is not offered as a generated draft.
- A known dish with a diet or a time limit cannot keep a recipe that breaks that limit.
- Suggestions update from a local preview immediately. An empty late response does not wipe a prefix match.

Regression tests in `backend/test/cooking-intent.test.js` and `backend/test/catalog-search.test.js` cover the parser, the peanut-free dinner, the 10-minute breakfast, the black soup identity, the price and Christmas notices, the street-food notice, Sushi and Jollof previews, and vegan Coq au vin. The live API recheck covers the database path that the unit test does not.

## Remaining limits

- Cuisine does not store prices, Christmas menus, or a São Paulo street-food list. It says so.
- Pepper soup is one dish recorded for Cameroon and Nigeria, with no written recipe and no stored regional versions. It does not ask which preparation, because there is nothing stored to choose between.
- Sushi, Arroz con pollo, and Githeri have dish records and no written recipe.
- Most misspellings, and a dish asked from a country that does not cook it, return silence.
- The completed word `arroz` is not ranked first as Arroz con pollo in the local suggestion sample.
- The misspelling `jolof ric` still had an AI-assisted row in the last confirmed dropdown.
- The combined Cameroonian vegetarian query can still show a press-to-write draft. It does not start writing by itself.
- Two hundred full recipe generations were not run.
- This work is local. It is not deployed.
