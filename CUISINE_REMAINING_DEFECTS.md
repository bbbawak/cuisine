# Remaining defects

Production stays on HOLD.

- The live site still shows the old Pecan Pie page until a production deploy is explicitly approved.
- `https://cuisine-staging.vercel.app` is still an ungated frontend whose API fails. It is not a working staging app.
- Studio export and publish were not verified.
- Like, comment, reply, save, share, report, accept, and decline were not completed as browser journeys.
- The grocery list stayed empty after Add to grocery list. No store checkout exists.
- Miso ramen still has no photograph. The shoyu file is correctly refused.
- No 1,000-dish review and no kitchen test.
- Most holiday dishes other than the three pies use a short generated introduction from their ingredients. That is specific, and it is not a fully edited method for every dish.
- `stg_ratelimit` may still exist in the staging database. The registration limit was not raised to remove it.
