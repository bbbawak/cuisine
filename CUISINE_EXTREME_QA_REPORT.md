# Cuisine search audit

This is an in-process catalog audit. It is not a browser run, a load test, or a production deploy.

## What was executed

| Item | Result |
| --- | --- |
| Queries generated | 5,000 |
| Queries executed | 5,000 |
| Crashes | 0 |
| Invariant failures | 1 |
| Invariant failures after the fix | 0 on the Fish and chips retest and the catalog identity suite |
| Playwright browser journeys | Not run |
| AI recipe generations during the 5,000 | 0 |
| Deploy | Not deployed |

The 5,000 queries were built from the dish catalog, country names, partial words, one-letter changes, diet and time sentences, ingredient pairs, and a fixed sample of adversarial strings. Each query called `searchCatalog`. The recipe model was not called.

In-process latency for those 5,000 calls: p50 243 ms, p95 368 ms, p99 499 ms. Total runtime 932 seconds. These numbers are not HTTP or production latency.

## Outcomes of the 5,000

| Plan | Count |
| --- | --- |
| Published recipe | 239 |
| Offer a labeled AI-assisted draft | 4,564 |
| Ask the cook to choose a reading | 7 |
| Explain, with no draft | 185 |
| Refuse | 4 |
| Contradiction | 1 |

An offer is not a written recipe. Most dish names in the world catalog do not have a published recipe. The search now returns a plan instead of a bare empty list: the constraints it understood, and either a published recipe, a choice, an explanation, or an offer to write a draft that is marked AI-assisted and not kitchen-tested.

## Confirmed defect

One identity failure was found.

`Fish and chips` returned `Oven Fish and Chips`. The identity check treated that title as a related preparation, but the result list still included it. The guard was looking at the parsed words `Fish chips`, so it no longer saw the dish name `Fish and chips`.

The guard now uses the cook's original words. A retest returns no recipe for `Fish and chips` and offers a labeled draft. `French onion` still returns French Onion Soup. `Jollof rice` and `Pad Thai` still return their own recipes. `chin` asks the cook to choose Chin chin or Chinese cuisine, and it does not return Kung Pao Chicken as Chin chin.

33 catalog, cooking-intent, and preview tests passed after that change, plus 5 dish-identity tests.

## Representative plans

`Cameroonian vegetarian dinner under 30 minutes with beans but no peanuts`

- Cuisine: Cameroon
- Meal: dinner
- Diet: vegetarian
- Time: 30 minutes
- Required: beans
- Excluded: peanuts
- Published recipes: 0
- Next step: offer an AI-assisted draft, not kitchen-tested. A draft that misses a constraint is rejected and not saved.

`arroz con pollo`

- Published recipes: 0
- Next step: offer an AI-assisted draft for that dish. It is not replaced with jollof or another rice dish.

`chin`

- Readings: Chin chin, and China as a cuisine
- Published Chinese recipes are not listed as if they were Chin chin

## Not done

- Semantic vector search is not installed. Retrieval is still exact, prefix, spelling, full text, and structured filters.
- The 5,000 did not include five separate rounds, mobile and desktop Playwright, or concurrent users.
- Photo search, prices, and holiday menus are not stored, so those searches cannot be verified against a catalog field.
- Offering a draft does not mean the draft has been generated or cooked.

## Release

Not ready to call production-complete. The identity bug above is fixed and retested. Browser journeys, vector retrieval, and live fallback generation were not part of this run. Do not deploy from this audit.

## Phase 2 — real generation and browser checks

This section is separate from the 5,000 catalog audit. A draft offer is not counted as a generated recipe. Nothing here was deployed. No recipe from this sample was written into the live recipe store. The image API was not called.

Prices below are estimates at $5 per million input tokens and $15 per million output tokens. The API response has no dollar field.

### First generation run, before the gate fix

36 model attempts, 11 completed, 25 rejected. 67 calls. Estimated $2.12.

23 of the rejections were validation. The drafts were real recipes. The gate rejected them for three recurring reasons:

- A title such as “Ghanaian Kelewele — Spiced Fried Plantain” or “Ghanaian Fufu with Chicken Light Soup” was treated as a different dish because it did not begin with the query.
- “Not source-verified or kitchen-tested” was treated as a claim of being kitchen-tested.
- Overlapping preparation and cooking made the total differ from prep + cook + rest, and the schema had no field for that explanation.

2 more were clarifications (the cook is asked to choose a version). Those are not failed recipes.

### Corrected run, still in progress

