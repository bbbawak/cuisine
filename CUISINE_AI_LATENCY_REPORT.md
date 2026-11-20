# Cuisine AI Latency Report

**Date:** 2026-11-18

## Baseline approach

Instrument conceptually along: mic/STT → intent → tools/DB → model → TTS.

## Implemented latency cuts (code)

1. **Local-first routing** — chat, decide ask/time/cuisine/meal/surprise, pause/continue, account, pantry_check exit before `/api/agent` (Dock + Chloe Mode).
2. **Parallel context** — `Promise.all([kitchen.pantry(), kitchen.life()])` before agent in Dock and Chloe Mode (was sequential).
3. **Immediate UI feedback** — thinking phase set on ask; text pushed before TTS finishes.
4. **Avoid recipe search** for greetings / account / planning — removes catalog + generate round-trips.

## Measured this turn

| Metric | Result |
| --- | --- |
| Local intent parse (node) | Sub-millisecond to low ms for `interpretChefChatTurn` |
| chef-turn unit suite | 14 tests / ~29 ms |
| Agent TTFT p50/p95 | **Not re-measured** on mobile network this turn |
| TTS first audio p50/p95 | **Not re-measured** (ElevenLabs-dependent) |

## Targets (aspirational)

- Interaction feedback < 100 ms (UI phase) — achievable locally.
- First streaming text ~1 s for simple requests — local paths meet; agent path network-bound.
- First voice < 2 s for simple turns — depends on TTS; text-first softens perceived wait.

## Remaining risks

- Agent turns still up to 60s timeout budget.
- STT browser errors (not-allowed / no-speech) remain user-environment dependent.
