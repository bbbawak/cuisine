# Cuisine agent tool registry

**Status:** IMPLEMENTED (consumer tools) · Source leads PARTIAL

Canonical metadata: `shared/agent-tool-registry.js`  
Runtime schemas: `backend/agent.js` → `AGENT_TOOLS`

| Tool | IO | Permission | Status |
| --- | --- | --- | --- |
| `search_recipes` | read | none | IMPLEMENTED |
| `find_pantry_recipes` | read | own_pantry | IMPLEMENTED |
| `recommend_recipes` | read | none | IMPLEMENTED |
| `get_recipe` | read | none | IMPLEMENTED |
| `get_recipe_step` | read | none | IMPLEMENTED |
| `check_pantry` | read | own_pantry | IMPLEMENTED |
| `discover_recipes` | read | none | PARTIAL (+ source leads) |
| `write_recipe` | write | signed_in / explicit ask | IMPLEMENTED |
| `find_cooks` | read | none | IMPLEMENTED |
| `propose_grocery_additions` | write_propose | own_kitchen | IMPLEMENTED |
| `propose_save_recipe` | write_propose | signed_in | IMPLEMENTED |
| `propose_start_cooking` | write_propose | none | IMPLEMENTED |

## Error / timeout

Each tool has a documented `timeoutMs` in the registry. Handlers return `{ error }` strings; propose tools never claim completion.

## Audit

Read tools that touch pantry or discovery should be logged via existing agent/chef action paths. Full partner-grade audit logging is FUTURE ROADMAP.
