# Ingredient–step validation

## Goal

Every token in a cooking step must resolve to a listed ingredient, a documented pantry staple, an explained intermediate (e.g. reserved cooking liquid), or an explicit optional branch.

## Known failure modes (from Ndolé)

| Pattern | Example | Severity |
| --- | --- | --- |
| Named liquid with no prep | “hot stock” / `Stock` cup with no simmer/reserve | High |
| Wrong verb for paste | peanut butter “dissolves” | Medium |
| Optional used as required | onion optional but step always fries onion | High |
| Missing doneness | “cook until done” | Medium |
| Cross-dish bleed | Eru steps mentioning bitterleaf/peanut | Critical |

## Existing hooks

- `shared/step-uses.js` — explicit per-step ingredient graph when authored
- `shared/recipe-contract.js` / `recipe-pipeline.js` — structural validation
- Gap: no automated “stock mentioned ↔ stock produced” dependency check across the catalog

## Stage C deliverable

Add `shared/ingredient-step-validate.js` + tests: flag unresolved liquids, optional-required conflicts, unused required ingredients, filler steps. Emit a **correction queue**, do not mass-edit production.
