# Chloe voice test results

## Not run

No synthetic or recorded audio was sent through microphone capture, transcription, or playback. Durations of 5, 8, 15, 30, 60, and 90 minutes were not measured. Male, female, accent, noise, and interruption audio were not played.

Do not treat the conversation routing file as a voice result.

## What the code does, unread as a passing test

- `COOK_VOICE_SECONDS` is 3600. That is the client-secret lifetime, not proof a call lasts an hour.
- `VOICE_RECONNECTS` is 8 attempts, not an 8-minute timer.
- Provider codes `session_expired`, `session_timeout`, and `session_duration_exceeded` call `recoverLiveVoice`.
- Speech that starts while a reply is playing sends `response.cancel` and clears the audio buffer. That behavior is unit-tested in `backend/test/chloe-barge.test.js`. It was not heard in a browser.

## Eight-minute report

No session was held to eight minutes, so the reported stop was not reproduced and not given a cause.

## Follow-up browser attempt

The local web app displayed “Microphone access timed out.” The text composer still accepted the pantry brief and returned three cooking options. The standalone scripted microphone harness could not open its default Playwright browser because the executable was missing. A retry using installed Google Chrome aborted before opening the app. Routing and response-order tests passed in the focused automated run. The audio path and eight-minute cutoff remain unmeasured.

After downloading Playwright’s official Chromium build, a third launch was attempted. macOS denied Chromium permission to register its Mach-port service, and the process exited before opening Cuisine. This confirms the launch blocker for both available browser binaries.
