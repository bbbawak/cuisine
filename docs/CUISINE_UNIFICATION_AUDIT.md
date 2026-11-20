# Cuisine unification audit

Inventory from the live Expo Router app (`app/`, `src/`). Claims below match routes that exist in the repository; unreachable auth-gated screens are marked.

## Product layers

| Layer | Routes |
| --- | --- |
| Discover | `/home`, `/explore`, `/home/search`, `/home/atlas`, `/home/dishes`, `/home/dish/[id]`, `/home/cuisines`, `/home/filters`, `/home/occasions`, `/home/celebration` |
| Cook | `/home/cook`, `/cook/[id]`, `/home/recipe/[id]`, `/kitchen`, `/home/ingredients*`, `/home/results`, `/home/pantry`, `/home/assistant`, `/chef` |
| Create & personalize | `/studio/create`, `/cookbook`, `/profile`, `/home/notifications`, `/challenges/feed` |

## Shared shell

- `src/kit/TabBar.tsx` — global Discover / Cook / Create / Saved / More (phone) and Discover / Explore / Cook / Create / Saved / More (wide).
- `AssistantDock` — persistent Cuisine Chef FAB + side sheet on every non-immersive route.
- Tokens: `src/theme/tokens.ts` (Ivory `#FAFAF7`, Herb `#0F3D32`, Charcoal `#121814`, Terracotta sparse accent `#8B5A3C`).

## Duplicates / conflicts found

| Area | Finding | Status |
| --- | --- | --- |
| Buttons | `src/kit/Button.tsx` vs ad-hoc Pressables | Kit Button + `ActionButton` now share pill geometry |
| Recipe cards | `src/kit/Card.tsx` vs legacy `src/components/Recipe/RecipeCard.tsx` | Kit card is the design-system card; legacy left for old screens |
| Navigation labels | Home / Explore / Watch vs Discover / Cook / Create | Shell updated to three-layer IA |
| Chef UI | Dock chat vs HandsFree voice card | Shared `ChefVoiceMeter`, `ChefCompanion`, “Cuisine Chef” naming across dock + hands-free |
| Design docs | Older ivory values in docs | Reconciled in `CUISINE_DESIGN_SYSTEM.md` |

## Context loss risks

- Chef sheet conversation survives navigation while the dock stays mounted; immersive routes (`/cook`, `/studio`, `/camera`) hide the dock by design.
- Hands-free mic stays off until the user starts a session (consent + explicit mic).
- Search query state is route-based (`/explore?q=…`); Home search hands off via navigation, not shared React context.

## Screens not claimed as audited in-browser this pass

Auth-only: some profile settings, paid media export flows. Community live rooms require account. Creator media capture gaps remain honest UI where features are incomplete.
