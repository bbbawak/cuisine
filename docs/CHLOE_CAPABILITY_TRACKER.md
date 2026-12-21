# Chloe capability tracker

Statuses: NOT STARTED, IN PROGRESS, PASSED, FAILED, BLOCKED.

A local pass and production verification are tracked separately. A unit test verifies the logic it executes. Microphone acceptance requires a real capture.

| ID | Capability | Status | Evidence | Not run |
| --- | --- | --- | --- | --- |
| CHL-001 | Natural greeting. “Hey Chloe” gets one greeting from the existing hello lines. No recipe lookup, no second paraphrased reply, and a real cook or reconnect line is kept. | BLOCKED | 4 passing in `backend/test/chloe-chl-001.test.js`. Greeting assertion in `backend/test/chloe-transcript-repair.test.js` passed with the prior repair file (9 passing). Chef voice, chef turn, Stage 1 routing, and the live reply queue passed in the same run (61 passing before the last assertion fix). Spoken turns claim the reply and send one exact hello through the reply queue. | A microphone conversation was not run. This build is not deployed. Duplicate audio, the listening animation, and a 90-minute session were not observed. |
| CHL-002 | Hearing check. “Can you hear me?” | NOT STARTED | | |
| CHL-003 | “Stop talking.” | NOT STARTED | | |
| CHL-004 | “Continue.” | NOT STARTED | | |
| CHL-005 | Silence does not start a reply. | NOT STARTED | | |
| CHL-006 | Internet disconnect restores the same context. | NOT STARTED | | |
| CHL-007 | A 90-minute cook keeps or restores the conversation. | NOT STARTED | | |
| CHL-008–CHL-020 | Requested as the rest of the voice engine. Individual definitions were not in the repository. | NOT STARTED | | |
| CHL-021 | Intent, not a recipe name. An unrelated question is not looked up as a dish. A technique question uses the written guide. A named dish stays a dish. Prior cuisine and diet stay on the turn. | BLOCKED | 3 passing in `backend/test/chloe-chl-021.test.js`. With the greeting, turn, cooking-intent, transcript, and Stage 1 files: 55 passing. A question is not revised into the open dish when it names a country. “Is it raining?” still asks for a ZIP. A missing Jollof card says the recipe could not be loaded. | Not spoken into the microphone. Not deployed. “No” and “Something else” can still be read as dish names. That is later rejection handling. |
| CHL-022 | Answer the question that was asked. A named dish stays the subject for “something else,” “something vegetarian,” and “show me a picture.” A weather meal is a catalog dish. The model cannot replace that answer with the language rule. | BLOCKED | 3 passing in `backend/test/chloe-chl-022.test.js`. With CHL-021, the transcript repair, and the greeting file: 19 passing. Senegal stays Senegal. A picture request uses the named dish. A weather meal is a published soup, and a forecast still asks for a ZIP. | Not spoken into the microphone. |
| CHL-023–CHL-040 | Topic changes, corrections, and clarification beyond the dish just named. The Phase 2 table below is the acceptance list for this range. | PASSED LOCALLY (owner-reported) | Cuisine owner reported a Phase 2 local pass on 2 December 2026. Automated coverage is in `backend/test/chloe-phase2.test.js`. Individual capture artifacts were not supplied with the update. | This build has not been deployed or verified in production. |

## Phase 2 — Reasoning

The prompt and turn router share one rule for each case. The owner reported a local Phase 2 pass. The separate CHL-021 and CHL-022 acceptance gates above remain open.

| ID | Capability | Voice test | Result |
| --- | --- | --- | --- |
| 021 | Greeting | “Hey, what's up?” | Conversational hello. No dish lookup. |
| 022 | Hearing | “Can you hear me?” | Hearing check. No dish lookup. |
| 023 | Intent | “I'm hungry.” | Meal ideas. |
| 024 | Follow-up | “Something else.” | Another dish in the same cuisine. |
| 025 | Subject | “Tell me more about that.” | Stays on the open dish. |
| 026 | Ordinal | “I want the second one.” | Selects the second shown idea. |
| 027 | Correction | “I meant Senegalese, not Italian.” | Keeps Senegalese. |
| 028 | Rejection | “No, I don't want that.” | Stops the rejected dish. |
| 029 | Incomplete | “Maybe something with rice…” | One rice question. |
| 030 | Pronunciation | “Chebujen.” | Names Thieboudienne. |
| 031 | Diet | “No meat.” | Meat stays out. |
| 032 | Several limits | “Under $10, vegetarian, no oven.” | Budget, diet, and no oven. |
| 033 | Mood | “I'm exhausted.” | One short meal. |
| 034 | Time | “I only have ten minutes.” | Stays inside ten minutes. |
| 035 | General question | “Who invented the microwave?” | Answers the history question. |
| 036 | Topic switch | Soup, then “What's the weather?” | Asks for a forecast ZIP. |
| 037 | Language | An English dinner question. | Stays in English. |
| 038 | French | “Continue in French.” | Answers in French and keeps the dish. |
| 039 | Known details | Servings and foods already named. | Does not ask for them again. |
| 040 | Show, don’t cook | “Show me the recipe.” | Displays the recipe and does not start cooking. |

