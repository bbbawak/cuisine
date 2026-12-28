# Chloe production readiness

**Decision: Not ready for ordering or payments.** The other features can go to a preview for review. Ordering is off, and one search speed target was missed.

Commit `ffe0fe0c` on `fix/chloe-voice-capabilities`, 2026-12-28. Tests ran on one local computer with made-up stores, prices and cards. A pass here does not prove a live provider works.

## Test results

| Suite | Passed | Failed | Skipped |
|---|---|---|---|
| unit | 1843 | 0 | 0 |
| integration | 105 | 0 | 0 |
| security | 54 | 0 | 0 |
| mission-tests | 15 | 0 | 0 |
| e2e | 10 | 0 | 0 |

- The suites in the table ran on a clean copy of the code with no settings file. That run found that the server stopped at startup without an OpenAI key. It is fixed and has a test.
- Types, design rules (5 of 5), production web build, and the database setup and account checks passed on December 28, 2026.
- Full browser suite, 256 tests in desktop Chrome: 214 passed, 42 failed. None of the failures were traced to the December 28 changes. One Chloe safety test timed out during setup and passed when run again. Twelve live-recovery failures ran with the wrong setup; with their own setup, 6 of 15 passed and 9 failed, and the same 9 fail against the earlier server. The other 29 were run again on the code from before December 28: 28 failed there too, and the last one fails on and off in both versions.
- Why those tests fail: most look for older labels such as "Generate my week", "Shopping list" and "All occasions", or for a recipe that is no longer on the first page of results. Two community tests need a database that their setup does not start. They still need to be updated, so the full browser suite is not a passing release check.
- Open app problems found on the way, both older than December 28: a cook who already finished setup is sometimes sent to the first-run questions from the page-not-found screen (cause not found), and the developer-only components page has a button inside a button.
- Spoken checks: four phrases played as real speech into Chrome with the live voice service. All four were heard correctly and answered correctly. Chloe began speaking 0.8 to 1.0 seconds after the speaker stopped. Four samples are too few for a slowest-5% figure.
- Search returned the same results before and after the speed change on 90 searches, apart from one time stamp.
- GitHub checks run on a pull request, not on a push alone. On commit b6c788f1 in pull request 58, the unit, integration, security and mission checks passed. The build check failed because that job did not install ffmpeg; the job now installs it, and that change has not run on GitHub yet.

## The 30 areas

| # | Area | Result | What is missing or untested |
|---|---|---|---|
| 1 | Voice | Passed, with a gap | Physical phones and speakers were not tested. First-response time was not measured over enough calls for a P95. |
| 2 | Conversation | Passed | Nothing known |
| 3 | Meal planning | Passed, with a gap | The calendar holds one active week. |
| 4 | Memory and preferences | Passed, with a gap | Most preferences stay on one device and do not follow an account. |
| 5 | Recipes | Passed | Nothing known |
| 6 | Nutrition | Passed, with a gap | Recipe totals stay blank when amounts can't be converted. |
| 7 | Pantry and camera | Passed, with a gap | Phone cameras were not tested. |
| 8 | Grocery discovery | Passed, with a gap | Tested with made-up Kroger answers, not live prices. |
| 9 | MealMe | Passed, with a gap | Order calls were never sent to MealMe. It has no sandbox. Production has no MealMe key. |
| 10 | Shopping lists | Passed | Nothing known |
| 11 | Product comparison | Passed, with a gap | Only Kroger has a price connection. |
| 12 | Carts | Passed, with a gap | Adding to a real Kroger cart was not tested. |
| 13 | Checkout | Passed, with a gap | The app has no screen for reviewing and approving a MealMe order. |
| 14 | Order placement | Passed, with a gap | Turned off. No payment provider is connected and no real order was placed. |
| 15 | Delivery tracking | Passed, with a gap | Tested with a made-up store. There is no live order to track. |
| 16 | Restaurant discovery | Passed, with a gap | Production has no Google Places key, so live restaurant search is unavailable there. |
| 17 | Reservations | Not built | Not built. No reservation provider is connected. Chloe opens restaurant search and never claims a booking. |
| 18 | Event planning | Passed, with a gap | Menu ideas only. Recipes scale to 24 people. Nothing is booked. |
| 19 | Cooking companion | Passed, with a gap | First-aid wording needs review by a qualified person. |
| 20 | Post-purchase | Passed, with a gap | Refunds, reports and cancellations work in the server only. There are no buttons for them. |
| 21 | Payment safety | Passed, with a gap | Tested with a made-up card processor. No real one is connected. |
| 22 | Security and privacy | Passed, with a gap | No outside penetration test. Account deletion is not built. |
| 23 | Performance | Failed | Measured on one computer. Voice and production speed were not measured. |
| 24 | Devices | Passed, with a gap | No physical iPhone, Android phone or tablet was tested. |
| 25 | Notifications | Passed, with a gap | In-app alerts only. There are no push, text or email notices, including for orders. |
| 26 | Database integrity | Passed, with a gap | Migrations were not run against production in this pass. |
| 27 | Integration resilience | Passed | Nothing known |
| 28 | AI safety | Passed, with a gap | Spoken free-form replies do not have the invented-price check that typed replies have. |
| 29 | Budgeting | Passed, with a gap | Totals leave out tax, fees and tips. |
| 30 | Disaster recovery | Passed, with a gap | Restoring a production database backup was not rehearsed. |

