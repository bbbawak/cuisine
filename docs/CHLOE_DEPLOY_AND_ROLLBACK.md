# Releasing and undoing a release

## Before

1. `npm run test:all`, `npm run typecheck`, `npm run test:design` and `npm run build:web` pass, or each failure is accepted in writing.
2. `npm run report:chloe` is current for the commit being released.
3. `npm run check:env` passes with the hosted settings. `CHLOE_ORDERS_ENABLED` is not set.
4. Someone with authority approves the release.

This release adds no database migration. Orders use the existing `cuisine_documents` table.

## Release

1. Push the branch and merge it after review. Open the Vercel preview and check Home, a recipe, and Chloe.
2. Note the current production deployment in Vercel. It is the version to go back to.
3. Promote the reviewed build.
4. Check the live site: `/api/system/health` answers, `/api/orders` answers 401 when signed out, search works, and Chloe answers "Where is my order?".
5. Watch the Vercel error log for 30 minutes.

## Undo

1. In Vercel, promote the deployment noted in step 2. No database change needs undoing.
2. If only MealMe misbehaves, set `MEALME_DISCOVERY_ENABLED` and `MEALME_CHECKOUT_PREVIEW_ENABLED` to `0` and redeploy.
3. If ordering is ever live, unset `CHLOE_ORDERS_ENABLED` first. Never resend an order marked `RECONCILIATION_REQUIRED`; refresh it so the server finds the original.

Restoring the production database from a backup has not been rehearsed.
