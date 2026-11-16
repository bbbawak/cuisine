# Defect register

Checked 11 Nov 2026 against local preview `http://127.0.0.1:19006` (API `127.0.0.1:5577`) and production `https://chefbuddy-gamma.vercel.app` deployment `chefbuddy-b36yxcb2j`.

| ID | Sev | What failed | Evidence | Fix | Retest |
|---|---|---|---|---|---|
| D1 | P1 | `kenyan beans and maize` returned no dish | Local `GET /api/search/dishes`, total 0 | Alias added on Githeri in `shared/world.js` | Unit test passes. The running API and web bundle were not restarted. Browser not retested. |
| D2 | P1 | `koki corn` also matched bean Ekoki in `matchDishes` | Node call returned both names. The dish API already returned only Koki corn | An exact dish name now wins | `backend/test/discover.test.js` passes. Browser not retested. |
| D3 | P1 | `What can I make with my pantry?` was not a pantry search | `interpretCookingRequest` returned a food named `my pantry?` | Pantry wording now includes “with my pantry” | `backend/test/cooking-intent.test.js` passes. Browser not retested. |
| D4 | P2 | `rice eggs tomatoes onion` was treated as a dish title | Same interpreter set `dish` to the whole string | Three or more plain foods become ingredients | Same test file passes. Browser not retested. |
| D5 | P1 | Feijoada, Moqueca, Ceviche, and Fufu open with no stored recipe | Local dish search: recipe id empty | Not fixed | Not retested |
| D6 | P2 | Miso ramen has no photograph | Earlier local recipe page. Search still returns `recipe-4c36e88fb7ff744094333a2f` | Not fixed. The shoyu photograph is not reused | Not retested |
| D7 | P2 | A previous pass said the grocery list stayed empty | This pass: Dempetengo, Add 3 to my list, then Shopping list showed rice | No code change. The confirmed sheet writes the list | Local preview, one signed-out browser. Production not repeated |
| D8 | P1 | The disk is full, so the running app cannot load the search fixes | `df` showed about 148–212 MB free on a 460 GB volume | Expo cache and two old benchmark folders were removed. The local database was kept | A web rebuild was not started |

Studio export, a 2,000-query benchmark, 500-recipe review, 300-image review, 12 new accounts, and a load test were not run.
