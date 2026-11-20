# Cuisine Chef Vision — Stage 0 audit

**Concept UIs** (camera + “leaves softening”) are **illustrative** — not a working camera session. Progress bars must stay labeled as step progress, not food-readiness detection.

## What already exists

| Capability | State |
| --- | --- |
| Chef dock + voice STT/TTS | Partial |
| `/api/agent` tool chat (signed-in) | Partial |
| Cook Mode steps/timers | Implemented |
| Social vs search routing | **Fixed** (see `CUISINE_CHEF_ROOT_CAUSE.md`) |
| Live camera perception | **Not implemented** |
| Continuous readiness % | **Must not fake** |

## Build order (locked)

1. **Conversational intelligence** (social, tools, memory) — in progress  
2. Robust realtime voice state machine  
3. Opt-in camera snapshots / adaptive frames  
4. Cook Together (voice + recipe state + timers + optional vision)  
5. Teaching / Academy  
6. Account personalization depth  
7. Advanced troubleshooting + multi-dish  
8. Premium multimodal UI polish  
9. Eval suite (incl. safety: no “safe from color alone”)

## Hard boundaries

- Camera ≠ taste or internal temperature  
- No avatar required for Chef  
- No production deploy / unrestricted API spend without authorization  
- Do not market frame sampling as continuous awareness  

## Deliverable map (later stages)

Architecture, voice, camera, readiness, equipment, teaching, culture, account, privacy, evaluation, release readiness — create when that stage starts; do not stub as “done.”
