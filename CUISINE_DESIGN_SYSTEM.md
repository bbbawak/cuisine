# Cuisine design system — Atelier

## Tokens

| Token file | Role |
|---|---|
| `src/theme/tokens.ts` | Colors, space, radius, motion, size, glass policy |
| `src/theme/typography.ts` | Figtree UI + Fraunces editorial scales |
| `src/theme/directions.ts` | A/B/C palettes + selection rationale |
| `src/theme/ThemeProvider.tsx` | Light default (Atelier paper); dark = Cook craft |

## Color (light / Discover)

- Background `#FAFAF7` · Surface `#FFFFFF` · Text `#121814` · Muted `#5A635C`
- Accent / CTA `#0F3D32` · Soft `#E2EBE6` · Signal lime `#CBE06A` (sparingly)
- Wash / photo underlay `#0F1C16`

## Color (dark / Cook craft)

- Background `#0E1210` · Surface `#171C19` · Accent fill `#CBE06A`

## Typography

- **Brand / hero / recipe titles / active cooking step:** Fraunces
- **UI, buttons, search, meta:** Figtree
- Scales: `brand`, `hero`, `display`, `section`, `body`, `cooking`, `editorial`, `meta`, `label`

## Geometry

- Card radius 16 · Button 12 · Input 14 · Chip pill for filters only
- Section gap 48–56 · Screen gutter 20–40 by breakpoint
- Hero radius 0 (edge-to-edge photography)

## Component families (existing kit, Atelier tokens)

`@/kit/Button`, `Card`, `Chip`, `Fields`, `Feedback`, `Glass`, `BrandBar`, `Icon`

Variants remain intentional: featured photo card ≠ compact search row ≠ dense collection tile.

## Glass policy

Clear glass only over photography. Ingredients, steps, Cook Mode, safety, and Cuisine Chef guidance stay solid.
