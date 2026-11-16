# Hands-free AI Chef

Recipe page → Cook Mode → Hands-free chef. One connected experience that reuses the home page look.

Status: **Stages 1 to 4 and the connected Discover → My Kitchen → Prepare → Cook path (section 6a) are built.** Stage 1 and the connected path were run in a browser with a stand-in microphone. Stage 2 (live tools), Stage 3 (photo help) and cross-device cook sessions are covered by unit and HTTP tests and were **never run against the real OpenAI service or a real signed-in account in a browser**. Real microphones, accents, phones and kitchen noise are **not verified**. Section 8 is the implementation report; section 7 says what is and is not verified.

## 1. What the cook sees

On a recipe page: photo, true prep, cook and total time, servings, difficulty, equipment, an ingredient checklist, a My Kitchen line in plain words ("Missing 2 ingredients: …", never a percentage), "Add missing to shopping list", steps with heat and time, and where the dish comes from. When the servings change, the page says that amounts change and that cooking time, pan size, oven temperature, and seasoning to taste do not.

Cook Mode shows one step, large. Previous, Next, and a step list are always on screen. The mic icon in the header opens the **Hands-free chef** bar above the buttons.

The bar has two sizes. Open, it shows the privacy note, the mic, the mode, the quick buttons, and a text box that accepts the same commands typed. Once listening it shrinks to one row so the step stays the biggest thing on screen: mic, "Listening", what it heard, what it answered, and Yes/No buttons when it is waiting for a confirmation.

## 2. Stage 1: reliable spoken cooking controls (built)

Browser speech recognition turns speech into text. A fixed command parser (`shared/hands-free.js`) turns the text into one of these commands, and Cook Mode does the work. Nothing is sent to a language model.

| Say | What happens |
|---|---|
| "next step", "go to the next step" | Goes to the next step and reads it aloud |
| "go back", "previous step" | Goes back one step and reads it |
| "repeat that", "say that again" | Reads this step again |
| "what is next" | Reads the next step. Stays on this one. |
| "what step am I on" | Says the step number |
| "read the ingredients" | Reads this step's ingredients with amounts, or all of them if the step names none |
| "how much salt" | Says the amount in the recipe. If only "salt cod" is in the recipe it says there is no plain salt and names the closest match. Never guesses. |
| "set a timer for ten minutes for the rice" | Starts a named timer |
| "start the timer" | Starts this step's own timer. Asks how long if the step has none. |
| "how much time is left" | Reads every timer |
| "cancel the rice timer", "cancel all timers" | Cancels. Asks which if more than one. Cancelling all asks first. |
| "pause", "resume" | Stops and restarts the voice only |
| "speak slower", "speak faster" | Changes the speaking rate (0.6 to 1.5), remembered on the device |
| "I don't have onions" | Reads the recipe's own swap note. If it has none, says so and offers Chef Nala. |
| "is the chicken done?" | Points to a thermometer and the safe temperatures. Never answers from looks or a timer. |
| "finish cooking" | Always asks yes or no first |
| "stop listening" | Turns the mic off |
| "help" | Lists the commands |

### Rules that make it safe in a loud kitchen

- **The whole sentence is the command.** "We should go to the next room" is not "next step". Anything longer than 14 words is ignored.
- **Confirm when unsure.** Changes (step, timer, cancel, finish) run only when the words matched exactly and the recognizer's confidence was at least 0.75. A near match ("nest step") or confidence from 0.5 to 0.75 is read back as a question: "Go to step 3? Say yes or no." The question expires after 9 seconds. Below 0.5 it says "Sorry, say that again?" and does nothing.
- **No automatic step changes.** Not on a timer, not on silence, not on background talk. A finished timer is announced once: "Rice has finished. Check the food. I will not move on until you say next step."
- **Unrelated speech is ignored** silently. If the cook said "hey chef" and it was not a command, the answer is "I didn't catch a cooking command. Say help."
- **Its own voice is not the cook.** Text that matches what the chef is saying right now is dropped.
- **Duplicates are dropped.** The same words heard twice within 1.8 seconds count once.
- **Pause guidance never claims more than it does.** The answer is: "Voice guidance paused. Your timers keep running, and nothing on your stove or oven is paused." While paused only "resume" and "stop listening" are heard.
- **Doneness is never judged from words.** It points to 74°C / 165°F for poultry, 71°C / 160°F for ground beef and pork, and 63°C / 145°F with a three minute rest for whole cuts and fish, and says to use the recipe's own temperature when it gives one.
- **Numbers.** Word numbers, "a minute", "half an hour", "an hour and a half", "two and a half minutes", and the way recognizers write "four" and "two" before a unit ("timer for for minutes") are understood. "A few minutes" is not a length, so it asks. Timers run from 5 seconds to 6 hours.

