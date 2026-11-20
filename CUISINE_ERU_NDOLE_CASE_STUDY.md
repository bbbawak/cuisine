# Eru & Ndolé case study

## Dish separation

| Cuisine id | Dish | Must not merge with |
| --- | --- | --- |
| `eru` | Eru + waterleaf + palm oil + smoked fish | Ndolé, Afang, generic “greens” |
| `ndole` | Bitterleaf + peanut | Eru |
| `ndole-shrimp` | Ndolé with shrimp + plantain | Eru |

## Eru — original vs scaled (catalog)

**Original (4):** 400 g eru · 300 g waterleaf · 5 tbsp palm oil · 3 tbsp crayfish · 200 g smoked fish · 2 peppers · 1 tsp salt · optional onion.

**Scaled (7) math:** ×1.75 → 700 g · 525 g · 8.75 tbsp · 5.25 tbsp · 350 g · 3.5 peppers · 1.75 tsp.

**Display defect:** US + spoon formatter printed 1.5 lb / 18.5 oz / 8¾ tbsp / 5¼ tbsp / 3½ peppers — practical kitchen formatting missing; **underlying scale is blind multiply**.

**Provenance:** Origin note already warns home-cook estimate; dried vs fresh handled in steps; stock **not** part of this variant.

**External sources (user research):** NKOSI / Koki / Tamub disagree on leaf form and oil — **not averaged**. Future variants only with evidence: beef+kanda, smoked fish, meatless, spinach substitute (only if documented as adaptation).

**Unresolved (no kitchen test):** Exact dried vs fresh leaf mass equivalence; crayfish ground vs whole; pepper cultivar; whether 5 tbsp oil @4 is typical vs sparse.

## Ndolé — instruction defects

| Issue | Evidence | Direction |
| --- | --- | --- |
| Undefined stock | Was listed with no provenance | **Local fix:** ingredient note — use unsalted broth or reserved meat liquid; page does not cook stock from scratch. Full simmer/reserve method still Stage F. |
| “Dissolves” | Peanut butter step | **Local fix:** “Loosen … until smooth” |
| Thin method | No beef/fish path on `ndole` | Keep as peanut-forward base; do not invent protein |
| Allergen | Peanut butter | Surface peanut allergen in UI/validation (open) |

## Verification status

| Check | Status |
| --- | --- |
| Catalog dump + scale reproduce | Done |
| Live screenshot match to 7-serve US display | Explained |
| Rights-cleared source cluster for new canonical | Not done |
| Kitchen-tested | **Not claimed** |
| Production rewrite | **Blocked** until approval |
