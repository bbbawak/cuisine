# Cuisine global food intelligence: architecture

Status date: 2026-11-10. Each part says whether it is **built and tested**, **built and not tested against a live service**, or **designed only**.

## The rule that shapes everything

Cuisine does not have a finite list of dishes. Any food a person types is resolved in this order. A stored recipe is never replaced by a guess, and a guess is never presented as a verified recipe.

```
query
  → normalize and identify the dish          (built, tested)  shared/recipe-memory.js, shared/dish-identity.js
  → stored recipe or saved generation?       (built, tested)  reusableRecipe, key v2
       yes → return it, label unchanged
       no  → gather outside evidence          (built, tested against fakes and live Wikidata/Wikipedia)  shared/external-evidence.js
           → assess evidence tier             (built, tested)
           → one model call per dish key      (built, tested, 50-way concurrency)  durable jobs + single-flight
           → validate (safety, timing, steps, defining ingredient, evidence match)   (built, tested)
           → label by tier                    (built, tested)
           → store with sources and tier      (built, tested)
           → resolve an image                 (built; provenance classes partly built, see Images)
           → serve the same record everywhere (built; one recipe id, one record)
```

## Components

### 1. Identity and aliases (built, tested)
`shared/dish-identity.js` and `shared/world.js` hold dish records: name, aliases, countries, kinds, summary, source URL. A record is a pointer, not a recipe. A `broad` flag marks a food such as sushi whose styles are not aliases. Names that differ by spelling are handled by the search corrector and by joined-word matching (`tapa lapa` finds `Tapalapa`, and only when the joined spelling names a dish exactly).

Limit: records are curated by hand and from imports. The 564-dish benchmark corpus is independent of them. They are not the whole world, and nothing in this design claims they are.

### 2. External evidence (built; live only for Wikidata and Wikipedia)
`shared/external-evidence.js`. Adapters implement `fetch(query) → sources[]`. A source is a set of claims with a licence and a read time: title, aliases, origin countries, ingredient names, a short description. It is never recipe instructions.

| Adapter | Status | Licence | Notes |
|---|---|---|---|
| Wikidata | live, tested | CC0 | Name, aliases, origin, `has part` ingredients. A hit needs a food description or an origin, so a person with the same name is ignored. |
| Wikipedia summary | live, tested | CC BY-SA 4.0 | Description only. Optional. Never decides whether a dish exists. |
| TheMealDB | written, **off** | Free tier is non-commercial | Off unless `CUISINE_EVIDENCE_THEMEALDB=1` and the licence is cleared. Reads names, area and ingredient names only. |
| Regional sources (FAO food composition tables, national food guides) | **not built as adapters** | varies | Used by hand today for the Gambian records. See the Gambia section of the validation report. |
| Creator and community recipes | **not built as evidence** | per creator | Planned: a published creator recipe for the same dish becomes a source with the creator's consent. |

Behaviours that matter, all covered by tests:
* Adapters run at the same time. One failing or slow adapter never blocks a search (4 s limit).
* Calls to one host are spaced and a 429 is retried after the wait the host asks for. This was needed: the first live run was rate-limited by Wikimedia.
* A result is remembered for 24 h only when every adapter answered. A run with a failure is tried again.
* **Wikipedia and Wikidata count as one source family.** They share editors and licence. Together they can identify a dish. They cannot make a recipe "source-supported".

### 3. Evidence tiers (built, tested)
| Tier | What earns it | What the page says |
|---|---|---|
| Verified | A reviewed recipe stored in Cuisine. **Nothing in the generation path can assign this.** | "Reviewed recipe." |
| Source-supported | Two independent source families name the dish, and one gives an origin or an ingredient list | AI-assisted recipe, name and origin supported by two outside sources. Not kitchen-tested. |
| AI-assisted | One source family, or a Cuisine dish record, identifies the dish. No recipe evidence | AI-assisted recipe. The dish is recognized, but no source confirms this recipe. Not kitchen-tested. |
| Insufficient evidence | Nothing identifies the dish | AI-assisted recipe. No source identified this dish, so treat it as a suggestion. Not kitchen-tested. |

