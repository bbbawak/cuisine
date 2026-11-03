# Decisions

- The app stays on Expo SDK 49. The iOS and Android projects were already generated for that SDK, and Expo Router 2 matches it.
- Expo Router 2's web route list includes each file twice (with and without the `.tsx` ending), which crashes the app. `scripts/patch-expo-router-web.js` keeps only files that end in a code extension. It runs after `npm install`.
- The iOS app is Swift 5.0. LiveKit's `AudioUtils.swift` uses a Swift 5.9 switch expression, so `scripts/patch-livekit-audio.js` rewrites that function into a classic switch after install.
- Theme choice is stored with AsyncStorage. The spec allows AsyncStorage or MMKV, and AsyncStorage is already installed, so a new native module is not required.
- Shared components live in `src/kit` because `src/components/UI` already existed, and macOS treats those folder names as the same folder.
- Icons use Ionicons, the stroke set already in the project. A later pass can swap in Lucide without changing screen layout.
- The look follows the design boards in the downloaded ChefBuddy design file. Where a board and section 2 disagree on spacing or color, the board wins. The greeting is the small line; "What are we cooking today?" is the large title. The tab bar is a dock with labels, matching the boards.
- If the Supabase URL and anon key are missing, the app opens in a preview. Sign-in buttons say "Not available yet" until those keys exist.
- TypeScript strict mode covers `app/`, `src/theme`, `src/components/ui`, `src/lib`, and `src/features`. The older screens under `src/screens` stay out of that check until they are removed.
- The chef card uses the inverted text and background tokens so it stays on the theme system.
- `apply_cook_event` is not in this migration. The tables it needs are here. The subtraction rules are Phase 2.
- Seed recipes share a short ingredient list (onion, garlic, tomato, oil) so the pantry matcher has real names to test. Richer ingredient lists come with the recipe phase.
- Global Kitchen is scheduled group cooks, not a stranger video match. Private cooks stay between people who already have a code. Government ID checks, live video, and grocery checkout are not available yet. The app says so and leaves those controls off.
- Search finds any food and opens the full recipe. Catalog foods such as Corn Chaff, Koki, and Eru return immediately. `cinrnchaff` means Corn Chaff. Other foods are generated once and kept in `backend/generated-recipes.json`, so the ingredients, steps, and nutrition survive a reload.
- Find by ingredients, including the pantry, shows a meal only when it contains every ingredient the person picked. A single shared ingredient such as onion does not qualify. Meals that already include all of them come from the catalog or the saved file. Anything else is generated and kept only if it lists every picked ingredient.
