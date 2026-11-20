# Cuisine — Live functionality scorecard

Visual reference: `Cuisine_Full_UI_UX_Mockups.pdf` (design only).  
Engineering source of truth: this repository + gamma.

Statuses: **PASS** verified · **FIXED** code ready · **PARTIAL** real but incomplete · **BLOCKED** external/rights · **MISSING**

| Feature | UI | Backend | End-to-end | Status |
| --- | --- | --- | --- | --- |
| Greeting / social Chef | Required | Local social path (no fake search) | Hello must not open missing-recipe | FIXED — deploy |
| Dinner suggest shortlist | Required | Catalog search ≤5 | What should I cook? → focused picks | FIXED — deploy |
| Soup / category + typo follow-up | Required | `recommend_category` | cook? → why soup do you recommed | FIXED — unit pass; browser after deploy |
| Exact dish search (Eru, Koki) | Required | Catalog + identity | Search → recipe page | PASS (prior) |
| Ingredient scaling | Required | `recipeForServings` | Eru @7 practical cups | PASS (tests) |
| Eru palm oil labeling | Required | data.js ½ cup + home-adaptation | Recipe ingredients | PASS |
| Ndolé / Egusi liquid naming | Required | Reserved liquid / named broth | No bare stock as ingredient | PASS |
| Save recipe | Required | Auth save | Save → refresh → list | PARTIAL (needs signed-in browser) |
| Pantry CRUD | Required | Kitchen APIs | Add → refresh | PARTIAL |
| Studio import → MP4 path | Required | Import-first editor entry | Import UI present | PARTIAL (export inspect open) |
| Cook Together camera layouts | Required | Camera layouts | Permission + preview | PARTIAL |
| Live feed (privacy-first) | Required | Live teaser / feed before map | No fake households | PARTIAL |
| Follow creator | Required | Social graph | Follow → refresh | PARTIAL |
| Cuisine Chef unrestricted research | Required | Agent + tools | Beyond catalog | PARTIAL / architecture docs |
| Camera / pan notes | Required | Real preview + typed notes | Preview opt-in; no fake vision | FIXED — deploy |
| Cook Together host camera | Required | getUserMedia preview | Start/stop preview before go-live | FIXED — deploy |
| Bare Stock catalog liquids | Required | Named broth | 0 bare Stock ingredients | FIXED — deploy |
| Fake community success toast | Forbidden | Honest warning | Legacy cook screen | FIXED — deploy |
| 9k source rights clearance | — | Registry | Publish rights | BLOCKED |

## Definition

A row is PASS only when UI + backend + browser journey are evidenced. FIXED means code + unit tests pass; gamma verification pending deploy.
