# Cuisine platform audit

30 October 2026 · Source review and initial implementation

## Assessment

Cuisine has a substantial Expo application, cooking/planning logic, a shared component kit, an Express API, a worldwide dish catalog and Supabase schema. It is a promising development platform, but it is not ready for a public production launch. A claim that it exceeds Apple or Airbnb would require user research, accessibility testing, performance measurements and reliable production operation. This audit does not make that claim.

Existing project documents were treated as background claims, checked against source where possible. Existing uncommitted work was preserved. No real accounts, production records or cloud database were modified.

## Implemented in this pass

- Consolidated duplicated country grouping and cuisine interleaving into `shared/cuisine.js`, used by the API and Expo client. Added Italian, Greek and Mexican demonyms and accent normalization. Unknown cuisine names remain intact.
- Moved reduced-motion detection into `src/kit/useReduceMotion.ts`, removing the UI kit's dependency on a menu feature. Web motion preference is read during initial state, with subsequent preference changes still observed.
- Guarded search pagination against late responses after switching query, retrying or leaving the screen. Discovery requests now abort on query change, clear previous hits and check HTTP status.
- Removed the decorative gathering animation as a prerequisite to showing search results. The animation remains available for other workflows.
- Redesigned the search starting screen with an editorial title, country shortcuts and shared-dish suggestions using existing light/dark semantic tokens, typography and 44-pixel controls.
- Removed the account persistence limit that silently discarded all but 500 users. Saves use a temporary file and atomic replacement with restrictive file permissions. This is interim protection, not a substitute for a transactional database.

## Release blockers and consolidation priorities

| Priority | Evidence | Required change and completion evidence |
|---|---|---|
| P0 — Identity | Express writes accept caller-supplied `personId`; `src/lib/accounts.ts` receives an account object without a session token. Examples include group review, recipe removal and studio controls in `backend/index.js`. | Make verified Supabase identity authoritative on every API and socket write. Derive actor ID server-side. Test missing/expired tokens and cross-user actions for each resource class. Map old IDs to auth IDs with a migration ledger. |
| P0 — Data durability | Accounts/feed/groups/studio/creator content are JSON stores; `dataFile()` sends Vercel writes to `/tmp`. | Move durable records to Postgres and media to object storage. Retain offline device cache. Rehearse import on a database copy, compare counts and references, test rollback and restore. Do not delete source JSON until reconciliation succeeds. |
| P0 — Database privacy | Initial Supabase migration exposes comments, likes and ratings with unconditional SELECT policies. Recipes themselves have public/owner visibility checks. | Make child-record reads and writes inherit parent visibility. Define group/live membership visibility explicitly. Exercise anonymous, owner, permitted member and outsider access in actual database tests. |
| P0 — Account separation | `src/lib/sync.ts` uses global device keys and intentionally retains local data on sign-out; the next account can upload local state. | Namespace caches, dirty queues and clocks by authenticated user. Define guest-to-account import explicitly. Test A → logout → B on one device and sign-out during an in-flight sync. |
| P1 — Sync conflicts | Client timestamps and upsert control `kitchen_state`; local metadata uses separate read/modify/write operations. | Add server-controlled revisions, compare-and-swap or transactional conflict handling, serialized local metadata writes and deletion tombstones. Test simultaneous edits, offline deletes and clock skew. |
| P1 — Competing schemas | Normalized Supabase pantry/recipes/plans coexist with `kitchen_state` JSON and Express stores. | Publish a table of authoritative owners. Keep `kitchen_state` only as a transitional snapshot; migrate one domain at a time without dual authoritative writes. |
| P1 — Community trust | Reports are handled within feature stores; prior readiness notes identify missing review operations and media pipeline. | Add a durable moderation queue, review actions, audit trail, block enforcement and upload quotas. Preserve visibility rules across feed, search, direct links and live membership. |
| P1 — Repository hygiene | Thousands of dependency files are already tracked/changed despite ignore patterns. README describes older placeholder behavior. | Audit tracked dependencies and generated files separately; untrack only after review. Update onboarding/runbooks and establish reproducible install, typecheck, tests and bundle jobs. |

## Food dictionaries and culinary quality

Keep three distinct identities: ingredient, dish and recipe. A packaged product is a fourth record with its own external identifier. A dish may be cooked in several countries; that relationship does not prove historical origin. Preserve the current separation of USDA ingredient references from cooked-dish nutrition.

Build explicit ingredient aliases with language, preparation and form: tomato is not tomato paste; fresh leaf, dried leaf and powder need distinct quantities. Store units and conversion provenance; use ingredient-specific density for volume-to-mass conversions. Put ingredient, country, cuisine, diet and allergen vocabularies behind stable IDs rather than free-text guesses. The new shared cuisine utility consolidates current grouping only; it is not a complete ontology.

Recipe publication needs structured servings, ingredient amounts, ordered steps, active/passive timing, equipment, source attribution and editorial review state. Show generated recipes as generated drafts until reviewed. Keep culturally specific names and synonyms searchable. Allergy filtering needs conservative handling of missing ingredient information; marketing claims must not outrun validation.

## Search experience

Separate countries, dishes, ingredients, recipes and cooks in the result presentation. Prefer exact names and known aliases before fuzzy matches. Add accent-aware matching, typo tolerance, pagination and stable ranking. Expose useful filters: available pantry quantity, total elapsed time, active time, dietary restrictions and equipment. Keep generated expansion optional and clearly identified; it should not silently mix with verified catalog results.

Measure zero-result searches, selected results and time to first useful result with privacy-conscious instrumentation. Search race guards and cancellation are implemented; full relevance, taxonomy and database indexing work remains.

## Layout, colors, animation and effects

Retain Cuisine's warm ivory, forest green, terracotta and Fraunces/Figtree foundation. Consolidate repeated input rows, filter chips, recipe cards and section headings into the component kit. Extend semantic colors for destructive fills and overlays rather than adding screen-specific hex values. Audit contrast in both themes, keyboard focus, large text, screen-reader labels and touch targets.

Make the primary journey legible: discover → recipe → plan/shop → cook → review/share. Each screen should prioritize one next action. Keep cooking controls large and stable, retain step progress and make timers recoverable after interruption. Community should support cooking outcomes with shared recipes and useful feedback.

Use short press feedback and restrained entrances. Motion must respect reduced-motion settings and never delay ready content. Avoid blanket parallax, autoplay and confetti. Test narrow phones, desktop, keyboard navigation and actual iOS/Android devices before visual sign-off.

## Delivery sequence

1. Identity and privacy: verified API identity, account-isolated caches and database policy tests.
2. Durable foundation: entity ownership, migration tooling, transactional writes, object storage and backup restore rehearsal.
3. Culinary/search foundation: stable dictionaries, recipe provenance, normalized search and relevance fixtures.
4. Complete primary workflows: consistent loading/error/empty states, offline recovery and mobile accessibility.
5. Community and release operations: moderation, media processing, observability, performance budgets and staged rollout.

Each milestone needs demonstrated acceptance evidence. These are remaining engineering tasks, not completed work.

## Validation

- TypeScript passed before changes and after all implementation changes.
- Backend suite: 106 tests passed, including the new account persistence regression.
- Added phone/desktop search browser tests. Automated execution was blocked by Chrome aborting at startup in this environment, so these are not reported as passing.
- In-app browser fallback visibly verified the updated search page, the Cameroon shortcut returning catalog dishes and Clear search restoring the discovery screen. Desktop visual layout inspected. Mobile/native behavior and full end-to-end journeys remain unverified.
- No cloud migration, production deployment, paid AI request or destructive data cleanup performed.
