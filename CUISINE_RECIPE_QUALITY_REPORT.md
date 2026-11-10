# Recipe quality and meal completeness

A recipe can be edible and still fail to be the meal its title promises. This audit separates those cases. Nothing here was cooked, so nothing is marked kitchen-tested.

## What was executed

| Check | Result |
| --- | --- |
| Stored recipes read | 89 |
| Synthetic plates classified | 500 |
| Tests | 28 passing (`meal-experience`, `recipe-quality`, `planner`, `featured-selection`) |
| Recipes blocked as unsafe | 0 |
| Browser pass | Not run |
| Deploy | Not deployed |

The catalog has 89 written recipes, so it cannot supply 500 distinct stored dishes. The 500 cases are generated plates: bare tacos, seasoned tacos, bare soups, seasoned soups, labeled basic plates, and garlic-and-oil pasta. Every bare taco and bare soup was classified basic. Every seasoned plate and every garlic-and-oil pasta stayed developed.

## The Black Bean Tacos that was recommended

The saved recipe was titled **Black Bean Tacos**, tagged as lunch and dinner, and timed at 25 minutes (10 prep + 15 cook). The ingredients were black beans, onion, chili powder, oil, tortillas, and lime. The method cooked the onion, stirred in chili powder, warmed the beans, warmed the tortillas, and filled them.

That is a real snack. It is not a seasoned taco plate. There was no garlic, cumin, salsa, or herb. The description said "spiced black beans" and the card could read as a 25-minute dinner. The picture is a generated image, not a photograph of the finished dish.

## Corrected Black Bean Tacos

The same recipe id, `tacos`, is now a home plate for 4:

- Cooked black beans, onion, garlic, chili powder, ground cumin, oil
- Tomato, cilantro, and lime salsa, chopped while the beans cook
- Eight tortillas, warmed
- 12 minutes prep, 18 minutes cook, 30 minutes total
- Description states it is one way to make the tacos and is not kitchen-tested

Salt and the splash of water are named as assumptions. They are not shopping items. The generated image is unchanged and stays labeled as not a photograph. `assessRecipe` returns pass, with the minor note that the picture is generated. The meal check returns developed.

## Other stored plates

| Recipe | Before | Now |
| --- | --- | --- |
| Two-ingredient tomato eggs, inspired by shakshuka | Already titled and flagged as a short adaptation | Still a basic variation. It is not offered as a standard shakshuka. |
| Black Bean Quesadillas | Beans, cheese, cumin, and lime in a tortilla, with no aromatic or salsa | Description now says basic variation. It stays searchable. It is not a default dinner. |
| Crispy Fish Tacos | Floured fish, cabbage, and lime. No sauce is written. | Description now says basic variation. It stays searchable. It is not a default dinner. |
| Japanese Vegetable Tempura | Green beans were listed and the method never named them | The first step now trims the green beans and dries them with the other vegetables. |
| Spaghetti Aglio e Olio | Three ingredients, and that is the dish | Left as a developed recipe. No extra foods were added. |
| Green Curry, Pad Thai, jollof, eru | Complete enough for their own methods | Not rewritten to look longer. |

A default dinner plan skips a basic plate unless the cook named that dish. Featured recipes must be a developed plate with a credited photograph, servings, and a total time. Search, Discover, the pantry rail, and the recipe page show **Basic variation** on a short plate. A new AI draft that is only the named foods is saved with that label. It is not described as a complete seasoned dinner, and it is not marked kitchen-tested.

## Validation

The repaired tacos record passed the deterministic check: amounts are present, each ingredient is used, the total is prep plus cook, and the steps name the heat and when the beans and tortillas are done. That check is not a kitchen test.

Of the 89 stored recipes, 0 are blocked. 45 pass the deterministic check. 44 remain in review, mostly because the text says "authentic" or "traditional" without saying which version, or because a step says "fish", "cheese", or "noodles" while the ingredient line says salmon, Gruyère, or linguine. Those wording gaps were not treated as missing foods. Star anise and cinnamon in the chicken pho, the lobster, the massaman paste, and the meats in the ragù are now named in the method where the step had only said "spices", "the meat", "the paste", or "both meats".

## What this does not do

The completeness rule covers tacos and wraps, curries, stews, tagines, gumbos, chilis, and soups. A thin rice or pasta plate outside those forms is not caught, apart from the existing checks for amounts, unused foods, filler steps, and time. Garlic-and-oil pasta is intentionally left alone.

Images were not replaced. The image budget is exhausted, and a generated picture is not presented as a photo of the dish.

The recipe page label was not opened in a browser in this pass.
