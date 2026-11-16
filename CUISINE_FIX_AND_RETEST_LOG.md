# Fix and retest

November 11, 2026. One implementation cycle with a browser retest. Not five full regression cycles.

## Cause

The dish page treated “no recipe the UI is willing to call published” as a dead end and waited for a button. Style words in the query were ignored, so any ramen recipe could stand in for a different broth. The Commons credit put the photographer’s Latin username where a reader expects the subject.

## Change

- `shared/dish-recipe-plan.js` separates a matching recipe from another version.
- The dish page prepares a missing match and shows loading, retry, and clarification choices.
- Search keeps a country on “cameroon jellof” and sends style words such as “miso” to the dish page.
- Photo credits name a binomial author as the photographer. An oak filename is rejected.
- Explore recipe Back keeps the filtered list. The return path is stored for the page and decoded if the router encodes it twice.

## Retest

The unit tests above passed. The browser checks in `CUISINE_E2E_TEST_REPORT.md` passed on the local preview. The miso draft was written once. No second generation was run for the other ramen styles.

## Still open

Generated recipe pages can show the leaf placeholder when no photograph was saved. The writer’s miso draft says no source was identified. Shio, tonkotsu, vegetarian, and spicy ramen were not generated in this cycle. Production still has the previous deployment.
