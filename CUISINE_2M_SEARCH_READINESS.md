# Two-million-record search readiness

**Status: unverified at scale.** No production traffic, synthetic records, or paid calls were used.

The pasted baseline reported 5,627 useful results out of 10,000. The exact query corpus and per-query judgments were not found in this checkout. The focused regression suite is separate evidence and cannot establish an improvement percentage against that baseline.

Current scalability blockers identified in `backend/world-search.js`:

- The process loads eligible search terms into an in-memory vocabulary. Cold-start time and heap growth need measurement before that architecture can be accepted at two million records.
- Typo candidate selection orders by trigram similarity and has a fixed shortlist. Check index usage and miss rate on held-out typo queries, especially transposed letters in short words.
- Country browsing now pages in SQL without the previous 1,000-dish cap. The cursor still uses an offset and the query counts all country matches. Deep page costs and behavior under concurrent catalog updates remain unmeasured.
- Text retrieval also limits candidate sets before final ranking. Measure recall and latency together; a fast, capped response is not proof of complete discovery.

To qualify a release, use isolated PostgreSQL staging and keep synthetic data separate from the sourced catalog. Replay the original corpus if available and a blinded held-out set with named-dish, typo, transliteration, partial, geographic, and conflicting filter queries. Compare top-1/top-5 relevance, hard-constraint violations and pagination completeness. Separately measure cold/warm p50, p95, p99, errors, memory, index size, query plans and concurrent throughput against a two-million-row dataset. Synthetic fixtures can prove system behavior and scale; they cannot prove culinary coverage.

Browser run attempted: `cd e2e && CUISINE_WEB_PORT=19039 CUISINE_METRO_PORT=19039 npm test -- tests/search.spec.ts --grep 'search discovery at' --output=/tmp/cuisine-search-playwright`. The API failed to bind port 5577 with `EPERM` before any browser assertions. Desktop, tablet and mobile browser coverage remains open.

The 200-recipe fulfillment run was not started: the brief requires an approved spending cap. No generation or reuse reliability is inferred from search-only tests.

Local verification:

- `npm run typecheck`: passed.
- `cd backend && ./node_modules/.bin/mocha --require ./test/test-env.js test/{catalog-search,world-search,dish-preview,search-suggestions}.test.js --timeout 10000 --exit`: 44 passed, zero failed. Includes an isolated local database.
- `git diff --check` on the changed search code and tests: passed.

## November 10 follow-up

A saved per-query run and the generator are available in `backend/scripts/universal-search-results.jsonl` and `backend/scripts/universal-search-corpus.mjs`. The saved summary reports 9,969 useful responses and zero recorded hard-constraint violations across 10,000 queries, while the dated audit reports 5,627 and one violation. The artifacts do not establish that the two runs used identical inputs and scoring. No new 10,000-query score was measured here. The generator derives inputs from the current catalog, so future comparisons should freeze the query texts and expected outcomes before running either version.

The indexed search previously required a whole term for short multiword prefixes. The new regression checks that `jolof ric`, `chicken tag`, and `Cameroon poulet d` return the intended dishes. SQL candidate truncation now prioritizes lexical matches with deterministic tie-breaks. The API no longer adds bundled matches to an indexed result set or restarts suggestions after an exhausted page, and skips unscoped fallback when an indexed country filter is active. The text candidate caps remain.
