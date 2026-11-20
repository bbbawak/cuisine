# Cuisine Chef integration

## Identity

One assistant: **Cuisine Chef** — warm, capable, occasionally funny; never jokes during food-safety guidance.

## Surfaces

| Surface | File | Form |
| --- | --- | --- |
| Global dock | `AssistantDock.tsx` | Compact FAB → expanded side sheet |
| Hands-free cook | `HandsFree.tsx` | Compact + expanded cooking card |
| Full assistant route | `/home/assistant` | Immersive (dock hidden) |

## Shared visual states

`ChefVoiceMeter` / `ChefCompanion` states: idle · connecting · listening · thinking · speaking · paused · muted · error · disconnected  

Hands-free and the global dock both render the same meter. Expanded companion copy follows “Cooking with Cuisine / Let’s make {dish}.”

Microphone stays inactive until the user deliberately starts listening (dock mic tap or HandsFree consent + mic).

## Context awareness

Scoped tools / route params provide: current page, recipe, step, pantry hints, timers, conversation thread. No unrestricted database access from the model.

## Persistence

Dock thread lives while the TabBar mounts the dock. Immersive routes hide the dock; cooking voice state lives in the cook session.
