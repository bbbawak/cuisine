# Chloe Spatial: live commerce and interface changes

Market and Dining no longer display a mock catalog, simulated prices, delivery fees, taxes, or simulated order receipts. Market calls the existing Instacart retailer-discovery and Kroger location-pricing routes. Dining calls Google Places; each returned restaurant links to its own Maps listing. Both screens provide Maps as an independent search option.

Market supports real user-created grocery lists, saved to the existing kitchen store, and reuses GroceryCheckout for Kroger OAuth cart review, Instacart list handoff or copy-and-open retailer links. Checkout and payment happen at the retailer. No unsupported price comparisons, availability, tracking or order confirmations are presented.

Server-only configuration: `KROGER_CLIENT_ID`, `KROGER_CLIENT_SECRET`, `KROGER_REDIRECT_URI`, `INSTACART_API_KEY` (and optional `INSTACART_RETAILERS_API_KEY`), `GOOGLE_PLACES_API_KEY`. Provider keys must be authorized and configured on the server. MealMe is not connected. Its old deterministic adapter is retained solely for development tests, not used by the user-facing screens. OpenAI and LiveKit require separately configured credentials.

Home, navigation, assistant animation and community room links use the Spatial design. The assistant opens the live-commerce routes instead of describing a sample catalog. This branch still has pre-existing missing assistant modules and incompatible types. Do not deploy as complete until these are restored and the full web/native builds and end-to-end tests pass.
