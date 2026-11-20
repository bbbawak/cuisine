# Cuisine unification QA

## Pass criteria

1. Shared Atelier tokens on major routes (Ivory / Charcoal / Herb / Terracotta).
2. Discover · Cook · Create shell via `TabBar`.
3. Recipe dock uses `ActionButton` for Start cooking / Cook hands-free.
4. Cuisine Chef meter shared on dock + HandsFree.
5. `/dev/components` showcases tabs, buttons, loaders, cards, ChefCompanion.
6. Search / pantry / auth contracts unchanged.

## Executed this pass

| Check | Result |
| --- | --- |
| Premium kit + ChefCompanion | Implemented in `src/kit/Premium.tsx` |
| RecipeScreen CTAs | `ActionButton` wired |
| HandsFree meter + Cuisine Chef branding | Wired |
| AssistantDock meter while listening/thinking | Wired |
| Component gallery | `/dev/components` updated |
| Production deploy | https://chefbuddy-gamma.vercel.app |
| Journey A (Eru search → recipe → hands-free) | Passed in browser: catalog Eru, Start cooking + Cook hands-free dock, mic off until tap |
| Explore shell | Discover/Cook/Create tabs + shared brand bar |

## Known gaps

- Legacy `src/screens/RecipeDetailScreen.tsx` and older community screens still use pre-kit buttons in places.
- Creator Studio media capture remains honest incomplete UI where features are not shipped.
- Full visual regression matrix (320–1440) requires post-deploy browser capture.

## Local preview

```bash
npm install
npm run web
# open http://localhost:19006/home
# kit gallery: /dev/components (dev builds only)
```
