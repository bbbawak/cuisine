# Cuisine Pantry Redesign

**Date:** 2026-11-18  
**Primary file:** `app/(tabs)/profile/pantry.tsx`

## Design directions (internal)

### Direction A — “Workbench” (rejected)

Dense cards for inventory, filters, scan, voice, shopping, and matches all above the fold. High capability density; high cognitive load for beginners.

### Direction B — “Shelf first” (implemented)

Progressive disclosure:

1. **Header:** My Pantry + ingredient count  
2. **Primary CTA:** What can I cook? (Ready now · Missing a few) → ingredients discovery with `pantry=1`  
3. **Fast add:** `KitchenAdder`  
4. **Secondary actions:** Scan/receipt, Ask Chloe, Shopping list  
5. **List:** Place chips + search + grouped ingredients (no nested recipe card flood)  
6. **Advanced:** Sentence update + undo behind one disclosure  

## Reviewer notes (simulated personas — not live research)

| Role | Verdict |
| --- | --- |
| UX | Clear hierarchy; Advanced demotion reduces clutter |
| Product | Cook CTA solves the “why am I here?” job |
| Chef | Amounts optional; no fake “ready” without match API |
| Beginner | Empty state tells them to add foods then cook |

## Pantry intelligence (status)

| Capability | Status |
| --- | --- |
| Natural type/add | Verified in UI path (`KitchenAdder`) |
| Multi-add / scan | Via Scan/receipt → `AddGroceries` |
| Voice add | Ask Chloe + Advanced sentence |
| Camera identify | Chloe Mode camera (uncertainty required) |
| Expiration | Optional edit field; unknown ≠ safe |
| Find recipes / missing | What can I cook? + pantry match API |
| Shopping list | Link to cookbook shopping |

## Removed / consolidated

- First-viewport advanced sentence editor (moved under Advanced)
- Competing large explanatory blocks
- Nested “everything at once” card stacks on open

## Remaining risks

- Recipe readiness still depends on `/api/catalog/pantry` / pantry-match correctness (workspace rule: defining ingredients required).
- Persistence after login relies on kitchen sync — smoke after deploy recommended.