If a source failed and none named the dish, the assessment is flagged `inconclusive`. A silent source is not proof that a dish does not exist.

The words authentic, traditional and verified are never produced for a generated recipe. A test asserts it.

Today every generated recipe can reach at most **source-supported**, and only when a second family (TheMealDB, a regional adapter, or a creator source) is switched on. With Wikimedia alone, the ceiling is **AI-assisted**. That is the honest limit of the evidence that is connected now.

### 4. Generation and validation (built, tested with a stand-in model; **not run against the live OpenAI API**)
Existing pipeline, extended:
* `writeChecked` gathers evidence, sends compact claims to the model as `externalEvidence`, and asks it to keep the defining ingredients and the stated origin version.
* After the draft, `checkAgainstEvidence` compares the written ingredients with the source ingredient list. A draft that uses almost none of them gets one repair call.
* The existing validators still run: safety, timing, filler steps, defining ingredient, allergen and diet, acceptance errors.
* The tier, the label and the citations are stored on the recipe.

### 5. Cache and duplicate control (built, tested in one process; DB-level guard designed for several)
* Key: `v2|dish|place|diet|protein|minutes[|required|excluded]`. Spelling, case and spacing variants collapse to one key.
* **Not in the key today: language and servings.** The app writes English only. Servings scaling on read was not re-verified in this pass, so treat servings as an open gap. If a second language ships, the key moves to `v3` and adds `lang`. The model name is stored on the recipe, but no prompt version is part of the key, so improving the prompt does not by itself invalidate stored recipes. A bulk re-generation would be an explicit job.
* Single flight inside a process, plus a durable job table with `on conflict(cache_key) do nothing`. A test sends 50 simultaneous requests with three spellings: **one model call, one lookup, one stored recipe**.
* **Not proven:** the same guarantee across several server instances on Supabase. The SQL guard exists. No multi-instance test was run, because production credentials are not available to staging.

### 6. Images (partly built)
Order wanted: creator photo → licensed real photo → existing validated image → labelled AI illustration.
Built: licensed Wikimedia Commons photos with credit, plated catalog photos, generated plates labelled "Styled plate, not a photograph of this exact preparation", and a monthly image budget file.
Not built: a vision check that the picture shows the named dish; automatic provenance records for every image class. See `CUISINE_IMAGE_AUDIT.md` for what was measured.

### 7. Knowledge graph and vectors (designed only)
No migration for pgvector, transliterations or country-region relations has been applied or written for production. The design is in `docs/DISH_KNOWLEDGE_SCALE_DESIGN.md`. It is not needed for the behaviour above. It becomes useful when dish identity must be found by meaning ("that sour fermented millet drink") rather than by name. Do not treat it as present.

### 8. One recipe identity everywhere (built; spot-checked, not exhaustively audited)
Home, Search, Discover, Country, Community, Studio, AI Cook, Kitchen, Pantry, Planner, Grocery and Saved read the same `recipe.id`. The browser tests open a recipe from search, save it, plan it, shop for it, and cook it from the same id.

## Failure behaviour
| Failure | What the person sees |
|---|---|
| All evidence sources down | Recipe still written; tier AI-assisted or insufficient; note says the check was incomplete |
| Model down or key missing | "Recipe service unavailable"; the dish record still opens; job retried, stops after the attempt limit |
| Model returns an invalid draft | One repair call; then the draft is refused and not saved |
| Blocked food or unsafe step | Refused with the reason; not saved |

## What is deliberately not here
* No wholesale copying of instructions from any site.
* No scraping of sites whose terms forbid it.
* No claim of worldwide coverage. Coverage is measured and reported in `CUISINE_GLOBAL_BENCHMARK.md`.
