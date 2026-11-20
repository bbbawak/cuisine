# Cuisine Security Review

**Date:** 2026-11-18  
**Focus:** Chloe account tools + community messaging

## Verified facts

- `/api/chloe/circle` and `/api/chloe/message` require `req.actor?.id` (401 otherwise).
- Message send requires confirm flag; preview path does not persist.
- `sendCommunityMessage` rejects empty body, missing parties, and self-send.
- Messages scoped by fromId/toId; list filters to the requesting person.
- Notify + message rows use recipient personId — no fabricated success without persist.

## Prompt / agent risks

- Chloe must not invent community members (copy + not_found path).
- Agent still receives pantry/life from client — treat as user-supplied context; server should not escalate privileges from prompt text alone.
- Camera/vision must not claim food safety (persona rule).

## Unverified this turn

- Full RLS audit of Supabase tables beyond studio JSON store.
- Penetration of feed/studio invite flows.

## Remaining risks

- Studio store is file/JSON-backed in some environments — protect host filesystem and durable flush paths.
- Rate limiting on `/api/chloe/message` not added this turn.
