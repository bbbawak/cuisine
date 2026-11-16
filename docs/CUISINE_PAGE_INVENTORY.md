# Page inventory

Checked against the source on 13 November 2026. "Rebuilt" means the visible layout of that screen was changed in this pass. Shared colors still flow through every screen that uses `useTheme`.

| Screen | Route | This pass |
|---|---|---|
| Home | `/home` | Rebuilt. Ivory heading, search first, seasonal card, countries, plates, pantry, occasions, and plan. The dark photo banner is gone. |
| Explore | `/explore` | Heading and search placeholder changed to the approved copy. Filters, counts, and results were left in place. |
| Country atlas | `/home/atlas` | Same screen. Colors follow the new tokens. |
| Country dishes | `/home/dishes` | Unchanged layout. |
| Dish | `/home/dish/[id]` | Unchanged layout. |
| Recipe | `/home/recipe/[id]` | Unchanged layout. Colors follow the tokens. |
| Cooking | `/cook/[id]` | Step text enlarged. Completion actions are View recipe, Save result, Share, Start another, Make a video, and Return home. |
| AI Chef | `/home/assistant` | Rebuilt around one microphone, three suggestions, and a type field. The existing assistant and speech-recognition calls are still what run. |
| Plan | `/home/meal-plan` | Unchanged layout. Now a phone tab. |
| Kitchen | `/kitchen` | Unchanged layout. Opens from More, and from the desktop sidebar. |
| Community | `/challenges/feed` | Unchanged layout. Now a phone tab. |
| Studio | `/studio/create` | Unchanged. Opens from More and the sidebar. |
| Clips | `/home/discover` | Unchanged video feed. Moved out of the Discover tab so Discover opens Explore. Still linked from More, the sidebar, and Explore. |
| Profile | `/profile` | Unchanged. Opens from More, the sidebar, and the phone brand bar. |
| Occasions | `/home/occasions` | Unchanged. Linked from Home. |
| Sign in, onboarding, settings, cookbook, live, admin | existing routes | Not redesigned. |

Routes were not deleted.
