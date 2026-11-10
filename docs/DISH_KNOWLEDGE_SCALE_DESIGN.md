# Dish knowledge at scale: design

Status: design plus a measured index probe. The proposed tables are not applied to any database.
Cuisine does not claim to cover every dish in the world. This design makes it possible to hold millions of records and to say, for every record, how well it is known.

## What exists today

| Table | Holds | Gap for scale |
|---|---|---|
| `cuisine_dishes` | one row per dish: name, aliases[], countries[], country_codes[], `doc` jsonb, `source`, `source_id`, `license`, image fields, `meals_verified` | A dish, its regional variation and its alias share one row shape. No verification status. No per-alias language or script. No cultural context. Provenance is one `source` string. |
| `cuisine_search_terms` | `(entity_kind, entity_id, normalized)` with a trigram GIN index and a prefix index | Good base. It carries no language, no kind weight and no country filter. |
| `cuisine_recipes`, `cuisine_recipe_dishes` | recipes and their link to a dish | Fine. A recipe stays separate from a dish. |
| `cuisine_ingestion_jobs/errors` | import bookkeeping | Fine. Extend with a source version and a checksum. |

Today's staging database holds 272 bundled dishes. The benchmark ground truth lists 564 dishes. That gap is a coverage gap, and the readiness report counts it as one.

## Record model

Five separate things, never merged into one row:

1. **Canonical dish** (`dish`): a food people name as one thing. "Jollof rice" is one dish.
2. **Variation** (`dish_variation`): a regional or household version of a dish. "Cameroon jollof" is a variation of Jollof rice. A variation never replaces its parent in search without a label.
3. **Alias** (`dish_alias`): a name for a dish or variation, with language and script. Spelling noise is not stored. Typo tolerance comes from the trigram index.
4. **Association** (`dish_country`): dish to country, with a relation (`origin`, `staple`, `popular`, `diaspora`) and a source. A country list is a list of associations, not a claim of origin.
5. **Recipe** (`cuisine_recipes`): written steps. A dish can have zero recipes and still be a real dish.

Each of these carries a `verification` value:

| Value | Meaning | Shown to users as |
|---|---|---|
| `verified` | At least one citable source names this dish for this place or alias, and a person or an automated source check confirmed it | no badge |
| `sourced` | Imported from an open source (for example Wikidata) with its identifier and licence, not yet reviewed | "Listed in <source>" |
| `unverified` | Added from a user or a model, no source | hidden from country lists, searchable only by exact name, labeled |
| `synthetic-scale` | Load-test rows | never returned by any API, never counted |

Synthetic scale records exist only in the throwaway database used by `benchmark/scale-probe.mjs`. A guard test must fail if a `synthetic-scale` row can leave an endpoint.

## Proposed tables

```sql
create table dish(
  id text primary key,
  name text not null,
  kind text not null default 'dish',            -- dish | family | drink | condiment
  verification text not null default 'sourced',
  summary text not null default '',
  cultural_note text not null default '',        -- sourced text only, with cultural_note_source
  cultural_note_source text not null default '',
  created_at timestamptz not null default now()
);
create table dish_variation(
  id text primary key, dish_id text not null references dish(id),
  name text not null, region_code text not null default '', verification text not null default 'sourced'
);
create table dish_alias(
  entity_kind text not null,                      -- dish | variation
  entity_id text not null,
  term text not null, normalized text not null,
  lang text not null default 'und', script text not null default '',
  weight smallint not null default 5,
  verification text not null default 'sourced',
  primary key(entity_kind, entity_id, normalized)
);
create index dish_alias_trgm   on dish_alias using gin(normalized gin_trgm_ops);
create index dish_alias_prefix on dish_alias(normalized text_pattern_ops);
create table dish_country(
  dish_id text not null references dish(id), country_code text not null,
  relation text not null default 'popular', verification text not null default 'sourced',
  primary key(country_code, dish_id)             -- country-first order serves country lists by keyset
);
create table dish_provenance(
  entity_kind text not null, entity_id text not null,
  source text not null, source_id text not null, source_url text not null default '',
  licence text not null, retrieved_at timestamptz not null, source_version text not null default '',
  primary key(entity_kind, entity_id, source, source_id)
);
```

Provenance is a table, not a string, so one dish can have several sources and a licence can be audited per record.

## Paging and caps

- Every list endpoint pages by keyset: `where (normalized, id) > ($cursor)` with a signed, query-bound cursor. There is no `limit 1000` ceiling and no offset paging.
- The server returns `total` as an exact count when the filter is a country or a verification value, and as a lower bound with `totalIsLowerBound: true` otherwise. It never reports a capped number as the total.
- A client may request up to 100 rows per page. Sizes are a transport limit, not a knowledge limit.

## Retrieval over this model

1. Exact and alias lookup on `dish_alias.normalized` (prefix index).
2. Typo-tolerant lookup with trigram similarity, restricted by a first-letter or length band when the table is large.
3. Intent parse (country, diet, time, ingredient) selects filters, never a different dish.
4. Constraint-aware ranking over the candidates. A dish that breaks a hard limit is removed, and the page says so.
5. A verified fallback: when nothing is stored, return the nearest stored dish with a visible label, or a clear "not recorded".

## Measured index behaviour (synthetic rows)

`node benchmark/scale-probe.mjs --rows 1000000 --step 250000` loads pseudo-word terms into a throwaway PGlite database. Results are in `benchmark/results/scale-probe.json`:

| Rows | Trigram typo lookup p50 | p95 | Prefix p95 | Keyset page p95 |
|---|---|---|---|---|
| 250,000 | 20.7 ms | 33.7 ms | 1.1 ms | 0.8 ms |
| 500,000 | 42.5 ms | 79.6 ms | 2.4 ms | 0.5 ms |
| 750,000 | 65.4 ms | 97.1 ms | 3.5 ms | 0.9 ms |
| 1,000,000 | 84.0 ms | 131.0 ms | 3.3 ms | 0.7 ms |

Limits of this measurement: PGlite is single-connection WebAssembly Postgres, the machine was running another benchmark at the same time, and the rows are random syllables. It shows the index shape holds to one million terms. It does not show production latency, and it says nothing about food knowledge.

## What this design does not claim

- It does not claim comprehensive coverage of any country.
- It does not make Wikidata-sourced rows verified. They stay `sourced`.
- It does not generate cultural notes. A note needs a source or it stays empty.
- Migration from `cuisine_dishes` is a separate, reviewed step with a dry run and a rollback. Nothing here runs automatically.