### Interface behavior

- A mic toggle, a visible listening state (dot and words), a live "Hearing: …" line while the cook is speaking.
- Interruptible speech. While the chef is talking the cook can say "pause", "next step", or any command, and the speech stops.
- **Manual buttons always exist.** Every command above has a button or a text box on the card or on Cook Mode: Previous and Next, Repeat step, Read ingredients, Time left, Start timer, Pause, Slower, Faster, Mute voice, 5/10/15 minute timers, timer pause, +1 minute, cancel, rename.
- Fallbacks with a plain message and the buttons still working: microphone blocked, no microphone found, offline, no speech recognition in this browser, and the recognizer stopping.
- Leaving Cook Mode, closing the card, or hiding the tab turns the microphone off.
- Two modes. **Guided**: the chef reads each step when the cook moves, by voice or by button, and answers the commands. **Ask Chef**: the same commands, and open questions ("how do I fold the dough?") go to Chef Nala live voice. In Guided mode a question answers "Questions need Ask Chef mode."
- Cook Mode extras built with this work: timers that belong to the cook and not to a step (name, pause, +1 minute, cancel, survive a refresh), larger and smaller step text (four sizes, remembered), and a keep-the-screen-on switch that shows when the browser blocks it.

### Privacy

- The first time, a card explains it before the mic turns on: in Chrome and Edge the browser sends the audio to its speech service (Google or Microsoft) to get text. Cuisine does not record the voice, does not store what is said, and uses the text only to run the command. The agreement is stored on the device only, key `cuisine.handsFree`.
- No server call is made for a hands-free command. No new table, route, or credential.
- The microphone is on only while the green dot shows.
- Chef Nala live voice is separate and unchanged: it sends microphone audio to OpenAI after a tap on Start, with a 60 second token from the server. Hands-free turns its own listening off before handing over, so the two never share the microphone.

## 3. Stage 2: intelligent conversations (built, tested with stand-ins; see section 8 for what was and was not run)

Goal: the chef understands "can I use the yoghurt that's been open since Tuesday?" and "I put in too much salt", while the app stays in charge of the recipe state.

**Rule: the model never owns the state.** Cuisine's backend does. The model asks for things through tools and never edits the step by writing words.

### Architecture

```
Browser ── WebRTC audio ──▶ OpenAI Realtime (gpt-realtime, 60 s secret from /api/voice/realtime)
   ▲                              │ function calls
   │ results                      ▼
   └──────── Cuisine API ◀── tool relay in the browser (calls our API with the cook's own session)
                │
                ▼
        cook_sessions (database)
```

- The browser relays each tool call to Cuisine's API using the cook's own sign-in. The model never receives a Cuisine credential.
- The secret stays short-lived, bound to one recipe and one session, and the server sets the instructions and the tool list. The browser cannot change them.
- Tools (all read the session on the server and validate input):

