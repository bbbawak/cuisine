# Cuisine Performance Report

**Date:** 2026-11-18

## Verified facts

- Chloe agent context fetch parallelized (pantry + life).
- Local Chloe turns skip `/api/agent` and catalog search.
- Pantry list UI is lighter (no first-load recipe card flood).

## Lab / field Core Web Vitals

| Metric | Target | This turn |
| --- | --- | --- |
| LCP | ≤ 2.5 s | **Unverified** on gamma RUM |
| INP | ≤ 200 ms | **Unverified** |
| CLS | ≤ 0.1 | **Unverified** |

Use Lighthouse/Web Vitals after hard-refresh of gamma; do not invent field numbers.

## Bundle / images

- No intentional large dependency additions this wave.
- Image pipeline unchanged this turn.

## Remaining risks

- Expo web initial JS weight still the dominant LCP risk on slow mobile.
- Full CWV campaign deferred as residual unless blockers appear in smoke.
