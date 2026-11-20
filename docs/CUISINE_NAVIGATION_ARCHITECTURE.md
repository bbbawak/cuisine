# Cuisine navigation architecture

## Primary destinations (intelligence-first)

1. **Home** — `/home` — personal culinary command center  
2. **Explore** — `/explore` — global food knowledge and discovery  
3. **My Kitchen** — `/kitchen` — pantry, plans, shopping, saved, cook entry points  
4. **Studio** — `/studio/create` — culinary content creation  

Plus **More** for secondary destinations.

## Desktop (≥1024px)

Top bar: `cuisine.` · Home · Explore · My Kitchen · Studio · More · Profile  

## Mobile

Bottom bar: Home · Explore · My Kitchen · Studio · More  

## Active-state roots

Computed in `src/kit/TabBar.tsx` `section()`.

| Section | Example routes |
| --- | --- |
| home | `/home` |
| explore | `/explore`, `/home/atlas`, `/home/dishes`, … |
| kitchen | `/kitchen`, `/cook/*`, `/home/cook`, pantry, meal-plan, shopping, cookbook, assistant |
| studio | `/studio/*`, clips |
| more | profile, occasions, challenges, notifications |

## Cuisine Chef

Persistent `AssistantDock` on non-immersive routes. Hands-free lives inside cook mode.

## Deep links

Preserved. Direct loads to recipe, cook, explore query, and studio routes keep working.
