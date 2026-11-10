# Global food engine — local implementation evidence

The bundled catalog has 272 canonical dishes, associations to 193 country codes, and 89 bundled recipes. These are three different counts. Country association does not establish country-specific recipe availability, comprehensive coverage, or cultural verification. The Gambia has 13 dish associations after adding 10 dish records and adding a documented Gambian association to the existing Yassa record.

| Change | Evidence |
| --- | --- |
| Added Gambian aliases and dish provenance | The FAO-hosted [Food Composition Table](https://www.fao.org/fileadmin/templates/food_composition/documents/pdf/Gambia04082011.pdf), [Gambian dietary guidelines](https://moh.gov.gm/wp-content/uploads/2026/01/Final-Gambia-Food-Based-Dietary-Guidelines-2023-final.pdf), [Access Gambia](https://accessgambia.com/information/food-recipes.html), and [Visit The Gambia](https://visitthegambia.com/?page_id=3493). Provenance is stored on dish records and returned on the canonical dish API. |
| Country search no longer advertises out-of-country recipes for shared dishes | Regression checks cover Gambian browse pagination, Cameroon Jollof, and the availability of a linked Nigerian recipe in its own region. Missing recipes remain missing. |
| Improved local typo and prefix handling | Shared edit distance counts adjacent letter swaps as one error. Generated recipe titles no longer train the local spelling vocabulary. Offline country preview recognizes phrases such as “food from Gambia”. |
| Ranked direct dish matches ahead of translated fallbacks | Regression checks cover arroz and retain a varied rice preview that includes Paella, Biryani, and Nasi goreng. |

No new recipes, authenticity claims, images, schema changes, or provider calls were made. The existing local index loads bundled dishes on API startup; the already running API on port 5556 was not restarted.

Still open: approved automated source adapters and durable ingestion worker; per-source licensing and review queue; multilingual and regional coverage; sustained relevance validation; provider-backed generation, cost and constraint evaluation. Proposed order: build a reviewer-approved source manifest and import fixtures first, then add retryable background jobs and candidate review, then expand country by country and compare before/after on the same judged corpus.

Country-only discovery now pages canonical dishes and unlinked published recipes in SQL. The isolated regression fixture adds 1,005 synthetic Gambian dish rows temporarily, checks two pages beyond the former cap, and deletes the fixtures. These synthetic rows do not count toward catalog coverage.
