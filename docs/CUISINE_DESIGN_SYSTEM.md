# Cuisine design system

Recorded from `src/theme/tokens.ts` after the ivory and forest-green pass. These are the values the app reads. They are not a claim that every screen was rebuilt.

## Color

Light:

| Token | Value | Use |
|---|---|---|
| background | `#F8F7F1` | Page |
| surface | `#FFFFFF` | Cards and fields |
| surfaceSoft | `#F0F0E8` | Secondary ivory |
| text | `#173B2B` | Primary text |
| textMuted | `#52665B` | Supporting text |
| line | `#E4E6DE` | Borders |
| accent / accentFill | `#173B2B` | Primary actions |
| onAccent | `#FFFFFF` | Text on those actions |
| accentSoft | `#E5EBD6` | Sage chips and selected rows |
| lime | `#CBE86B` | Small marks only. Not body text. |
| wash | `#102C20` | Dark green surfaces, including the AI Chef microphone |

Dark mode uses `#0E1C16` pages, `#173B2B` cards, and a lime primary button with `#102C20` text so the button stays readable.

Success, warning, and danger each have a text color and a soft background. Focus is `#173B2B` in light mode and `#CBE86B` in dark mode.

## Type

One family is loaded: Figtree, weights 400, 500, 600, and 700. Body copy on the rebuilt screens is 16px. Home and Explore headings are 32px on a phone and about 44px on a wide screen. Cooking steps are 28px.

Fraunces is listed in package.json and is not loaded.

## Space, radius, motion

Spacing tokens: 4, 8, 12, 16, 20, 24, 32, 40, 48, 64. Page padding token is 20. Card radius is 20. Touch targets on the new chips, microphone, and cooking completion actions are at least 44px.

Motion: press feedback 140ms, cards and tabs 200ms, sheets 240ms, step changes 220ms. `Rise` and `usePress` already skip motion when the system asks for reduced motion.

## Navigation

Desktop sidebar is 248px.

Phone bar: Home, Discover (`/explore`), Plan, Community, More.

More opens Studio, Kitchen, AI Chef, Clips (`/home/discover`), Groceries, and You. Those routes were not removed.
