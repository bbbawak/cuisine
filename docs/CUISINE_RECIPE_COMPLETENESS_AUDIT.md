# Recipe completeness audit

Run on 13 November 2026, on the local working tree. Nothing here was deployed.

Run it again with `cd backend && npx mocha --require ./test/test-env.js test/recipe-contract.test.js`.

## What a complete recipe means

Every published recipe is checked against one contract, in `shared/recipe-contract.js`. The contract reuses the two checkers Cuisine already had, `shared/recipe-audit.js` and `shared/recipe-quality.js`, and adds the checks they were missing.

**Mechanical checks.** These pass or fail, and a failure blocks the recipe from counting as complete:

| Check | What it tests |
|---|---|
| required-fields | Title, description, cuisine, servings, total time, ingredients, steps, equipment and slug are present. |
| ingredient-amounts | Every required ingredient has a usable amount. "To taste" and "for the pan" are accepted. |
| scaling | Amounts stay positive and finite at 1, 2, 4 and 12 servings. |
| culinary-checks | No critical or major finding from the culinary checker: every listed ingredient is used, every ingredient the method uses is listed, steps are not filler, step times fit the total, diet tags match the ingredients, and the kidney-bean and raw-fish safety rules hold. |
| equipment | An oven, blender, thermometer, grill or steamer used in the steps is in the equipment list. |
| total-time | The total equals prep + cook + wait. |
| temperature-units | Every temperature is given in both °C and °F. |
| meat-doneness | Meat, poultry or fish that is cooked has a temperature or a clear doneness cue. Smoked or cured meat used for flavour is exempt. |
| provenance | Nothing claims to be kitchen-tested without a documented test. |
| specific-description | The description is specific to the dish, not generic copy. |

**Review items.** These are culinary judgments a person must make. They are listed for review and never block a recipe on their own: not kitchen-tested, no culinary reference, inferred equipment, storage guidance and substitutions to check.

## Results

| Records | Total | Complete with no review items | Pass every mechanical check, need human review | Incomplete |
|---|---|---|---|---|
| Published catalog | 347 | 0 | 347 | 0 |
| Saved AI drafts (`generated-recipes.json`) | 117 | 0 | 64 | 53 |
| **All recipe records** | **464** | **0** | **411** | **53** |

No recipe is "complete with no review items" because none has been kitchen-tested and 331 cite no culinary reference. That is true, so it is reported rather than hidden.

Publication state of the 347 catalog recipes: 311 AI-assisted and 36 editorial. None is kitchen-tested.

## What was wrong, and what changed

### Catalog fixes in the recipe data

| Recipe | Problem | Fix |
|---|---|---|
| Stuffed Acorn Squash | Cook time 45 min, while the two bakes are 25 + 15 = 40. Step 1 said "until a knife enters the flesh" and step 3 baked again. Portions were not stated. | Cook time is 40 min and the total 1 h. A time note says the filling is made during the first bake. Step 1 says the first bake only part-cooks the squash. Step 3 fills each half with a quarter of the filling. The description and step 3 say one half is one serving. |
| Honey Butter, Maple Butter | One step each, below the two-step minimum. | Split into gather and beat. |
| Pumpkin Bread, Cranberry Walnut Bread | The steps butter the pan, but butter is not listed. | Added "Butter, 1 tsp, for the pan". |
| Grilled BBQ Chicken | "Sugar in the sauce burns" read as an unlisted ingredient. | Reworded without naming sugar. |
| Loaded Mashed Potatoes | The garbled phrase "stock-level salt". | "The bacon and cheese are already salty." |

### Fixes that apply to every recipe, current and future

Added `shared/recipe-normalize.js`. It runs on the seed catalog in `backend/data.js` and on every recipe the API serves, through `present()` in `backend/index.js`. It:

- Adds °F next to a Celsius-only temperature and °C next to a Fahrenheit-only one. Oven settings are rounded to dial steps; food-safety temperatures use their fixed values (74 °C = 165 °F, 63 °C = 145 °F, and so on).
- Adds an oven, blender, thermometer, grill or steamer to the equipment list when the steps use it.
- Fills the slug and infers equipment for a recipe that has none. Community recipes are left as their authors wrote them.

This closed 10 catalog recipes with Celsius-only temperatures and 10 with missing equipment.

### The checker was wrong about 41 recipes

The culinary checker flagged 46 catalog recipes. On reading each one, 41 were checker mistakes, so the checker was fixed instead of the recipes:

- Plurals such as strawberry → strawberries.
- Group words: "stir in the herbs" covers parsley, cilantro and dill, and "the nuts", "the vegetables", "the florets" and "the wedges" work the same way.
- "Salted water" counts as using salt and water.
- Comparisons are not ingredients: "brown like peanut butter", "beside the turkey".
- Doneness written in its own step, such as "It is done when it reads 74 °C".
- Verb forms such as "simmers" and "steaming".
- Accents, such as jalapeño.
- Synonyms: ziti is pasta, bratwurst is a sausage, pita is bread.
- A canned bean given by its unit ("1 can"), not only by its name.

### Saved AI drafts

53 of the 117 saved AI drafts have gaps that cannot be filled without inventing content:

| Gap | Drafts |
|---|---|
| Culinary findings, such as an ingredient listed but never used | 38 |
| Missing fields, mostly ingredients with no amount | 21 |
| No meat doneness cue | 4 |
| Generic description | 2 |

One draft can have several gaps. Every recipe now carries its contract result. A recipe that fails shows an "Incomplete draft" notice near the top of its page, with the reason in plain words. Regenerating these drafts needs the paid recipe model, which was not authorized.

## Regression guard

`backend/test/recipe-contract.test.js` fails if any published recipe breaks a mechanical check. A new recipe with a Celsius-only temperature, missing equipment, an unused ingredient or no meat doneness cue therefore fails the test suite instead of reaching a cook.

## New recipes: the contract is now a gate (added later on 13 November)

Before this change the contract only labeled a recipe after it was saved. A new recipe from the model could be saved with an unused ingredient and then shown with an "Incomplete draft" notice. Now `writeChecked` in `backend/index.js` runs the contract as its last step. A draft that fails an ingredient-amount, scaling, culinary, equipment, total-time, temperature, meat-doneness or description check is not saved, and the cook gets a plain reason. Identity fields (id, cuisine, page address) and the provenance stamp are not judged there, because they are set elsewhere. `backend/test/generation-contract-gate.test.js` checks both sides with a local stand-in model: a draft that lists lime and never uses it is refused, and a complete Tostones draft is saved.

Two mistakes in the contract itself were found by that test and fixed:

- The provenance check read `not-kitchen-tested` as a claim of kitchen testing, because the pattern matched "kitchen-tested" inside it. Every structured AI draft was failing as "Claims kitchen-tested without a documented test". It now ignores "not" and "un" before the phrase.
- A dish with no known cuisine failed `required-fields`. Inventing a cuisine would be worse, so a missing cuisine is now a review item (`cuisine-not-stated`).

Stored recipes (saved drafts, database rows) now go through the same normalizer as the bundled catalog, so they also get a page address, Fahrenheit beside Celsius, and inferred equipment.

Measured again with `shared/recipe-contract.js` on the saved files: catalog 347 recipes, 0 incomplete, 347 need human review. Saved drafts 117: 63 pass every mechanical check and need review, 54 are incomplete (38 culinary findings such as a listed ingredient the method never uses, 21 with missing fields, 4 with no meat doneness cue, 4 with a generic description; one draft can have several). Those 54 stay marked "Incomplete draft". Fixing them means regenerating with the paid recipe model, or inventing content, and neither was authorized.
