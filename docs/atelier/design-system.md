# Cuisine Signature design system

What is implemented in code, where it lives, and the rules screens follow.

## Colour tokens — `src/theme/tokens.ts`

Semantic tokens with light and dark values. Screens use `colors.*` from `useTheme()`, not raw hex.

| Token | Light | Dark | Use |
|---|---|---|---|
| `background` | `#FAF8F3` warm ivory | `#141816` | Page |
| `surface` | `#FFFFFF` | `#1D2320` | Cards, sheets |
| `surfaceSoft` | `#EDF2EA` pale sage | `#26302B` | Chips, quiet buttons |
| `text` | `#252B27` charcoal | `#F2F1EC` | Body and headings |
| `textMuted` | `#5F6862` | `#B4BCB6` | Secondary text (darker than the brief's `#68716A` to keep 4.5:1 on ivory) |
| `line` | `#E7E8E2` soft border | `#2F3833` | Borders, dividers |
| `accent` | `#244A3B` botanical green | `#9CC9AE` | Links, icons, selected text |
| `accentFill` | `#244A3B` | `#2F6B4F` | Filled buttons (stays dark enough for white text in dark mode) |
| `accentSoft` | `#EDF2EA` | `#22332B` | Selected chips, icon wells |
| `orange` / `warning` | `#C87552` terracotta / `#A85A3A` | `#E3A285` | Plan-ahead, soak notes, single accent |
| `gold` / `goldSoft` | `#C6A46B` / `#F5EEDF` | `#D9BE8C` / `#3A3324` | Reminders, cooked marks |
| `error`, `success` + soft variants | | | Status |

Rule enforced in this pass: filled buttons use `accentFill`, never `accent` (in dark mode `accent` is light mint and white text on it fails contrast). The Community feed was converted from fixed hex constants to a theme-aware `makeStyles(colors)`.

## Typography — `src/theme/typography.ts`

- Sans: **Figtree** 400/500/600/700 for controls, body, meta.
- Serif: **Fraunces** 600/700 for page titles, section titles, recipe names.
- Scale in use: page title 30–32 (40 on wide recipe pages), section 21–24, card title 18–20, body 15–16, meta 12–13 (uppercase eyebrow 11–12 with 0.6–0.8 letter spacing).
- Only the six weights used are bundled (per-weight imports in `app/_layout.tsx`).

## Spacing, radius, elevation

- Page gutter 20; content column max 760 (1080 on wide recipe pages); section gap 18–24.
- Radius: chips 999, inputs 14, cards 18–22, hero/sheets 24–28.
- Elevation: borders first (`line`), shadows only on floating hero buttons and the selected segment.

## Components — `src/kit/*`, `src/features/menu/ui.tsx`

`Button` (primary/secondary/destructive), `Sheet` + `SheetRow` (bottom sheet), `MenuGroup` + `GroupRow` (grouped settings lists), `Choice` (chip), `DishPhoto` (honest placeholder plate when no photo), `RecipeRail`, `RailSkeleton`, `RecipeGrid`, `Page`, `Status` (loading/error/empty), `Icon` (stroke icon set incl. users, heart, gear, cart, sparkle, plus).

## Motion

- Press feedback: scale 0.97 over 80 ms in, 140 ms out (`usePress`).
- Entrances: `Rise` (opacity + translate), skeleton pulse 700 ms, cooking step fade 340 ms, sheets use native slide.
- Reduced motion: `useReduceMotion` disables loops and press scaling (web `prefers-reduced-motion`, native accessibility setting).

## Botanical artwork

The herb sketch is a page texture behind a 94–95 % scrim in both themes. The base colour under it now follows the theme, so dark mode stays dark even if the image fails to load. Artwork never sits behind cards, steps, or forms.

## Honesty rules (product, enforced in code and tests)

- No invented photos: a recipe without a photo shows a lettered plate with its cuisine.
- No invented times: totals come from written prep/cook/wait or from the steps; tests fail if a catalog total is shorter than its steps.
- No invented prices or nutrition: grocery totals only from prices the person types; nutrition only per-ingredient reference data.
- No fake success: mock endpoints removed; every success message follows a stored change.
