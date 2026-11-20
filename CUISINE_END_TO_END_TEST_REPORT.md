# CUISINE_END_TO_END_TEST_REPORT

Date: 2026-11-18  
Environments: local Node matrix; `backend` mocha; local catalog `backend/data.js` (405 recipes); gamma `https://chefbuddy-gamma.vercel.app` (TTS attempt).

## A. Chloe routing (automated)

Command:

```bash
npx mocha --require ./test/test-env.js test/chef-turn.test.js --timeout 20000 --exit
```

Result: **12 passing** (26ms).

Additional ad-hoc matrix (see `CUISINE_MASTER_AUDIT.md`): all 16 critical utterances routed as expected after Chloe hardening.

## B. Search smoke (local catalog only)

| Query | Result | Pass? |
| --- | --- | --- |
| Eru | 1 hit | Yes |
| Koki | 1 hit | Yes |
| pepper soup | 2 hits | Yes |
| Food from Cameroon | 13 | Yes |
| Food from Japan | 5 | Yes |
| Ekomba, Chin chin, Ramen, Arroz con pollo, Khachapuri | 0 local | Gap — needs resolve/generate on gamma |
| Food from Bhutan / Kenya | 0 local | Coverage gap |
| pep per soup | 0 local mealsForRequest | Typo soften not fully closing spaced title |

Prior corpus: `CUISINE_UNIVERSAL_SEARCH_AUDIT.md` — 5,627/10,000 useful (2026-11-09). Not re-run this session.

## C. Voice / TTS

| Check | Result |
| --- | --- |
| Voice ID in code | `MmafIMKg28Wr0yMh8CEB` (Laura) |
| POST gamma `/api/voice/english` | Curl timeout once |
| POST local `:5556/api/voice/english` | **401** Sign in required |
| Audition phrase heard | **Not verified** |

## D. UI branding spot-check (code)

| Surface | Expected | Code |
| --- | --- | --- |
| Assistant title | Ask Chloe | `assistant.tsx` |
| Menu CTA | Ask Chloe | `menu/index.tsx` |
| Dock sheet | Chloe | `AssistantDock.tsx` |
| Tab overflow | Ask Chloe | `TabBar.tsx` |
| Bubble label | CHLOE | assistant lines |

Browser visual E2E of branding **not** re-run in this session after edits (deploy pending).

## E. Dinner agent / pantry (regression intent)

Prior session verified catalog-off improvise + grocery merge + Sound-on. This session preserved those handlers and added pause/continue before plan actions. Full browser pantry journey **PARTIAL**.

## F. Creator Studio

Not retested this session. Prior findings remain open until re-proven.

## G. Failures → fixes → retest

| Failure | Fix | Retest |
| --- | --- | --- |
| Hey Chloe → recipe | `stripChefAddress` + social | PASS chat |
| Tired+easy → chat | SMALL_TALK bare-only | PASS decide |
| African not spicy → mood spicy | mild + exclude spicy + region Africa | PASS |
| Named foods → dish title invent | decide/surprise from required | PASS |
| Pause/continue unused in UI | assistant handlers + stop TTS | Unit kind PASS; browser open |

## H. Journeys still incomplete

1. Signed-in Laura audition + English naturalness judgment.  
2. Gamma search for Chin chin / Khachapuri / Bhutan via resolve.  
3. Full guest→Chloe→pantry→recipe→hands-free→save loop in browser.  
4. Creator Studio export/upload recovery.  
5. Device timer / barge-in on mobile Safari.
