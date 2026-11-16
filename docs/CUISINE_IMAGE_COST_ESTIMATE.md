# Image cost estimate

Status on 13 November 2026: **no paid request has been made**, so there is no measured cost per picture yet.

## What the code charges against

`backend/food-image.js` prices a picture from the token usage the image API returns: $30 per million output tokens and $5 per million input tokens. These figures come from the code and were not re-checked against the provider's live pricing page in this session.

The monthly cap defaults to $25 (`IMAGE_MONTHLY_DOLLARS`).

## Pictures to replace, from `docs/CUISINE_IMAGE_MANIFEST.json`

| Priority | Scope | Recipes |
|---|---|---|
| 1 | Home | 4 |
| 2 | Explore and search plates | 11 |
| 3 | Holiday collections | 256 |
| 5 | Missing, broken or likely incorrect | 129 |
| 6 | Remaining catalog | 64 |
| | **All** | **464** |

No recipe falls under priority 4 (country covers): Home's country cards use their own editorial photos, not recipe pictures.

The free licensed-photo finder should be run on priorities 1–2 before any generation. Every photo it finds is one picture that costs nothing.

## Cost at different per-picture prices

These per-picture prices are **assumptions** to show the scale. They are not quotes.

| Per-picture cost | Priority 1–2 (15) | Priorities 1–3 (271) | All 464 |
|---|---|---|---|
| $0.10 | $1.50 | $27.10 | $46.40 |
| $0.25 | $3.75 | $67.75 | $116.00 |
| $0.50 | $7.50 | $135.50 | $232.00 |

Rejected pictures cost the same as approved ones, so a first-pass rejection rate of r multiplies the cost by about 1 / (1 − r).

## Recommended authorization

1. Authorize a three-picture sample (Jollof Rice, Ndolé, Stuffed Acorn Squash) with `--max-dollars 2`. The ledger records the measured cost of each picture.
2. Compute the real per-picture cost from that sample. Review the three pictures with the checklist.
3. Only then estimate and authorize priority 1–2, and then the larger batches.
