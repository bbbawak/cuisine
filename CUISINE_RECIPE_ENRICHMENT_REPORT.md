# Recipe enrichment, November 11

Changed in code, then served by the local API. Not written to the production database.

- Holiday dishes no longer receive the shared filler description, the shared reheat line, or the FDA page as a culinary source.
- A dish without its own description gets a sentence built from its title, cuisine, and main ingredients.
- Egg pies get refrigeration storage. Meat and poultry keep a reheat-to-165°F leftover line. Rice gets the cool-within-an-hour line.
- Pecan pie was rewritten: pastry chill, roll, no separate blind bake, foil for early browning, wobble doneness, and cooling inside the total (4 h 15 min).
- Pumpkin pie and apple pie have their own descriptions and cooling time.
- All 50 holiday plate files exist. The local API returns `/photos/dish-pecan-pie.png`, `/photos/dish-pumpkin-pie.png`, `/photos/dish-apple-pie.png`, and `/photos/dish-roast-turkey.png`.

User recipes were not overwritten. Nothing was deployed.
