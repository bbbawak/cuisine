# Cuisine visual regression

## Baseline

Atelier tokens (`src/theme/tokens.ts`): Ivory `#FAFAF7`, Herb `#0F3D32`, Charcoal `#121814`, Terracotta `#8B5A3C`.

Reference production: https://chefbuddy-gamma.vercel.app/home

## Capture set (post-deploy)

| Route | Desktop 1440 | Mobile 390 |
| --- | --- | --- |
| `/home` | required | required |
| `/explore` | required | required |
| `/home/recipe/{id}` (Eru if available) | required | required |
| `/cook/{id}?handsfree=1` | required | required |
| `/dev/components` | local / preview only | — |

## Interaction checks

- PremiumTabs selected pill
- ActionButton press feedback
- FindingLoader stages
- ChefVoiceMeter listening vs idle (mic off must not fake listening)
- Recipe card hover/elevation on web

## Tooling

Browser automation (Cursor browser / Playwright) preferred over unit tests for visual claims. Typecheck alone does not verify craftsmanship.
