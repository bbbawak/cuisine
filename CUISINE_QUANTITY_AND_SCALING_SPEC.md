# Quantity & scaling spec

## Store vs show

| Layer | Rule |
| --- | --- |
| Canonical store | Prefer metric mass (g) / volume (ml) where density is known; keep spoons/counts when that is how the recipe was authored |
| Internal scale math | Exact floats from `target/base` (existing `recipeForServings`) |
| Display | Practical kitchen rounding — never feed rounded text back into pantry math |

## Scaling categories (Stage C target)

| Cat | Examples | Behavior |
| --- | --- | --- |
| A Proportional | meat, leaves, grains, main liquids | Linear scale |
| B Whole items | peppers, onions, eggs | Round or **range** (3½ → 3–4); never 3.17 |
| C Seasoning | salt, chili, bouillon, acid | Soft scale or “start with X, adjust”; flag untested |
| D Method-sensitive | oil, water, bake times, pot depth | Linear baseline + note when untested at new yield |

Always keep three versions in product language: **original** · **scaled (calculated)** · **user personalization** (never overwrite canonical).

## Practical display rules (Stage B)

1. **tbsp ≥ 4** (or tsp volume ≥ ~60 ml): metric → ml; US → cup and leftover tbsp, not `8¾ tbsp`.
2. **Mass US:** prefer `lb + oz` when ounces alone are awkward (e.g. 18.5 oz → 1 lb 2½ oz).
3. **Half counts** of peppers/chilies: show `3–4`, not `3½`.
4. **Salt:** keep scaled tsp but prefer gentle fractions; UI may add “adjust to taste” from origin notes when present.
5. Never treat 100 ml oil as 100 g without density.

## Eru @7 expected after Stage B (display only)

Same stored scaled numbers; friendlier labels, e.g. ~130 ml palm oil / about ½ cup; waterleaf as 1 lb 2½ oz or stay in g on metric.
