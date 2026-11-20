# Fix log, 19 November 2026

Codex (the VS Code extension) had been editing, committing and deleting files in this repository since 15 November, alongside Claude. At the owner's request it was stopped, and the damage was repaired. Nothing in this log is committed or deployed.

## What Codex left broken, and what was done

| Area | Problem | Fix |
|---|---|---|
| Photos | 96 photos deleted, including Ndolé, Miso, Roast Turkey, Glazed Ham and Pumpkin Pie. 88 had been converted to JPG while the code still pointed at PNG. 46 were recompressed. | All restored from git. The half-done copies are kept in a backup folder, not deleted. 97 code paths point at real files again. |
| Image spending cap | Raised from $25 to $55 a month for paid image generation, labelled "user-requested". | Back to $25. Raising it needs the owner's approval. |
| Unvetted recipes | 185 recipes for Italy, China, France and the UK, plus a test demanding 60 per country. 105 of the 185 fail the recipe contract. | Not imported. The test moved to `backend/pending/` with a note. |
| Search: pantry questions | "What can I cook with my pantry?" was read as a lunch category. | The pantry check now runs first. |
| Search: lists of foods | "rice eggs tomatoes onion" was read as "recommend a rice dish". | A bare list of foods, or "I have…", is an ingredient search. |
| Search: quick lunch | Chickpea salad and other salads were dropped from lunch searches. | Salads count as a lunch. They still count as sides at dinner. |
| Search: discover | The home "discover" request asked for 4 recipes and returned 407. | It returns a varied handful again. |
| Chloe session | Every update wiped the draft message, the last turn and the active recipe, so "yes, send it" never worked. | Those fields are kept. |
| Palette | Silently changed to a darker teal. | The approved forest, ivory, lime and terracotta are back. Codex's new colour names now map to the approved colours. |
| Navigation and Home | The approved tab bar, wide-screen sidebar, Home layout and plain backdrop were replaced. | Restored from the 13 November snapshot (`86fcbaf8`), at the owner's choice. Chloe's mic is added to the tab bar. |
| Type check | 83 errors. | 0. |

Tests updated because the behaviour changed on purpose:
- **Named broth:** the generic "Stock" is now a named broth.
- **Card images:** smaller card images, and no tracking parameters on photo addresses.
- **Search paging:** results are paged by position.
- **Eru note:** reworded.

## The robot voice

Chloe plays a tiny silent clip on the first tap, so the browser allows her later audio. That clip was a corrupt MP3, so two things went wrong:
- It never unlocked audio.
- Its error event fired after the real ElevenLabs clip had started loading, so the app took the real clip for broken and switched to the device voice.

Production logs showed no failed voice requests in the past week, which fits: ElevenLabs answered, but its clip was never played.

The fix:
- **A valid unlock clip:** generated with ffmpeg.
- **Stale errors ignored:** the player ignores errors from earlier clips.
- **A faster model:** ElevenLabs Flash replaces the slowest, highest-quality model.
- **Speech in parts:** long replies start playing after the first sentence.
- **A visible reason:** when Chloe uses the device voice, she says why on screen (key rejected, credits used up, timed out, or playback blocked).
- **A higher guest limit:** 150 voice clips an hour, up from 40.

## GPT Realtime for signed-in cooks

At the owner's choice, Chloe Mode now connects to GPT Realtime for signed-in cooks: `gpt-realtime`, voice "marin", with live transcripts of both sides. Guests, or anyone whose Realtime connection fails, keep the ElevenLabs path. Confirmations to save a recipe or add groceries appear as Yes and No buttons.

## The OpenAI account is out of credit

A live Realtime test on 19 November reached OpenAI, which refused with: "You have no credits remaining", code `credit_balance_exhausted`. Every Chloe answer uses the same OpenAI account through `/api/agent`. While the balance is empty, Chloe can only use her short built-in lines, which explains much of her sounding "off".

Chloe now says so on screen:
- "Chloe's AI is out of credit (OpenAI billing)…"
- "Live voice is off: the OpenAI account is out of credit…"

Adding credit at platform.openai.com, under Settings and then Billing, is needed before the AI answers or GPT Realtime can work.

Live Realtime test, with one signed-in test account and a recorded question played into a fake microphone:
- The server created the Realtime session.
- OpenAI refused the audio connection for lack of credit.
- Chloe fell back to the standard voice and showed the reason.

How good Realtime sounds can be judged once the account has credit.

Other fixes from the browser suite:
- **Sidebar overlap:** on wide screens the restored sidebar covered the left of every page, which hid the recipe page's Back button. The page offset is restored.
- **Chloe closed instantly:** hiding the tab bar while Chloe is open made her close at once. Fixed by keeping Chloe Mode mounted in one place.
- **Explore wording:** the approved heading "A world of flavors." is restored.

## Checks

- Backend: 1,145 passing.
- Holiday and image tests: 16 passing.
- Script suites: 14 of 14.
- Type check: 0 errors.
- Chloe voice check (`scripts/chloe-voice-check.cjs`): 17 of 17.
- Browser suite (phone): 234 passed, 0 failed, 2 skipped. The skipped tests need a recipe-writing model.
- Live Realtime test: the session is created, then OpenAI refuses for lack of credit, and Chloe falls back and says why.
