# Cuisine redesign completion matrix

Updated after the shared-layout pass. A row is not Complete until the new layout is on the live site and checked in a browser.

| Screen | Status | What changed |
| --- | --- | --- |
| Home first screen | Implemented | Greeting, search, roast chicken photograph. Live on chefbuddy-gamma before this pass. |
| Home below the first screen | In progress | Category shelves, continent accordions, and the home clip row are off the scroll. Breakfast, the meal of the hour, kitchens, meals to try, the country of the day, and countries remain as rails. |
| Discover | In progress | /home/discover is a destination page for Italy, Japan, and West Africa. Clips stay at /home/discover?clips=1. |
| Explore / recipe results | Implemented | Two-column photo cards. Descriptions, source lines, and Cook buttons removed from the card. Search field has no border. Title is 26px. |
| All destinations (You) | In progress | Search is borderless. Grouped rows have no outer border. Country photography is not on this menu. |
| Country atlas | Implemented | White country cards with a flag and the indexed dish count. No destination photography was added. |
| Recipe details | In progress | Portion control reads “Portions (n)”. Photo, overlapping title, ingredient marks, and Start cooking were already present. The page structure was not rebuilt. |
| Groceries | In progress | List chrome lost its border. No product photo grid, because prices are shown only from a real quote. |
| Digital Kitchen | Implemented | Photo tiles, Fridge / Freezer / Pantry / Spices / Drinks. Spices and Drinks are name filters, not new storage locations. |
| Add groceries | Not started this pass | Existing photo, camera, receipt, and type sheet remains. |
| Plan | In progress | Day and meal frames lost their borders. The calendar behavior is unchanged. |
| Community | Not started | |
| Studio | Not started | |
| Saved recipes | In progress | Uses the slimmer recipe card where that card is shared. |
| Occasions | Not started | Photo menus were already in place. |
| Profile | In progress | Page subtitle removed. Rows use the borderless group. |
| Settings | Implemented | Grouped appearance and preference rows. Install and sign-out stay below. |
| Studio start | In progress | Numbered explainer removed. The editor steps below are unchanged. |
| Occasions | In progress | Heading is compact. Seasonal photo menus were already on the page. |
| Saved recipes | Implemented | Borderless search and section pills. Saved items use the photo grid. |
| Sign-in | Implemented | Porcelain page, forest mark, 28px title, no boxed form. |
| Chloe voice | Implemented earlier | Quiet screen, silk waveform, “I’m here.” / “Just talk.” Not a purple orb. |
| Chloe dynamic cards | In progress | Recipe and quote cards exist. Not every display in the brief. |
| Animations, sounds, visual regression, six widths | Not started | |

Blocked: do not invent grocery prices, coupons, or orders. The Navan video file has no readable frames beyond the Instagram reel stills in `incoming/video_frames`.
