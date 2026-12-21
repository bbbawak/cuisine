# Defect register

| ID | Severity | What happened | Fix | Retest |
| --- | --- | --- | --- | --- |
| D01 | P2 | “Are you hungry?” and “How are you?” received the same hello as “Hey Chloe”, which pushes the person to name a dish. | Casual questions use `chatBanterLine`. A short hello stays the hello. | `chloe-care`, `chef-voice`, `chef-turn`, `chloe-voice-stage1`: 44 passing. |

| ID | Severity | What happened | Fix | Retest |
| --- | --- | --- | --- | --- |
| D02 | P2 | The meal planner treated “I’m” as an ingredient when a pantry brief used a curly apostrophe. | Normalize typographic apostrophes before parsing. | Passed the exact request against a fresh local API and the parser regression. |
| D03 | P2 | The checked-in asset manifest omitted a file present in the web photo directory. | Regenerate the manifest. | Static manifest check passed against all 430 entries. |
| D04 | Test | A Caribbean recipe test required photo credit for a generated image, and two evidence tests expected a draft even though their fixtures supplied insufficient evidence. | Keep AI labeling and photo credits distinct. Stub a completed web search and distinguish no-match rejection from valid concurrent generation. | Focused run passed with 270 tests. |
| D05 | P2 | The local France feature showed “Photograph not available yet” for Banana and yogurt and Butter and sugar crêpes. | Open. Both recipe rows lack a matching asset. | Observed in the local browser Home accessibility tree. |
