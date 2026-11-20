# Cuisine Chef — voice agent audit

## What already exists

| Capability | Location | Notes |
|---|---|---|
| Floating / dock chef chat | `src/features/assistant/AssistantDock.tsx` | Now labeled **Cuisine Chef**; search + talk |
| Hands-free cooking commands | `src/features/voice/HandsFree.tsx` | Mic session; speechSynthesis / English TTS |
| English ElevenLabs TTS | `POST /api/voice/tts`, `src/lib/englishVoice.ts` | Voice id `V4hbKpM9VBIJ9lKaWBjM`; sign-in required |
| OpenAI live voice coach | `POST /api/voice/realtime` | Separate from ElevenLabs TTS |
| Chef persona copy | `shared/chef-voice.js` | Warm / serious modes |
| Auth + pantry + kitchen libs | `src/lib/supabase`, `src/lib/kitchen` | Account-scoped data exists |

## What does not exist yet (do not claim)

- Unified tool-orchestrator with typed contracts for all account actions
- Persistent user-approved long-term memory UI with delete
- Explicit Hands-free / Quick Ask / Quiet Guide product modes as first-class prefs
- Wake word “Hey Cuisine”
- Guaranteed background listening on all mobile browsers
- Cross-page conversation continuity as a single session object

## Security notes

- TTS/STT stay behind sign-in middleware
- API keys remain server-side (`.env`, gitignored)
- Do not dump full account records into model context

## Next build order (after visual foundation)

1. One Cuisine Chef shell (compact + expanded) on Atelier tokens
2. Mode preference: Hands-free | Quick Ask | Quiet Guide
3. Scoped tools: search, recipe, pantry, step, timer — confirmation for writes
4. QA with mocks + one controlled live mic test
