# Cuisine premium experience V5 — November 12, 2026

## Scope and truthful status

Built from the provided `cuisine-source.zip`, layered with previous first-pass, V2 and V4 source overlays. This is a local source update, not a GitHub commit, production deploy, browser proof, or Figma project. Existing app data and services were not changed.

## Implemented

1. **Home search first**: the working HomeSearch appears before the visual hero on all viewports. Previously the tall hero could push search below the first screen on phones. Exactly one HomeSearch is rendered.
2. **Calmer hero**: reduced mobile minimum hero height from 310 to 260 logical pixels and desktop from 340 to 310; existing image and voice entry remain.
3. **Consistent photo placeholders**: shared DishPhoto fallback uses three subtly different warm-ivory / forest-olive palettes instead of unrelated blue/pink/yellow plates.
4. **Recoverable compact recipe card images**: shared `kit/Card.tsx` displays a readable plate fallback if a remote image fails, and retries display when the image URL changes. It never hides recipe title or metadata.
5. **Motion polish**: reduced Rise entrance duration to 260 ms, capped stagger at 4 steps of 45 ms, reduced translation distance, and uses native transform/opacity driver. Press animations use the native driver and respect reduced-motion preference.
6. **Calm hover behavior**: recipe card hover displacement 3px instead of 8px, image zoom 1.025 instead of 1.06, and transition 220ms instead of 460ms. Existing reduced-motion guard remains.
7. **Accessible recoverable empty state**: shared Status supports retry on empty state when supplied and ensures readable space around the feedback.
8. **Navigation legibility**: mobile tab labels now 11/12px instead of 10/11px; retains five-tab first-pass navigation and all existing routes.
9. **Community regression suite**: included six-persona isolated in-memory tests from earlier QA, which exercise privacy, reactions, reporting, moderation ownership, video privacy, and duplicate-safe publishing.

## Tests executed

- `node scripts/test-premium-shell.cjs`: PASS (source structure assertions)
- `node scripts/test-premium-regressions.cjs`: PASS (source structure and parse assertions)
- `node scripts/test-premium-experience.cjs`: PASS (6 TS/TSX parses and targeted UX invariants)
- `node --import ./scripts/test-node-globals.mjs --test backend/test/catalog-search.test.js backend/test/card-photo.test.js`: **20 pass, 0 fail**. Legacy Mocha suites are adapted to Node's test runner because Mocha dependencies were not bundled.
- `node --test backend/test/community-multi-persona.node.mjs`: **6 pass, 0 fail**, in-memory identities only.

## Blocking / unverified

- **Live browser QA:** not run or established in this package; do not claim actual 390px/1280px rendered alignment passes.
- **Full native/web build:** Expo/React Native npm dependencies not included in user ZIP; transpile and source-level assertions are not a full typecheck.
- **Account workflows:** no real accounts created; Supabase RLS, second-user privacy, sign-in restoration, notification, and Studio publication require isolated staging and authorized test identities.
- **Image accuracy:** the reference photo catalog was not visually audited image-by-image; these changes ensure graceful failure, not dish-specific image fidelity.
- **Recipe search gaps:** broad vegetarian dinner results, ingredient classifications, and holiday catalog coverage still require comprehensive live verification and content fixes.
- **Studio AI editing:** no new video intelligence or model provider integration was added. Real-device capture, save, export, and publish remain release gates.
- **Motion rendering:** useReduceMotion is present but real-device reduced-motion settings and frame-rate profiling have not been tested.

## Release decision

**HOLD — not production-verified.** Do not deploy these changes to production without a browser/device acceptance pass and a staging rollback plan.

## Merge / application instructions

1. Extract the compact patch into a clean checkout of Cuisine at its root; it contains only changed files and test documents.
2. Review the diff. Do not replace the live app directly.
3. Install dependencies in a controlled environment and run `npm run typecheck` plus focused tests.
4. Run the complete F1–F17, S1–S32, D1–D10 and multi-account acceptance journeys in a reachable staging site at 390px and 1280px. Resolve navigation choice (5 minimalist tabs vs 6 specified in the later completion checklist) before calling navigation complete.
5. Only release after defects are addressed and real browser evidence is captured.