The gate now accepts a title that names the requested dish, including a place or protein and a gloss after a dash. It still rejects a different known dish and a method word in the title itself, such as “Oven Fish and Chips” for fish and chips and “Kimchi Fried Rice” for githeri. An honest “not … kitchen-tested” sentence is no longer a failure. An overlap that the draft explains, within 15 minutes of the summed stages, is accepted. A silent mismatch is still rejected.

Checkpoint after that run was stopped:

| Measure | Value |
| --- | --- |
| New attempts | 44 |
| Completed | 36 |
| Rejected | 8 |
| Completion rate | 36/44 |
| Validation rejections | 5 |
| Clarifications | 3 (okro soup, pilau, iroyan) |
| API calls | 63 |
| Estimated spend this run | $1.90 |
| Estimated cost per completed recipe | $0.053 |
| Mean latency | 34 s |
| p50 latency | 30 s |
| p95 latency | 56 s |

All 46 completed titles then on disk, including recipes resumed from the first run, still name the requested dish. None carried a stored diet or allergen violation. None was blocked for food safety. None was a basic unlabeled plate. The deterministic checker marked some completed drafts “review” rather than “pass”. Those extra finding messages were not stored, so they are not listed here as confirmed defects.

Validation rejections at that checkpoint:

- Shawarma and laksa: a required ingredient had no step reference. The draft was not saved.
- Calulu: fresh sweet potato leaves or spinach was listed and never used.
- Empanadas: the draft was a different dish.
- Jollof rice from Gambia: the draft changed the requested region.

That process was stopped after it stopped writing. The checkpoint is the end of the run, not a midpoint. The cache-reuse check at the end of the script did not run. Duplicate queries inside the script do not call the model a second time.

Run 1 plus this checkpoint is about $4.02 of estimated model spend. Later browser generations of khachapuri are not in that ledger. Of the generated rows in the checkpoint file that have a time, p50 is 30 seconds, p95 is 53 seconds, p99 is 70 seconds, and the longest is 80 seconds.

### Browser

Playwright used Chrome against a temporary API on port 5577 and the Expo web app. The temporary API does not use the real account or the live database.

| Test | Result |
| --- | --- |
| Plan → Cook → finish one slot | Passed |
| Stop an in-progress cook without changing the plan | Passed |
| Shopping list has one checklist | Passed |
| Catalog load failure shows “Couldn't load recipes” and Try again restores the cuisine list | Passed, after Explore was given that error state |
| Invalid resolve body shows a retry | Passed |
| “slow-cooked goat meat in 10 minutes” shows the refusal and does not call the recipe API | Passed, after the client stopped sending that request |
| Search “Cameroon” at 390 px and 768 px | Koki was visible. The clear control is “Remove Cameroon”. The test stopped before that click was confirmed in a later rerun, because the browser closed during route setup |
| Generate Imeretian khachapuri, then cook, save, grocery, pantry | Passed on a phone and on a desktop. See the section below |

An earlier attempt opened the recipe and stopped before the buttons were used. Later attempts, while another sample was also calling the model, stopped on “The recipe service took too long. Try again.” The completed phone and desktop runs are in the browser journey section below.

Tablet width 768 was included in the search test. Desktop 1280 reached Koki and then the same clear-button wait. The khachapuri desktop journey is separate from that search test.

### Failure checks that did not need the model

| Case | Result |
| --- | --- |
| Empty model response | Rejected: “The recipe response was empty.” |
| Incomplete ready object | Rejected: “The recipe response is incomplete.” |
| Recipe with no title, servings, ingredients, or steps | Rejected before it can be shown |
| Method that says to serve chicken rare | Blocked: the method tells you to serve chicken, pork, turkey, or ground meat rare or raw |
| Catalog HTTP 503 | The explore page offers Try again. Confirmed in the browser |
| Contradictory timing | Refused in the browser without a generation request |
| Network drop and database outage | Not simulated |
| Missing photograph | Does not block the recipe. The khachapuri page showed a leaf placeholder and said no photograph was on file |

## Generation jobs

A recipe request no longer waits on the model inside the HTTP response. `POST /api/recipes/resolve` writes the request to the job store and returns its id. The states are queued, running, completed, failed, and clarification. The client polls `GET /api/recipes/resolve/:id`.

The job row stores the query, a short request body, an attempt count, the worker host, and the process id. It does not store a pantry list. The public status response does not include the owner or the stored body. A request that includes pantry ingredients is refused before a public recipe is written. A plain dish is shared. A request with required foods, excluded foods, a diet, or a time limit has its own key, so it does not reuse someone else's plate.

