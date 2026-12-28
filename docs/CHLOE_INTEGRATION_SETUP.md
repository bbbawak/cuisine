# Chloe: settings and connected services

Settings live in Vercel (hosted) or in `backend/.env` (local, ignored by git). Never put a key in git, and never prefix a secret with `EXPO_PUBLIC_`. `npm run check:env` lists which settings are present, never their values.

| Service | Settings | Without it |
|---|---|---|
| Database | `DATABASE_URL` | Required in production. Local runs use a file database. |
| Conversation and live voice | `OPENAI_API_KEY` | Fixed requests still work. Open questions and live voice don't. |
| Spoken replies | `ELEVENLABS_API_KEY`, `ELEVENLABS_VOICE_ID` | Text replies only. |
| Kroger prices and cart | `KROGER_CLIENT_ID`, `KROGER_CLIENT_SECRET`, `KROGER_REDIRECT_URI` | Chloe says prices are unavailable. |
| MealMe search | `MEALME_API_KEY`, `MEALME_DISCOVERY_ENABLED=1`, `MEALME_DISCOVERY_API=v2` | Store search is off. |
| MealMe quotes | The three above, plus `MEALME_CHECKOUT_PREVIEW_ENABLED=1` | No delivery prices. |
| MealMe order updates | `MEALME_WEBHOOK_SECRET` | Update messages are refused. |
| Restaurant search | `GOOGLE_PLACES_API_KEY` | Live restaurant search is unavailable. |

## Ordering stays off

`CHLOE_ORDERS_ENABLED` must stay unset. Even when it is `1`, the server refuses every order because no payment provider is connected. `npm run check:env` fails if it is set.

Before turning it on:

1. Connect a payment provider with `authorize`, `capture`, `release` and `refund`. Each call takes a `key`, and the same key must never charge or refund twice. `authorize` throws an error with `declined: true` for a declined card. `release` must also work from `authorizeKey` alone, for a payment whose answer was lost. Pass it as `payments` where `backend/index.js` creates the ledger.
2. Build the screen that shows the merchant, items, fees, total, address and changes, and sends the approval.
3. Get explicit approval for one real, paid test order. MealMe has no sandbox.
4. Add the update address `https://<site>/api/webhooks/mealme` in MealMe and save its signing secret. Confirm that a signed message passes on Vercel.

## How an order moves

`DRAFT → QUOTE_READY → AWAITING_APPROVAL → APPROVED → SUBMITTING → CONFIRMED`

- The server gets the price itself. A new price clears the approval and lists what changed.
- Approval must repeat the exact fingerprint and total that were shown.
- An unclear answer becomes `RECONCILIATION_REQUIRED`. The server looks up the original request and never sends it again.
- A refusal is `FAILED`. A cancellation after sending is `CANCEL_PENDING` until the store confirms `CANCELLED`.
