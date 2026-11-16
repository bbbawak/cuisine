# Cuisine Quality Report

Generated 2026-11-16T03:19:08.997Z. Measured in this checkout with scripts/quality-report.mjs. The query corpus is hand-written (benchmark/corpus/queries.json) and checked by rules, not by a person. Synthetic recall is derived from the catalog's own titles and says so.

## Release gates
- PASS  No hard-filter violation in the corpus or the whole-catalog sweep
- PASS  No mismatched or shared picture, and every doubted picture reviewed
- PASS  Every dish is found by its own name
- PASS  An unknown dish is never bent into another dish
- PASS  An unfinished sentence never invents a food

## Query corpus over the HTTP API at http://localhost:5556 (105/105 pass)
- known dish: 40/40
- typo: 14/14
- regional identity: 8/8
- hard filter: vegetarian: 7/7
- hard filter: vegan: 3/3
- hard filter: time: 5/5
- hard filter: excluded food: 7/7
- incomplete sentence: 6/6
- natural language: 4/4
- unknown dish: 9/9
- conflicting request: 2/2

## Recall from the catalog's own names (synthetic, not human-judged)
- exact title: first place 99.8%, top three 100.0% (403 queries)
- lower case, no accents: first place 99.8%, top three 100.0% (403 queries)
- one missing letter in a long word: first place 92.5%, top three 94.0% (134 queries)

## Hard filters over the whole catalog
- Vegetarian: 224 results, 0 violations by an independent ingredient reading
- gluten-free: 224 results, 0 violations
- dairy-free: 214 results, 0 violations
- nut-free: 370 results, 0 violations
- egg-free: 315 results, 0 violations
- shellfish-free: 386 results, 0 violations
- Vegan: 73 results, 0 violations
- Time limits 15/30/45/60: 0 violations

## Pictures
- 322 recipes show a picture; 9 are withheld because the picture showed a different dish; 74 have none and show a labelled placeholder
- File names naming the dish: 322; mismatched: 0; shared files: 0
- Source not recorded for 4 (cornchaff, koki, eru, katikati)
- Vision pass (gpt-4o-mini, 311 pictures, about $0.1866): 21 doubted, 21 reviewed by a person

## Recipe completeness
- Written-recipe audit: 402 pass, 1 need review, 0 blocked, of 403
- Fewer than three steps: 80; ingredients with no quantity (excluding salt, water, oil, pepper): 0 recipes

## Coverage
- 403 recipes listed; 55 cuisines represented. This counts written recipes in this checkout. It says nothing about how many dishes exist, and no figure here is a claim of national coverage.

## Speed
- Search over the bundle: median 106.1 ms, 95th percentile 3440.1 ms (in-process search over the bundled catalog, this machine)

## Live
- not measured (pass --live <url>)

## Not measured
- search relevance judged by people
- real cooking tests
- production latency and cost per discovery
- end-to-end journey success in production
- recommendation quality
