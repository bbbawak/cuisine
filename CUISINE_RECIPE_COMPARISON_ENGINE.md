# Recipe comparison engine (design)

**Status:** Spec only. Not implemented as a publisher.

## Inputs (priority order)

1. Cuisine published / draft records  
2. Rights-cleared contributor recipes  
3. Indexed source **leads** (URLs/titles only) after triage  
4. Licensed / open approved sources  
5. Never: blind scrape of the 9,336 unreviewed leads  

## Normalize before compare

Dish identity · region · prep style · servings/yield · fresh vs dried · raw vs cooked · bone-in · whole vs ground · optional vs required · equipment.

## Per-ingredient algorithm

1. Role (structure / fat / salt / heat / garnish)  
2. Extract comparable quantities only inside a **compatible cluster**  
3. Unit + form normalize  
4. Outlier detect  
5. Credibility note (not fake numeric weights)  
6. Median/robust stats **only** inside cluster  
7. Choose canonical **or** flag review — never invent  

## Output

Canonical variant id + evidence list + rejected clusters + unresolved questions. Alternate variants only when evidence supports (e.g. Eru with beef+kanda vs smoked-fish pot).
