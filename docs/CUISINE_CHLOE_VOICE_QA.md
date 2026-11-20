# Chloe voice QA

Tested on 19 November 2026 against a local build. Not deployed.

Rerun with `BASE=http://127.0.0.1:19019 node scripts/chloe-voice-check.cjs`. It drives Chloe Mode in a real browser:
- It uses a scripted microphone that behaves like Chrome's continuous speech recognition, and a recorded browser voice.
- It can make her own speech leak back into the mic, as real speakers do.
- `/api/agent` and `/api/voice/tts` are stubbed, so it costs nothing.

## Before the fixes: 4 of 13 scenarios passed

| What the cook did | What Chloe did | Cause |
|---|---|---|
| Said "what should I cook tonight", exactly as her greeting suggests | Silence | The echo filter removed any words that also appeared in her last sentence, even when said after she stopped. Only "tonight" was left, and it was discarded as too short. |
| "I have chicken and some tomatoes", "how long does it take", "what is the best way to cook egusi soup" | Silence | The speech gate was built for an always-on room mic. It refused anything it could not prove was addressed to her. |
| "honey can you grab the kids from school" | Answered it | The same gate counted "can you" as a request to her. |
| "can you give me a recipe for jollof rice" | "Before we start, any allergies…?" and never came back to jollof | The allergy question replaced the answer instead of following it. |
| "no allergies" | "That is a safety question… if anyone is hurt or unwell, stop cooking and get help" | One word list both set a serious tone and triggered the emergency script, and "allergies" was on it. |
| "tell me about jollof rice", "how long does it take" | "Tell me a dish you want…" | Local canned lines answered before the AI was asked. |
| "what should I cook" (asked twice) | The same three dishes every time, whatever was in the pantry | A fixed list answered before the AI was asked. |
| Follow-up questions | The AI got no conversation history | The voice callbacks read a stale copy of the conversation. |
| Two sentences in one breath | Earlier sentences could be re-added or glued to the next turn | Chrome re-lists every earlier result in a session, and all of them were merged each time. |

## Fixes

- **`shared/chloe-voice-gate.js`:** in Chloe Mode, speech is for her by default. She stays silent only for:
  - talk aimed at someone else ("honey…", "mom…", "grab the kids", "did you see the game")
  - TV and news
  - adverts
  - filler sounds
  - unfinished sentences (she waits for the rest)
  - a copy of her own voice
- **`src/features/assistant/ChloeMode.tsx`:**
  - **AI first:** anything with content goes to the AI, with the conversation, pantry and saved allergies. The fixed lines are kept only as a fallback when the AI can't answer.
  - **Allergy question:** asked once, after a real answer.
  - **Echo:** her words are peeled off only from speech that started while she was talking. Afterwards, only a near-whole repeat of her last sentence counts as a late echo.
  - **Mic results:** each result is taken once.
  - **History:** it comes from a live reference, not a stale copy.
- **`shared/chef-voice.js`:** a new `isEmergencyTalk` covers fire, cuts, choking, allergic reactions and poisoning. Only these get the instant safety line, in both Chloe Mode and the assistant dock. "No allergies", "is it undercooked?" and "the rice is a bit burnt" go to the AI.
- **`src/lib/englishVoice.ts`:** if her voice clip from the server takes more than 8 seconds (it was 25), the browser voice speaks instead, so she is never silent for long.

## After the fixes: 15 of 15 passed, twice in a row

1. Opens, greets, then listens.
2. One question gets one answer, then the mic reopens.
3. Follow-ups carry the conversation (history of 1, then 3, then 5 lines).
4. Her own voice leaking into the mic is ignored.
5. Echo during a long answer neither cuts her off nor starts a turn.
6. The cook interrupts her: she stops and answers the new request.
7. A thinking pause mid-sentence is one turn.
8. Two sentences in one mic session are not duplicated.
9. Talk aimed at someone else in the room is ignored.
10. The mic recovers after a no-speech error and after the browser ends a session.
11. "What should I cook" reaches the AI with the pantry and saved diets, not a fixed list.
12. "Stop" pauses her and she stays quiet.
13. After the allergy question, the AI gets the original jollof request in the history.
14. After "stop", tapping the mic and "Chloe, continue" brings her back.
15. With echo on, a real interruption still stops her.

The 43 existing Chloe unit tests still pass.

## Not tested here

- **The AI's answers:** whether they are good needs the live model, which is billed. Locally the API has no key, so Chloe uses her fallback lines.
- **Real devices:** real speech recognition (accents, kitchen noise), real speaker echo on a given phone, and the voice service's speed all need a real device. How the browser's speech recognition behaves differs between Chrome, Safari and Android browsers, so each should be tried once.
