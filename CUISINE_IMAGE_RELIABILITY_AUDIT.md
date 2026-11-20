# Image reliability audit (Stage 1)

**Date:** 2026-11-18  
**Priority:** Release blocker ahead of cosmetic redesign.

## Pipeline (code)

| Piece | Path |
| --- | --- |
| Card/hero render | `FadeImage` / `DishPhoto` in `src/features/menu/ui.tsx` |
| Sized WebP pick | `usePhotoUri` → `shared/card-photo.js` |
| Optional Commons fetch | `useRecipePhoto` POST `/api/recipes/:id/photo` (9s cap) — recipe text stays readable |
| Plate fallback | `DishPhoto` leaf plate when no/failed image |

## Defect classes addressed

| Issue | Fix |
| --- | --- |
| Hung fetch → forever skeleton | 10s timeout after image is **in view** (IntersectionObserver); eager/priority starts immediately |
| Off-screen lazy cards false-fail | Timeout gated on viewport, not mount |
| Hero without `onError` | Recipe + home heroes use `DishPhoto` (plate on fail) |
| Level-3 “similar dish” URL shown as this dish | `publicView` blanks level ≥ 3; `withCurrentPhoto` belt; home cards keep `imageLevel` |

## Rules locked

- Browse must not block on AI image generation  
- Missing Eru ≠ pretty wrong dish  
- States: LOADING → READY | FAILED | UNAVAILABLE  
- No infinite spinner  

## Still open

Full storage inventory (404/403/signed URL), CDN budgets, LCP baseline measurement on gamma, identity mismatch scan — next pass with network evidence.
