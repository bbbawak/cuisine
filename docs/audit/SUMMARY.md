# Cuisine full audit — running summary

**Not complete.** 87 router routes discovered; control coverage is in progress. Production writes are treated as read-only. Local Expo web is unreliable for account/write journeys (Error page / port conflicts).

## Environment / devices
- Primary: https://chefbuddy-gamma.vercel.app (desktop Cursor browser)
- Local: Expo web intermittently Error — BLOCKED for QA account writes
- Mobile emulation / real device mic-camera: NOT RUN
- Studio MP4 export on device: NOT RUN

## Living totals (approx)
| Metric | Count |
|---|---|
| Routes discovered | 87 |
| Routes HTTP 200 smoke | 23 major paths |
| Controls with PASS / FAIL / FIXED | ~25 exercised |
| Controls NOT RUN | majority of inventory |
| Fixes verified | 2 (NL hard-load mealPairing; dinner meal-side filter) |
| Blockers | Local web; prod write policy; QA account matrix |

## Evidence locations
- `docs/audit/COVERAGE_LEDGER.md`
- `docs/audit/BUG_REGISTER.md`
- `docs/audit/routes-discovered.json`
- Studio build plan (recording→export first) kept separate from this checklist

## Highest-impact results so far
1. **AUDIT-001 FIXED:** Easy dinner was 353 fritters/salads/appetizers. Search + home feed now use `isMealSide`; API tonight shelf **62**, Baked Salmon first, no Accara/Carpaccio. Home UI could show stale localStorage for up to 24h — bumped remember key to `v4`.
2. **AUDIT-003 FIXED (prior):** NL hard-load blank from `mealPairing`.
3. **AUDIT-002 OPEN:** Cameroon 49/60 vs 58 browse vs API 55.
4. **Community (partial):** Feed mounts; composer opens with Public/Friends/Followers/Only me; Groups (New/My/Discover); Live (Host/Join); one public post visible. Full A/B release test **BLOCKED** (no staging write authorization / local broken).
5. **Studio:** Mount smoke only; record→draft→playable MP4 not proven yet.

## Next priorities
1. Stabilize local/staging for two QA accounts; run Community release test + audience rules.
2. Cameroon count reconciliation.
3. Recipe → Cook Mode (Bitterleaf quantities); Okro + no shellfish.
4. Studio Prompt-1: record/import → reopen draft → trim → label → download playable MP4.
5. Continue control ledger until every discovered control has a status.
