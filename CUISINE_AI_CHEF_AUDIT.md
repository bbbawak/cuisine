# CUISINE_AI_CHEF_AUDIT — Chloe

Date: 2026-11-18

## Identity

| Field | Value |
| --- | --- |
| Name | Chloe |
| Role | Cuisine’s AI chef — warm, friendly, insightful, naturally funny, highly intelligent |
| Language | Clear English, subtle French warmth, US-primary audience |
| Dish names | Natural pronunciation by cuisine (Cameroonian, Italian, Japanese, Mexican, Indian, …) — not forced French |
| Code | `CHEF_NAME`, `CHEF_PERSONA` in `shared/chef-voice.js` |

## Voice configuration (candidate)

| Item | Value | Status |
| --- | --- | --- |
| Candidate | Laura — Parisian French | Audition, not locked |
| Voice ID | `MmafIMKg28Wr0yMh8CEB` | Default in `backend/index.js` / env |
| Model | `eleven_multilingual_v2` (env overrideable) | Configured |
| Alt considered | Claudia `WW0JfNPk5DgcQdM0d6X6`; “The Cultured Expat” | Not wired; Cultured Expat ID unverified |
| English naturalness | Required before production lock | **Unverified this session** (endpoint auth / gamma timeout) |
| Audition line | “Hey! What are we cooking today? …” | Ready once TTS reachable |

## Intelligence architecture

```
User text/speech
  → stripChefAddress / softenSpeechTypos
  → interpretChefChatTurn (chat | pause | continue | decide | pantry | recipe | draft | narrow | guide | …)
  → assistant.tsx / AssistantDock handlers
      chat → chefLine (no catalog)
      decide/surprise → improviseCookingPlan (catalog-off dinner agent)
      recipe → searchPublishedCatalog, else improvised labeled plan
      draft → AI recipe flow (labeled)
      pantry → kitchen pantry + plan review
  → optional /api/agent/cook + chefApi.assistant for residual
  → speakEnglish when Sound on
```

Explore/Home dish search continues to use `interpretCookingRequest` — **not replaced**.

## Conversational performance (verified)

- Social: “Hey Chloe, how are you?”, “Are you hungry?” → `chat`, no recipe dump.
- Undecided: “What should I cook?” → `decide/ask` with preference chips.
- Constraints: tired+easy, 20-minute dinner, African not spicy (mood `mild`, exclude spicy, region Africa).
- Named dish: Eru → `recipe`.
- Draft: Pizza Fries → `draft`.
- Foods: chicken/tomatoes/rice → plan from foods.
- Follow-ups: vegetarian, no oven, six people → `narrow` with memory.
- Session: pause stops TTS; continue resumes step line when a plan exists.

Tests: `backend/test/chef-turn.test.js` — 12 passing (2026-11-18).

## Personalization & privacy

- My Kitchen / country / memory toggles on assistant screen (“What Chloe can use”).
- Memory is device-local via `chefMemory`; forget action labeled Chloe.
- Guest path remains useful for catalog/search; full conversational API may require sign-in (error copy updated).

## Hands-free / voice commands

| Command | Behavior |
| --- | --- |
| Pause / Chloe, pause | Stops TTS; pause line |
| Continue / next step / repeat | Plan step advance when plan active |
| Check pantry / add missing / retailer | Implemented as chat actions + URL handoff |
| Set a timer | **Not claimed** — no verified device timer integration |
| Phone barge-in | **Unverified** this session |

## Chloe Mode (immersive)

| Item | Status |
| --- | --- |
| Full-screen orb UI (listen / speak / pause / camera) | Implemented — `ChloeMode.tsx` |
| Back to Cuisine preserves return pathname | Implemented |
| TabBar + HomeSearch + Menu entry | Wired via `openChloeMode` |
| Still-photo vision `/api/chloe/look` | Implemented with safety refusals |
| Continuous live vision | **Not implemented** — UI states this honestly |
| Device timers from voice | **Not claimed** |
| Browser E2E on gamma | Pending after deploy |

## Limitations (accurate)

1. Laura English accent quality not ear-verified in this session.  
2. Live OpenAI coach path still separate from local routing.  
3. Catalog-off improvisation is practical home cooking, not authenticated traditional recipes — must stay labeled.  
4. Secondary copy may still say “AI Chef” in older screens; primary entry points say Chloe.  
5. Vision is still-photo only; food safety never certified from appearance.
