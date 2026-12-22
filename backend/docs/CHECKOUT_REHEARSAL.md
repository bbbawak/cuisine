# Checkout acceptance: preview versus real placement

The public Chloe checkout currently supports discovery, menu and quote preview
only. A quote is not an order. The preview response explicitly returns
`orderPlacementEnabled: false`, and no real placement or payment route is mounted.

## Local acceptance

1. Run `cd backend && ./node_modules/.bin/mocha --require ./test/test-env.js test/mealme-checkout-preview.test.js test/checkout-rehearsal.test.js --exit`.
2. Run `npm run build:web` from the project root and then
   `CHLOE_CHROMIUM_PATH=<local Chromium> node scripts/test-mealme-quote-browser.cjs`
   with playwright-core installed. This checks the actual Dining frontend:
   required customization, address validation, edited-cart invalidation,
   expiry and invalid placement-enabled preview responses. All network is
   fixture-only; no order is dispatched.
3. The checkout rehearsal uses an explicitly simulated provider and fixture
   quote through the real preview adapter. It binds the actor, cart and address
   fingerprint, quoted total and expiration; requires explicit simulated consent;
   reserves a unique idempotency key before awaiting the adapter; returns a clearly
   simulated receipt; protects tracking and cancellation with the actor ID; and
   refuses to retry an uncertain placement with a new key. It exercises rejection,
   timeout, concurrent replay and unauthorized access. It is not mounted in the
   application and must not be treated as a live checkout or persistence test.

## Production completion requirements

A real order implementation requires a documented provider environment in which
orders cannot be fulfilled, or separate explicit authorization for an actual order.
Do not assume test funding implies no delivery. Real provider placement,
tracking and cancellation endpoints must be assessed independently, including
provider terms, failure/reconciliation semantics and cancellation eligibility.

Use a transactional persistent intent/quote/order ledger with restrictive
permissions and recovery after process restart. Bind the verified account,
quoted items/address/fulfillment, total cap and expiry to a uniquely authorized
checkout consent. Integrate secure payment authorization and wallet/spending
reconciliation, independently authorize the maximum final charge, and never
resubmit an uncertain provider order with a new idempotency key. Real order
status and cancellation only follow confirmed provider responses. The local
simulation cannot prove these requirements or authorize enabling a public
placement feature.
