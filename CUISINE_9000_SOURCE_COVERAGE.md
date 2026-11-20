# Cuisine ~9,000 source coverage (for recipe accuracy)

**Canonical inventory:** `docs/CUISINE_9000_SOURCE_AUDIT.md` (verified 2026-11-17; re-checked 2026-11-18).

## Counts (local extract)

| Metric | Value |
| ---: | ---: |
| Lead rows | 9,336 |
| Distinct URLs | 8,342 |
| Distinct domains | 2,649 |
| `reuse_permission` | **Not established** on every row |
| `status` | Search-discovered; unreviewed on every row |
| Full recipes extracted in package | 1 |
| Images collected | 0 |

## Storage

- Zip (not in git): `Cuisine_Worldwide_Source_Research_01`
- Local: `.tmp/source-research/source_leads.json` + `.csv`
- Reader: `shared/source-registry.js`
- Architecture: `docs/CUISINE_SOURCE_REGISTRY_ARCHITECTURE.md`

## Eru / Ndolé lead hits (word-boundary title/URL — not verified recipes)

Naive `eru` substring mostly hits Peru / Yerushalmi. Dish-name hits only:

| Query | Hits | Notes |
| --- | ---: | --- |
| `\beru\b` | **4** | All Cameroon (AbeBooks cookbook, Copper, recettesafricaines, YouTube) |
| Ndolé / ndolé | **1** | Same AbeBooks Cameroon cookbook title |
| bitterleaf / bitter leaf | **2** | Nigeria — Ofe Onugbu (not Cameroon Ndolé) |

**None** have reuse permission. Evidence pointers only — not inputs for averaging palm oil or leaf weights into Cuisine.

## Product rule

Published Cuisine amounts must come from Cuisine-authored / rights-cleared / contributor-validated records. Leads may guide **which variations exist** after triage — never silent numeric consensus.
