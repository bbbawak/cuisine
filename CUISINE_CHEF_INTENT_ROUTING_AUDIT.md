# Cuisine Chef — Intent Routing Audit

**Date:** 2026-11-18  
**Status:** Fixes implemented locally; deploy required for gamma.

## Root cause (verified)

`why soup do you recommed` after `What should I cook?` was treated as an exact dish title because:

1. Typo’d recommend language did not enter a recommendation intent.
2. Food categories (soup, stew, …) were not first-class intents.
3. Prior suggest turns were not passed into follow-up interpretation.
4. Missing-recipe fallback ran on the full utterance.

Greeting regression (earlier): social turns awaited `/api/agent` and fell through to catalog search. Social path is local and immediate.

## Fix

| Layer | Change |
| --- | --- |
| `shared/chef-conversation.js` | Category intents, edit-distance typos, softenSpeechTypos, priorChefIntent, RECOMMENDATION_LIMIT=5 |
| `shared/cooking-intent.js` | `recommend_category` before dish title / missing-recipe paths |
| `AssistantDock.tsx` | Prior intent from thread; shortlist ≤5; recommendationCopy |
| `home/assistant.tsx` | Same category path for full-page Chef |
| Home/Explore search | `recommend_category` opens Chef, not Explore dish search |
| `shared/chef-voice.js` | Suggest copy no longer claims “62 / no guessing” |

## Regression cases (unit)

| Utterance | Expected intent | Result |
| --- | --- | --- |
| Hey, how are you doing? | social | pass |
| What should I cook? | suggest | pass |
| why soup do you recommed (+ prior suggest) | recommend_category / soup | pass |
| what about pepper soup? | not recommend_category | pass |
| what can i cock with rice | recommend_category + rice hint | pass |

Evidence: `backend/test/chef-conversation.test.js` (7 passing).

## Still open

- Full LLM agent tool-calling for open-world research beyond catalog shortlists.
- Account-aware pantry personalization inside recommend_category (uses catalog search today).
- Browser E2E on gamma after deploy (AssistantDock journey A→soup typo).