One worker claims a row. A second worker gets the existing job. A failed attempt can be tried again until three attempts are used. A worker renews its lease every 5 seconds. A claim whose process has died, or a claim older than 15 seconds, can be taken by another process. The completed recipe id is deterministic for the request key, so a retry updates that row instead of publishing a second recipe.

`@vercel/functions` is installed. On Vercel, `waitUntil` keeps the same invocation working after the HTTP response, up to the function limit. A long-running Node process keeps the work as well. If that process is killed, the row remains and the next process continues it.

## Catalog review

All 89 written recipes were checked again with the same deterministic gate. After the food-name corrections, 38 were still marked for review. Each of those 38 used the sentence “Not kitchen-tested, and not a claim that this is the only traditional version.” The checker had treated the word traditional in that denial as a positive claim. The denial is now ignored. A sentence that says a plate is the authentic original, without a version, is still flagged. The catalog was checked again: 89 pass, 0 review, 0 blocked. Pass means the automated safety and consistency check. It does not mean kitchen-tested or independently verified.

Those 38 were not rewritten and were not forced into one standard version. They are AI-assisted catalog plates, not a sourced traditional standard: salmon-asparagus, seafood-linguine, lobster-tails, fish-curry, pizza-margherita, tagliatelle-ragu, lasagna, carbonara, gnocchi, eggplant-parm, green-chicken-curry, padthai-shrimp, massaman, pad-kra-pao, khao-soi, mango-sticky-rice, teriyaki, tempura, japchae, kung-pao, mapo-tofu, pho-chicken, butter-chicken, ndole-shrimp, poulet-dg, thieboudienne, misir-wat, cheeseburger, fried-chicken, mac-baked, shrimp-grits, barbecue-chicken, clam-chowder, pancakes, bourguignon, onion-soup, quiche, crepes. Fish tacos uses the same denial and was already outside that review pile. No external culinary source was consulted, so none of these is classified here as a documented traditional preparation.

These checker matches were false positives and were corrected in the checker, not by adding foods to the recipes:

- Cheddar, Gruyère, mozzarella, and pecorino count as cheese.
- Salmon counts as fish. Linguine, spaghetti, and tagliatelle count as the noodles or pasta the method names.
- A loaf shaped from the recipe’s own dough counts as bread.
- “Read the label for shrimp or peanut”, and “lime is optional and not required”, are warnings, not missing foods.
- Fried rice that starts from rice already refrigerated is not the sushi rule about chilling seasoned rice.

A method that tells you to add a food that is not listed still fails. The shrimp-curry test still does. Three labeled basic plates remain basic: the short shakshuka, the fish tacos, and the quesadilla. A basic plate is not featured as a developed dinner. Passing the automated check is not a kitchen test.

The five rejected generation drafts were not sent to the model again. Their recorded reasons still stand, and they are separate from the three clarification results in that run: shawarma and laksa had an ingredient with no step reference, calulu listed leaves that the method never used, empanadas came back as a different dish, and Gambian jollof changed the requested region.

## Browser journey

Playwright, Chrome, phone width 390 and desktop width 1280. The test API is a temporary server. It does not use the real account.

Search khachapuri, choose the Imeretian version, wait until the recipe opens, start cooking, advance one step, leave cooking, save, reload the recipe, add the ingredients to the grocery list, open the list, reload the list. The list still showed the foods from Imeretian Khachapuri, including the cheese, butter, and flour, with their amounts. The pantry page then opened. Both widths passed. The phone run took 51 seconds and included the model call. The desktop run took 12 seconds because the same server reused the saved recipe.

Screenshots after the grocery reload: `e2e/artifacts/khachapuri-390.png` and `e2e/artifacts/khachapuri-1280.png`. Traces: `e2e/test-results/phase2-journey-a-generated-f913d-aved-and-shopped-on-a-phone/trace.zip` and `e2e/test-results/phase2-journey-the-same-ge-15726-ed-and-shopped-on-a-desktop/trace.zip`.

Autocomplete also called `/api/search/suggest` and that call returned 503. The suggestion list was still shown, and the rest of the journey used the test API. This browser journey was not repeated after the durable-job change. The page still posts to `/api/recipes/resolve` and polls the job id.

## Hosting

The project `chefbuddy` belongs to the team `bishops-projects-f06945f9`. The Vercel API reports the team plan as Hobby, status active. The app is a Vercel function, `api/server.mjs`, which forwards to the Express API. It is not a container and it is not a separate worker service.

