# Browser checks

Local preview `http://127.0.0.1:19006`, API `http://127.0.0.1:5577`, November 11, 2026. One browser tab. Not production.

| Check | Result |
|---|---|
| Open `/home/dish/ramen` | Ramen, Japan. One AI-assisted recipe: Chicken Shoyu Ramen. Credit names the photographer. The picture is the ramen bowl. No “Prepare an AI-assisted recipe” button. |
| Home search “ramen” | Opened `/home/recipe/chicken-shoyu-ramen` with ingredients, method, and Start cooking. |
| `/home/dish/ramen?q=miso%20ramen` | “Preparing miso ramen.” Chicken shoyu listed as another version. After 41 seconds the miso draft opened. |
| Explore breakfast + 30 min, open Miso Soup, Back | Returned to `/explore?...&meal=breakfast&time=30` with both filters still selected. |
| Home search “cameroon jellof” | Opened `/home/dish/jollof?country=CM`. Cameroon chip was selected. Nigeria was not the selected country. |

Unit tests in the same pass: `licensed-photo`, `home-search-routing`, and `dish-suggestions`, 13 passing.

## Not run

The 1,000-dish query set, every country page, twelve accounts, social graph, Studio upload, voice and camera, accessibility scan, load test, and security probes were not run. Production was not clicked for this pass and was not deployed.
