# Cuisine design system

Source of truth: `src/theme/tokens.ts`, `src/theme/typography.ts`, `src/kit/*`.

**Product framing:** intelligence-first culinary OS — command surfaces and capability paths before recipe grids. See `CUISINE_PRODUCT_TRANSFORMATION.md`.

## Brand colors (Atelier)

| Token | Light | Role |
| --- | --- | --- |
| ivory / background | `#FAFAF7` | Page |
| surface | `#FFFFFF` | Cards, fields |
| surfaceSoft / linen | `#F0F2EC` | Soft panels, tab tracks |
| charcoal / text | `#121814` | Primary text |
| textMuted | `#5A635C` | Supporting text |
| herb / accent | `#0F3D32` | Primary actions, focus |
| onAccent | `#FFFFFF` | Text on herb |
| accentSoft | `#E2EBE6` | Selected chips |
| terracotta | `#8B5A3C` | Sparse culinary accent (mic, rare marks) |
| lime | `#CBE06A` | Small marks only |
| wash | `#0F1C16` | Immersive cook surfaces |

Avoid purple AI gradients and cream+terracotta template looks. Terracotta is sparse, not a theme.

## Typography

- Display / editorial: Fraunces 600
- Interface: Figtree 400 / 500 / 600 / 700
- Hierarchy via `src/theme/typography.ts` (`display`, `section`, `body`, `meta`)

## Geometry

| Token | Value |
| --- | --- |
| space.screen | 20 |
| space.section | 48 |
| radius.card | 16 |
| radius.button / pills | 999 for actions |
| size.button | 48 |
| size.touch | 44 |

## Motion

| Token | ms |
| --- | --- |
| micro | 160 |
| tab | 220 |
| sheet | 260 |
| card | 240 |

`usePress`, `Rise`, and `ChefVoiceMeter` respect `prefers-reduced-motion`.

## Layout variants

| Variant | Use |
| --- | --- |
| Editorial discovery | Home, Explore, country shelves |
| Recipe detail | `/home/recipe/[id]` |
| Focused cooking | `/cook`, HandsFree |
| Creator workspace | `/studio/*` |
| Account | `/profile` |

All variants share tokens, TabBar conventions, and Cuisine Chef identity.
