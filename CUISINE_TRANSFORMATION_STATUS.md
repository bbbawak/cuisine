# Cuisine 2.0 transformation status

Part 1 is in progress. Continue in the existing application checkout. Expo Router remains the navigation layer, ThemeProvider provides shared colors, and Kitchen search filters the existing inventory without changing persisted data.

| Area | Evidence | Remaining |
| --- | --- | --- |
| Application shell | Earlier release includes install guidance and app-update controls. Shared light palette was rebuilt locally. | Screen-specific visual review, screenshots, and phone install checks |
| Digital Kitchen | Added a storage-aware ingredient search in My Kitchen. Counts still describe the whole storage location. | Seeded browser interaction checks, grocery recognition accuracy, and editing on device |
| Cooking | Prior local checks verified published recipe selection, serving changes, step recovery, and simulated voice reconnect. | Physical microphone and real network testing |
| Community and Studio | Prior automated checks covered creator and video workflows. | Authorized signed-in tests of publish, export, and social actions |
| Groceries | Prior live Kroger cart handoff was reported. | Fresh provider-by-provider stock, deals, cart and checkout evidence |

Inventory source is `app/`. Dynamic routes need real fixtures and authenticated states need authorized accounts. A route listing or a successful mount does not establish that its controls work.

Production release is a separate step. Keep all unrelated local changes outside the release candidate. Inspect the currently promoted deployment, smoke-test the candidate on preview, and preserve the previous deployment ID so it can be promoted again if a regression appears.

The next implementation pass added a Use soon shelf in My Kitchen using only valid saved dates from today through three days ahead. It also added Discover shortcuts to Occasions and All destinations. TypeScript, diff checks, and the focused Discover and expiry suites passed. Browser click-through of the new controls and real-device review are pending.

Saved recipes now supports Saved order, A to Z, and Quickest. Sorting applies to the filtered results and resets pagination. Recipes without a recorded time sort last under Quickest. The sort changes display order only. TypeScript and diff checks passed. A browser check with a seeded saved library is still pending.

## Part 2 started

The focused Chloe canvas now renders the newest user turn and replies after it. As soon as the next user turn arrives, the previous reply leaves the canvas, while History and the existing stored transcript remain available. This is a presentation change. It does not implement the rest of Part 2's memory, retailer, voice, or generative UI requirements.

TypeScript, diff checks, and 210 focused Chloe tests passed, including a 100-line canvas regression. Real-device visual transitions, persisted long-conversation continuity, and Part 2's full scenario matrix remain unverified. The reference Navan video was not supplied with the brief. No deployment occurred.

## Production release

Promoted Vercel deployment `dpl_2rmnRRdFfuCjL7SvcN4Vjxisc7ya` after candidate checks. Current production source was used as the baseline. This release restores recipe-card replies in Chloe's History without duplicating them on the focused canvas. Rollback target is `dpl_DF7oYwWbEfhHrXh9tXrBG8Vm2Zpb`.

TypeScript and 294 focused tests passed. The public domain served the new bundle across 13 route URLs, the standalone manifest, and a measured recipe payload. Shell checks do not establish interaction coverage. The full backend run reported failures, including missing Cuban sandwich photo credit. Complete real-device and signed-in provider verification is still open.
