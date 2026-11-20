# Cuisine end-to-end QA — intelligence-first transform

**Deploy:** Not performed (awaiting approval).  
**Environment:** Local + prior production baseline.

## Journeys

### Journey A — Command center → Cameroonian pantry dinner

| Step | Expected | Status |
| --- | --- | --- |
| Open `/home` | Intelligence headline + ask field + capability tiles | VERIFIED locally (`localhost:19006`) |
| Ask with chicken, rice, tomatoes, onions + Cameroonian | Intent routes to chef/search/pantry tools | To verify |
| Select published recipe | Recipe detail opens | Existing VERIFIED path |
| Start cooking / hands-free | Mic off until user action | VERIFIED previously |
| Save | Propose/save with approval | Existing |

### Journey B — Navigation IA

| Destination | Route | Status |
| --- | --- | --- |
| Home | `/home` | VERIFIED (tab selected) |
| Explore | `/explore` | IMPLEMENTED |
| My Kitchen | `/kitchen` | IMPLEMENTED |
| Studio | `/studio/create` | IMPLEMENTED |

## Functional checks

| Check | Result |
| --- | --- |
| TabBar labels Home/Explore/My Kitchen/Studio | Code change complete |
| Source leads in `discover_recipes` | Code change complete |
| Deep links for cook/assistant/cookbook | Preserved |
| Mic auto-start | Must remain off |

## Accessibility

Focus on command field, capability buttons, tab bar selected states. Reduced-motion respected in hero carousel.

## Known gaps

- Full signed-in pantry Cameroon journey needs local interactive run  
- Explore country card images may still skeleton briefly  
- Source leads not in production Supabase  
