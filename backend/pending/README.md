# Unfinished work, not shipped

`country-minimum.test.js` requires 60 written recipes for Italy, China, France and the United Kingdom, and 49 for every other country. The recipes meant to meet it (`backend/country-60-recipes.js`, `backend/fill-country-recipes.js`) are not imported into the catalog.

On 19 November 2026, 105 of the 185 recipes in `country-60-recipes.js` failed the recipe contract (`shared/recipe-contract.js`):

| Failure | Recipes |
|---|---|
| Missing required fields | 83 |
| Culinary checks | 33 |
| Ingredient amounts | 12 |
| Meat doneness | 5 |

One recipe can fail several checks.

Move the test back into `backend/test/` only when the recipes pass the contract and are imported.
