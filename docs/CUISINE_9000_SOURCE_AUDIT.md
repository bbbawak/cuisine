# Cuisine 9,000-source audit

**Status:** VERIFIED (measured locally)  
**Date:** 2026-11-17  
**Source package:** `Cuisine_Worldwide_Source_Research_01` (Downloads zip; not in git)  
**Local extract used:** `.tmp/source-research/`  
**Inventory run:** `benchmark/results/source-inventory.json` via `scripts/source-inventory.mjs`

## Measured findings

| Metric | Value |
| --- | ---: |
| Associations (rows) | **9,336** |
| Distinct URLs | **8,342** |
| Distinct domains | **2,649** |
| Countries / territories | **199** |
| Recipe-search associations | 4,764 |
| Cookbook-search associations | 4,572 |
| Reviewed full recipes in package | **1** |
| Images collected | **0** |
| Rows with reuse permission established | **0** |

## What these URLs are

They are **search leads**, not published Cuisine recipes and not extracted recipe bodies.

| Kind (pattern / inventory) | Approx. share |
| --- | --- |
| Other / unclassified website | ~54% |
| Reference / catalogue entry | ~18% |
| PDF document | ~18% |
| Social / video | ~5% |
| Book retail listing | ~3% |
| Institution / academic | ~2% |

By URL pattern only: ~1,222 look like a single recipe page; ~234 look like category/tag/archive pages. The rest are unclassified.

## Review and rights (every row)

| Field | Sole value |
| --- | --- |
| `status` | Search-discovered; relevance and recipe accuracy unreviewed |
| `image_status` | Not collected |
| `reuse_permission` | Not established |

**Implication:** Cuisine must not copy recipe text, photographs, or expressive instructions from these URLs. They are evidence pointers for a future rights-reviewed ingestion pipeline.

## Storage locations

| Asset | Path | In git? |
| --- | --- | --- |
| Canonical zip | `~/Downloads/Cuisine_Worldwide_Source_Research_01.zip` | No |
| CSV / JSON leads | inside zip / `.tmp/source-research/` | No |
| Inventory script | `scripts/source-inventory.mjs` | Yes |
| Inventory report | `docs/CUISINE_SOURCE_INVENTORY.md` | Yes |
| Metrics JSON | `benchmark/results/source-inventory.json` | Yes |
| Read-only search helper | `shared/source-registry.js` | Yes |
| Rights policy (separate) | `shared/recipe-sources.js` | Yes |

## Relationship to published catalog

**None today.** Published recipes come from Cuisine-written / AI-generated / community / historical-public-domain / Wikidata dish identity pipelines. Spot-checks of `originSources` on catalog recipes show no bulk overlap with this leads register.

## Classification of implementation status

| Work | Status |
| --- | --- |
| Count and inventory the leads | VERIFIED |
| Local read-only lead search (`searchSourceLeads`) | IMPLEMENTED |
| Wire leads into `discover_recipes` as evidence pointers | IMPLEMENTED |
| Supabase source-registry table for leads | FUTURE ROADMAP |
| Rights review / permitted ingestion | FUTURE ROADMAP |
| Automated page fetch / extraction | BLOCKED (no rights; robots/terms) |
| Treat leads as kitchen-tested recipes | Never |

## Strategic note

9,000 unreviewed leads spanning 199 countries is a research head start, not a verified knowledge graph. Differentiation comes from converting a subset into structured, rights-cleared, dish-linked evidence — not from claiming 9,000 recipes.
