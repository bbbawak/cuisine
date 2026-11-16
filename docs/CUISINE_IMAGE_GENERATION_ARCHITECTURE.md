# Image generation architecture

Status on 13 November 2026: built and tested locally. No paid image was generated and nothing was deployed.

## Flow

recipe → art direction (`shared/image-art-direction.js`) → queue (`backend/image-ledger.js`) → generate, or find a licensed photo (`backend/image-pipeline.js`) → automatic checks (`backend/image-files.js`) → advisory vision check (optional) → human review with a checklist → publish → API (`present()` in `backend/index.js`) → every screen.

A recipe keeps the picture it already has until a replacement is approved and published. A published picture can be rolled back to the one it replaced. Nothing deletes a file.

## Sources of a picture

| Source | Cost | How it enters | What the cook sees |
|---|---|---|---|
| Licensed photograph (Wikimedia Commons) | Free | `node scripts/image-pipeline.mjs photos --ids …` finds a freely licensed photo, downloads it, checks it, and puts it up for review. | "Photo: name · licence · Wikimedia Commons" in a pill on the photo. |
| AI-generated picture | Paid | `node scripts/image-pipeline.mjs generate … --authorize-spend --max-dollars N --estimate E` | "AI-generated image" in a pill, with the model and prompt version recorded. |

The free photo finder only accepts freely licensed images (CC, public domain, GFDL) and refuses non-free licences. A photo without a credit is never used. In a sample on 13 November it found photos for Jollof Rice, Ndolé, Egusi Soup and Pad Thai, and none for Stuffed Acorn Squash, Roast Turkey, Pecan Pie or Shakshuka.

## Art direction, prompt version `cuisine-editorial-v4`

The prompt follows Cuisine's premium editorial template. It is filled only from the recipe's own fields: dish, country, cuisine, regional variant, defining ingredients, preparation (every step), expected appearance (the description and the last step), and serving style. A field the recipe doesn't record is left out, not guessed.

Region sets the vessel, surface and palette, and the dish's shape sets the camera angle. Identity rules cover dishes that models often get wrong:

- Jollof is not fried rice.
- Ndolé is not a leafy curry.
- Egusi soup shows melon-seed curds.
- Acorn squash shows ribbed skin and only the listed filling.
- A spatchcock bird lies flat.
- A turkey breast or turkey legs never appear as a whole turkey.
- Smoked turkey has mahogany skin.
- Thiéboudienne is a fish-and-rice platter.

**Strict exclusions:** text, logos, watermarks, people and hands, unrelated dishes, unlisted garnishes, exaggerated steam, plastic textures, duplicate plates, and impossible food.

Every prompt carries a version and a hash, so each stored picture traces back to the exact words that made it.

## Checks

**Automatic.** Every candidate is checked before it is stored, and a picture that fails is rejected and never stored:

- not blank or too small;
- not a byte-for-byte or near duplicate of another recipe's picture (content hash plus perceptual hash).

**Vision model (optional).** It reads the picture beside the recipe and reports whether the dish matches, which ingredients are visible, any unlisted foods, and any text. It can raise concerns. It never approves a picture.

**Human review.** A reviewer must tick every item, recorded separately:

1. Dish identity
2. Defining ingredients
3. Regional appearance
4. Cooking method
5. Nothing extra
6. Realism
7. Composition
8. Sharpness and lighting
9. Responsive crop
10. No text or people
11. Label

A licensed photo also needs its licence and credit confirmed. An incomplete checklist cannot approve a picture, and a rejection needs a reason.

## Storage and records

**Files.** Each picture is stored as one master and three widths (thumbnail, card, 1280 px hero) as WebP. They go to Supabase Storage when it is configured, and otherwise to `web/photos/managed/recipe-images/<recipe>/` on fixed paths.

**Ledger** (`image-ledger.json`). One record per candidate, holding:

- recipe ID, record ID and content key;
- prompt version and hash, model, size and usage;
- measured cost;
- files, check results, review (reviewer, checklist, time, notes or reason);
- publication time, the picture it replaced, and the full history.

For a photograph, the credit, licence and source URL are kept too.

**States:** queued → generating → generated → approved → published, with rejected, failed, superseded and withdrawn.

## Cost and safety controls

- Generation refuses to run without `authorized: true`, a dollar cap for the run, and a per-picture estimate. The command-line script also needs `--authorize-spend` and a server-side `OPENAI_API_KEY`.
- A monthly budget file caps spending (default $25). Each picture reserves budget first and settles its measured cost afterwards.
- A page view never spends money. A recipe with no picture is queued, and nothing is generated.
- Jobs are idempotent: queuing the same recipe content twice returns the open record. A job interrupted mid-generation returns to the queue when its lease expires. Retryable errors (408, 429, 5xx) requeue, and quota, billing and key errors stop the run.

## Not verified in this session

- The image model name (`gpt-image-2.6-sunburst`), its parameters and its price ($30 per million output tokens, $5 per million input tokens) come from the existing code and were not re-checked against the provider's live documentation. Check them before the first paid run.
- No real generated picture exists yet, so the visual quality of `cuisine-editorial-v4` is untested.