## The 15 missions

| # | Mission | Result | What the test does not cover |
|---|---|---|---|
| 1 | Complete dinner from scratch | Passed, with a gap | Ordering is off in the app: no payment provider. Chloe has no approval screen. Order tested with a made-up store. |
| 2 | Anniversary dinner and reservation | Passed, with a gap | No reservation provider exists. Chloe can only open restaurant search. |
| 3 | Family dinner for eight under $150 | Passed | Live providers |
| 4 | Empty refrigerator | Passed | Live providers |
| 5 | Thai delivery for three | Passed, with a gap | Live restaurant data and delivery were not tested. Ordering is off in the app. |
| 6 | Birthday party for 20 | Passed, with a gap | Recipe pages scale to 24 people at most. No venue, cake order or invitations are booked. |
| 7 | Pantry replenishment | Passed, with a gap | Chloe compares saved amounts only. There is no automatic reorder. |
| 8 | Weekly meal prep, Monday to Friday | Passed | Live providers |
| 9 | Three unexpected guests | Passed | Live providers |
| 10 | Failed payment | Passed, with a gap | No real card processor is connected. |
| 11 | Out-of-stock substitution | Passed, with a gap | The store’s own substitution policy at pickup was not tested. |
| 12 | Late delivery | Passed, with a gap | Live courier tracking was not tested. Chloe has no report-a-problem button. |
| 13 | Cooking emergency | Passed, with a gap | The first-aid wording needs review by a qualified person. |
| 14 | Order cancellation | Passed, with a gap | The provider has no cancel command, only a request. Chloe has no cancel button. |
| 15 | Weekly food lifecycle | Passed, with a gap | Each step is checked here; the phone app was not driven through a whole week. Ordering is off in the app. |

## Speed

| Check, 100 at once | Slowest 5% start at | Limit | Failed requests | Result |
|---|---|---|---|---|
| Health check | 39 ms | 1000 ms | 0 of 500 | Passed |
| Read my orders | 64 ms | 1000 ms | 0 of 200 | Passed |
| Search recipes, 20 different searches at once | 7092 ms | 1000 ms | 0 of 300 | Failed |
| Search recipes others just searched | 56 ms | 1000 ms | 0 of 300 | Passed |
| Read shared grocery lists | 71 ms | 2000 ms | 0 of 200 | Passed |
| Price, approve and submit an order (made-up store) | 221 ms | 2000 ms | 0 of 100 | Passed |

First search after the test server started: 14133 ms. Not measured: Voice first response, Production, Real providers.

## Security

- Passed: two real accounts can't see or change each other's orders or shared lists, signed-out and signed-off sessions are refused, unsigned, altered and old update messages are refused, repeated requests are limited, and passwords, session keys and phone numbers did not appear in the server log.
- Open: the server's OpenAI package brings in 2 high-severity package warnings (openai, zod). The fix is a major upgrade. The app's own packages have 24 high-severity warnings, mostly from Expo and React Navigation. None are critical.
- Open: an earlier release put live keys in the public GitHub history. On December 28, 2026 the old OpenAI and ElevenLabs keys were refused. The old LiveKit key and secret still worked and must be revoked.
- Not done: an outside penetration test.

## Connected services

| Service | State |
|---|---|
| OpenAI live voice | Worked in four spoken checks from this computer |
| Kroger | Tested with made-up answers. Keys are only in Vercel |
| MealMe search and quotes | Tested with made-up answers in this pass. Production has no key |
| MealMe orders, tracking and updates | Never sent to MealMe. Tested with a made-up store |
| Google Places | No key in production. Restaurant search is unavailable there |
| Card payments | No provider connected |
| Reservations | No provider connected |

## Blocked

- Real order, payment, refund and delivery checks: a payment provider account is needed, plus approval for one real paid order. MealMe has no sandbox.
- MealMe in production: its key and three settings must be added in Vercel.
- Live restaurant search in production: a Google Places key is needed.
- Reservations: a reservation provider account is needed.
- Phones and tablets: someone must test on physical devices.
- Live site check: the changes must be pushed and deployed first.
- First-aid wording: a qualified person must review it.

## Not built

- A screen to review, approve, submit, cancel or report a problem with a MealMe order. The server part exists.
- A payment provider connection.
- Reservations.
- Push, text or email notices.
- Account deletion.
- Preferences that follow an account across devices.
- An invented-price check on spoken free-form replies. Typed replies have one.
- Production monitoring alerts and a rehearsed database restore.

## Related

[Settings](CHLOE_INTEGRATION_SETUP.md), [running the tests](CHLOE_TESTING.md), [release and undo](CHLOE_DEPLOY_AND_ROLLBACK.md). Full data: `test-results/chloe-qa-report.json`.
