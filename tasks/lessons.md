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
