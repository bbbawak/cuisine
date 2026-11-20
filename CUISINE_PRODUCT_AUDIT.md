# Cuisine Product Audit

**Date:** 2026-11-18  
**Production:** https://chefbuddy-gamma.vercel.app  
**Scope:** Product rescue wave — pantry, Chloe intent/latency, community messaging, clutter reduction.

## Verified facts

- Explore search and find-by-ingredients remain catalog-aware product surfaces (workspace rule).
- Chloe persona is Chloe (`CHEF_NAME` / `CHEF_PERSONA` in `shared/chef-voice.js`): funny, friendly, professional; vision must not certify food safety from appearance.
- Pantry screen rewritten to prioritize **My Pantry** count, add, **What can I cook?**, searchable ingredients, Advanced demoted (`app/(tabs)/profile/pantry.tsx`).
- Compound account asks (friends count + message) route as `kind: 'account'`, not recipe search (`shared/chef-turn.js`).
- Community messages persist in studio store via `sendCommunityMessage` / `listCommunityMessages` (`backend/studio.js`); delivery requires signed-in actor + recipient id; confirm gate before send (`POST /api/chloe/message`).

## Reproduced defects (pre-fix)

| Defect | Evidence |
| --- | --- |
| Natural planning questions treated as dish titles | Screenshots / prior gamma behavior; fixed locally via `interpretChefChatTurn` decide/pantry_check/account |
| “send Jacinta a message” missed in compound friends ask | `parseAccountIntents` only matched “send a message to…”; reproduced in node smoke |
| Messaging was notice-only | Prior `/api/chloe/message` only called `notify` without message rows |

## Implemented changes

- Pantry declutter + primary cook CTA.
- Chloe Mode local exits for decide modes + parallel pantry/life fetch.
- Dock `chatAgent` parallel pantry/life.
- Real message store + confirm/send path; friends list includes `id`.
- Account intent regex for `send <Name> a message`.

## Passing tests

- `backend/test/chef-turn.test.js` (mocha, focused run after intent fix).
- Node smoke: decide / pantry_check / account+message intents; `sendCommunityMessage` self-send blocked.

## Failing / unrelated tests

- Broader `npm test` still reports unrelated failures (e.g. `search-access` http vs https allowlist, Tom Yum stock quantity). Not introduced by this wave; not blocked for gamma deploy of Chloe/pantry/messaging.

## Unverified behavior

- Full Creator Studio record→publish on production with a real account.
- Field Core Web Vitals (RUM) p75 on gamma.
- End-to-end message delivery between two live production accounts after this deploy (store path verified in unit smoke only).

## Remaining risks

- Friends count is empty until the user has accepted follows; Chloe correctly refuses to invent people.
- Hard-refresh gamma after deploy to avoid cached dock builds.
- TTS latency still depends on ElevenLabs; text appears before speech completes but network TTS p95 not re-measured this turn.
