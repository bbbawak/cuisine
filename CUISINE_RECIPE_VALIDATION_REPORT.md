# Cuisine recipe validation report

Date 2026-11-10. Scope: the 206 recipes that are **stored** (89 built-in catalog recipes and 117 earlier-generated recipes in `backend/generated-recipes.json`). **Freshly generated recipes from a live model are NOT TESTED**: there is no model key on staging and no approved spending cap.

## Independent validation

`node benchmark/validate-recipes.mjs` uses the benchmark's own lexicon and rules (`benchmark/lib/lexicon.mjs`), not Cuisine's quality module, so the product does not grade itself. Output: `benchmark/results/recipe-validation-2026-11-10-final.json`. It matches the earlier run (`recipe-validation.json`) exactly, so it is reproducible.

| Set | Recipes | Pass | Pass rate | Safety-critical failures |
|---|---:|---:|---:|---:|
| All | 206 | 128 | **62.1%** | 23 |
| Built-in catalog | 89 | 70 | 78.7% | 1 |
| Generated and stored | 117 | 58 | **49.6%** | 22 |

Gate: 98%. **Not met.** Gate for explicit dietary compliance on safety-critical cases: 100%. **Not met by the stored data** (see the next section for what the user sees).

| Critical check | Recipes failing |
|---|---:|
| `heat-and-cue`: a cooking step lacks a heat level or a doneness cue | 65 |
| `doneness-safety`: poultry, pork or mince without a safe doneness cue | 14 |
| `diet-tag-false`: a stored diet tag contradicts an ingredient | 11 |

Advisory (does not fail a recipe): allergens not declared in the file 206, "AI-generated" label not written in the file 117, no nutrition data 97, an ingredient never used in the steps 40.

The one safety failure in the built-in catalog is Griot (pork with no safe doneness cue). The other 22 are generated recipes, for example Classic Egusi Soup, Buffalo Chicken Pizza and Pressure Cooker Machboos (poultry or meat without a doneness cue), and Teriyaki Chicken, Classic Bibimbap and Vegetable Suya Skewers (tagged gluten-free with soy sauce).

## What the user sees versus what is stored

The 11 `diet-tag-false` findings are about tags **in the stored file**. The app removes a contradicted tag when it presents the recipe (`applySafeCorrections`, `verifiedDietLabels`). I checked five of them through the running API (Vegan Eru Delight, Parmesan Roasted Vegetables, Classic Bibimbap, Teriyaki Chicken, Parmesan Risotto): all five show `diet: []`. So the false tag is not shown. The stored data is still wrong and a future code path could read it.

## A hole I found and closed

A recipe called **"Vegan Eru Delight"** lists ground crayfish. Its stored tag was dropped on presentation, so the label was safe, but **the title still claimed vegan and the app's own quality gate marked it `pass`**. The gate only checked the tag, never the name.

Fix (`shared/recipe-quality.js`, `assessRecipe`): a diet word in the title (vegan, vegetarian, gluten-free, nut-free) is now a claim, and an ingredient that contradicts it is a **critical** finding, code `diet-title`. Gluten-free ignores rice, corn, almond, coconut, chickpea, buckwheat, tapioca and potato flour, pasta and noodles. Tests: `backend/test/diet-title-claims.test.js` (5 tests, including 4 honest titles that must not be flagged).

Measured effect on the 206 stored recipes: **2 recipes are now flagged** (Vegan Eru Delight and Vegan Margherita Pizza, which has cheese), and **0 honest recipes are flagged**. I did not delete or edit either stored recipe. They are now critical in the app's gate; check what that does to them in the product before deploying (I did not click through it).

Other diet claims in titles that the checker does **not** cover: dairy-free, egg-free, halal, kosher, keto, low-carb, shellfish-free, soy-free. A title claiming one of those is not checked yet.

## What the app's own gate says

`assessRecipe` and the independent validator disagree on many recipes. For example Teriyaki Chicken, Parmesan Risotto and Vegan Eru Delight all show `status: pass` in the product while the independent validator fails them (`diet-tag-false`, `doneness-safety`). The independent validator is stricter, mostly about doneness cues for poultry and about stored tags. Closing that gap means either regenerating those 117 recipes with a validator in the loop (needs a key) or rewriting their steps by hand. I did neither.

## Generation path checks (unit level, no live model)

* `writeChecked` runs `askStructuredRecipe`, then `validateRecipe` and `acceptanceErrors`, and repairs once on a mismatch with external evidence (`checkAgainstEvidence`). Tested with a fake generator: a recipe for a different dish is rejected, a passing check never promotes a generated recipe to "verified", evidence tier labels are set from sources and not from the model.
* A generated recipe is always labelled AI-assisted. "Verified" needs a stored, reviewed recipe.
* 50 simultaneous identical requests produce one generation within one process. Across several instances on Supabase this is **unproven** (the durable `cuisine_generation_jobs` table uses `on conflict do nothing`, which should work, but I did not run it).

## NOT TESTED

Live generation quality (ingredients, quantities, step ordering, time consistency, food safety wording), image-to-recipe match, human culinary review for authenticity, and any recipe for the eight Gambian dishes (none has a stored recipe).

## Commands

```
node benchmark/validate-recipes.mjs --out results/recipe-validation-2026-11-10-final.json
cd backend && npx mocha test/diet-title-claims.test.js test/recipe-quality.test.js
```
