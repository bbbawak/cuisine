# Test matrix

Evidence from this checkpoint. Older browser passes are labeled as earlier and were not repeated unless noted.

| ID | Input | Expected | Observed | Evidence | Result |
|---|---|---|---|---|---|
| T1 | `dishDestination` for Githeri with a dish id and no recipe | `/home/dish/githeri` | That path | `backend/test/dish-suggestions.test.js` | Pass |
| T2 | `catalogDishPage('githeri')` | Kenya, maize description, no invented recipe | Matches | Same test, 4 passing | Pass |
| T3 | `GET /api/dishes/githeri` on local API port 5577 after restart | Description from the dish record, existing generated recipe kept | “A maize-and-bean dish…” and one generated recipe titled githeri | curl, 11 Nov 2026 | Pass |
| T4 | Japan and Cameroon country pages | Counts, categories, Load more, microphone | Seen on the local preview and production before this pass | Prior session screenshots | Earlier pass |
| T5 | Image generation for Okonomiyaki | A stored plate | Provider returned 429, no credits remaining | Prior session, not retried | Blocked |
| T6 | Home search “Githeri”, then Search | Opens `/home/dish/githeri` and does not start a new recipe write | Landed on that page. It shows Kenya, the aliases, the maize-and-bean description, and the existing AI-assisted draft labeled not kitchen-tested | Local preview `http://127.0.0.1:19006`, 11 Nov 2026 | Pass |
| T7 | Journeys J8–J10 | Persisted plan, groceries, timers | Not run this pass | — | Not run |
| T12 | Studio draft undo and a repeated publish id | Undo clips stay in the draft. The same request id returns one post | `studioDraft` keeps the previous file and clears the blob URL. A second `feed.create` with the same request id returns the first post | `backend/test/studio-facts.test.js` and `backend/test/feed.test.js`, 20 passing | Pass |
| T13 | Search Domoda, Plasas, and food from the Gambia | One Domoda. The stored Gambian Domoda recipe stays on that dish. Country results lead with dishes recorded for Gambia | Domoda once, with recipe `recipe-cb33d0fc0592d85ea07d6ff7`. Plasas once. Gambia begins Domoda, Benachin, Cheereh, Mbahal | Local API on port 5577 after the search restart, 11 Nov 2026 | Pass |
| T8 | Account B sends account A's id. A writes a private post. B reads it | 403 on the spoofed write. B gets 404. A gets 200. B's feed does not contain it | Those four results | Local API on port 5577, 11 Nov 2026 | Pass |
| T9 | Restart the API, then sign in and read that private post | The text is still there | “Durability stew for restart check.” returned 200 | Same local database after restart | Pass |
| T10 | `GET /api/live/sessions` with no session | No private rooms | `{"sessions":[]}` | curl after the room-access change | Pass |
| T11 | Curated Japan dishes versus the local search total | Shipped list is 4. Local search includes the database rows | Shipped: Miso soup, Okonomiyaki, Ramen, Sushi. Local search total: 53 | `backend/test/identity-durability.test.js` and curl | Pass |
| T14 | Thanksgiving, Eid, and Brunch on the local preview | Thanksgiving lists 14 dishes and opens Roast Turkey. Build a menu returns those dishes. Eid lists 7. Brunch still opens Quiche Lorraine | Seen at `http://127.0.0.1:19006`. Catalog search for Thanksgiving returns 14. Celebration plan returns the same 14 | Browser, 11 Nov 2026. `catalog-search` and `safety` tests, 24 passing | Pass locally |

Local API after this pass: `PORT=5577 node index.js` from `backend/`, listening on 5577. Preview, when running, is `http://127.0.0.1:19006`.
