# Cuisine redesign execution log

## Implemented in this pass

| Area | Change |
|---|---|
| Tokens | Atelier light + Cook dark palettes; tighter radii; cooler paper (not cream/terracotta template) |
| Type | Hero/editorial uses Fraunces; label scale added |
| Directions | A/B/C defined in `src/theme/directions.ts`; interactive preview `/dev/directions` |
| Homepage hero | Full-bleed photo, brand-first, serif headline, search, **two** CTAs (not four equal pills) |
| Homepage body | Larger section gaps and gutters |
| Cuisine Chef naming | Dock sheet + bubbles labeled Cuisine Chef |
| Docs | Visual audit, creative direction, design system, this log |

## Preserved

- Routes and deep links
- Search intelligence / catalog contracts
- Recipe data and backend APIs
- Existing HandsFree / realtime coach plumbing
- English ElevenLabs TTS wiring from prior work
- No production deploy; no bulk paid image generation

## Not finished (honest)

| Area | Status |
|---|---|
| Explore / country / recipe detail full visual rewrite | Pending — tokens apply, layouts not yet re-authored |
| Shared application shell consolidation | Partial — hero nav links on wide home only |
| Creator Studio redesign | Not started |
| Cuisine Chef tool-orchestrator / memory / three modes productization | Naming + English TTS only; full agent program not rebuilt |
| All route screenshots at 320–1440 | Home live reference + directions page pending local web verify |
| Images for 1,396 `c49-*` recipes | Still empty by design |

## How to preview locally

```bash
# terminal 1
npm run backend
# terminal 2
npx expo start --web
```

- Home: `/home`
- Directions A/B/C: `/dev/directions` (dev builds only)
- Live production reference (pre-redeploy): https://chefbuddy-gamma.vercel.app/home

## Release blockers before deploy

1. Visual QA screenshots of Home, Explore, Recipe, Cook on mobile + desktop
2. Confirm search journeys still pass backend tests
3. Explicit approval for production deploy
4. Photo enrichment plan for new catalog recipes (no silent fake dishes)
