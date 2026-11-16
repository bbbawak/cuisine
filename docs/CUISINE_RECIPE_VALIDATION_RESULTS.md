# Recipe validation results

Run on 13 November 2026, on the local working tree.

## Catalog: 347 published recipes

| Mechanical check | Failing before | Failing now |
|---|---|---|
| required-fields | 0 | 0 |
| ingredient-amounts | 0 | 0 |
| scaling (1, 2, 4, 12 servings) | 0 | 0 |
| culinary-checks | 5 real problems, plus 41 checker false alarms | 0 |
| equipment | 10 | 0 |
| total-time | 0 | 0 |
| temperature-units | 10 | 0 |
| meat-doneness | 0 after the smoked- and cured-meat exemption | 0 |
| provenance | 0 | 0 |
| specific-description | 0 | 0 |

**Review items** are culinary judgments for a person. They don't block a recipe.

| Review item | Recipes |
|---|---|
| Not kitchen-tested | 347 |
| No culinary reference | 331 |
| Substitutions to review | 51 |
| Recipe-specific storage to review | 51 |
| Equipment was inferred | 35 |
| Blending water not measured | 2 |

## Saved AI drafts: 117 records

| Status | Count |
|---|---|
| Pass every mechanical check, need human review | 64 |
| Incomplete, shown with an "Incomplete draft" notice | 53 |

## Stuffed Acorn Squash, checked in tests

From `backend/test/recipe-contract.test.js`:

- Prep 20 min, cook 40 min, total 60 min. The 25-minute and 15-minute bakes add up to the cook time.
- Step 2 starts "While the squash bakes", so the 8-minute filling overlaps the first bake. Step 1 says the first bake only part-cooks the squash, and step 3 gives the final doneness cue.
- At 1, 2, 4 and 12 servings: squash halves equal the servings, with 75 g of cooked rice and 50 g of mushroom per serving. Every amount is positive.
- In the browser, Cooking Mode shows step 1 ("part-cooks the squash") and step 3 ("quarter of the filling", "Step 3 of 3"). See `docs/CUISINE_RECIPE_IMAGE_E2E.md`.

## Automated test totals at the time of writing

| Suite | Result |
|---|---|
| Backend (mocha) | 713 passing, 0 failing, including 7 contract tests and 22 image pipeline tests |
| Script suites | 12 of 12 passing |
| TypeScript | 0 errors |
| Image end-to-end, `node scripts/image-e2e.mjs` | 47 passed, 0 failed, 0 paid requests |
| Browser suite, phone | 221 passed, 0 failed, 2 skipped (they need a recipe-writing model) |
