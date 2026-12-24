# Chloe voice blueprint: evidence and remaining work (2026-12-24)
The supplied 16-page blueprint defines acceptance behaviors, not a claim that all scenarios are deployed. There are 115 scenarios in its existing test fixture (127 actual utterances across 18 sections; four proactive scenarios have no utterance). Admission of a transcript is **not** end-to-end execution of a tool.

## Fixed in this change
* Replaced hard-coded reminder saves with user-entered task/day/time, local date/time calculation, explicit missing-detail clarification, durable account-scoped local storage, readback, cancellation/listing, bounded open queue and due deduplication. Delivery is **foreground-only**; no background notification or calendar claim.
* Dinner-time preference proposals require consent; explicit unambiguous commands save and read back the exact requested time. Read/forget act on that account's local preference. No migration of ownership-ambiguous legacy global keys.
* Backend signed-in identity, not just Supabase identity, now namespaces Chloe's local conversation. Old unowned guest history is not automatically disclosed. Proactive welcome and pantry expiry suggestions require explicit opt-in.
* Permission-first WebRTC startup allows 30 seconds for the browser's prompt, bounds SDP exchange, and keeps actionable errors visible. A serverless socket health flag isn't proof of direct-browser WebRTC failure; the API mints an ephemeral session and the browser negotiates with its voice provider.
* Explicit pantry stock statements use the existing draft/confirm path instead of blueprint-only scripted claims.

## Test scope
* Actual production web voice transport was exercised in Chrome with a local WebRTC signaling peer and synthetic transcript events: one token call, one SDP call, connected, measured inbound audio RMS 0.096468, temporary tracks stopped. No live OpenAI session or phone hardware used.
* Permission denial takes no provider token, cancellation while token pending releases media, and token rejection doesn't negotiate the peer. Existing startup regression suite passed four tests.
* Existing blueprint admission + kitchen lookup checks, and new real local-store operations: 122 tests passed. This does not certify all blueprint scenarios or live provider execution.
* TypeScript passed after adding the local preference UI handler, opt-in guard and account scoping.

## Capability audit (scope of existing code; not new release certification)
| Domain | Current implementation and boundary |
|---|---|
| Natural conversation and context | Typed and realtime client route, transcript admission; real voice session/provider and physical phone not tested here. |
| Global cuisine | Search/published catalog and source inventory. URL count does not establish complete dish coverage or recipe accuracy. |
| Discovery | Published catalog and pantry-aware recommendations; quality depends on records. |
| Photo and camera | Explicit user initiation; previously tested with generated media fixture, not physical device. No background view. |
| Inventory and history | Draft/confirm and saved-state lookup. Explicit quantity correction routed to actual kitchen adapter. |
| Local pricing, basket, fulfillment | Existing read/quote/compare and review handoff, no real order or payment attempted. |
| Step guidance and timers | Existing recipe revisions/step and timer handlers; device notification and physical tests separate. |
| Rescue and safety | Advice constrained by evidence; no visual claim without actual observation. |
| Meal planning and schedule | Existing plan review/save and local reminder features, not third-party calendar delivery. |
| Driving | Existing safe-order review intent; no speed/location sensing or physical driving certification. |
| Hosting/invitations | Invitation drafts and review; no invite sent in this test. |
| Nutrition/allergies | Existing dietary constraints; no medical assurance, packaged ingredient verification required. |
| Proactivity | Explicit opt-in; user-created local reminders work while the app is visible. |
| Consent and memory | Account-scoped dinner time, explicit proposal, readback and deletion from standing preference; transcripts remain until user deletes them. |
| Creator studio | Existing capture, review, moderation and publish path; no user clip posted by this audit. |
| Occasion context | Existing user-supplied occasion; calendar/weather not implied to be connected. |
| Multi-tool results | Existing verified output/review paths; no externally consequential action in the tests. |
| Trust | Distinguish scripted fixture, actual local state, provider quote and real external transaction; do not certify unavailable integrations. |
