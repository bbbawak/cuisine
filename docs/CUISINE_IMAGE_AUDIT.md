# Picture audit: every recipe picture state

Generated 2026-11-16T07:09:18.954Z by `scripts/image-audit-states.mjs` (free, read-only; no image or vision service was called). Full per-recipe rows: `benchmark/results/image-audit-states.json`.

**448 recipes** (405 bundled, 43 only in the live database). Shown: **341**. Not shown: **107** (none 95, withheld-wrong-dish 9, withheld-rights 3).

## What is established for the shown pictures
- File opens and is an image: 321 of 341; hosted elsewhere and not fetched here: 20 (bibimbap, bruschetta, burger, caprese, chicken-shoyu-ramen, coqauvin, fishchips, garlicshrimp, githeri, jollof-rice, lemonsalmon, padthai-shrimp, … 8 more); unreadable or missing: 0.
- Duplicates: identical file: hol-baked-macaroni + mac-baked; identical file: hol-brown-sugar-carrots + hol-glazed-carrots; identical file: hol-cranberry-sauce + hol-whole-berry-cranberry; identical file: hol-dinner-rolls + hol-parker-house-rolls.
- Under 800 px on the short side: 15 (bourguignon 1280x720, fried-chicken 336x336, green-chicken-curry 334x334, hol-baked-salmon 1024x682, hol-bread-stuffing 1024x682, hol-glazed-ham 1024x682, hol-maamoul 1024x768, hol-mashed-potatoes 1024x682, hol-prime-rib 1024x682, mangu 597x800, ndole 960x723, ndole-shrimp 334x336, … 3 more). Softest 5% by a Laplacian screen (a screen, not a verdict): butternut-squash-soup, eggplant-parm, groundnut, hol-banana-pudding, hol-corn-pudding, hol-dinner-rolls, hol-drippings-gravy, hol-garlic-mashed-potatoes, hol-honey-butter, hol-lemonade, hol-parker-house-rolls, hol-pumpkin-pie, … 6 more.
- Label on the picture: {"photograph":43,"generated":298}.
- Blind dish naming by a vision model (recorded earlier, 311 calls): 307 of 341 shown pictures were covered; 307 agree with the title or were reviewed by a person; 34 were never checked this way.

## What is NOT established (so it is not claimed)
- **Rights.** Credit and licence on record: {"no-credit-no-licence":20,"ai-generated":298,"credited-licensed":23}. Only `credited-licensed` has a licence the code can read. `credited-no-licence-recorded` and `no-credit-no-licence` photographs have no verifiable right to use. `ai-generated` pictures are our own output and must keep the "AI-generated image" label.
- **Regional preparation and visible ingredients.** A name match says the picture is of the dish named, not of the version described (for example a Nigerian versus a Cameroonian Jollof, or the garnish). No automated check here establishes that. Pictures of dishes with strong regional variants need a person; the contact sheets (`scripts/image-contact-sheets.mjs`) are the review tool.
- **Visual quality** is screened by size and sharpness only.

## The pictures that are not shown, by what must happen next
- **eligible B: complete recipe, identity from internal review only**: 88. barbecue-chicken, butter-chicken, cheeseburger, chirashi, clam-chowder, crepes, cuban-sandwich, diri-ak-djon-djon, fish-curry, fish-tacos, … 78 more
- **withheld: the file showed a different dish**: 9. beansplantain, congee, curry, egusi, egusi-cm, maccheese, masalaomelette, nasigoreng, waakye
- **identity unclear: no country or a generic title**: 4. cinchaff, dodo, rice-under-30-minutes, tomato-soup
- **withheld: attribution and usage rights not verified**: 3. cornchaff, eru, katikati
- **description thin: recipe contract incomplete**: 3. pepper-soup, recipe-1cd81a46096592a355ffed4b, recipe-f2687051c0e6940be6c035c6

No picture has been generated. Premium generation should start with the "eligible A" group after you approve a budget, then "eligible B" after a person confirms each dish.

## Photographs shown with no credit and no licence on record
20 shown photographs have nothing on file about who took them or under what licence. Hot-linked Commons images were looked up on Wikimedia Commons (read-only); local files have no source to look up.

- `ackee-and-saltfish` (local file, source unknown)
- `bourguignon` (local file, source unknown)
- `callaloo` (local file, source unknown)
- `carbonara` (local file, source unknown)
- `curry-goat` (local file, source unknown)
- `doubles` (local file, source unknown)
- `eggplant-parm` (local file, source unknown)
- `hol-maamoul` (local file, source unknown)
- `jamaican-beef-patties` (local file, source unknown)
- `kung-pao` (local file, source unknown)
- `lasagna` (local file, source unknown)
- `mangu` (local file, source unknown)
- `mapo-tofu` (local file, source unknown)
- `onion-soup` (local file, source unknown)
- `pelau` (local file, source unknown)
- `pikliz` (local file, source unknown)
- `pizza-margherita` (local file, source unknown)
- `quiche` (local file, source unknown)
- `ropa-vieja` (local file, source unknown)
- `soup-joumou` (local file, source unknown)

## Koki (shown provisionally)
File `/photos/koki.jpg`, 960x1280. Credit on file: "Photo: Adesolive · CC0 · Wikimedia Commons". Label on file: "Koki. Wikimedia Commons photograph of koki beans steamed in banana leaves, with plantain. Not a photograph of this exact preparation."
Matched on Commons: File:Koki Beans.jpg (image distance 0 of 64), author "Adesolive", licence CC0, https://commons.wikimedia.org/wiki/File:Koki_Beans.jpg.
Blind vision naming said: "Bananacue or similar steamed banana dish" (a banana dish; the label already says it is not this exact preparation).

## The three withheld for rights
- `cornchaff`, `eru`, `katikati` stay hidden until attribution and usage rights are recorded.

