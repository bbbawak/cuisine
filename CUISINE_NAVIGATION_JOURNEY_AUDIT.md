# Cuisine Navigation Journey Audit

**Date:** 2026-11-18

## Method

Code-path inventory of tab routes + programmatic assistant opens. Browser walkthrough of every journey on gamma after this deploy is **partially verified** (smoke planned post-deploy); do not treat as exhaustive field research.

## Critical journeys

| Journey | Expected | Status |
| --- | --- | --- |
| Home → Pantry → Add → What can I cook? | Ingredients discovery with pantry match | Implemented UI; API match pre-existing |
| Chloe Mode → ask → Back | Prior page/state preserved via returnTo + thread storage | Code-verified |
| Account: friends + message Jacinta | Confirm → send → inbox/notice | Code + unit smoke; needs signed-in prod accounts |
| Explore search dish | Catalog / generate — **must remain** | Preserved (not replaced) |
| Dock natural “what can I cook tomorrow?” | Decide ask — not recipe title | Unit-verified (`decide` / `ask`) |

## Dead ends addressed

- Treating planning/account utterances as dish titles (routing fix).
- Message “success” without backend row (now `sendCommunityMessage` + confirm).

## Remaining risks

- Community “Find user → Follow → Message” full social loop not re-walked on production accounts this turn.
- Creator Studio record→publish not re-verified this turn.
