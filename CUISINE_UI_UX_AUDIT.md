# Cuisine UI/UX Audit

**Date:** 2026-11-18

## Verified facts

- Design tokens and Figtree continue via existing theme (`useTheme`).
- Pantry first viewport now: count, cook CTA, add, short secondary row, searchable list.
- Chloe Mode remains full-screen immersive with Back to Cuisine; golden orb phases tied to idle/listening/thinking/speaking/paused.
- Chloe copy tone updated: funny + friendly + professional (`shared/chef-voice.js`).

## Implemented declutter

| Area | Change |
| --- | --- |
| Pantry | Advanced voice/undo collapsed; fewer simultaneous CTAs |
| Dock | Local decide/account replies avoid recipe-card dumps for banter |
| Chloe Mode | Local decide exits reduce blank “thinking” waits |

## Reproduced friction (pre-fix)

- Pantry felt card-heavy and instructional.
- Dock chips sometimes repeated the same two actions after every hello.

## Unverified

- Full visual pass of Community / Creator Studio / every country page after this deploy.
- Accessibility audit with a real screen reader on gamma this turn.

## Remaining risks

- Mobile keyboard + Chloe Mode mic still browser-dependent.
- Some secondary screens outside pantry/Chloe may still carry older nested-card patterns.
