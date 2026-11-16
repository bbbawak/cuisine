# Release readiness

Decision: **HOLD** for the unfinished social, Studio, and benchmark gates. Production is `https://chefbuddy-gamma.vercel.app` on the `chefbuddy` project. Fufu, Koki corn, Feijoada, Ceviche, and Moqueca, plus the search fixes for Githeri, Koki corn, pantry wording, and ingredient lists, shipped as `chefbuddy-c8yghs4z6`. Those recipes are AI-assisted and not kitchen-tested. Dempetengo, Nyangkatang, Plasas, and Kucha durango shipped as `chefbuddy-b36yxcb2j`. Explore, country dishes, celebrations, and Community shipped as `chefbuddy-m9w8rq08m`. Health reports `databaseTarget: production` and `staging: false`.

## Dashboard

| Item | Result |
|---|---|
| Browser checks run | 22 observed interactions, plus the 12 logins |
| Passed in the browser | 12 account logins and session refresh. Public follow. One tip post in a follower's Following feed. A private follow request reached "Cancel request." Cooking mode opened on step 2 of 5. The 10-minute timer started and paused. A Studio clip uploaded and saved as a device draft. The grocery page opened. |
| Failed or not completed | Profile privacy was not saved. Like, comment, reply, save, share, report, accept, and decline were not verified as complete journeys. Question, discussion, and photo posts were not confirmed. Studio did not export or publish. The timer was not left to finish. The grocery list stayed empty. |
| Blocked | Public staging URL. The 1,000-dish generation. A load test. Timer completion, because the step timer is 10 minutes. Store checkout, because no store is connected. |
| Defects found | The staging catalog boot rewrote the remote catalog on every start. Personal fixture files were copied into staging. The public staging alias has no password and its API fails. A miso title still has no photograph. |
| Defects fixed | A repeat staging boot now skips the catalog write. New databases do not import personal account files. Staging can provision accounts without changing the public registration limit. The shoyu photograph is not reused for a miso title. |
| Release | Hold. |

## What was verified in the browser

The staging page at `http://127.0.0.1:19007` calls only `http://127.0.0.1:5588`. That API reports `databaseTarget: staging`. The database role is the staging project, not the live project.

All 12 accounts signed in through the sign-in form. After a refresh, Settings still showed Sign out. Screenshots: `backend/.runtime/staging-evidence/login-stg_*.png`.

Food Viewer followed West African Cook. The profile showed **1 followers · 0 following** and `@stg_viewer`, with an Unfollow button. Screenshot: `follow-africa.png`.

West African Cook's Following feed showed Food Viewer's tip, "Staging browser plate … Tip." Screenshot: `follower-feed.png`.

Private Cook's profile says new follows need approval. A request from another account changed the button to Cancel request. Screenshot: `private-requested.png`. The later accept and decline clicks did not leave a clear before-and-after, so they are not counted as passed.

Chicken Shoyu Ramen opened from the staging catalog. Start cooking reached step 2 of 5. The step timer showed 10:00 and, after Pause, the button read Resume. Screenshots: `recipe-page.png`, `cooking-mode.png`, `timer-paused.png`.

Cuisine Studio accepted one synthetic clip, showed a 2-second player, and said the draft was saved on the device and not published. Screenshot: `studio-after-upload.png`. Render, download, and publish did not complete.

The shopping page says planned meals and recipe additions share the list. After Add to grocery list, the list was still empty. Kroger, Walmart, and Publix are not connected, and checkout was not claimed.

A signed-in page that posted with someone else's id received 401.

## Accounts and the rate limit

The public registration limit is unchanged: 10 attempts per 15 minutes. After the window reset, empty registration attempts returned 400 nine times and then 429. Provisioning the last two accounts used a staging-only key. A request without that key returned 403. The route is not available when the database is the live project or `CUISINE_STAGING` is unset.

`stg_new`, `stg_beginner`, `stg_home`, `stg_chef`, `stg_africa`, `stg_asia`, `stg_latin`, `stg_viewer`, `stg_pantry`, `stg_diet`, `stg_private`, and `stg_mobile` all logged in. One extra probe account, `stg_ratelimit`, was created when the window had already reset. It was not used for the social journeys.

Imported local names, including `niacooks` and two fixture posts, were removed from the staging documents. The staging post by `stg_africa` was kept.

## Staging site

A separate Vercel project, `cuisine-staging`, exists. Its preview environment points at the staging database and has a password gate. The first deploy was promoted by the CLI to `https://cuisine-staging.vercel.app`. That address returns the frontend with no password, and `/api/system/health` returns `FUNCTION_INVOCATION_FAILED`. It is not a working staging app, and it is not connected to the live database. Later homepage work was deployed only to `chefbuddy`, not to this staging project.

## Performance

The first staging boot spent about four minutes writing the catalog. The next boots listened in about 15 seconds because the catalog version was already stored. Warmed `jollof` search, 20 requests: p50 144 ms, p95 204 ms, p99 209 ms. The first `ramen` and `miso ramen` searches took 3.7 seconds; later catalog searches were 148–585 ms. No load test was run. The machine's disk was full during the browser run, so Playwright traces were not saved.

## Recipe pages, checked locally on November 11

The live API now returns the new Pecan Pie: the plate at `/photos/dish-pecan-pie.png` (HTTP 200, about 1.9 MB), the dessert description, five steps, and a 4 h 15 min total. The image file itself is on the production site.

On the local preview (`http://127.0.0.1:19006`, API `http://127.0.0.1:5577`, `databaseTarget: local`):

- Pecan Pie shows `/photos/dish-pecan-pie.png` at 1024×1024, in a 240px hero, on desktop and in a 390px-wide layout. Pumpkin Pie shows its own plate.
- The description names the dessert, the pecans, the egg filling, and the crust. The old sentence "One home version for this occasion" is gone.
- Times are Prep 30 min, Cook 1 h, Cool 2 h 45 min, Total 4 h 15 min. The cool includes the pastry chill and the two hours before slicing.
- The method has five steps: chill and roll the pastry, no separate blind bake, foil if the rim browns, a wobble and sticky-crumb doneness check, then cooling.
- Storage says to refrigerate the egg filling within 2 hours. The page does not tell you to reheat the pie to 165°F.
- The heading says "AI-assisted recipe" once. "Not kitchen-tested" appears once, lower on the page. There is no "Read source 1" and no visible word "svg".
- All 50 holiday recipes have a plate file under `web/photos/`, and none of those descriptions still contain the shared filler sentence.

The photograph was missing because the hero image box was forced to `position: relative` and collapsed to 0px even after the file had loaded. Holiday plates were also dropped when the image library had no approved record.

## Homepage, checked against the production bundle on November 11

The live script `static/js/main.2240a775.js` contains "What are we cooking today?", "Browse celebrations", "Explore food by country", and "Ready with your pantry". It does not contain "What sounds good today". Cards lift a few pixels on hover, and each homepage section fades up unless the system asks for reduced motion.

Local API checks on `http://127.0.0.1:5577` (`databaseTarget: local`): a search for githeri returns the maize-and-bean dish with its Wikimedia plate. Typing "sushi" suggests Sushi, sushi burrito, sushi pizza, and kaki no ha zushi. A pantry of 100 g of chicken against a recipe that needs 500 g is not ready; the line is "Chicken: 400 g more needed."

The browser pane could not be driven on this pass, so those three checks are API and bundle evidence, not a fresh click-through of the live site.

## Not claimed

No 1,000-dish generation or independent kitchen test. No miso illustration was created; the resolver still refuses the shoyu file for a miso title. No Studio export. No grocery checkout. The public staging alias is still not a working, gated app.
