# Performance and cost

Measured on the local API, November 11, 2026.

| Call | Time | Notes |
|---|---|---|
| `GET /api/dishes/ramen` | under 1 second | Cached dish, no generation. |
| `GET /api/dishes/jollof` | under 1 second | Cached dish. |
| `POST /api/recipes/resolve` for “miso ramen” | 41,449 ms | Log: `stage=ready match=variant cache=miss persisted=true`. |

Dollar cost of that recipe call was not printed by the server. No image was generated. The November image budget was not spent in this pass.

Search latency for the 1,000-dish set was not measured. Cache effectiveness beyond this one miss was not measured.
