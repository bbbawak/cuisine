# Serving, yield, and cookability verification

**Extends** recipe accuracy work (`CUISINE_RECIPE_ACCURACY_AUDIT.md`, ingredient–step validator).  
**Status:** Spec + Level-1 hooks started. Catalog reaudit queue — read-only. No production overwrite.

## 15 verification domains

1 Dish identity · 2 Serving/yield · 3 Ingredients · 4 Measurements · 5 Instructions · 6 Time · 7 Heat/temp · 8 Equipment · 9 Liquids/stock · 10 Texture cues · 11 Safety/allergens · 12 Cultural authenticity · 13 Nutrition reliability · 14 Images · 15 Sources/testing  

## Serving intelligence (required fields — future schema)

| Field | Meaning |
| --- | --- |
| `sourceServings` | What the source claimed |
| `yieldMass` / `yieldNote` | Finished food amount (measured or estimate) |
| `portionSize` | Intended per person for this dish category |
| `servings` | Portions supported by yield ÷ portion |
| `mealRole` | main / side / sauce / stew / accompaniment / … |
| `accompaniments` | e.g. Eru + water fufu — starch not in leaf yield |

Never present estimated yield as measured. Cooked weight ≠ sum of raw weights.

## Levels

| Level | Role |
| --- | --- |
| 1 Automated | Schema, units, ingredient–step, scaling display, allergens, undefined stock, filler steps (`shared/ingredient-step-validate.js` + upcoming serving checks) |
| 2 Evidence review | Like-with-like sources; 9k leads only after rights triage — no blind averages |
| 3 Kitchen test | Documented cook: yield, time, texture, corrections |

## Labels

- **Ready to cook** — Level-1 safety/completeness/consistency pass (still may lack kitchen test)  
- **Needs verification** — failed or unchecked  

Review status must say exactly what was verified.

## Eru note

“Serves 7” after scale is **calculated**, not yield-validated. Accompaniment starch required for a meal. Open until measured yield exists.

## Next code

- Extend Level-1 with serving plausibility + timing dependency stubs  
- Read-only catalog report (queue, not mass edit)  
- No deploy of catalog rewrites without approval
