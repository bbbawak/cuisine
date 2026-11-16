# Image visual QA

Status on 13 November 2026. The full inventory is `docs/CUISINE_IMAGE_MANIFEST.json`; refresh it with `node scripts/image-inventory.mjs`.

## Inventory

| Class | Recipes | Meaning |
|---|---|---|
| Approved | 0 | Published from the ledger after human review. No picture has been reviewed yet. |
| Unverified | 320 | A picture exists and has not been checked against its recipe. |
| Unverified licence | 15 | A real photograph with no stored credit. |
| Likely incorrect | 16 | The recipe shows another dish's picture. |
| Missing | 113 | No picture. |
| Broken file | 0 | Every referenced local file exists. |
| **Total** | **464** | 351 have a picture. |

**Likely incorrect, by shared file.** Each group shows the first dish's picture for every recipe in it:

| Shared picture | Recipes using it |
|---|---|
| egusi | Agushie, Cameroon Egusi Soup, Egusi Pudding, Egusi Stew, Melon Seed Sauce |
| eru | Classic Eru, Eru with Goat Meat, Spicy Eru with Pepper, Vegan Eru Delight |
| katikati | Classic, Spicy, Vegan and Gluten-Free Kati Kati |
| classic-koki | Savory Koki with Vegetables, Spicy Koki Kick, Vegan Koki Delight |

**Provenance** of the 351 pictures:

| Provenance | Pictures |
|---|---|
| AI-generated with no generation record | 263 |
| Credited photograph | 46 |
| Model name only, from the image library | 24 |
| Uncredited photograph | 18 |

The licensed-photo finder's 15 "unverified licence" count differs from the report's 18 because three uncredited photos also share a file and are counted as likely incorrect.

## Holiday collections

| | Count |
|---|---|
| Holiday recipes in the catalog | 257: 78 mains, 129 sides, 35 desserts, 4 snacks, 11 drinks |
| Holiday recipes with a picture file | 257 |
| Holiday recipes whose picture has been reviewed | 0 |
| Earlier cited holiday dish count | 271 |
| Difference | 14 titles |

**The 14 missing titles cannot be named.** No list of the 271 exists in the repository. The holiday image archive in Downloads (`cuisine_holiday_images_batch_01.zip`) holds 11 images, a manifest and a README, with no title list. The 14 are reported as missing titles, separate from missing images, and are not invented. A copy of the original 271-dish list would settle it.

## Recipe page and cards

Checked in a 390 px browser on the rebuilt app:

- The recipe page shows the picture in a rounded card. A pill says where it came from: "AI-generated image", or the photographer and licence for a photograph.
- An incomplete AI draft shows its real Commons photo credit. For example, Classic Jollof Rice shows "Photo: Noahalorwu".
- The image end-to-end check confirms that a published picture is the same file on the recipe page, in search results, and at 390 px and 1440 px. See `docs/CUISINE_RECIPE_IMAGE_E2E.md`.

## Not done

No picture has been looked at and approved by a reviewer, because none has been generated or found for review yet. Image accuracy across the catalog is therefore **unverified**, not confirmed.

## Update, 14 November 2026: holiday collections rebuilt

42 holiday recipes were added (`backend/holiday-classics.js`), so the inventory changed. Refreshed with `node scripts/image-inventory.mjs`:

| Class | Recipes |
|---|---|
| Unverified | 320 |
| Unverified licence | 14 |
| Likely incorrect | 17 |
| Missing | 155 (113 before, plus the 42 new recipes) |
| **Total** | **506**, of which 351 have a picture |

The 42 new recipes have **no picture**. They show the "Photograph not available yet" tile. None borrows another dish's photo or a guessed file path, and `backend/test/holiday-image-integrity.test.js` checks that. They are in the image review queue, at no cost.

Holiday recipes in the catalog: 299 (257 + 42).
