# Interaction inventory

Two layers of evidence:

1. **Every press handler, classified automatically.** A source scan of `app/`, `src/features/`, and `src/kit/` (legacy `src/screens` excluded, since it is unreachable) found **505 `onPress` handlers**. Each was classified by what its code does.
2. **Critical interactions, traced end to end by hand**, with the browser test that exercises them (`e2e/tests/*`).

## 1. All press handlers, by behaviour

| Class | Count | Meaning |
|---|---|---|
| action | 205 | Calls a function or an API (save, post, like, plan, upload, …) |
| ui-state | 124 | Changes on-screen state (open a sheet, choose a chip, step a wizard) |
| navigate | 117 | Opens another route |
| other | 58 | Reviewed by hand: all are guarded API calls (`you && studioApi.…`), wizard step logic, or shared press wrappers |
| message-only | 1 | `setNote('')` to dismiss a toast in Food Shorts. Legitimate |
| empty `() => undefined` | 0 | |
| placeholder (“not available”) | 0 | Was 9 controls before this pass (see below) |

Controls hard-coded as disabled: one remains, `app/dev/components.tsx` (the component gallery's sample of a disabled button). The other `disabled` uses are conditional on real state (uploading, busy, empty code, chosen recipe).

### Fake or dead interactions found and fixed

| Where | What it did | Now |
|---|---|---|
| `challenges/duet` → Invite | Called `/api/social/like` (mock, always `success: true`) and said “Invite sent” | Opens Host a room with that person as co-host; the invite is sent when the room is created |
| `explore/story` → Post | Called the same mock and said “Posted” | Opens the composer with that exact recipe linked; nothing posts until you press Post |
| `backend /api/social/like`, `/api/social/comment` | Returned success without storing anything | Deleted, along with `chefApi.like` |
| Feed → More → Share | Grey text “Share is not available yet” | System share sheet on phones, Web Share or copy link on the web |
| Feed composer → Video | Disabled | Uploads a real video (server checks file signature, 60 MB cap, rate limit) |
| Feed filters: Discussions, Tips & tricks, Questions, Success stories | Showed “not a separate post type yet” | Real post kinds stored on the server and filtered |
| Feed filter: Events | Same placeholder | Opens the events page |
| Feed → Add to my week | Its own planner copy: appended `day = days.length + 1` (could be day 8+), ignored meal slots, never updated groceries | Uses the shared `addToPlan`: first open dinner, skips today for long soaks, syncs groceries |
| Feed composer → recipe | Free text searched and silently took the first result (could attach the wrong recipe, or trigger generation) | Must pick from catalog list; server rejects unknown ids and replaces any client title with the catalog title |
| Room (ended) → Share a finished dish | Disabled “Not available yet” | Opens composer with the recipe |
| Room (ended) → Save this recipe | Said “Saved” but only wrote a memory | Also adds to Saved recipes |
| Sign-in → Apple / Google | Disabled “Not available yet” | Hidden until Supabase is configured |
| Library → Videos / Replays tabs | Explained they did not exist | Removed |

## 2. Critical interactions traced end to end

Legend: **UI → handler → state → API/storage → auth → persistence → UI update → errors**. “E2E” names the browser test that drives it.

| Interaction | Trace | E2E |
|---|---|---|
| Generate my week | Wizard (`meal-plan.tsx` `Wizard`) → `generate()` → saves `planPrefs` + household `life` → `POST /api/mealplan/generate` (planner.js `planMeals`: allergy screen, time limits, weekend split, meal slots, no same-day repeats, no soak on day 1) → `saveMealPlan` (synced) → `syncPlanGroceries` → week view + toast. Errors: server message shown with “Adjust preferences” | planning.spec: breakfast/lunch/dinner, weekday limit |
| Remove / move / swap a meal | Meal sheet → `setMeal` / `move` / `swapSuggestion` → `persist` → AsyncStorage + `syncPlanGroceries` (keeps hand edits, ticks, manual items) | planning.spec: groceries keep edits |
| Add to plan (recipe page) | `Add to plan` chip → sheet (meal + day, today disabled for long soaks) → `addToPlan` → plan + grocery sync → note | recipe.spec |
| Add to plan (Food Shorts / feed) | Same `addToPlan` | community.spec (Shorts sheet) |
| Servings stepper | `setServings` → `scaleAmount` (fractions, whole items round up) → ingredient rows and grocery amounts | recipe.spec |
| Start timer (cooking mode) | `stepMinutes(step)` (hours, ranges, half an hour) → `setLeft`/`setRunning` → countdown; pause, +1 min, reset; step saved to `chefbuddy.cook` | recipe.spec |
| Onboarding finish | `finish()` → tastes, planPrefs, household allergies → `markOnboarded` → Discover “Picked for you”; allergies hide dishes in picker | onboarding.spec |
| Post a video | Composer `addVideo` → `uploadVideo` → `POST /api/media/videos` (account required, magic-byte check, 60 MB, 10 s rate limit) → `POST /api/feed` (catalog recipe check, upload must exist) → feed reload, scroll to top | community.spec |
| Watch / pause / Cook this | `/shorts` → player refs `playAsync`/`pauseAsync` on active index, paused while recipe or comments sheet open → resumes from the held frame | community.spec |
| Like / comment / follow (feed and Shorts) | `POST /api/feed/:id/like` / `comments` (visibility check, rate limit, cooking-only text) / `studioApi.follow` → returned post replaces local copy | community.spec (like) |
| Save a post or video | `kitchen.saveSavedPosts` (synced key) → Saved tab fetches each with `GET /api/feed/:id` (visibility enforced; deleted or now-private posts drop out) | community.spec |
| Share | `shareLink` → `Share.share` (native) / `navigator.share` / clipboard → link `/shorts?start=` or `/challenges/feed?post=` → feed opens the shared post at top (visibility enforced) | manual (browser share sheets cannot be automated headlessly) |
| Join a room by code | Cook Together `join()` → `/studio/CODE` → `studioApi.open` → room or “This room isn't available” with next steps | community.spec |
| Host a room | Host form → `publish()` (recipe required, default title, adult + conduct confirmations) → `studioApi.create` → co-host invites → room | covered by navigation smoke + manual run |
| Sync across devices | Any `kitchen.*` save → `store()` marks dirty → debounced upsert to `kitchen_state` (RLS: owner only) → pull on sign-in, newer wins | `scripts/test-sync.cjs` (simulated two devices; no live Supabase) |
