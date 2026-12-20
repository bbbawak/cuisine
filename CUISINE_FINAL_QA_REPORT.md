# Final QA report

This pass is a start, not a completed audit.

- Routes discovered as app files: 99 `.tsx` files under `app/`.
- Routes opened in production: `/home`, `/kitchen`.
- Automated tests executed in this pass: 44 mocha tests, all passing, plus one Node routing script of 10 prompts.
- Failed: 0 of those 44 after the banter fix. The first run failed to load because `chatBanterLine` was imported from the wrong module. That was corrected before the passing run.
- Blocked: microphone pipeline, long voice sessions, 36-screen browser pass, retailer carts, receipts, Studio export, community multi-account, security isolation, performance.
- Not run: the proposed 1,250 cases. No score out of 100 is assigned.
- Defect repaired: D01, hungry and “how are you” banter.
- Voice: not tested with audio. Eight-minute failure not reproduced.
- Production: `https://chefbuddy-gamma.vercel.app`. Home showed the roast chicken and a real tonight plan. Kitchen showed five places at 0 items for the signed-in production account.

Rollback for the banter change is reverting `resolveChloeLocalReply` in `backend/agent.js` and the assertion in `backend/test/chloe-care.test.js`.

## Follow-up verification

| ID | Environment | Result | Evidence |
| --- | --- | --- | --- |
| QA-01 | Fresh local API, production handlers, isolated fixtures | PASS | `POST /api/agent/cook`, “I have eggs, tomatoes, and onions, 20 minutes, and I’m cooking for two.” Before the correction, the preview API listed “I’m” as a fourth ingredient. The fresh API returned exactly eggs, tomatoes, and onions, 20 minutes, two servings, and qualifying options with quantities to check. Request was read-only. |
| QA-02 | Local application, in-app browser | PASS | With the microphone timed out, Chloe accepted the same prompt by keyboard and offered Scrambled eggs with tomato, Tomato and onion omelette, and Eggs with tomato. The cards showed 13, 13, and 15 minutes, two servings, and the missing items. The first action opened the published recipe at two servings. |
| QA-03 | Local application, in-app browser | PASS | In that recipe, opened Cook Mode, started a five-minute timer, marked the first step done, then reloaded. Step two, its beaten-eggs instruction, two servings, and the five-minute timer were present after reload. |
| QA-04 | Local application, twelve HTTP route probes | PASS for response status | Home, Discover, Plan, Kitchen, Community, Studio, Groceries, Saved, Occasions, All Destinations, recipe detail, and Cook Mode returned HTTP 200 from the preview server. This preview serves an app shell for route paths, so the status does not verify rendering or route-specific actions. |
| QA-05 | Automated integration tests with controlled services | PASS | 270 tests passed in the focused run, including interrupted-response ordering, no-evidence recipe handling, 50 callers sharing one recipe generation, recipe assets, and cooking intent. |
| QA-06 | Synthetic microphone browser harness | BLOCKED | Playwright’s default executable was missing. Installed Google Chrome exited before opening the scenario. Playwright’s downloaded Chromium also exited because the sandbox denied macOS Mach-port registration. No audio entered Chloe. |
| QA-07 | Browser visual and accessibility audit | NOT RUN in full | All 36 Chloe interface states, full route walkthrough, signed-in Community and Studio writes, retailer cart checks, and real microphone duration remain open. |

The photo manifest was rebuilt against 430 assets. The Cuban Sandwich test now checks the generated-image label for that catalog entry and keeps credit checks for photographs. The evidence integration fixture now simulates a completed web search and supplies an exact alias for its concurrency case. This run did not deploy.

Final rerun after the fixture repairs passed all 1,530 backend tests with zero failures. TypeScript, the service worker checks, and the 430-file manifest check also passed. The focused tests overlap the full suite and are not added to its count.