`vercel.json` sets that function's `maxDuration` to 300. Vercel's current Hobby limit for a Fluid function is 300 seconds, raised from the old 60 second cap. The setting matches the plan maximum. It does not add time beyond 300 seconds, and `waitUntil` ends when that limit ends. The earlier measured generations had a p99 of 70 seconds and a longest call of 80 seconds, so those calls fit inside 300 seconds. A call that runs past 300 seconds is killed. The saved job can be tried again, up to three attempts.

Several instances share the database. They do not share the in-memory job map. The database claim is what stops two instances from writing the same dish.

## Restart and failure

The durable-job tests used a local stand-in for the model, so they did not spend the model budget.

- A request for Slow Stew was accepted in under 3 seconds with status resolving, and the job file held the query before the process was killed.
- A new process on the same data directory finished that job. One Slow Stew recipe was saved.
- Two requests for Shared Stew produced one model call and one saved recipe.
- A provider failure stayed retryable. The next request completed. A dish that failed until the attempt limit ended with retry false and no saved recipe.
- A model timeout was recorded as retryable, and the following request saved one recipe.

## Concurrent users

The same local API, still with an instant stand-in model, accepted simultaneous users until it broke. Completion time here is queue plus validation. It does not include a real model call. Real model time from the earlier sample remains about 30 seconds at the median and 70 seconds at p99.

| Users | Accepted | Ready | Accept p50 | Accept p95 | End p50 | End p95 | End p99 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 1 | 1 | 20 ms | 20 ms | 913 ms | 913 ms | 913 ms |
| 5 | 5 | 5 | 83 ms | 125 ms | 377 ms | 378 ms | 378 ms |
| 10 | 10 | 10 | 107 ms | 162 ms | 422 ms | 425 ms | 425 ms |
| 25 | 25 | 25 | 225 ms | 422 ms | 701 ms | 704 ms | 704 ms |
| 50 | 50 | 50 | 507 ms | 1.0 s | 1.3 s | 1.3 s | 1.3 s |
| 75 | 75 | 75 | 852 ms | 1.6 s | 1.9 s | 1.9 s | 1.9 s |
| 100 | 100 | 100 | 1.3 s | 2.3 s | 2.7 s | 2.7 s | 2.7 s |
| 150 | 150 | 150 | 2.0 s | 3.5 s | 3.9 s | 3.9 s | 3.9 s |
| 200 | 200 | 200 | 2.7 s | 4.7 s | 5.2 s | 5.2 s | 5.2 s |
| 300 | 221 | 221 | 4.7 s | 6.1 s | 6.6 s | 6.6 s | 6.6 s |

The break is at 300 users on the JSON job file: 79 requests were refused because that file's lock waited past 4 seconds. Every request that was accepted also finished. No accepted job was lost. This file is the fallback used when the database is off. The database path accepted 50 different jobs at once, and 20 workers claiming one job produced one winner. It was not driven to 300. These runs made no model calls, so the measured cost is zero. A real completed recipe still costs a model call. The earlier sample averaged about 3 cents per call, estimated from token prices, and some recipes need a second call.

## Local API

The previous process on port 5556 had been up for a day and had no active connections. It was stopped. The new process is the only listener on 5556, and its health check reports `postgresql-local`. A request for Eru returned a job in 315 ms and the catalog recipe 746 ms after the request, with no model call. The same request again returned that recipe in 147 ms on the same job id.

## Remaining blockers

- Do not deploy until you say so. The durable path is in the local server and the tests. Production is still the previous deployment.
- A Vercel invocation still ends at 300 seconds. `waitUntil` does not outlive that. The database is what lets the next request continue a killed job.
- The JSON fallback breaks at 300 simultaneous writers. The live local server uses the database. A 300-user run against that database was not done.
- The generation sample is 44 attempts, not 200. The five validation rejections were not sent to the model again.
- The browser cook, save, and grocery journey was not repeated after this change. The earlier phone and desktop passes still stand.
- Suggest still returned 503 in that earlier browser run.
- The 38 plates are automated-check clean and still not kitchen-tested. No photograph was added. Semantic search is not installed.

## Deployment and rollback

When a deploy is approved, run it from the repository root with `npx vercel deploy --prod --yes`. The expected alias is `https://chefbuddy-gamma.vercel.app`. Open a new tab after it, because the web app revalidates `index.html`.

The database changes are new columns with defaults. Old code can keep running if those columns exist. If the new deployment misbehaves, roll it back with `npx vercel rollback` to the last aliased deployment, `chefbuddy-r0nmwdwmz`. Do not drop the new columns as part of that rollback.
