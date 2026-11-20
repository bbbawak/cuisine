# CUISINE_IMPLEMENTATION_CHANGELOG

Date: 2026-11-18 — Chloe Mode immersive voice + vision safety + branding

## Why

Cuisine’s AI chef is named Chloe. Critical banter and constraint turns must not dump unrelated recipes. Voice candidate Laura is configured for audition. Master audit deliverables required by the acceptance checklist. Chloe Mode delivers the storyboard full-screen voice experience with honest still-photo vision.

## Defects resolved

1. “Hey Chloe, how are you?” treated as dish search → strip address + social routing.  
2. “I’m tired and want something easy” misclassified as small talk → SMALL_TALK is bare tired only.  
3. “not spicy” set mood=spicy → mild + exclude spicy; African sets region.  
4. “I have chicken, tomatoes, and rice” could invent a dish title → decide/surprise from required foods.  
5. Pause/continue kinds unused in assistant → stop TTS / resume step.  
6. UI still said generic AI Chef on primary surfaces → Chloe.

## Files changed

### Shared
- `shared/chef-voice.js` — Chloe name/persona, stripChefAddress, social, pause/continue lines  
- `shared/chef-turn.js` — address strip, session control, foods plan, mild/Africa constraints  

### App / UI
- `app/(tabs)/home/assistant.tsx` — Chloe copy, pause/continue handlers  
- `app/(tabs)/menu/index.tsx` — Ask Chloe  
- `app/chef/talk.tsx` — Chloe title  
- `src/features/assistant/AssistantDock.tsx` — sheet title Chloe  
- `src/features/home/HomeSearch.tsx`, `HomeShelves.tsx`  
- `src/features/voice/HandsFree.tsx`  
- `src/features/kitchen/KitchenScreen.tsx`  
- `src/kit/TabBar.tsx`, `src/kit/Premium.tsx`  

### Tests
- `backend/test/chef-turn.test.js` — +3 Chloe cases (12 total passing)

### Docs
- `CUISINE_MASTER_AUDIT.md` (new)  
- `CUISINE_AI_CHEF_AUDIT.md` (new)  
- `CUISINE_END_TO_END_TEST_REPORT.md` (new)  
- `CUISINE_RELEASE_READINESS.md` (updated)  
- `CUISINE_IMPLEMENTATION_CHANGELOG.md` (this file)

### Voice (already present; confirmed)
- `backend/index.js` — Laura `MmafIMKg28Wr0yMh8CEB` default  
- `backend/test/test-env.js` — same ID for tests  

## Tests added / run

- `chef-turn.test.js`: 12 passing  
- Ad-hoc critical utterance matrix: all PASS  
- Local search smoke: Eru/Koki/pepper soup/Cameroon/Japan PASS; several global dishes empty locally  

## Chloe Mode (immersive) — added

- `src/features/assistant/ChloeMode.tsx` — full-screen listening/speaking orb, Back to Cuisine, mic/camera/type
- `src/features/assistant/openAssistant.ts` — `openChloeMode`, immersive flag
- `shared/chloe-session.js` — session state + allergy clarifying question
- `POST /api/chloe/look` — still-photo vision; never certifies food safety from appearance
- TabBar center mic + HomeSearch/Menu entry points
- Persona: patience, allergy ask, vision honesty
- Typo soften: pep per soup, khach apuri, chin chin

## Personal chef + account actions — added

- Planning asks (“what can I cook tomorrow”, guests over) → decide with 1 clarifying Q, never recipe-title miss
- Pantry readiness (“do I have everything for that soup”) → `pantry_check`
- Multi-intent account: friends count + message Jacinta via `/api/chloe/circle` + `/api/chloe/message` (confirm before send; community notice, not invented DMs)
- Guest/occasion memory on constraints (`guests`, `when`, `occasion`)

## Remaining work

- Ear-verify Laura (and Cultured Expat if ID found) in signed-in English session  
- Browser E2E of Chloe Mode journeys (return route, camera deny, reduced motion) on gamma  
- Gamma proof of resolve/generate for dishes missing from local 405  
- Creator Studio P0/P1 retest  
- Continuous live video vision not claimed/implemented — still photo only  
