# Chloe protected Preview readiness
Use the dedicated `cuisine-staging` Supabase project, never the production project.
In the protected `chefbuddy` Vercel **Preview** target only, configure
`EXPO_PUBLIC_SUPABASE_URL` from the staging project URL and
`EXPO_PUBLIC_SUPABASE_ANON_KEY` from its public publishable/anon key. Configure the
server-only `DATABASE_URL` with the staging database connection. Do not paste
credentials into GitHub or chat. Keep `MEALME_DISCOVERY_ENABLED` unset until
the provider test entitlement and spending terms are confirmed.

Run `node --test scripts/preview-readiness.test.mjs` for the offline fixtures.
Run `node scripts/preview-readiness.mjs` with the variables already injected in
the trusted Preview environment. Output is only booleans; the program does
not read files, contact providers, or print any inputs. It checks configuration
shape and project targeting, not whether keys work. Before sharing a preview,
verify anonymous requests face Vercel authentication, then use a disposable
test user to verify sign-in and staging database access. Never promote this
staging-configured build to production.