## Phase 3 — Recipe discovery and accuracy

Cases 041–048. The turn is `shared/chloe-phase3.js`. Suggestions come from the published catalog and My Kitchen. A unit test checks the filters and the Eru gap. A row is not passed until the typed turn and the microphone turn agree with the card and the saved session.

| ID | What to say | Pass condition |
| --- | --- | --- |
| 041 | “What should I make for lunch? I have 15 minutes and no oven.” | Suggestions fit lunch, the time limit, and the available equipment. |
| 042 | “Actually, use what I have.” | Chloe reads My Kitchen, preserves the earlier limits, and identifies any missing ingredients. |
| 043 | “Something else, vegetarian and no peanuts.” | A different eligible option. Time, equipment, and the new diet stay. |
| 044 | “I want to make Bongo Chobi with fish.” | Resolves Mbongo Tchobi, selects the fish version when the card lists fish, and shows that recipe. |
| 045 | “How do I make Eru?” then “I have dried leaves. Make it for four.” | Uses a recipe that matches dried leaves and scales it to four, or identifies the catalog gap. |
| 046 | “Show me the second one.” | Opens the second option and saves that recipe, or asks which dish when there is no shortlist. |
| 047 | “Actually, make it for six.” | Keeps the selected recipe and updates the reply, the card, and the saved session to six. |
| 048 | “Continue in Haitian Creole. Ki premye etap la?” | Answers in Haitian Creole with the first written step at the saved serving count, and does not start cooking. |

Phase 3 passed locally. Typed and spoken checks passed for 041–048. Spoken 048 transcribed “Kontinye an Haitian Creole. Ki premye etap la?” and answered the written Caprese step in Haitian Creole for six. The card and saved session stayed at six servings, and the next transcriber language was `ht`. The paused cook stayed Scrambled eggs with tomato, step 2. The English and French language-switch checks still pass. Production verification remains pending.

Phase 4 passed locally. Typed and spoken checks passed for the fridge, the ginger, the grocery draft and one approval, the Edeka receipt, the Kara coconut cream label, and the chicken photo. The receipt kept radishes, cheese, bacon, Dornfelder, and clementines, left out both L&M Blue lines, and did not change My Kitchen. The label was read as coconut cream, not coconut milk. The chicken photo asked for 165°F, 74°C. The paused cook stayed Scrambled eggs with tomato, step 2. Production verification remains pending.

## Foundation phase 1 — conversation

Not passed. The seven lines are in `backend/test/chloe-phase1.test.js`. A continuous 10-, 20-, or 30-minute microphone session was not run. The realtime client secret is 60 minutes. A dropped link within eight minutes resumes the same task. A longer gap keeps the task and says the gap was longer than eight minutes.

| Line | Result |
| --- | --- |
| Hey, Chloe. Can you hear me? | Spoken hearing check. No recipe search. |
| Are you hungry? | Humor. No meal search. |
| Um... wait a second. | Waits. No tool. |
| Stop talking. | Stops speech and keeps the open dish. Physical playback was not recorded. |
| Where were we? | Names the open dish. |
| What's the weather in my city? | Asks for a ZIP code. Does not search the pantry. |
| Ann pale kreyòl. | Creole reply, keeps the dish. The next voice session drops the English-only transcript lock. |

## 2 December 2026, evening

`npx mocha --require ./test/test-env.js 'test/chloe-*.test.js'` in `backend` finished with 280 passing and 0 failing. That is the logic layer. The local recipe API and the Occasions screen also served the Dry-Brined Turkey plate on a phone-sized and a desktop-sized viewport. That is a local logic, API, and screen pass for that plate. It does not replace a microphone, camera, retailer, or production check, and it is not 100% end-to-end capability coverage.

The named originals `Chloe_AI_Agent_Complete_Capabilities_and_Chat_Examples.pdf` and `Chloe_Mic_Agent_Implementation_Prompt.md` are not in this repository. The PDF on disk is the 38-page Cuisine Concierge showcase, 35 illustrated use cases. The 15-phase voice pack is a reconstructed execution pack, not that missing prompt. CHL-008–CHL-020 remain a source gap. No proposed utterances were assigned those IDs.

The case-by-case status is in `docs/CHLOE_COVERAGE_MATRIX.md`.