| Tool | Does | Guard |
|---|---|---|
| `get_current_step` | Step number, text, heat, this step's ingredients and amounts, timers | Read only |
| `get_recipe_facts` | Amounts, equipment, substitutions, allergens, safety notes from the recipe | Read only. Returns "not in the recipe" instead of inventing |
| `advance_step` `{to}` | Moves the step | Only after the cook's clear command, and the tool returns a spoken confirmation the model must say. Rejects out of range. Never callable from a timer event. |
| `set_timer` `{seconds,label}` | Adds a timer | 5 s to 6 h, at most 8 timers |
| `cancel_timer` `{id}` | Cancels | Needs the id from `get_current_step` |
| `check_pantry` `{item}` | Reads My Kitchen | Read only. Says "I can't see your fridge" when My Kitchen is empty. |
| `suggest_substitution` `{item}` | Recipe swap first, then a vetted swap table, then "ask a person or skip it" | Checks the cook's allergies and diet first |
| `escalate_safety` `{topic}` | Returns the fixed safety answer (temperatures, rest, raw egg, cross-contamination, leftover time) | The model must read it, not paraphrase the numbers |

- A confirmation step in the tool layer: `advance_step` and `cancel_timer` return `needs_confirmation` unless the browser marks the last user turn as an exact command. The same confidence rules as Stage 1 apply, so the model cannot move the recipe on a mumble.
- The system prompt: short answers, one step at a time, never say a food is safe or done from looks or time, use the thermometer numbers from `escalate_safety`, say "I don't know" when the recipe does not say, never claim to see the food, and never imply that pausing the app pauses heat.

### Data (built as `cuisine_cook_sessions`; the design below is the original plan)

`cook_sessions`: `id`, `user_id`, `recipe_id`, `servings`, `step`, `timers` (json with absolute deadlines, as now), `mode`, `created_at`, `updated_at`, `expires_at`. Row level security: the owner only. A nightly job removes rows past `expires_at`. Today the same state lives on the device (`kitchen.saveCook`) and that keeps working signed out. Moving it to the server is needed only when the model has to read it, and it adds cross-device resume.

### Cost and limits

- Realtime is billed by audio minute. Cap a session at 20 minutes, end it after 90 seconds of silence, show a visible "live voice" indicator, and keep a per-account daily cap on the server. Stage 1 costs nothing per use.
- Rate limit `/api/voice/realtime` per account (it already requires sign-in).
- Log tool names and outcomes, not audio and not transcripts, unless the cook turns on "help improve" for a session.

## 4. Stage 3: optional visual help (photo question built; no video library)

- **"Show me how"** opens a short, clearly labeled clip or photo for the step (fold, knead, score). Only sources the product holds, shown with their credit. If there is none, the chef says so. No generated video presented as real footage.
- **Camera check** (opt-in, per session, frame sent only on tap): "does this look browned?" The answer must say it is a visual guess and repeat the thermometer number when safety is involved. Never used for doneness of meat, poultry, fish, or eggs.
- Both are off until the cook asks.

## 5. Stage 4: personalized companion (opt-in memory built; wake word and pacing not built)

- Remembers what the cook said they like ("less salt", "no cilantro") as visible, editable preferences, not hidden memory. Cooking history feeds "cook this next" from the My Kitchen stock.
- Learns pacing: if the cook always asks to repeat step 3, read it slower by default.
- Wake word on devices that support it, as a separate opt-in with a plain explanation of what is listened to.
- Any stored voice data (none today) would be opt-in, deletable, and listed in settings.

## 6. Ideas to make it feel alive without risk

- A "mise en place" opening: the chef reads what to get out and waits for "ready".
- "Taste and tell me": after a taste step, offer "too salty / flat / sharp" and give the recipe's adjustment.
- Smart timer naming from the step text ("Cook the onion"), spoken back.
- A one-line recap on "where was I?" after a long pause.
- A hands-messy mode: large Yes/No and Next buttons that can be hit with a knuckle, shown automatically while a confirmation is open.
- Spoken allergy reminder at the first step when the cook has allergies set.

## 6a. One Chef across Discover, My Kitchen, Prepare and Cook (built)

