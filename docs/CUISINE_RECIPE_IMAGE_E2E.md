# Recipe and image end-to-end test

Command: `node scripts/image-e2e.mjs`. Result: **47 passed, 0 failed, 0 paid requests**, run on 13 November 2026. Screenshots and the full JSON record are in `docs/image-evidence/`.

## What it proves, and what it doesn't

The script runs the real app — its API, database, web build and image pipeline — in an isolated copy, on four dishes: Nigerian Jollof Rice, Cameroonian Ndolé, Roast Turkey and Stuffed Acorn Squash.

The paid image service is replaced by a stand-in that draws a labelled test card. So the test proves that a picture is:

- saved and kept back until it is approved;
- shown everywhere once it is approved;
- still there after a restart;
- reversible with a rollback.

It does **not** prove that a real generated picture looks good or matches its dish. That needs an authorized paid sample and a human review.

## Steps and results

1. A reviewer account is registered in the isolated app.
2. The four recipes are queued, and the queue run makes a candidate for each. None is published.
3. Before approval, each recipe still shows its earlier picture in the browser.
4. The reviewer sees the four records awaiting review. A visitor without the reviewer role is refused. Paid generation is refused while the server switch is off.
5. Approval with an incomplete checklist is refused and changes nothing a cook sees. Approval with every item ticked publishes the picture.
6. For each dish:
   - the API serves the published picture as a 1280 px WebP;
   - it is labelled AI-generated, with its model, prompt version `cuisine-editorial-v4` and three widths;
   - the same picture appears in search results;
   - it renders in the browser at 390 px and 1440 px.
7. **Stuffed Acorn Squash:** from the recipe page, Start cooking opens Cooking Mode at "Step 1 of 3", which says the first bake part-cooks the squash. Step 3 says to fill each half with a quarter of the filling. The recipe served is prep 20 min and cook 40 min. Screenshot: `acorn-squash-cooking-step3.png`.
8. Ndolé still shows its published picture after the app restarts.
9. Rollback needs a reason, then returns Roast Turkey to its earlier picture in the browser.
10. A page view of a recipe with no picture queues it and spends nothing.

## Separate checks

- **Licensed photographs** (unit tests in `backend/test/image-pipeline.test.js`):
  - A freely licensed photo is put up for review at no cost and is not shown before approval.
  - It can't be approved until its licence is confirmed.
  - Once published, it shows its credit, not an AI label.
  - A photo with no credit is never used.
- **Servings 1, 2, 4 and 12** for Stuffed Acorn Squash: see `docs/CUISINE_RECIPE_VALIDATION_RESULTS.md`.
