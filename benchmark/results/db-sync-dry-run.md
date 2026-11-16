# Production database sync: dry run

Generated 2026-11-16T04:36:21.844Z by scripts/db-sync-dry-run.mjs. **Nothing was written.** It read this checkout and `https://chefbuddy-gamma.vercel.app/api/recipes` (the database's own listing, without the bundled merge). No credentials were read or used.

Sync version in code: `curated-2026-11-11`. The sync does not run on Vercel for recipes. It runs when `backend/index.js` starts outside Vercel with `DATABASE_URL` set.

## What it would do to recipes
| Action | Count | Notes |
|---|---:|---|
| Insert (id not in the database listing) | 113 | 113 as source `catalog`, 0 as source `generated` |
| Update (id present, content differs by title, ingredients or steps) | 23 | the write only happens when the stored content hash differs |
| Unchanged (same title, ingredients and steps) | 290 | |
| Delete | 0 | the recipe sync has no delete statement; `removeRecipe` only touches `community` rows and is not called |
| Live-only, not in the sync (kept) | 22 | by source: {"generated":22} |

Plan size: 725 writes from 426 distinct ids (meal 2, shipped 19, holiday 299, catalog 405). Database listing: 335 recipes.

### Inserts
- hol-pumpkin-cheesecake — Pumpkin Cheesecake (catalog)
- hol-chess-pie — Chess Pie (catalog)
- hol-pumpkin-roll — Pumpkin Roll (catalog)
- hol-squash-casserole — Southern Squash Casserole (catalog)
- hol-creamed-pearl-onions — Creamed Pearl Onions (catalog)
- hol-succotash — Succotash (catalog)
- hol-ambrosia — Ambrosia Salad (catalog)
- hol-stuffed-mushrooms — Stuffed Mushrooms (catalog)
- hol-cheese-ball — Cheddar Pecan Cheese Ball (catalog)
- hol-turkey-pot-pie — Leftover Turkey Pot Pie (catalog)
- hol-turkey-soup — Leftover Turkey Noodle Soup (catalog)
- hol-potato-kugel — Potato Kugel (catalog)
- hol-matzo-brei — Matzo Brei (catalog)
- hol-tzimmes — Carrot and Sweet Potato Tzimmes (catalog)
- hol-flourless-chocolate-cake — Flourless Chocolate Cake (catalog)
- hol-coconut-macaroons — Coconut Macaroons (catalog)
- hol-noodle-kugel — Sweet Noodle Kugel (catalog)
- hol-cheese-blintzes — Cheese Blintzes (catalog)
- hol-onion-pakoras — Onion Pakoras (catalog)
- hol-coconut-ladoo — Coconut Ladoo (catalog)
- hol-paneer-butter-masala — Paneer Butter Masala (catalog)
- hol-puri — Puri (catalog)
- hol-lamb-kofta — Lamb Kofta Kebabs (catalog)
- hol-maamoul — Date Maamoul (catalog)
- hol-chicken-korma — Chicken Korma (catalog)
- hol-hong-shao-rou — Red-Braised Pork Belly (catalog)
- hol-tangyuan — Tangyuan (Sweet Sesame Rice Balls) (catalog)
- hol-thit-kho — Caramelized Pork and Eggs (Thịt Kho Trứng) (catalog)
- hol-mahi — Pan-Fried Fish for Sabzi Polo (Mahi) (catalog)
- hol-ash-reshteh — Ash Reshteh (catalog)
- hol-soft-pretzels — Soft Pretzels (catalog)
- hol-obatzda — Obatzda (Bavarian Cheese Spread) (catalog)
- hol-german-potato-salad — German Potato Salad (catalog)
- hol-rotkohl — Braised Red Cabbage (Rotkohl) (catalog)
- hol-grilled-ribeye — Grilled Ribeye Steaks (catalog)
- hol-arroz-rojo — Mexican Red Rice (Arroz Rojo) (catalog)
- hol-refried-beans — Refried Beans (catalog)
- hol-enchiladas-rojas — Chicken Enchiladas Rojas (catalog)
- hol-shepherds-pie — Shepherd's Pie (catalog)
- hol-lava-cakes — Chocolate Lava Cakes (catalog)
- ... and 73 more

### Updates
- recipe-42efed58bc4d63f72b2521f1 — Gambian Tapalapa Bread (generated)
- recipe-1979a7c275cde77cadbceaab — Gambian Chicken Yassa (generated)
- hol-grilled-bbq-chicken — Grilled BBQ Chicken (catalog)
- hol-stuffed-acorn-squash — Stuffed Acorn Squash (catalog)
- hol-pumpkin-bread — Pumpkin Bread (catalog)
- hol-loaded-mashed-potatoes — Loaded Mashed Potatoes (catalog)
- hol-cranberry-walnut-bread — Cranberry Walnut Bread (catalog)
- hol-honey-butter — Honey Butter (catalog)
- hol-maple-butter — Maple Butter (catalog)
- soup-joumou — Soup Joumou (catalog)
- waakye — Waakye (catalog)
- groundnut — Groundnut Soup (catalog)
- moambe — Poulet Moambe (catalog)
- padthai — Pad Thai (catalog)
- tacos — Black Bean Tacos (catalog)
- aglio — Spaghetti Aglio e Olio (catalog)
- miso — Miso Soup (catalog)
- shakshuka — Two-ingredient tomato eggs, inspired by shakshuka (catalog)
- tagine — Chicken Tagine (catalog)
- cornchaff — Corn Chaff (catalog)
- katikati — Kati Kati (catalog)
- akara — Akara (catalog)
- puffpuff — Puff-Puff (catalog)

### Source changes the upsert would make
The upsert sets `source` to the incoming value. The database lists {"catalog":34,"generated":301} by source. The holiday recipes are in `data.js` as `catalog` and are also written first as `generated`; the later `catalog` write wins, so rows that are `generated` today would be relabelled `catalog`. That changes how they are labelled and counted, so it needs a decision. 258 existing row(s) would change source:
- hol-roast-turkey — Roast Turkey: generated -> catalog
- hol-bread-stuffing — Bread Stuffing: generated -> catalog
- hol-turkey-gravy — Turkey Gravy: generated -> catalog
- hol-mashed-potatoes — Mashed Potatoes: generated -> catalog
- hol-cranberry-sauce — Cranberry Sauce: generated -> catalog
- hol-green-bean-casserole — Green Bean Casserole: generated -> catalog
- hol-sweet-potato-casserole — Sweet Potato Casserole: generated -> catalog
- hol-dinner-rolls — Dinner Rolls: generated -> catalog
- hol-pumpkin-pie — Pumpkin Pie: generated -> catalog
- hol-pecan-pie — Pecan Pie: generated -> catalog
- hol-brussels-sprouts — Roasted Brussels Sprouts: generated -> catalog
- hol-cornbread — Cornbread: generated -> catalog
- hol-apple-pie — Apple Pie: generated -> catalog
- hol-glazed-ham — Glazed Ham: generated -> catalog
- hol-roast-potatoes — Roast Potatoes: generated -> catalog
- hol-pigs-in-blankets — Pigs in Blankets: generated -> catalog
- hol-yorkshire-pudding — Yorkshire Pudding: generated -> catalog
- hol-mince-pies — Mince Pies: generated -> catalog
- hol-christmas-pudding — Christmas Pudding: generated -> catalog
- hol-roast-lamb — Roast Lamb: generated -> catalog
- hol-hot-cross-buns — Hot Cross Buns: generated -> catalog
- hol-deviled-eggs — Deviled Eggs: generated -> catalog
- hol-harira — Harira: generated -> catalog
- hol-fattoush — Fattoush: generated -> catalog
- hol-stuffed-dates — Stuffed Dates: generated -> catalog
- ... and 233 more

## Duplicate handling
- Same id written more than once inside the plan: 299. The later write wins; the counts above use the final write per id. The first write of each pair is as `generated`, the later one as `catalog`.
  - hol-roast-turkey: generated/Roast Turkey then catalog/Roast Turkey
  - hol-bread-stuffing: generated/Bread Stuffing then catalog/Bread Stuffing
  - hol-turkey-gravy: generated/Turkey Gravy then catalog/Turkey Gravy
  - hol-mashed-potatoes: generated/Mashed Potatoes then catalog/Mashed Potatoes
  - hol-cranberry-sauce: generated/Cranberry Sauce then catalog/Cranberry Sauce
  - hol-green-bean-casserole: generated/Green Bean Casserole then catalog/Green Bean Casserole
  - hol-sweet-potato-casserole: generated/Sweet Potato Casserole then catalog/Sweet Potato Casserole
  - hol-dinner-rolls: generated/Dinner Rolls then catalog/Dinner Rolls
  - hol-pumpkin-pie: generated/Pumpkin Pie then catalog/Pumpkin Pie
  - hol-pecan-pie: generated/Pecan Pie then catalog/Pecan Pie
  - hol-brussels-sprouts: generated/Roasted Brussels Sprouts then catalog/Roasted Brussels Sprouts
  - hol-cornbread: generated/Cornbread then catalog/Cornbread
  - hol-apple-pie: generated/Apple Pie then catalog/Apple Pie
  - hol-glazed-ham: generated/Glazed Ham then catalog/Glazed Ham
  - hol-roast-potatoes: generated/Roast Potatoes then catalog/Roast Potatoes
  - hol-pigs-in-blankets: generated/Pigs in Blankets then catalog/Pigs in Blankets
  - hol-yorkshire-pudding: generated/Yorkshire Pudding then catalog/Yorkshire Pudding
  - hol-mince-pies: generated/Mince Pies then catalog/Mince Pies
  - hol-christmas-pudding: generated/Christmas Pudding then catalog/Christmas Pudding
  - hol-roast-lamb: generated/Roast Lamb then catalog/Roast Lamb
  - hol-hot-cross-buns: generated/Hot Cross Buns then catalog/Hot Cross Buns
  - hol-deviled-eggs: generated/Deviled Eggs then catalog/Deviled Eggs
  - hol-harira: generated/Harira then catalog/Harira
  - hol-fattoush: generated/Fattoush then catalog/Fattoush
  - hol-stuffed-dates: generated/Stuffed Dates then catalog/Stuffed Dates
- ... and 274 more
- Same title under different ids inside the plan: ful medames x2; chana masala x2.
- A plan recipe with the same title as a live-only recipe under another id (would show twice after the sync): 1.
  - "Pepper Soup": plan id hol-pepper-soup vs live pepper-soup
- Decision needed for each collision: keep both, or mark the live-only one with `duplicateOf` (a metadata change, not a delete). This script does not make that choice.

## Deletes outside recipes (cannot be counted from the public API)
- `putIngredients` runs `delete from cuisine_ingredients where id not in (shipped ids)`. Any ingredient row the shipped list lacks would be removed.
- `putIngredientCatalog` clears and refills `cuisine_ingredient_aliases`, `cuisine_ingredient_cuisines` and `cuisine_ingredient_nutrition`.
- Row counts for those tables need a read-only database query by someone with access. Ask for that before approving.

## Not in this sync
- The Cameroon research collection (59 of 975 records). Records in the plan whose id or source names it: 0. It is not one of the four recipe sources above and no code path loads it into the database.
- Anything in `backend/generated-recipes.json`, community or creator recipes, accounts, sessions, saves or video: not touched.
- Rows the API does not list (unpublished or private) are not visible to this report.

## Rollback
1. Before the run: take a full snapshot (provider point-in-time restore or branch, or `pg_dump` of `cuisine_recipes`, `cuisine_recipe_facets`, `cuisine_recipe_dishes`, `cuisine_dishes`, `cuisine_ingredients`, `cuisine_ingredient_*`, `cuisine_facets` and `cuisine_metadata`). Record the current value: `select value from cuisine_metadata where key='catalog_sync_version'`.
2. Run on a copy first (a restored branch), then repeat this report against the copy and compare the counts.
3. To undo: restore those tables from the snapshot inside one transaction, then set `catalog_sync_version` back to the recorded value (or delete the row so the next start re-syncs).
4. Rebuild the search index after a restore (`ensureSearch` runs on the next start of `backend/index.js`).
5. Code rollback is separate: `vercel rollback` to the previous deployment. The database restore does not depend on it.
6. Do not start `backend/index.js` with `DATABASE_URL` set for any other reason until the sync is decided: the first block rewrites the meal, shipped and holiday recipes on every start.

## Limits
- Compared by title, ingredient and step text, not by the database's content hash (the server also normalizes records through `present()` before writing), so "update" may be over- or under-counted.
- The listing is what the API returns as published; the true table can hold more.
- Approval is needed before any write.
