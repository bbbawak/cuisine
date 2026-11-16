# Test matrix for this pass

| ID | Check | Result |
|---|---|---|
| A1 | 34 named searches on local API 5577 | Recorded in `BASELINE.md`. Four dishes have no recipe id. One descriptive query missed Githeri |
| A2 | `matchDishes('koki corn')` is only Koki corn | Pass in `backend/test/discover.test.js` |
| A3 | `exactDishes('kenyan beans and maize')` is Githeri | Pass in the same file |
| A4 | Pantry sentence and a four-food list | Pass in `backend/test/cooking-intent.test.js`. 16 tests passed in the two files |
| A5 | Grocery confirm on Dempetengo | Pass in the local browser. Production not repeated |
| A6 | 2,000-query benchmark | Not tested |
| A7 | 500-recipe review, 300-image review, Studio export, load test | Not tested |
