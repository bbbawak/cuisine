# Cuisine unification audit

## Product layers (target)

1. **Discover** — Home, Explore, Search, Atlas, Cuisines, Occasions  
2. **Cook** — Recipe, Cook Mode, Pantry, Cuisine Chef, Hands-Free  
3. **Create & Personalize** — Studio, Saved, Profile, Settings  

## Shared shell (current vs needed)

| Concern | Today | Needed |
|---|---|---|
| Global nav | Tab bar + scattered links | One shell with Discover / Cook / Create labels |
| Search | HomeSearch + Explore search | One intelligence layer, contextual scopes |
| Cuisine Chef | Dock + HandsFree + talk routes | One identity, modes, context survival |
| Tokens | Atelier applied | Cascade to every kit consumer |
| Cards | Multiple one-offs | Shared family with intentional variants |

## Duplicated patterns observed

- Recipe routes under `/home/recipe/[id]` and `/explore/recipe/[id]`
- Assistant entry via dock, search mic, and `/chef/talk`
- Home “ways” chips overlapping hero CTAs (hero reduced to two CTAs in this pass)

## Context loss risks

- Navigating away may drop dock thread (local React state)
- Hands-free session is cook-route scoped
- Pantry ↔ Chef tools not yet a single orchestrator
