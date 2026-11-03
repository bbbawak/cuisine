# UX audit

Problems found by inspecting the running app (browser at 390 px and 1280 px, light and dark), reading the code, and tracing data. Grouped by area. **Fixed** means changed in code and verified in a browser or by a test; **Open** means still true.

## Global

| Problem | Status |
|---|---|
| Every screen was a cream card floating on a busy herb sketch; wasted width, card-in-card | Fixed: full-bleed pages, sketch reduced to a texture |
| Ten-plus competing accent colours; raw hex in components | Fixed: brief palette as semantic tokens; feed converted to tokens |
| Navigation mixed destinations (Recipes, Pantry, Profile tabs; Plan hidden in Profile) | Fixed: Discover · Plan · Cook · Community · Saved; Profile from avatar |
| Spec-like copy (“A government ID check is not available yet…”) on main screens | Fixed on main screens; some explanatory copy remains in Global Kitchen and room details |
| Dark mode: filled buttons with white text on light mint; feed cards stayed white; base page colour light | Fixed |
| App bundle carried every project file, every font weight, 22 icon fonts (10 MB) | Fixed: 3.6 MB |

## Discover and Recipes

| Problem | Status |
|---|---|
| Discover had no recipes on it; Recipes tab blank until you typed | Fixed: photo hero, curated rows, Today on your plan, browse grid with cuisine chips |
| “No photo yet” grey boxes | Fixed: lettered plate with cuisine (no fake photos) |
| Cuisine names inconsistent (Cameroon vs Cameroonian; Egypt) | Fixed in API and planner |

## Recipe detail and cooking

| Problem | Status |
|---|---|
| Times were wrong by hours (Corn Chaff 75 min with an overnight soak; Koki 90 min with a 2 h soak) and a missing time defaulted to an invented 30 min | Fixed: prep/cook/wait for all 33 catalog recipes, step-checked generated recipes, tests |
| Top of the page crowded with five round icon buttons and grey disclaimers | Fixed: hero, time tiles, one row of action chips, sticky Start cooking |
| Servings scaling produced “1.33 onion” | Fixed: kitchen fractions, whole items |
| Cooking mode timers missed “about 2 hours”, “5 to 7 minutes” | Fixed |
| Misspelling shown as an alternative name (“Also called Cinrnchaff”) | Fixed |

## Plan the Week and groceries

| Problem | Status |
|---|---|
| Planner showed fitness goals, nutrition, prep style, voice, day count, five dinner cards with three buttons each, all at once | Fixed: calm week view + 5-step wizard + sheets |
| Generating on Thursday filled Monday–Wednesday | Fixed: plans start today |
| A dish needing an overnight soak could land on today | Fixed: never on day 1; reminder the evening before |
| Dinners only | Fixed: breakfast and lunch with 13 new catalog recipes |
| Groceries were a one-off copy that went stale | Fixed: synced with every plan change, preserving hand edits |
| No cost information | Fixed honestly: totals from prices you type, in your currency |
| Budget-aware generation (cheaper recipes) | Open: no price data exists to rank by |

## Community and Food Shorts

| Problem | Status |
|---|---|
| Video, Shorts, Share, and four post types were placeholders | Fixed |
| Recipe attachment by free-text guess | Fixed: catalog picker + server check |
| Feed “Add to my week” used its own broken planner | Fixed: shared `addToPlan` |
| “Your story” bubble that only said “not available” | Fixed: removed |
| Mock like/comment endpoints with fake success | Fixed: deleted |
| Stories (24-hour posts) | Open: not implemented; nothing pretends to offer them |
| Video captions are the post text, not timed subtitles | Open |
| Video thumbnails are the first frame loaded by the browser; no server-side poster images or transcoding | Open |
| Moderation is report-to-hide per viewer; no moderator review queue | Open |

## Cook Together

| Problem | Status |
|---|---|
| Root page was a stack of buttons and paragraphs | Fixed: hero (host / join by code), waiting-on-you, rooms, friends, links |
| Host form showed every option at once; dead “6 · Not available yet” camera chip | Fixed: recipe → room → More options |
| Bad room code showed only “Back” | Fixed: clear not-available state with next steps |
| Live video and multi-device room behaviour | Open for this pass: not exercised (needs LiveKit credentials and two devices) |

## Accounts and settings

| Problem | Status |
|---|---|
| Dead Apple/Google buttons | Fixed: hidden until configured |
| Data only on one device | Fixed in code: Supabase sync layer + migration; Open in practice until keys are added |
| Password reset, account deletion | Open: depend on Supabase being configured; the local account server has neither |
