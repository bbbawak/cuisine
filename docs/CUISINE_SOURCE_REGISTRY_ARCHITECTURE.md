# Cuisine Source Registry architecture

**Status:** PARTIALLY COMPLETE (local read-only foundation)

## Purpose

Turn the worldwide source-leads package into a searchable evidence layer that sits **between** published Cuisine recipes and open-web research — without treating leads as recipes.

## Retrieval hierarchy (product rule)

1. Published Cuisine recipes (catalog + generated + historical)  
2. Indexed source-leads evidence (this registry) — titles/URLs/domains only  
3. Approved targeted research (existing `discover_recipes` action)  
4. Explicit AI-assisted draft (`write_recipe`) with not-kitchen-tested labeling  
5. Validation + persistence under existing provenance rules  

## Current implementation

| Layer | Location | Behavior |
| --- | --- | --- |
| Inventory | `scripts/source-inventory.mjs` | Read-only metrics |
| Summary + search | `shared/source-registry.js` | Loads `.tmp/source-research` when present |
| Agent use | `backend/agent.js` → `discover_recipes` | Returns `sourceLeads` + notice; never recipe text |
| Rights policy | `shared/recipe-sources.js` | Separate 11-source policy registry |

## Proposed Supabase schema (not migrated)

```text
cuisine_source_leads
  id, url unique, domain, title, country, region, search_type
  status, image_status, reuse_permission
  dish_ids[], last_checked_at, created_at

cuisine_source_dish_links
  lead_id, dish_id, relationship (alias|variation|evidence), confidence
```

Idempotent upsert on `url`. No production migration without authorization.

## Ingestion gates (future)

`discovered → triaged → permitted → human-read → independently drafted → editorially reviewed → image decision → published`

## Hard rules

- Do not duplicate lead rows.  
- Do not bypass paywalls, auth, or robots.  
- Do not copy copyrighted recipe prose or photos without rights.  
- Do not mark AI drafts as kitchen-tested.
