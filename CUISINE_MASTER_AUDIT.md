# CUISINE_MASTER_AUDIT

Date: 2026-11-18  
Scope: Master acceptance checklist from the Chloe / end-to-end product audit prompt.  
Method: Code inspection + unit routing matrix + local catalog smoke + prior audit reuse. No invented completion.

## Limitation

Earlier multi-session product conversations are only partially recoverable via agent transcripts and existing `CUISINE_*.md` audits. This matrix uses (1) the master prompt requirements, (2) repository evidence, (3) tests run in this session. Past decisions not evidenced in-repo are marked **Unverified**, not assumed complete.

## Requirements → implementation matrix

| Area | Requirement | Status | Evidence | Gaps |
| --- | --- | --- | --- | --- |
| Chloe identity | Named Chloe; warm French-accent English persona | Fully implemented (branding) | `shared/chef-voice.js` `CHEF_NAME='Chloe'`, `CHEF_PERSONA`; UI: assistant, Menu, Dock, TabBar, HomeSearch, HandsFree, Premium | Human ear check of Laura English still needed in signed-in session |
| Chloe voice | Laura `MmafIMKg28Wr0yMh8CEB` audition | Implemented, candidate | `backend/index.js` `ENGLISH_VOICE_ID`; `backend/test/test-env.js` | Live `/api/voice/english` requires auth (401 local). Gamma TTS timed out once. Alternative “Cultured Expat” ID not in repo |
| Social routing | Banter ≠ recipe dump | Verified | `interpretChefChatTurn` + 12/12 `chef-turn.test.js`; matrix below | — |
| Dinner agent | Catalog-off plans, pantry, groceries, guide | Implemented | `shared/chef-session.js`, `assistant.tsx` improvise path | Retailer = link handoff only; timers not device-integrated |
| Universal search | Any food query useful | Partial | Catalog Eru/Koki/pepper soup hit; `CUISINE_UNIVERSAL_SEARCH_AUDIT.md` (5627/10000 useful) | Local shipped catalog 405 recipes; Bhutan/Kenya/chin chin/ramen empty in local `data.js` smoke — resolve/generate path not re-proven this session |
| Pantry match | Ready / almost / explore more | Implemented prior | `shared/pantry-match.js`, workspace rule | Guest + empty pantry still need conversational plan (fixed earlier); full CRUD E2E PARTIAL |
| Creator Studio | Record/edit/export | Partial | Prior studio audits | Media race / FFmpeg / export binary not re-verified this session |
| Country coverage | CM / JP / BT etc. | Partial | Local: Cameroon 13, Japan 5, Bhutan 0, Kenya 0 in `mealsForRequest` smoke | Enrichment strategy needed; do not invent recipes |
| Security / cost | Auth, RLS, rate limits | Partial | Prior `CUISINE_SECURITY_REPORT.md` | Full RLS re-audit not run this session |
| Personalization | Authorized pantry/memory | Implemented with controls | Assistant “What Chloe can use” | Cross-user isolation assumed from prior; not retested |

## Chloe critical conversational matrix (this session)

| Utterance | Expected | Actual `kind` | Result |
| --- | --- | --- | --- |
| Hey Chloe, how are you? | chat | chat | PASS |
| Are you hungry? | chat | chat | PASS |
| What should I cook? | decide/ask | decide/ask | PASS |
| Surprise me. | decide/surprise | decide/surprise | PASS |
| Use my pantry. | pantry | pantry | PASS |
| I'm tired and want something easy. | decide (not small talk) | decide/surprise, mood quick | PASS |
| What can I cook for dinner in 20 minutes? | decide with minutes | decide/surprise, minutes 20 | PASS |
| I want something African but not spicy. | decide, mild, not spicy | decide/surprise, mood mild, region Africa, excluded spicy | PASS |
| How do I make Eru? | recipe/Eru | recipe/Eru | PASS |
| Can you write a Pizza Fries recipe? | draft | draft/Pizza Fries | PASS |
| I have chicken, tomatoes, and rice. | decide from foods | decide/surprise + required | PASS |
| Actually, make it vegetarian. (follow-up) | narrow + diet | narrow, diet vegetarian | PASS |
| I don't have an oven. (follow-up) | narrow + gear | narrow, gearMissing oven | PASS |
| Make that recipe for six people. | narrow | narrow | PASS |
| Chloe, pause. | pause | pause | PASS |
| Chloe, continue. | continue | continue | PASS |

Automated: `backend/test/chef-turn.test.js` — **12 passing**.

## Search smoke (local `backend/data.js`, n=405)

| Query | Intent | Catalog hits (top) |
| --- | --- | --- |
| Eru | find_or_create | 1 — Eru |
| Koki | find_or_create | 1 — Koki |
| pepper soup | find_or_create | 2 — Pepper Soup, Goat Pepper Soup |
| Food from Cameroon | country-ish | 13 |
| Food from Japan | country-ish | 5 |
| Ekomba / Chin chin / Ramen / Arroz con pollo / Khachapuri / Bhutan / Kenya | find_or_create | 0 in local shipped set |

**Do not replace search.** Production may also use Supabase / resolve / generate. Those paths were not re-hit live this session.

## Preserve / do not rebuild

- Explore + Home search pipeline (`shared/catalog-search.js`, cooking-intent)
- Cameroon catalog dishes (Eru, Koki, Corn Chaff aliases per workspace rule)
- Pantry readiness semantics
- Existing Studio / auth / recipe pages unless a P0/P1 defect is proven

## P0 / P1 backlog (honest)

| ID | Severity | Item | Notes |
| --- | --- | --- | --- |
| P1 | High | Live Laura English audition + latency | Needs signed-in client + ElevenLabs account access |
| P1 | High | Empty local catalog for several global dishes | Rely on resolve/generate; verify gamma, do not invent origins |
| P1 | High | Creator Studio durability issues (prior) | Not retested here — treat prior blockers as open until proven |
| P2 | Medium | Bhutan / Kenya coverage | Real gap; enrichment strategy, not fake counts |
| P2 | Medium | “pep per soup” typo → dish | Soften path exists; local mealsForRequest still 0 for spaced typo |
| P3 | Low | Residual “Cuisine Chef” copy in secondary surfaces | Primary surfaces branded Chloe |

## Files changed this audit wave (Chloe)

- `shared/chef-voice.js`, `shared/chef-turn.js`
- `app/(tabs)/home/assistant.tsx`, `app/(tabs)/menu/index.tsx`, `app/chef/talk.tsx`
- `src/features/assistant/AssistantDock.tsx`, `HomeSearch.tsx`, `HomeShelves.tsx`, `HandsFree.tsx`, `KitchenScreen.tsx`
- `src/kit/TabBar.tsx`, `src/kit/Premium.tsx`
- `backend/test/chef-turn.test.js`
