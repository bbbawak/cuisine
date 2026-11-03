# Cuisine database activation

The updated Express API runs on port 5556 (`npm run backend`). The web preview points to that API. The protected legacy process on 5555 remains separate.

## Active local storage

`backend/database.js` uses persistent PGlite PostgreSQL under `backend/.runtime/database`. Runtime tables live in the private `cuisine_runtime` schema, with PUBLIC schema/table access revoked. A writer lease prevents two API instances from opening the same state. Existing JSON stores were backed up with byte counts and SHA-256 manifests under the ignored `backend/.backups` directory and imported once. The import preserves legacy recipe IDs, account IDs, publication settings, and guest ownership. Do not reassign the private guest recipe to the registered account.

Recipes use indexed rows, full-text search, arbitrary classifications, ingredients, dietary/meal/skill/time filters, and cursor pagination. Directory entries require published recipes. Discovery rotates across the available broad regions. Publication does not imply independent culinary verification or worldwide content completeness.

Accounts, sessions, feed, groups, and other legacy domains are persisted durably. Some of those domains still use JSONB documents and a single writer; they are not yet designed for multiple API replicas. Personal device collections are not automatically cloud-synced by this change.

## Authentication and media

Writes require an opaque account session; only session hashes are stored. Caller-supplied person IDs cannot impersonate another account. Private recipes and posts remain excluded from public search. Private video playback uses scoped, expiring tickets and access checks. Logout revokes the session and disconnects its live connections. Both HTTP and socket assistant requests enforce account/global usage limits. Existing cached profiles must sign in once using their existing account.

The existing backend OpenAI key is reused without copying it into the browser. A controlled SDK check succeeded; no private recipe content was used.

## Hosted database connection

The user chose an existing hosted database. Its provider/project URL has not yet been supplied, and no DATABASE_URL is configured. No hosted database has been changed or connected.

The adapter supports PostgreSQL through `pg` with remote TLS certificate verification. Before activating DATABASE_URL, inspect the selected project's schema, access policies, backup/recovery, and existing application data. Import the current runtime database, including current account/session/media metadata, rather than reimporting a stale JSON snapshot. Keep guest identities intact. Use private backend configuration for credentials; never put connection strings in EXPO_PUBLIC variables or chat.

The older `supabase/migrations/20261030000000_global_catalog_search.sql` is a separately tested proposal for the app's older Supabase schema. It is not the active runtime schema and must not be applied blindly to the selected project. Its UUID identity assumptions differ from this runtime's preserved text IDs.

## Validation and limits

`npm run test:database-backend` runs the actual Express API against disposable persistent PostgreSQL storage and verifies restart durability, authentication, private access, publication, Unicode search, combined filters, pagination, balanced discovery, protected video previews, malformed socket requests, and logout disconnection. Legacy backend tests and TypeScript/web build are also checked.

There is no million-recipe load benchmark. Ancillary JSONB domains, media object storage, deployment topology, backups, and the existing web bundle size need further production work after the hosted target is selected. Accurate worldwide recipe coverage requires ongoing sourcing and review.
