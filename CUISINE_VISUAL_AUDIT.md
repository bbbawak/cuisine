# Cuisine visual audit

**Date:** 2026-11-17  
**Live reference inspected:** https://chefbuddy-gamma.vercel.app/home  
**Also inspected:** https://elevenlabs.io (principles only; not copied)

## Verified defects (from live home screenshot + repo)

| Severity | Finding | Evidence |
|---|---|---|
| High | Hero competes with four equal CTAs (Surprise, Quick dinner, Explore, Pantry) plus search plus mic | Live `/home` snapshot |
| High | Brand is small; headline is the loudest signal | Live home: wordmark secondary to “Something delicious starts here.” |
| High | Cream + forest + terracotta + rounded-full chips reads as a common AI food-app template | `src/theme/tokens.ts` before Atelier (ivory `#F6F3EB`, terracotta CTA `#AD5946`, radius 22/999) |
| High | Figtree used for hero display; editorial serif underused on homepage | `HomeHero` used `Figtree_700Bold` for the title |
| Medium | Dense shelf stack after hero (ways, kitchen, seasons, world, community…) | `HomeScreen.tsx` composition |
| Medium | Glass panel over photo softens photography instead of letting it dominate | `HomeHero` + `Glass kind="clear"` panel |
| Medium | ~1,396 new catalog recipes ship with no photographs | `c49-*` ids: image empty |
| Medium | AI assistant labeled inconsistently (“AI Chef” vs product promise) | `AssistantDock` sheet title |
| Low | Botanical backdrop + glass policy add atmosphere but dilute a single identity | `_layout.tsx` BotanicalBackdrop |

## Subjective opportunities

- Separate cinematic Discover landing from dense product shelves.
- One Cuisine Chef identity across dock, hands-free, and talk routes.
- Recipe pages should feel like editorial publications; Cook Mode should feel like a tool.

## Unverified (not claimed)

- Meta Muse live UI could not be opened as a durable public product URL in this pass.
- Linear / Apple / Airbnb / Pinterest were not fully walked for every breakpoint in this session.
- Creator Studio, onboarding, and every empty/error state were inventoried from routes, not all screenshot-verified.

## Route inventory source

`src/theme/routeInventory.ts` lists primary Discover / Cook / Create routes.
