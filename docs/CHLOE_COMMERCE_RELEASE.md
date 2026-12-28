# Chloe commerce release gates

The current MealMe v2 API is documented at https://platform.mealme.ai/docs.
Account status is free. Store search, menu and quotes are free only until the first confirmed order, then may consume credits. Chloe checks the account free-usage flag before every optional lookup and applies per-user and global limits.

## Implemented
- Signed-in shared grocery lists with opaque invitations, a 20-member limit, owner invitation closure and revision checking. Shared list membership is checked in each database query.
- Pickup and delivery forwarded to live store discovery. For v2 menu discovery, the returned area coordinates are forwarded with fulfillment and ZIP.
- Feature-gated menu and quote API, limited to clearly priced items in the UI without customization groups. The quote explicitly sends the shopper-entered recipient and address and never places a real order.

## Required before enabling real checkout
1. Configure a server-only authorized MealMe key in protected Preview. Verify GET /api/v2/account and confirm free lookup entitlement. Never put the key in source or client code. Enable MEALME_DISCOVERY_ENABLED and MEALME_CHECKOUT_PREVIEW_ENABLED only for controlled testing after this check.
2. Validate store search, GET /api/v2/restaurants/{restaurantId}/menu, required and nested option groups, and POST /api/v2/orders/quote with provider-authorized fixtures. No real payments/orders in test.
3. Integrate a customer payment authorization that is independently verified by the backend. A signed-in user must never be allowed to charge the MealMe developer wallet directly. Bind a stored quote to the authenticated shopper, verified funds, expiry, recipient, fulfillment, exact approved total and a persisted idempotency key.
4. Only after explicit purchaser confirmation and verified payment, POST /api/v2/orders with quoteId, confirmRealOrder=true and maxTotalCents; persist the provider order ID. On ambiguous outcome, reconcile with GET /api/v2/orders/by-key using the same key, never blindly retry. The server part is built (`backend/order-ledger.js`) and refuses every submission until a payment provider is connected. See [settings](CHLOE_INTEGRATION_SETUP.md).
5. Verify two real staging test accounts can join, edit and reject stale updates in the actual database. Verify native and web shared list UI, and staging authentication.
6. Require green full CI, protected Vercel Preview, verified provider access and secured production credentials before merging/promoting. No real food purchases during release testing.
