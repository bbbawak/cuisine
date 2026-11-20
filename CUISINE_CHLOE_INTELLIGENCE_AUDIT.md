# Cuisine Chloe Intelligence Audit

**Date:** 2026-11-18  
**Core:** `shared/chef-turn.js`, `shared/chef-voice.js`, Dock, Chloe Mode, `/api/chloe/*`

## Personality

- Funny, friendly, professional; subtle French warmth; not a catalog bot.
- Never invents friends or claims send without backend success.
- Vision: still photo; never certifies food safety from appearance.

## Critical routing (verified)

| Utterance | Kind | Notes |
| --- | --- | --- |
| What do you think I can cook tomorrow? | `decide` / `ask` | Not a dish title |
| Do you think I have everything to cook that soup? | `pantry_check` | Asks for dish / uses focus |
| How many friends… and send Jacinta a message? | `account` with `friends_count` + `message` | Confirm before send |
| I have 30 minutes and want dinner | `decide` / `surprise` | Constraints carry minutes + meal |
| Tell Jacinta dinner is at five | `account` / `message` | Body extracted |

## Tools

| Tool | Auth | Behavior |
| --- | --- | --- |
| `GET /api/chloe/circle` | Signed-in | Friends count + recent messages |
| `POST /api/chloe/message` | Signed-in | Resolve recipient → confirm → `sendCommunityMessage` |
| Agent `/api/agent` | Optional life/pantry | Used after local exits fail / clarify |

## Honest limits

- Friends count requires signed-in account graph data.
- Unknown people: Chloe will not invent Jacinta.
- No send claimed unless `sent: true` after persist.
- Device reminders still unsupported (`reminder_unsupported`).

## Tests

- `backend/test/chef-turn.test.js` — 14 passing including account/pantry readiness.
