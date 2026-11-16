# Blockers

## B1 — OpenAI credits

A small text request succeeded after credits were added. Twelve Gambian plates were generated and labeled as illustrations. Nine Gambian recipes were saved and shipped with the app: Domoda, Benachin, Cheereh, Mbahal, Supakanja, Tapalapa, Churrah gerteh, Findi mono, and Yassa. They are AI-assisted and not kitchen-tested.

Fifty more plates were generated for season and holiday dishes. The image budget after that batch was about $11.55 of the $25 November limit. Those recipes are in the app and labeled not kitchen-tested.

Dempetengo, Nyangkatang, Plasas, and Kucha durango now have saved AI-assisted recipes. They are not kitchen-tested. The first illustrations for those four showed a different food, so those four plates were replaced. The new plates follow the written ingredients. Fufu, Koki corn, Feijoada, Ceviche, and Moqueca also have saved AI-assisted recipes and plates. Koki corn is the corn parcel, not bean koki. Groundnut soup already has a photograph and did not receive a new recipe because the draft was a different dish.

## B2 — Identity and durability

Local progress, not a production release:

- A signed-in request that names another account is rejected. Checked with two accounts: the spoofed write returned 403, and account B received 404 for account A's private post.
- Signing out, or switching accounts, clears the on-device kitchen, plan, saved items, and cooking session before the next account can sync.
- A private cooking-room list is empty unless the signed-in person is in the room. Opening a code without membership returns the lobby only, with no messages or invites.
- A private post survived an API restart in the local database.
- A Studio publish sends a request id. Retrying that id returns the same post instead of a second one. Checked in the feed unit test.

Still open: this was not repeated on a hosted database or after a Vercel redeploy. Uploaded video files still depend on the server disk. Production release stays blocked until those survive a redeploy.

## B3 — Local and production catalogs

The shipped Japan list is four dishes: Miso soup, Okonomiyaki, Ramen, and Sushi. The local database search returns 53 because it also contains Wikidata rows imported only on this machine.

Production showed about four Japan dishes because its database does not have that local import. Country pages can add the shipped dish records at read time. That does not copy the extra local rows, and it is not a sync.

`backend/catalog-sync.js` upserts the shipped dishes when a hosted server is behind `curated-2026-11-11`. It does not delete rows already stored. It has not been run against production. Production was not modified.

## B4 — Studio editing

Removing or trimming a clip keeps the previous clip list for Undo and stores that list in the on-device draft, including after the last clip is removed. Captions and labels that fall outside the new length are shortened or dropped. Publish retry is covered by B2.

Still open: a browser pass of upload, refresh, undo, and export has not been run. AI voiceover still needs credits.

## B5 — Ramen search and empty dish pages

Local only. Not deployed.

Searching ramen on the local preview opens Chicken Shoyu Ramen, with quantities, steps, and an AI-assisted label. The dish page shows that recipe instead of “No published recipe.” The photograph is the Wikimedia shoyu ramen bowl. “Quercus acuta” is the photographer’s username, and the credit now says so. A file whose name is the oak is rejected.

“miso ramen” does not open the chicken shoyu recipe. It prepared a separate AI-assisted miso draft in 41 seconds and listed chicken shoyu as another version. That draft has no photograph; the page shows a leaf placeholder. It is not kitchen-tested.

“cameroon jellof” opens Jollof with Cameroon selected. Back from a filtered Explore recipe returns to that filtered list. A 1,000-dish run, twelve test accounts, and a production deploy were not done. Release stays on hold.
