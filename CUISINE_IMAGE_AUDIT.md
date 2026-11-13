# Cuisine image audit

## Update 13 November 2026: the pipeline was inspected and repaired

Everything in this section was run on the current tree. The older audit below is kept for history. Its "26 of 50" sample is not comparable with the numbers here.

### The six concerns from the V6 audit, checked against the current tree

| Concern | Still true? | What was found |
|---|---|---|
| `allowModel` is gated by `generated` | Yes, and worse | A page view of a recipe with no picture could draw one and approve it with no review (`library.acceptGenerated`). Now `allowModel` is `false` on page views. A page view queues a record and spends nothing. |
| Catalog enrichment is localhost-only, off on Vercel, $1 default | Yes | `POST /api/images/enrich` is retired (410). Generation now runs only from the reviewer-gated ledger route or the CLI, with an explicit spend authorization, a cap and an estimate. |
| Existing images reused with no quality review | Yes | New images go through automatic checks and a 7-item reviewer checklist. Existing images are untouched until a reviewed replacement is published. |
| Prompt lacks full art direction | Yes | `shared/image-art-direction.js` (prompt version `cuisine-editorial-v3`) builds the brief from the recipe's own ingredients and steps, with a regional style, a dish form, what must show and what must not. |
| 26 of 50 sampled recipes had no image | Not reproducible | Measured on all 464 recipes (catalog, holiday, generated): 351 show a picture, 113 show none. An earlier count of 333 and 131 was wrong. It ignored plated photos and licensed Commons photographs. The report now uses the same photo resolution as the server (`shared/shown-photo.js`). |
| No automated dish-to-image comparison | Still true | An advisory vision review exists in code (`visionReview`). It has **not been run against a real model**. A human checklist is the gate. |

### What the 351 pictures are

* 46 credited photographs, 18 photographs with no credit recorded, 24 generated with a model name in the library, and **263 generated pictures with no recorded model, prompt or reviewer**.
* All 257 holiday recipes have a picture, and all 257 are generated with no recorded provenance. Their files exist. The count in other documents is 271 with 14 untitled entries. That gap is **not reconciled**, so full holiday coverage is not claimed.
* The 19 `editorial-*.jpg` files have no provenance record. Several recipe variations share one file (for example Egusi, Eru and Kati-kati variants).
* The month's image budget is $22.52 of the $25 cap, 339 generations. About $2.48 is left. That cannot regenerate the catalog. A bigger cap needs your approval.

### What was built

* An image ledger with states queued, generating, generated, approved, published, rejected, failed, superseded and withdrawn. One open record per recipe, content key and prompt version. A lease of 15 minutes lets a stopped run resume. It records model, prompt version, prompt hash, source, approval status, cost and recipe ID. It is stored in the app database when one is connected.
* Automatic checks: format, at least 1024 px on the long side, aspect at most 2:1, at least 20 KB, blank-image detection, exact duplicate, and a near-duplicate check against other recipes' pictures.
* Variants: a master plus 320, 640 and 1280 px webp. `cardPhoto` picks the width for the slot.
* Storage: Supabase Storage by fixed path, or `/photos/managed/` locally.
* Publish records the picture it replaced, so a rollback restores it. Withdrawing needs a reason.
* Every route that shows a recipe now shows the published picture. The recipe screen used to show the copy bundled inside the app and never asked the server, so an approved picture could not appear there. It now asks the server for the current picture and keeps the bundled one if the server cannot be reached (`src/lib/chefApi.ts`).
* Labels: a published picture is labeled "AI-generated image. Not a photograph of this dish."
* Controls: reviewer routes need `CUISINE_PHOTO_REVIEWERS`. Paid generation needs `CUISINE_IMAGE_GENERATION=approved`, an API key, `authorizeSpend`, `maxDollars` and `estimateDollars`, and runs at most 5 per call. The CLI is `scripts/image-pipeline.mjs` (status, queue, show, approve, reject, rollback, generate). It can be run by a scheduler, but no schedule is set up.

### Verified by running

* `backend` suite: 703 passing, 1 failing. The failure is the Pad Thai test, which expects `/photos/padthai.png` while uncommitted work in `backend/data.js` (not part of this change) points to `editorial-padthai.jpg`. One resolver test failed in the first full run and passed in the second and when run alone. Its cause was not found.
* 20 new unit tests in `backend/test/image-pipeline.test.js`.
* `scripts/image-e2e.mjs`: 38 of 38 checks, on an isolated copy of the app and data with the database on, a rebuilt web bundle and Chrome, for Nigerian Jollof Rice, Cameroonian Ndole and Roast Turkey. Candidates stay hidden until approved. An incomplete checklist is refused. Approval publishes. The API serves a 1280 px webp. The browser shows it at 390 and 1440 px, and it survives an app restart. A rollback restores the earlier picture. A page view of a recipe with no picture queues it and the budget does not change. Evidence is in `docs/image-evidence/`.

### Not verified

* **No paid request was made. The pictures in the end-to-end run are labeled stand-in test cards.** That proves saving, retrieving and displaying. It says nothing about the quality of real generated images, the model name `gpt-image-2.6-sunburst`, the 1536x1024 size, or what an image costs.
* Supabase Storage and the hosted database path. Unit tests use a fake fetcher. The end-to-end run used the local database and local files.
* The vision review against a real model.
* The label lower on the recipe screen was checked in the API response, not read from a screenshot.
* There is no reviewer screen. Review is by API or CLI.
* No schedule exists. Nothing is deployed. Nothing is committed to production.
* Whole-catalog replacement is not done. 113 recipes have no picture, and 263 pictures have no provenance. None of these is replaced.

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
