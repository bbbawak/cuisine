# Chloe commerce and spatial UI — verification

Base: `61ca4a1c` (cursor/cuisine-companion-first-journey-38ae).
This is a development branch, not a release.

## Scope
- Reconciles the saved shopping/dining patch against the current source.
- Restaurant discovery screen and voice intent with cuisine/area; explicit links to external services.
- Instacart nearby-retailer discovery, pickup/delivery preference and Kroger review ZIP.
- Explicit opt-in MealMe-shaped mock price comparison and checkout (one demo retail package per line; unlisted groceries remain unpriced). No real transaction, charge, API call or reservation is created.
- Chloe state-responsive sphere built with existing Animated and Expo LinearGradient; honors reduced motion. No Skia dependency upgrade.
- Home entry points for Chloe, shopping, dining and cook together.

Set backend `MEALME_MODE=mock` to activate the sandbox. Leave it unset to disable the simulation. For live provider lookups configure the relevant retailer or Places API key on the backend. No key is required for the simulation.

## Evidence
- Focused Mocha tests: 16 passing (shopping discovery, restaurant search, grocery-order honesty and mock commerce).
- Full TypeScript check: failed (203 errors on current implementation, including pre-existing missing modules and method/type mismatches). The base's ChloeMode imports absent shared/family-recipe-capture.js, shared/chloe-everyday.js and others; DestinationHeading is absent although imported by existing cookbook and studio screens.
- Full backend suite: failed to load missing shared/chloe-photo-intent.js (already imported by base backend/index.js).
- Web export: failed resolving pre-existing missing src/kit/DestinationHeading.
- Playwright journeys, device layouts, live OpenAI/LiveKit/Supabase, and production deployment remain unverified. Do not merge/deploy this branch until the missing baseline source is restored, application checks pass and end-to-end validation completes.
