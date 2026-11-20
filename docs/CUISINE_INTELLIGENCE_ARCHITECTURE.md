# Cuisine intelligence architecture

**Status:** PARTIALLY COMPLETE

## Layers

1. **Intent surface** — `HomeSearch`, `AssistantDock`, `/home/assistant`  
2. **Orchestration** — `backend/agent.js` `runAgent` with typed tools  
3. **Tool registry** — `shared/agent-tool-registry.js` (+ OpenAI schemas in `AGENT_TOOLS`)  
4. **Knowledge** — published recipes, dish identity, pantry match, source-leads pointers  
5. **Action gate** — `propose_*` tools require cook approval; chef-actions for device ops  
6. **Session** — cooking mode + Hands-Free preserve step/timer context  

## Trust boundaries

- No unrestricted database access for the model  
- Pantry / kitchen tools scoped to the signed-in user’s own data  
- Cross-user isolation enforced server-side on account routes  
- Uncertainty: discover / source leads explicitly labeled unreviewed  

## Request path (example)

“I have chicken, rice, tomatoes, and onions. Make me something Cameroonian tonight.”

1. Intent → pantry foods + Cameroon cuisine  
2. Prefer `find_pantry_recipes` / `recommend_recipes` / `search_recipes`  
3. Return published matches with pantry gaps  
4. Offer `propose_start_cooking` / grocery additions  
5. Hands-free only after explicit mic consent  

## Source evidence

`searchSourceLeads` supplements `discover_recipes` with URL pointers from the worldwide leads register. It never returns scraped recipe instructions.
