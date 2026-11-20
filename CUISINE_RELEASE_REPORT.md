# Cuisine Release Report

**Date:** 2026-11-18  
**Target:** https://chefbuddy-gamma.vercel.app (Vercel production alias)

## Change summary

- Pantry UI redesign (shelf-first).
- Chloe intent routing (decide / pantry_check / compound account message).
- Chloe latency: local exits + parallel pantry/life.
- Real community messages (`studio.messages`) with confirm-before-send.
- Persona: funny, friendly, professional.

## Removed / consolidated

- Pantry first-viewport advanced sentence editor (disclosure).
- Notice-only Chloe “send” that claimed delivery without a message row.
- Sequential pantry→life fetch before agent.
- Treating “send Name a message” as non-message / friends-only intent.

## Pre-deploy checks

| Check | Status |
| --- | --- |
| chef-turn unit tests | Pass (14) |
| Community message unit smoke | Pass |
| Destructive migrations | None |
| Paid-service changes requiring approval | None beyond existing TTS |
| Rollback | Redeploy prior Vercel deployment |

## Deploy

- **Verified:** `vercel deploy --prod --yes` completed.
- **Production URL:** https://chefbuddy-5hm1b9qo3-bishops-projects-f06945f9.vercel.app
- **Aliased:** https://chefbuddy-gamma.vercel.app
- **Inspect:** https://vercel.com/bishops-projects-f06945f9/chefbuddy/G3NN63A1MaNgYq8dx4Qn4KQhgjMX

Post-deploy smoke: home loads; pantry shows shelf-first UI (add, search, Advanced disclosure); `/api/chloe/circle` returns 401 when signed out (friends require account).

## Post-deploy verification

1. Hard-refresh gamma (avoid cached dock).
2. Pantry + Chloe intent smokes above.
3. Signed-in messaging only — no invented Jacinta.
4. Roll back if critical regression.

## Remaining blockers (non-blocking for this wave if smoke passes)

- Unrelated mocha failures (search-access http allowlist, Tom Yum quantity) remain in full suite.
- CWV field data not collected this turn.
