# Cuisine launch audit — November 1, 2026

## Decision: hold unrestricted public launch

Local functionality has substantially tested paths. This is not a certification that every button, character, recipe, device, failure mode, or production service works. A route rendering is not an end-to-end feature test.

The running website at http://localhost:19008 uses the latest build (main.80d02b1a.js). The main API at port 5556 is an older running process. macOS denies this session permission to terminate it. The user has been asked to stop that process in its original terminal. The photo-review authorization and backend shutdown changes are tested in disposable APIs but **are not active on that main process until restarted**.

## Verified in this audit

| Area | Actual evidence | Limits |
|---|---|---|
| Backend unit and rules tests | 170 passing, final run | Not external service or device tests |
| TypeScript and production web export | Both pass; main.80d02b1a.js | Export warns about bundle size (~2.24 MiB main) |
| Route view smoke tests | All 72 file routes opened at 390×844 and 1280×900; 144 checks, no initial blank views, route-error text or horizontal overflow | These checks wait for visible controls; some pages initially show loading. Dynamic routes include missing-record cases. This is not 144 complete journeys |
| Search button workflow | Typed Japan in filters, clicked Show recipes, obtained Japan heading and Miso Soup only | Catalog metadata does not independently prove origin/authenticity |
| Country directory | Country button opens directory; Republic of the Congo entry opens its explicit country scope and Poulet Moambe | Full worldwide recipe coverage is not present |
| Community UI | For you, Following, Reels, Groups, Live navigation; signed-out composer disables Post | Main feed has no public videos; no real creator media posted during this audit |
| Notifications | Signed-out page displays sign-in guidance, not failure | Signed-in behavior also covered by isolated API suites; not a live user-account browser journey |
| Photo-review UI | Public profile shows credits; no Approve controls | Backend permission activation pending restart |
| HTTP client | Success, JSON errors, malformed JSON, response/body timeout, cancellation | Disposable local HTTP server |
| Recipe storage helpers | Collections isolated by account, duplicate prevention, revoked/private creator cache protection; drafts/concurrent writes | Module tests with controlled storage |
| Pantry and groceries | Exact shortages, no active duplicates, quantity review, immutable snapshots, edited/completed row preservation | Not an inventory purchasing/reservation system |
| Kitchen sync | Eight checks pass using two simulated devices | Not a configured hosted Supabase round trip |
| PostgreSQL search migration | Unicode/creator search, indexing, combined filters, public-only RLS search, pagination | Passed in PGlite. Native initdb was blocked by sandbox shared-memory restrictions |
| Durable API | Auth sessions, spoofing/private access rejection, sessions revoked, socket handling, restart persistence; normal account cannot approve global photo | Disposable PGlite-backed HTTP API, not user records |
| HTTP platform | 33 recipe links, publication, Unicode, attribution, filters, pagination, directory, login, privacy, posts, likes, comments, private-group approval, report and delete | Disposable legacy API; durable security separately tested |
| Discovery and media | Diverse feeds, pagination, following/quick/Reels, explanations, hide/reset, auth isolation, restart; FFmpeg processing, rights gate, protected private media | Generated disposable clip, no camera/microphone or provider streaming call |
| Service status | LiveKit reports ready; GPT Realtime configured; database postgresql-local; uploads local | Configuration/health is not a two-device call or actual voice session |

Previous turn verified a real seven-day/21-meal plan, reload, and groceries for four people, and ingredient-only search for eggs. This audit adds stricter day-limit tests and source fixes; it does not claim that earlier checks were rerun as full browser journeys today.

## Fixes made during this audit

- Apply typed country/cuisine text when Show recipes is pressed; stop ignoring the text.
- Country shortcut opens the searchable directory; label Republic of the Congo explicitly and pass its country code.
- Selected days with shorter time limits are respected even if other days are flexible; prevent repeating a dish in two meal slots on the same day. Added regression tests.
- Global photo approval/rejection/replacement requires a real authenticated account on CUISINE_PHOTO_REVIEWERS; default denies everyone. Public profile now displays photo credits, not moderation controls. Removed the old global photo-offer control that would now fail authorization.
- Signed-out notifications explain sign-in requirements.
- Local preview sends no-store HTML/assets and returns 404 for missing bundles rather than HTML; this addresses observed stale-build JavaScript parse errors after rebuilding.
- Backend shuts down gracefully in both durable and legacy modes; fixed legacy test process hang.
- Updated recipe-workflow test harness to load the actual shared planner dependencies; added configurable test API port.

## Remaining launch gates

1. Restart and verify the updated main API. Until then its old photo-review action remains a known authorization gap. Do not expose that process publicly.
2. Deploy and verify the website/API over the intended public HTTPS domain, persistent database, media storage, backups and restore. Current database and uploads are local; no hosted deployment was validated.
3. Run actual camera/microphone permissions, LiveKit two-person sessions, GPT Realtime speech/mute/end behavior on intended browsers and real iOS/Android devices. No physical media was captured in this audit.
4. Account recovery, password reset, account deletion and email/OAuth lifecycle have no verified end-to-end implementation in this release. Supabase is not connected for these tests.
5. Reports currently hide content for the reporter; no verified moderator review queue/operations exists. Reviewer access for photos needs explicit setup; no public UI is provided for moderators in this change.
6. Verify recipe content, regional associations, quantities/methods, photographic match, credit and redistribution rights before promoting them as verified. Tests of metadata and arithmetic do not establish culinary authenticity or nutritional accuracy.
7. Complete stateful browser journeys for authenticated recipe creation/edit/privacy, follows, groups, uploads and live rooms against the intended hosted environment. This audit covered their isolated API behavior, not every corresponding browser control.
8. No load/capacity, penetration, assistive-technology, or app-store/device release test was completed. One web Animated native-driver fallback warning was observed during the route sweep; it is not a passed native test.

## Data and test boundaries

- Stateful API tests used disposable directories/accounts; no real account content was published or deleted.
- Browser view checks used the local app; no new real post, upload, device permission, or recipe publication was submitted.
- The earlier Miso Soup cooking session was not deliberately advanced or completed.
- The older test process on port 5580 could not be killed by this session due to macOS permissions. A fresh isolated platform suite on 5586 passed and exited; 5586 is no longer listening. The legacy process should be stopped from its original owner session. This is separate from the main 5556 API.

## Re-run commands

- npm run typecheck
- npm test --prefix backend
- node scripts/test-http.cjs
- node scripts/test-library.cjs
- node scripts/test-recipe-drafts.cjs
- node scripts/test-recipe-workflow.cjs
- node scripts/test-pantry-workflow.cjs
- node scripts/test-plan-snapshot.cjs
- node scripts/test-shopping-workflow.cjs
- node scripts/test-sync.cjs
- CUISINE_PGLITE_MODULE="$PWD/backend/node_modules/@electric-sql/pglite/dist/index.js" node scripts/test-catalog-db.cjs
- node scripts/test-database-backend.cjs
- CUISINE_TEST_PORT=5586 node scripts/test-platform.cjs
- node scripts/test-discovery.cjs
- npm run build:web

Existing Playwright files were inspected but not executed as shell browser automation; live UI checks used the approved browser tool. Old reports are not used as proof for this audit.
