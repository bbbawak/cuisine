# Cuisine image audit

Date 2026-11-10. Staging API, first page of `/api/recipes` (50 of the 91 built-in recipes; the endpoint returns a default page, so this is a sample, not the whole catalog).

**Bottom line: images are labelled honestly, and the files exist. But nothing checks that a picture shows the right dish, more than half of the sampled recipes have no picture, and no creator-photo or licensed-photo pipeline is in place beyond Wikimedia Commons links.** The brief's target of zero wrong dish-image matches in a reviewed sample was **not tested**, because no review was done.

## What the sample holds

| Measure | Count (of 50) |
|---|---:|
| Recipe has an image URL | 24 |
| Recipe has no image ("Photograph not available yet" placeholder) | 26 |
| Source: AI-generated | 16 |
| Source: photograph | 8 |
| Source: none | 26 |
| Label "AI-generated image. Not a photograph of this dish." | 16 |
| Label "Representative photograph of this dish" | 3 |
| Label "A similar dish, not this recipe" | 4 |
| Label "Wikimedia Commons photograph of this dish, not a photograph of this exact preparation" | 1 |
| Credit or attribution recorded | 20 |

* Every AI image carries a visible label and an alt text that says it is not a photograph. Generated images never present themselves as documentary evidence.
* A picture of a similar dish is labelled as such (4 recipes) instead of being passed off as the recipe.
* 23 distinct image URLs: 17 are files under `/photos/` and all 17 exist in `web-build/photos` with a real size. 6 are external (Wikimedia Commons) and all 6 returned a JPEG when fetched. **No broken image in the sample.** This checks that a file loads, not that it is right.

## Order of preference in the brief, and what exists

| Brief's order | Status |
|---|---|
| 1. Verified creator photograph | The storage and community recipe model exist. No rule yet ranks a creator photo above the others. **Not implemented as a ranking.** |
| 2. Licensed real photograph | Wikimedia Commons links with a recorded credit exist (`shared/commons-photo.js`, `licensed-dish-photo.js`). Licence text is kept in the label and credit. No broader licensed dataset. |
| 3. Existing validated Cuisine image | Images in the library are reused for the same dish (`image-library.json`). **"Validated" is not true**: no check compares a picture with its dish. Status `review` is set on 21 of 50, which means unreviewed. |
| 4. Newly generated AI illustration | Exists (`gpt-image-1-mini`, a 25 USD monthly cap in code, label always shown). **Not run here**: no key. |

## Not implemented

* **Image-to-recipe validation** (vision check that the picture matches the dish). Nothing in the code does this. The brief asks for it, and I did not build it, because it needs a model key to test honestly.
* **Provenance table.** Source, credit and label are kept on each recipe record. There is no separate image-provenance table with licence URL, retrieval date and a reviewer, as the architecture calls for.
* **Image caching and deduplication across dishes** beyond "same dish reuses its image".

## The Gambian dishes

0 of 8 have an image. Searching for one shows the placeholder, and no picture is generated or borrowed from a different dish. That follows the rule "do not publish a misleading image", but it also means the first regional case is visually empty.

## Mobile presentation

The route sweep and search discovery tests render the Explore grid at 390, 768 and 1280 px with zero page errors, and the screenshots in `e2e/test-results-staging/` show the labelled image cards. I did not review the 591 screenshots by eye for crop or quality, so **image quality and mobile crop are not reviewed**.

## Commands

```
curl http://127.0.0.1:5613/api/recipes          # then tallied imageSource, imageStatus, imageLabel, imageCredit
# URL check: local files tested against web-build/photos, external URLs fetched
```
