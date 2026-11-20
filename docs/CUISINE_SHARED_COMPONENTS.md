# Shared components

## Kit (`src/kit`)

| Family | Module | Notes |
| --- | --- | --- |
| Buttons | `Button.tsx`, `Premium.tsx` (`ActionButton`) | Primary / secondary outline / ghost / destructive / loading |
| Tabs | `Premium.tsx` (`PremiumTabs`), `Fields.tsx` (`SegmentedControl`) | Pill track + editorial detail |
| Cards | `Card.tsx` | `grid` / `row` / `featured` / `compact` + optional save |
| Search | `HomeSearch.tsx`, `SearchField` | Universal dish / pantry / place intelligence |
| Feedback | `Feedback.tsx`, `Premium.tsx` (`FindingLoader`) | Toasts, sheets, skeletons, honest progress |
| Chef | `Premium.tsx` (`ChefVoiceMeter`, `ChefCompanion`), `AssistantDock`, `HandsFree` | Shared voice states + expanded companion sheet |
| Chrome | `TabBar.tsx`, `BrandBar.tsx` | One shell |

## Showcase

`/dev/components` (dev only) — buttons, tabs, loaders, cards, chef meter, ChefCompanion, forms.

## Intentional variants

Featured photographic cards, compact search rows, and dense saved cards share radius, type, herb accent, and save control language without forcing one layout.
