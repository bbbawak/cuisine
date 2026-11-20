# Cuisine recipe accuracy audit (Stage A)

**Date:** 2026-11-18  
**Scope:** Read-only. No production recipe writes. No deploy.  
**Trigger:** Live screenshots of Eru @ 7 servings (awkward US/spoon amounts) and Ndolé-style steps with undefined stock / “dissolves” peanut language.

## Verdict

The defects are **systemic**, not one-off bad Eru copy.

| Layer | Finding |
| --- | --- |
| Canonical data | Eru (`id: eru`) base is a documented Southwest Cameroon home method @ **4 servings** with clear fresh/dried note and optional onion. Amounts are home-cook estimates, not kitchen-lab validated. |
| Scaling | `recipeForServings` in `shared/pantry-match.js` multiplies **every** numeric amount by `target/base`. No category rules (salt, whole peppers, oil, pot size). |
| Display | `displayQuantity` + `convertForDisplay` then print awkward kitchen amounts (`8¾ tbsp`, `18.5 oz`, `3½ peppers`) without practical compound units. |
| Ndolé | Separate catalog ids (`ndole`, `ndole-shrimp`). Not merged with Eru. Quality gap: `Stock` is a listed amount with **no preparation path**; step says peanut butter “dissolves”. |
| ~9k URLs | **Search leads only** (8,342 distinct URLs / 9,336 rows). Zero reuse permissions. Must not be averaged into published amounts. See `docs/CUISINE_9000_SOURCE_AUDIT.md`. |

## Exact records (catalog `backend/data.js`)

### Eru (`eru`) — base 4 servings

| Ingredient | Amount | Notes |
| --- | ---: | --- |
| Eru leaves | 400 g | Steps cover dried soak vs fresh |
| Waterleaf | 300 g | Cooked first; liquid is the pot moisture |
| Palm oil | 5 tbsp | Added after greens + fish |
| Crayfish | 3 tbsp | Form (ground vs whole) not named |
| Smoked fish | 200 g | Flake + debone in steps |
| Pepper | 2 pcs | Type not named |
| Salt | 1 tsp | |
| Onion | 1 pcs | **optional** |

Origin note states: not every regional pot; onion/cow skin/stock not required; amounts are a home-cook estimate for 4.

### Scaled to 7 (math only — what the screenshots show)

Factor `7/4 = 1.75` via `recipeForServings`:

| Ingredient | Scaled exact | US / spoon display (before practical fix) |
| --- | ---: | --- |
| Eru leaves | 700 g | 1.5 lb |
| Waterleaf | 525 g | 18.5 oz |
| Palm oil | 8.75 tbsp | 8¾ tbsp |
| Crayfish | 5.25 tbsp | 5¼ tbsp |
| Smoked fish | 350 g | 12.5 oz |
| Pepper | 3.5 pcs | 3½ peppers |
| Salt | 1.75 tsp | 1¾ tsp |
| Onion (optional) | 1.75 pcs | rounds to **2 onions** in display |

**Reproduced locally** with `recipeForServings` + `convertForDisplay(..., 'us')` + `amountLabel`.

### Ndolé (`ndole`) — base 4 — separate dish

Bitterleaf 300 g · Peanut butter 4 tbsp · Onion 1 · Oil 2 tbsp · Stock 1 cup.

Steps: wash/boil bitterleaf → cook onion → “Stir the peanut butter into the hot stock until it **dissolves**” → simmer → fold leaves. Spinach explicitly rejected as substitute.

Gaps: stock source/type undefined; peanut butter should be loosened, not “dissolved”; no protein variant on this id; allergen (peanut) not surfaced in this audit beyond ingredient name.

`ndole-shrimp` is a separate plate (shrimp + plantain) with stock 250 ml — still no stock-making step.

## Code map

| Concern | Path |
| --- | --- |
| Linear scale | `shared/pantry-match.js` → `recipeForServings` |
| Fraction print | `shared/quantity-display.js` → `displayQuantity`, `amountLabel` |
| Metric/US convert | `shared/units.js` → `convertForDisplay` (tbsp/tsp intentionally **not** converted → awkward large spoon counts) |
| Recipe UI servings | `src/features/menu/RecipeScreen.tsx` |
| Step↔ingredient graph | `shared/step-uses.js` (optional `stepUses`; many recipes omit) |
| Validate shape | `shared/recipe-contract.js`, `shared/recipe-pipeline.js` |
| Source leads | `.tmp/source-research/source_leads.json` + `shared/source-registry.js` |

## Related catalog noise (queue, do not merge)

| ID | Issue |
| --- | --- |
| `c49-cm-eru-waterleaf-pot`, `c49-cm2-eru-and-crayfish-pot` | Country-fill Eru pots; thinner than curated `eru` |
| `c49-ng-bitterleaf-soup` | Nigerian bitterleaf — not Cameroon Ndolé |
| `generated-recipes.json` Eru-* ids | Catalog `eru` must keep winning search |
| `supabase/migrations/20261014000000_init.sql` Ndole UUID | **Stale seed** (onion/garlic/tomato placeholders) — not the live bitterleaf/peanut record |

Live catalog path for Eru/Ndolé is `backend/data.js` (+ `collection-recipes.js` for `ndole-shrimp`), not the old SQL placeholders.

## What Stage A does **not** claim

- That 400 g / 300 g / 5 tbsp is the “correct” Eru for every kitchen.  
- That any external URL (NKOSI, Koki, Tamub, etc.) should overwrite the catalog without rights + form normalization.  
- That production Supabase rows were inspected live (catalog seed in repo is the audited source of truth for this pass).

## Stage order (locked)

A Audit (this doc) → B Practical display → C Scaling categories + ingredient–step consistency → D Comparison engine (like-with-like only) → E Instruction quality → F Eru/Ndolé corrections in non-prod → G regression suite → H catalog queue. **No deploy without approval.**
