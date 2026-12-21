# Route audit

App files under `app/`: 99 `.tsx` files, including layouts. Not every file was opened.

## Opened in the production browser

| Route | What was on screen | Result |
| --- | --- | --- |
| `/home` | Good morning, search, roast chicken photo, tonight’s plan for Roasted Butternut Squash with Start. After load, Breakfast listed United States and Cameroon. Tabs: Home, Discover, Chloe, Kitchen, You. | Pass for the first screen and breakfast presence. The full scroll was not clicked through. |
| `/kitchen` | Digital Kitchen. Refrigerator, Freezer, Pantry, Spices, Drinks each said 0 items. Add groceries, Cook with what you have, Grocery Lists, Your Recipes. | Pass for the empty production account. This is not the local pantry. |

## Not opened in this pass

Discover, recipe pages, Plan, shopping, Community, Studio, Saved, Occasions, Profile, Settings, sign-in, and the remaining routes in `app/`.
