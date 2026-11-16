# Universal recipe resolution

This is the local architecture after the November 11 repair. It is not a claim that every dish in the world already has a recipe.

## What was wrong

Searching ramen opened the Ramen dish with no recipe card and a button labeled “Prepare an AI-assisted recipe.” The photograph was a real bowl of shoyu ramen from Wikimedia Commons. The credit line read “Photo: Quercus acuta.” That Latin name is the photographer’s Wikimedia username, not the subject of the picture. The file is `Shoyu_Ramen（Tokyo_Ramen）_-_01.jpg`.

Chicken Shoyu Ramen was already stored and linked to the dish. A search that did not carry that recipe id, or a dish page that only counted “published” rows, still looked empty. A search for another style, such as miso ramen, must not be answered by the chicken shoyu recipe.

## Shared path

`shared/dish-recipe-plan.js` decides what to show.

1. The dish name is the canonical dish.
2. Extra words in the query, other than the dish name, a country, or a near spelling, must appear in the recipe title.
3. Matching stored recipes are shown.
4. Stored recipes that miss those words stay under “Other versions.” They are not substituted.
5. If nothing matches, the page prepares the asked dish through the existing resolver, `writePublicRecipe` → `POST /api/recipes/resolve`.

`shared/dish-suggestions.js` sends a style query to `/home/dish/:id?q=...` so the dish page can apply that plan. A plain single-country search that already has a recipe still opens that recipe.

The dish page starts preparation itself. It shows “Preparing …”, and on failure it shows the error and Try again. If the resolver asks for a version, those choices are buttons. Explore’s exact-dish empty state uses the same writer instead of waiting for “Create an AI-assisted recipe.”

## Image credit

`explainPhotoCredit` in `shared/licensed-dish-photo.js` rewrites a two-word Latin credit as “Wikimedia Commons photograph of {dish}. Photographer: {name}. License: …” A Commons file whose filename and article do not name the dish is still rejected. The shoyu ramen file is kept because the file and the article name the dish, and the pixels are a bowl of ramen.

## What this does not do

It does not invent a recipe for a name the writer refuses. It does not mark a generated recipe as kitchen-tested or human-verified. It does not run for every row in a search list. Opening the dish, or the exact empty result for the searched name, is what starts a draft.
