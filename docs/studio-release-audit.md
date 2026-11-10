# Cuisine Studio release audit

**Release decision: hold.** The current changes are local. A staging deployment and pull request are pending the release gates below.

## Team and findings

| Reviewer | Evidence | Priority findings |
|---|---|---|
| Editor and UX | Source review of recording, clip editing, drafts, and publishing | Last-clip removal could resurrect old footage after refresh. Smart edit can discard the source needed for Undo. Caption offsets can become stale after timeline changes. |
| Media engineering | Source review and 12 passing render/edit tests | Composition requests could race after the rate-limit await. FFmpeg failures could silently remove labels. The worker and files remain local to one server. |
| Independent release auditor | Read-only review before and after changes | JSON-mode reads bypassed media authorization. Publishing lacks durable idempotency. Hosted durability and creator browser journeys remain open. |

These were three actual parallel reviewers. Product direction, implementation, test integration, and report writing were handled by the coordinating agent. The ten roles in the brief can be scheduled as review lanes on subsequent iterations. Competitive benchmarking, creator simulations, and AI/cooking evaluations have no independent execution evidence in this pass.

## Implemented and verified

- Video delivery fails closed when the database is unavailable. Uploads require authenticated media storage. Media visibility checks refresh Community state before deciding access.
- Concurrent identical composition requests share a job within one process. Ready composition reuse checks that the output still exists. Worker persistence exceptions surface as failures.
- FFmpeg failures no longer trigger a second export with overlays removed.
- Empty drafts can be restored. Removing the last clip leaves Undo available and schedules saving the empty draft. Browser recovery still needs verification.
- A synchronous client guard prevents simultaneous publish clicks. Server retries after a lost response still need durable idempotency.
- A GitHub Actions workflow runs type checking plus Studio editing, media HTTP, FFmpeg, and authorization tests. The workflow has not run in hosted CI.

## Verification and limits

Run from the repository root:

```sh
npm run typecheck
cd backend
./node_modules/.bin/mocha --require ./test/test-env.js test/studio-media.test.js test/studio-workflow-http.test.js test/studio-edit.test.js test/studio-account-authority.test.js --timeout 60000 --exit
```

The focused suite passed 26 tests. It includes generated video fixtures, real FFmpeg rendering, FFprobe stream inspection, concurrent composition requests, and separate identities for ownership checks. The original localhost port refused the connection. The rebuilt preview loaded the Studio entry screen at http://localhost:19045/studio/create, with recording, upload, recipe, and draft controls visible. This verifies page rendering only. TypeScript and the web build passed locally. Real cooking footage, the full creator browser journey, physical mobile devices, accessibility performance, and production permissions remain unverified.

## Next release gates

1. Add durable storage and rendering across processes. Verify restart recovery, expired media URLs, and access revocation during database outages.
2. Give publishing a durable idempotency key. Test response loss, multiple tabs, authorization, and correct linked recipes in Community.
3. Preserve full timeline snapshots for smart edit undo and invalidate captions when timing changes. Verify all edits, including the last clip deletion, through refresh.
4. Execute missions A–H with licensed cooking footage, isolated accounts, desktop and mobile browser evidence, and FFprobe output. Record time, actions, failed attempts, recoveries, and completion per mission.
5. Complete missing editing features, export downloads, supported recording controls, and AI assistance with creator review. Keep release blocked until an independent reviewer reruns the affected journeys.

## Competitive scorecard

Use the same clips, target duration, recipe reference, export settings, and task definitions for Cuisine, CapCut, TikTok, Instagram, InShot, Splice, Canva, and Adobe. Score each category from 0 to 5. A 0 means the mission could not complete, 3 means it completed with documented workarounds, and 5 means it completed within the agreed time and quality limits. Mark untested categories separately and publish a weighted score only when all categories have evidence.

| Category | Weight | Evidence to collect |
|---|---:|---|
| Editing | 20% | Trim, split, rearrange, mix, caption, and undo without loss |
| Ease of use | 15% | Time and actions to first usable cut |
| AI automation | 15% | Correct clip selection, caption error rate, editable corrections |
| Reliability | 15% | Export success, duplicate prevention, network recovery |
| Output | 10% | FFprobe validation, playback, sync, and visual review |
| Cooking | 15% | Recipe identity, traceable steps, quantities supported by footage or narration |
| Mobile | 5% | Completion and touch interaction on mobile |
| Accessibility | 5% | Keyboard completion, labels, focus, and screen-reader checks |

No competitor measurements or overall score are available. No superiority claim is supported.
