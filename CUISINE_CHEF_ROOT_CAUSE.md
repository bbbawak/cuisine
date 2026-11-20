# Cuisine Chef — greeting routed to recipe search

**Severity:** Critical conversational defect  
**Date:** 2026-11-18  
**Status:** FIXED in code (local). Not deployed until approved.

## Observed

User: “Hey, how are you doing?”  
Chef: “No exact recipe called ‘Hey how are you doing’ yet.” + AI draft CTA

## Root cause (verified)

1. `isCasualHello` in `shared/chef-voice.js` only matched **bare** greetings (`hey`, `hi chef`, …), not “how are you”.
2. `interpretCookingRequest` treated the utterance as `find_or_create_recipe` with `dish: "Hey how are you doing?"`.
3. `AssistantDock` / home assistant fell through to catalog `search(asked)` → empty → `chefLine('none')` + generate CTA.

Recipe search was the **default destination**, not a tool chosen after understanding social intent.

## Fix

| Change | Path |
| --- | --- |
| `isSocialConversation` + warmer howdy/tired lines | `shared/chef-voice.js` |
| Intent `social` before dish parsing | `shared/cooking-intent.js` |
| Social path: try live agent, else local hello — **never search** | `AssistantDock.tsx`, `app/(tabs)/home/assistant.tsx` |
| Regression | `backend/test/chef-voice.test.js` |

## Not done yet (architecture follow-ons)

- Full intent taxonomy + model-directed tools for every utterance  
- Multimodal camera Cook Together (vision phases)  
- Hard claim “best AI chef” — requires independent eval  

## Test

```bash
cd backend && npx mocha --require ./test/test-env.js test/chef-voice.test.js --exit
```
