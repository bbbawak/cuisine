# Implementation plan and status

Phases from the ATELIER brief, with what was actually done. Status reflects verification, not intent.

| Phase | Scope | Status | Evidence |
|---|---|---|---|
| 1. Repository audit | Routes, handlers, dependencies, legacy code | Done | route-inventory.md, interaction-inventory.md, feature-dependency-map.md |
| 2. Visual baseline | Run app, screenshots, defects | Done (web) | 65 routes × 2 widths swept; screenshots reviewed for 20+ screens |
| 3. Design system | Tokens, type, components, motion | Done | design-system.md; dark-mode contrast re-measured |
| 4. Navigation | Five tabs, tab roots, consistent back | Done | navigation.spec (tabs) |
| 5. Core cooking | Discover, Recipes, Recipe detail, Plan, Groceries, Cooking mode, timing | Done | planning.spec, recipe.spec, backend timing tests |
| 6. Community | Feed, video posts, Food Shorts, post kinds, share, save, groups layout | Done except Stories, timed captions, moderation queue | community.spec |
| 7. Cook Together | Hub, host form, join by code, not-found | Partly: UI and flows done; live video/multi-device not exercised | community.spec (join); manual |
| 8. Cross-feature integration | One planner path, canonical recipes, saved posts, shared links | Done | community.spec, recipe.spec |
| 9. Responsive and accessibility | 390/1280 sweeps, overflow, dark contrast, labels | Partly: automated checks only; no screen-reader session | navigation.spec; contrast scan |
| 10. Testing and release review | Unit, integration, browser e2e, docs | Done for web; native and live services blocked | test-results.md, production-readiness.md |

## Next work, in priority order

1. Add Supabase keys, run both migrations, verify sync and sign-in on two real devices.
2. Install Xcode / Android Studio and run `npx expo run:ios` / `run:android`; walk the e2e journeys on a phone.
3. Server-side video processing (poster frames, transcoding to H.264, length limit) before opening uploads to the public.
4. Moderator review queue for reported posts; account deletion and password reset.
5. Screen-reader pass (VoiceOver, TalkBack) on the five tab roots, planner wizard, and cooking mode.
6. Remove unreachable `src/screens/*` and `App.tsx` after owner approval.
