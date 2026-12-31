# Cuisine lessons

- A typed reply or mocked transcript does not establish microphone capture, speaker playback, or continued listening. Record each kind of evidence on its own.
- When Chloe answers during cooking, test against the active recipe, step and timer. Chat history can be empty or stale while a cook is open.
- Test natural spoken follow-ups such as “Check 30253” alongside canonical inputs. Verify that the expected data lookup happened and that the answer uses its result.
- Treat retailer prices, cart changes, messages and publishes as verified only when the intended integration confirms the outcome.
- A backend test that fails with `listen EPERM` has not reached its assertions. Grant the required localhost networking permission and rerun before changing application code. A Chrome Crashpad/Mach-port abort before navigation is a browser-host blocker, not a Chloe result.

## Uncommitted files break every other checkout (December 20, 2026)

- Mistake: about 400 new files (for example `shared/chloe-photo-intent.js`, `src/kit/DestinationHeading.tsx`) lived only on the Mac. Committed code imported them, so every GitHub checkout, CI run and outside agent saw a broken build.
- Prevention: before pushing, run `git status --porcelain | grep '^??'` and check that nothing a tracked file imports is untracked. Verify from a fresh clone (`git worktree add`) when releasing.
- Mistake: `backend/.env` was committed before it was ignored, so live keys reached a public GitHub repo. `.gitignore` does not untrack files already committed.
- Prevention: `git ls-files | grep -E '(^|/)\.env$'` must print nothing. Keep keys in Vercel and local untracked env files only.

## On-screen prompts must use the on-device phrases (December 25, 2026)

- Mistake: a starter card sent “Make a grocery list”, but the model-free route only recognized “Help me make a grocery list”. With the model down, the card failed while the old menu wording still worked.
- Prevention: every visible prompt or former button label that is now sent as text needs a unit or browser case proving it is handled without the model. Run Chloe browser tests against the offline staging API, where the model is unavailable.

## Typed and spoken Chloe turns take different routes (December 26, 2026)

- Mistake: a price question worked typed but was answered by the voice small-talk shortcut, which runs before the grocery handler.
- Prevention: every capability check needs both a typed turn and a real-audio turn (macOS `say` into Chrome’s fake microphone with `--use-file-for-fake-audio-capture`). Keep new local-route shortcuts from claiming grocery, price and store requests.

## A filter that silences speech needs tests for what it must keep (December 27, 2026)

- Mistake: the room-talk filter was tested with full food requests and room talk, not with the short follow-ups cooks actually say ("Do I cover it?"), so it silenced them.
- Prevention: test every speech filter three ways: requests, room talk, and food-free follow-ups with a recipe open. Read the words of the reply, not only the "response started" event; she can answer and still have lost the recipe.
- A Realtime `response.create` with its own `instructions` replaces the session instructions for that reply. Include any recipe facts the reply needs.

## Rounding and load can both fake a result (December 27, 2026)

- Mistake: rounding a needed weight up (907.2 g to 908 g) made a 2 lb need buy three 1 lb packs. Prevention: test package counts with needs that equal a whole package.
- Mistake: many test browsers against one local server made good answers look like failures. Prevention: at most two browser conversations at a time, and repeat a failure alone before changing code. Run single backend tests with the suite's own `--timeout 10000`.
- A chat request must not wait for the whole recipe catalog; it is dozens of requests. Use the bundled recipes or a time cap.

## Probe the whole route before calling something broken (December 28, 2026)

- Mistake: a routing probe skipped the safety check that runs first in the app, so a grease fire looked unhandled. Prevention: test a phrase through the same order of checks the app uses.
- Mistake: rewording an approved safety reply broke its test. Prevention: reuse the approved text and add to it.
- Timeouts while the computer is overloaded are not results. Check the load, then rerun the same files when it is quiet.
- Fake providers in tests need ids that are unique across tests that share a database.
- `live-recovery.spec.ts` needs `recovery.config.ts` and a web build in `/tmp/cuisine-recovery-web`. Its failures under the main browser config are not results.
- Before blaming a change for a browser failure, run the same tests on the commit before it, in a separate worktree with its own ports.
- Mocha loads files written for `node:test` but does not count them, so a failure is silent. `npm test` in `backend` still has this gap; use `npm run test:unit` from the project root. Check that every test file appears in the results.
- Run the suites once with no `.env` file. That is how CI starts, and it exposed a startup crash.
- Each GitHub job starts on its own new computer. Install tools such as ffmpeg in every job that uses them, and check a new workflow with those tools hidden from PATH.
- Do not dismiss an old failing browser test as outdated wording until its page has been looked at. One of them was showing a live search bug.
- A word that people use correctly is not a misspelling. Check spelling fixes against a list of ordinary food words.

## A moved feature needs every place that reads it (December 28, 2026)

- Mistake: reels moved to their own store, but the Saved page still looked only among ordinary posts, so a saved reel vanished. The stale browser test would have shown it, and was dismissed as outdated. Prevention: follow a new kind of item through save, reopen, share and remove, in one test.
- React Native Web 0.19 does not turn `accessibilityState.checked` into `aria-checked`. Every checkbox, radio and switch needs both.
- The phone app had not been compiled since LiveKit was added, and could not be. A web build proves nothing about the phone app; the `Phone app` check on GitHub builds and opens it.
- An effect that finishes behind the tab bar cannot be seen. Look at a picture taken in the middle of the movement.
- A new test database takes about a minute of processor time to fill. A test server that has not started yet on a busy computer is not a failure.
- React Native's own `URL` throws on `hostname` and `origin`. `src/lib/phoneSetup.native.js` loads the full version first; put other missing browser features there.
- A phone check must read the current screen. A failed screen read left the old file in place, and the check reported the previous screen.

## Spoken replies and language (December 29, 2026)

- Mistake: the reply language was kept on the last turn, so it vanished, stuck or came back from an old visit. Prevention: conversation-wide settings live outside `lastTurn`, and a switch needs a whole-sentence request.
- Mistake: "Say exactly these words" was sent with the conversation in view, and the voice model answered the cook itself. Prevention: use `readAloud()`, which gives it only the script, and compare the spoken caption with the sent text in a real voice run.
- An open WebRTC call keeps the computer awake but not its display. Voice screens need their own wake lock. Test it in a visible browser: headless Chrome and Playwright's `permissions` option both refuse it.

## Long conversations find what single questions miss (December 30, 2026)

- Mistake: each release was checked with one or two spoken questions, so silence, canned answers and dropped follow-ups went unnoticed. Prevention: before calling Chloe working, run a spoken conversation of several minutes with everyday questions, and read every reply for sense, not only for language and timing.
- Any lookup that can take more than a few seconds must say so aloud.
- Start the local web app with `--port 8099`. Port 19006 is taken by the website itself.
- Asking the live site for a dish it does not have writes a new public recipe. Test that path locally.
