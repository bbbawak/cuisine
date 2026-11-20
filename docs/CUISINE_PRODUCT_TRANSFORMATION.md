# Cuisine product transformation

**Positioning:** The intelligence behind everything you cook.  
**Status:** IMPLEMENTED (consumer shell + homepage) · PARTIALLY COMPLETE (platform) · FUTURE (enterprise)

## Strategic shift

| Before | After |
| --- | --- |
| Recipe-discovery website | Intelligence-first culinary OS |
| Discover · Cook · Create | Home · Explore · My Kitchen · Studio |
| “Explore recipes” first impression | “What can we create today?” command center |
| Chatbot beside a directory | Cuisine Chef connected across destinations |

## Six systems

| System | Now | Status |
| --- | --- | --- |
| Cuisine Intelligence | Catalog search, intent parse, recommend tools | IMPLEMENTED |
| Cuisine Chef | Dock + Hands-Free + `/api/agent` tools | IMPLEMENTED |
| My Kitchen | `/kitchen` hub (pantry, plan, shop, saved) | IMPLEMENTED |
| Culinary Knowledge Engine | Published catalog + source-leads pointers | PARTIALLY COMPLETE |
| Cuisine Studio | `/studio/create` and related routes | IMPLEMENTED (creation) |
| Cuisine Platform (partners) | Architecture notes only | FUTURE ROADMAP |

## Navigation (shipped)

Phone / desktop primary: **Home · Explore · My Kitchen · Studio · More**  
Deep links preserved: cook mode, assistant, pantry, meal plan, shopping, cookbook, profile.

## Homepage (shipped)

- Eyebrow: Your personal culinary intelligence  
- Headline: What can we create today?  
- Universal ask field + voice affordance  
- Capability tiles: Cook with AI · Use my ingredients · Plan my meals · Explore the world  
- Continuation rail + curated shelves (not a directory-first grid)

## Honesty rules

- Features advertised only when implemented  
- AI drafts labeled not kitchen-tested  
- Source leads are not recipes  
- No deploy performed for this transformation without separate approval

## Local preview

```bash
npm run web
# open http://localhost:19006/home
```