The Assistant (More → Cuisine Assistant, or Home search "Ask Cuisine") is the single entry for a request like "I have chicken, rice, tomatoes and onions. What can I make for dinner in 30 minutes? I don't have an oven." or "Recommend something African for dinner tonight. I have chicken and tomatoes, and I want it in 30 minutes."

**How it decides.** `POST /api/agent/cook` runs `shared/cook-agent.js`. It is plain code, with no model call, no login and no SQL. The text is parsed into a request, the request is checked against published recipes, and the result is a proposal the cook approves. Model output never writes anything. Nothing reaches the grocery list or the plan unless the cook taps it.

| Brief action | Where it lives | State |
| --- | --- | --- |
| search_recipes, discover_recipes | `readCookRequest` plus the published catalog; search stays catalog-first and does not generate | built |
| get_my_kitchen | pantry sent from the device with each question; "Use My Kitchen" switch turns it off | built |
| compare_recipe_ingredients | `pantryReadiness` (defining ingredients, tomato is not tomato paste, staples named) | built |
| recommend_recipes | `proposeCook`: hard limits first, then rank by what you have, protein, foods used | built |
| get_recipe_step, advance_step, create_timer | Cook Mode and `shared/hands-free.js` | built (Stage 1) |
| update_shopping_list | "Add missing to grocery list" button, only after a tap | built |
| save_recipe | recipe page save sheet | built, not voice-driven |
| a model-written draft | offered in words after nothing published fits; no automatic generation | not wired to a button here |
| a model orchestrator choosing tools by voice | `POST /api/agent` (needs a key, rate limited, proposals only) now has the recommend and discover tools and write actions gated by `allowWrite`. Chef Nala live voice has the 10-tool set in section 8 | tested with stand-ins, no real model call made |

**Hard limits and preferences.** Meal, minutes, missing equipment (oven, stove, microwave and similar), and diet are filters. A recipe over the limit is never listed as a match; it appears under "Longer than the time you asked for". Region, place and the foods you name rank results. The answer always says "Applied as limits, not preferences: …" and each dish carries "Why this dish", built only from facts about the recipe (minutes inside the limit, foods used, needs no oven, filed as dinner, region).

**Honest gaps.** The published catalog does not hold a quick, no-oven chicken dinner or any African dinner under 30 minutes. For those two requests the answer says that, shows what is closest with the missing foods and amounts, and offers a longer dish. That is correct behavior for the data. It is also a content gap to fill with real, tested recipes.

**Locations.**

