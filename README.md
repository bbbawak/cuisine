# ChefBuddy

One Expo app for iPhone, Android, and the web.

## Phase 1 setup

1. Install dependencies: `npm install`
2. Copy `.env.example` to `.env` and fill in:
   - `EXPO_PUBLIC_SUPABASE_URL`
   - `EXPO_PUBLIC_SUPABASE_ANON_KEY`
3. In the Supabase SQL editor, run `supabase/migrations/20261014000000_init.sql`.
4. In Supabase Auth, turn on Email. Apple and Google need those providers turned on in the dashboard before those buttons can succeed.
5. Start the app: `npm start`, then press `i`, `a`, or `w`.

Without the Supabase keys, the app still opens. Sign-in stays off and the buttons say "Not available yet". Use "Preview the app" to look around.

The component gallery is at `/dev/components`. Settings also links to it.

Theme choice (System, Light, Dark) is remembered on the device.

## Current platform status

The routed app includes discovery, worldwide dish search, pantry and grocery workflows, meal planning, cooking, community and live-studio features. Some integrations require configured services and device verification.

The Express API in `backend/` is used by current features. Its JSON stores and caller-supplied identity are development infrastructure and require migration before public release. Supabase holds authentication and kitchen sync when configured; database migrations alone do not move Express records into Postgres.

See `docs/platform-audit-2026-10-30.md` for verified changes, release blockers and the consolidation sequence. Earlier readiness documents describe their own validation passes, not a guarantee of current production readiness.

## Validation

- App types: `npx tsc --noEmit`
- Backend: `npm test --prefix backend`
- Browser journeys: `npm test --prefix e2e` (requires a working Chrome installation and local server permissions)

Cuisine grouping is shared between Expo and the API in `shared/cuisine.js`. Reduced-motion detection lives in `src/kit/useReduceMotion.ts`.

## Search and website checks

`/home/search` and `/explore` use one populated catalog browser. The browser loads written catalog recipes once and uses `shared/catalog-search.js` and `shared/world.js` for matching. `/api/catalog/search` exposes the same logic for API consumers. Browsing does not generate recipes.

`EXPO_PUBLIC_API_URL` optionally sets the API base URL. Physical devices need a reachable server address; deployed web defaults to its own origin. Webpack explicitly bundles only allowlisted public settings.

Additional checks: `npm run test:http`, `npm run test:platform`, and `npm run build:web`. The platform HTTP check creates disposable accounts and content in its own temporary directory, then removes that directory. Public-release blockers in the platform audit still apply.
