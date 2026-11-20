# Cuisine ingestion QA

**Status:** BLOCKED for worldwide leads · IMPLEMENTED for existing pipelines

## Worldwide source leads

| Gate | Result |
| --- | --- |
| Rights established? | No — all rows “Not established” |
| Human culinary review? | No |
| Recipe text extracted? | No (by design) |
| Safe to publish as Cuisine recipes? | **No** |

Allowed today: local inventory + evidence-pointer search (`searchSourceLeads`).

## Existing pipelines (unchanged)

Historical public-domain, Wikidata dish names, Open Food Facts products, AI-assisted write-on-request — each has its own ledger via `cuisine_ingestion_jobs` / `RECIPE_SOURCES`.

## Pass criteria before any lead ingestion

1. Explicit reuse permission documented per URL or domain  
2. Independent Cuisine-authored draft (not a scrape)  
3. Editorial review + image rights decision  
4. Idempotent registry upsert  
5. Production migration authorized  

No production database changes in this transformation.