- Location is optional and is only a country or region the cook types. Cuisine never reads GPS or device location.
- Where you live, which cuisine you like and your cultural background are separate. A saved country is applied only when the request asks for local food ("a local dinner", "near me", "from my country"). It is otherwise ignored; a test pins this ("Georgia" saved, an African dinner requested, place stays empty).
- "African" is a region (Africa), not a country. It is never turned into Nigerian.
- The country and the My Kitchen switch are kept on the device (`cuisine.chefCountry`, `cuisine.chefUseKitchen`) and sent with the question only while those settings are on.
- Units: the recipe page and Cook Mode switch between imperial and metric (default from the browser's region, changeable and remembered). Conversion is careful: 1 cup of rice is not 1 cup of water in grams, ranges and already converted amounts are left alone, temperatures show both.
- **Not built:** seasonal availability and per-country ingredient availability. There is no data source for either, and none was invented.

**Contexts.**

| Context | What works now | Not built |
| --- | --- | --- |
| At home | Pantry compare, missing items with amounts, "Check quantity" for saved items with unclear amounts | confirming each pantry item by voice |
| Grocery store | "I'm at the grocery store…" puts the answer on the screen only (no listening), offers the grocery list and a receipt or grocery scan that you review before My Kitchen changes, and says a receipt does not prove the food is still there later | scanning is reviewed by hand; no aisle map |
| While cooking | Hands-free chef in Cook Mode, opened from the recipe page ("Cook hands-free with AI Chef") or from an answer; the mic still needs a tap. Chef Nala live voice can call the same tools (section 8) | not run against the real service |
| Another country | Country hint, region words, diets and equipment limits, units by browser region | seasonality and local availability |

**The one button.** On the Assistant, each dish has "Cook hands-free with AI Chef", which opens `/cook/<id>?handsfree=1` with the hands-free card open (the mic is not started; the cook taps it). On a recipe page the dock has "Start cooking" and "Cook hands-free with AI Chef". Manual controls are never removed.

**Edge cases.**

| Case | Behavior |
| --- | --- |
| Saved pantry is not confirmed pantry | Items not updated for 14 days are named ("last updated over 14 days ago"); the cook is told to check them |
| Staples | Oil, salt and water are not assumed unless you say so, and the answer says it |
| Nothing fits | Says nothing published fits, shows longer or closest dishes; no silent AI generation |
| Several users | The pantry comes from the signed-in device storage only; the endpoint stores nothing and takes no account data |
| Offline | Published recipes are bundled, so steps and timers work. A recipe that only the server holds is kept on this device while you cook and reopens with an "You are offline" notice. Speech recognition and the live coach need the internet; typed commands do not |
| No microphone or denied permission | The hands-free card has a text box that accepts the same commands, and the mic button says why it is off |
| Several timers | Named timers run at once. Timers from another recipe stay visible, count down, ring, and open that recipe when tapped, and can be dismissed |
| Ambiguous command ("add two") | Chef asks "of what?" and changes nothing |
| Doneness | Only a thermometer reading or a stated sign; never a picture or a timer alone |
| Saved or not saved | Grocery and plan actions report success only after the request returns; a failure is shown as not saved |
| Privacy | The assistant stores nothing; no audio is recorded by Cuisine; browser speech recognition may send audio to the browser vendor, and the card says so |

**Limit of timers across recipes.** Finishing a recipe keeps other recipes' still-running timers by leaving that recipe as the one in progress. Only one cook session is stored on the device at a time, so the step position of the earlier recipe is not kept; its timers are.

## 7. What is and is not verified

Verified (local build, desktop browser, a stand-in speech recognizer that fires the same events as a real one):

- Parser and decision rules: 29 unit tests in `backend/test/hands-free.test.js`. Planner: 13 unit tests in `backend/test/cook-agent.test.js` and 4 HTTP tests in `backend/test/cook-agent-http.test.js` (a real server with no model key).
- In the browser: the dinner request answers with limits and honest empties, "Why this dish", "Cook hands-free with AI Chef" opening hands-free in Cook Mode, timers from another recipe shown, and an offline copy of a server-only recipe reopening with the API stopped.
- In the browser: consent card, mic on and off, clear command moves the step and reads it, chatter ignored, low confidence and near match ask first and respond to yes and no, a named timer appears and counts down and is announced when it ends without moving the step, "how much time is left", pause ignores "next step" and resume restores it, doneness answer, finish asks first, blocked microphone shows its message, slower changes the rate, cancel, refresh restores the step and timers.

Also verified in a browser on the later build (API without a model key): metric and imperial switch with converted step text ("about ¼ cup / 60 ml"), ingredient prep checklist surviving a reload, typed pantry commands (empty kitchen, saved kitchen, an item last updated 30 days ago, an item not in the recipe, oil named as an assumption), "how do I simmer", "explain this technique" on a step with no technique, "keep it short" then "repeat" ("Step 1." without "of 5"), a named timer and "how much time is left", the doneness answer, "change language" (honest: English only tested), the Assistant context chips, the grocery-store request, "Not for me" with memory off and on, memory persisting across a reload and "Forget what Chef remembers", the photo panel and its disclosures.

Not verified, and not claimed:

- **The real OpenAI Realtime service and the real photo model.** No call was made, because no key was authorized for this work. The tool relay (`shared/live-tools.js`, `src/features/voice/liveToolBridge.ts`, `LiveVoiceCoach.tsx`) and `backend/chef-photo.js` run only against stand-ins in tests.
- **Cross-device cook resume in a browser.** The server routes and the store pass their tests (including races, limits, purge and isolation, with a database-mode server). The "Continue from step N" banner needs a signed-in account and was not clicked.
- The photo upload flow in a browser (the file picker could not be driven). The sign-in message and the 401 for a guest are tested over HTTP.

- A real microphone, real speech recognition accuracy, accents, languages other than English, noisy kitchens, poor networks.
- Phones and tablets: Safari on iOS, Chrome on Android. Safari's recognizer reports confidence 0, which the code treats as 0.85, so on Safari the exact-match rule is the main guard.
- The speech voices. The tests replaced speech output and recorded the text.
- Screen wake lock: the test browser blocked it. The interface says so. It was not seen working.
- Notifications and sound while the tab is in the background.
- Firefox has no speech recognition. Cook Mode, buttons, and typed commands work there.

Test plan for the unverified parts before anyone calls it ready: recorded phrases from at least ten speakers with different accents at 1 m with a fan and a running tap, 50 commands each, scored for correct action, wrong action, and ignored. Target: zero wrong state changes. Then a real iPhone and a real Android phone, a lost-network run, and a ten minute cook of three recipes.

## 8. Implementation report (everything in the two briefs)

### Features, by brief item

| Brief item | State | Where |
| --- | --- | --- |
| Servings scaling, with a note that time, pan, oven and seasoning do not scale | built (earlier) | recipe page |
| Imperial / metric, careful conversion, both temperatures | built and browser-checked | `shared/units.js`, `src/lib/units.ts` |
| My Kitchen summary, equipment, substitutions | built (earlier) | recipe page, `pantryReadiness` |
| Prep checklist, one step at a time, several timers, resume | built and browser-checked | `RecipeScreen.tsx` |
| Settings: text size, screen awake, voice, units, language, reduced motion, short or full answers | built; language is "English commands only, tested in English" | `HandsFree.tsx`, Cook Mode |
| Voice commands: next, back, repeat, ingredients, how much, technique, timers, time left, pause, resume, slower, faster, language, substitutes, pantry, finish, short or full | built | `shared/hands-free.js` (34 tests) |
| Guided and Ask Chef modes | built | `HandsFree.tsx` |
| Technique help: 24 techniques, safety line never dropped | built | `shared/techniques.js` (4 tests) |
| Tool-based Realtime, state on the backend, short-lived secret | built, stand-in tested | `backend/voice-realtime.js`, `shared/live-tools.js`, `liveToolBridge.ts` |
| Permission-controlled actions: search_recipes, get_my_kitchen, compare_recipe_ingredients, recommend_recipes, discover_recipes, get_recipe_step, advance_step, create_timer, update_shopping_list, save_recipe | built; validated inputs, no SQL, predictable errors; writes need the cook's confirmation | `shared/chef-actions.js`, `backend/chef-actions.js`, `POST /api/chef/action` |
| Confirmation for consequential actions | built: the model is told "NOT done yet", and the app runs the change only after a tap on Confirm | `LiveVoiceCoach.tsx` |
| Doneness never judged from looks, never implies the app pauses the stove | built at three layers: parser, live instructions, and `scrubPhotoAnswer` | tests in `hands-free`, `live-tools`, `chef-photo` |
| Video or visual help (Phase 8) | photo question built; **no technique video library exists, so none is shown and none is invented**. The written technique card is the alternative | `backend/chef-photo.js`, `PhotoHelp.tsx` |
| Caching, rate limits, metering, per-user cost, privacy-aware diagnostics | rate limits on action (per account), photo (12 per hour) and cook sessions (240 per minute); counts-only usage meter at `GET /api/system/usage`; no audio, transcript or photo is logged | `backend/usage-meter.js` |
| Cook-session storage with RLS and retention | built, additive table, 10 per account, 30 days, 8000 bytes, optimistic version so two devices cannot silently overwrite each other | `backend/cook-sessions.js` (10 tests), `src/lib/cookSync.ts` |
| One Chef across Discover, My Kitchen, Prepare, Cook | built | `shared/cook-agent.js`, Assistant context chips |
| Grocery store: missing items, scan and review, no always-on mic | built | store mode in the planner |
| Optional location, never GPS; location, cuisine and culture separate | built (earlier) | section 6a |
| Recommendation: hard limits, regions, "what is missing", no silent generation | built (earlier) plus diet, opened-recipe conflict, "why this dish" from signals | `shared/cook-agent.js` |
| Personalization opt-in, "why this dish", forget | built: off by default, kept on the device, order only, forget button, allergies and diets sent each question and never stored | `src/lib/chefMemory.ts` |
| Context-aware button | built as in-page entries (Assistant "Ask Cuisine", recipe "Cook hands-free with AI Chef", Cook Mode card). A floating pill with a changing label was tried and removed: it covered "Start cooking" | |
| GPT-Live / Realtime evaluation | design plus `scripts/voice-benchmark.mjs`; **no real-device or real-service run** | below |

### Reused systems

`shared/pantry-match.js`, `shared/cook-agent.js`, `shared/hands-free.js`, `backend/safety.js` `blockReason`, `backend/voice-realtime.js`, the existing auth, rate limiter and database layer. No second pantry, recipe or timer model was added.

### Database

One new table, `cuisine_cook_sessions` (account, recipe, payload, version, updated). Row level security is on, and public, anon and authenticated roles have no grant (`supabase/migrations/20261115000000_cook_sessions.sql`). On Vercel there is no schema bootstrap, so the same create-if-not-exists statements were added to `backend/serverless-startup.js`. They are additive and touch no existing table. Stored: step, completed steps, servings, prepared ingredient names, timer deadlines, units and detail preference. Never stored: audio, transcripts, photos, the pantry, allergies.

### APIs added

`POST /api/chef/action` (sign-in needed), `POST /api/chef/photo` (sign-in needed, 503 with no key), `GET /api/cook-sessions`, `GET|PUT|DELETE /api/cook-sessions/:recipeId` (sign-in needed), `GET /api/system/usage` (public, counts only). `POST /api/agent/cook` (public) gained store mode, diet limits and signals.

### Voice architecture

Typed or spoken text → fixed parser → command. No model is involved in Stage 1. For live voice: the browser gets a 60-second secret, the server fixes the instructions and the tool list, the model proposes a tool call, `runLiveTool` dedupes it by call id, validates it, runs read tools through the API and device tools on the screen, and answers confirmations with "NOT done yet". Failures say "Nothing was changed." and never leak error text.

### Measured locally (`node scripts/voice-benchmark.mjs`)

3,000 command samples, no model calls: p50 0 ms, p95 0.05 ms, max 6.4 ms, 15 of 15 fixtures right. This measures the parser, **not** speech recognition, the network, or a model. `--api` adds the action door and the planner. `--live` issues one billed session secret and is never run by default. Cost per user is reported as "unknown" unless you pass the real prices. To judge GPT-Live or Realtime, run `--live` on a real phone on mobile data and score first-audio time, wrong actions and cost per 10-minute cook.

### Tests (Phase 11)

Backend suite: 918 passing, 0 failing. Relevant files: `hands-free` (34), `techniques` (4), `units` (6), `cook-agent` (19), `cook-agent-http` (11 or more, a real server), `agent` (11), `live-tools` (7), `chef-photo` (4), `cook-sessions` (10, includes a database-mode server), `serverless-startup`. Covered edge cases: stale pantry, several users (cook sessions isolated per account), offline copy, no microphone (typed box), several timers, ambiguous command, a database failure reports "not saved", location privacy, duplicate tool call, bad tool arguments, out-of-range steps, a photo claiming doneness.

### Limits to know before relying on it

- Real OpenAI Realtime, the photo model, real microphones, accents and phones are unverified.
- Cross-device resume restores step, prepared ingredients and servings. Timers are not carried across devices.
- Action and photo routes need an account in production. A guest gets a clear sign-in message.
- Seasonality and local availability data do not exist. Technique videos do not exist.

