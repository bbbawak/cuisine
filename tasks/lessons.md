# Cuisine lessons

- A typed reply or mocked transcript does not establish microphone capture, speaker playback, or continued listening. Record each kind of evidence on its own.
- When Chloe answers during cooking, test against the active recipe, step and timer. Chat history can be empty or stale while a cook is open.
- Test natural spoken follow-ups such as “Check 30253” alongside canonical inputs. Verify that the expected data lookup happened and that the answer uses its result.
- Treat retailer prices, cart changes, messages and publishes as verified only when the intended integration confirms the outcome.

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
