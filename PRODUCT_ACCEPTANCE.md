# Product acceptance

Living criteria for the connected cooking journey. A row is **Verified** only after an observed result is recorded in `TEST_MATRIX.md`. Implemented code is not the same as a verified journey.

| ID | Journey | Acceptance | Status |
|---|---|---|---|
| J1 | Onboard, skip, then explore everything | Preferences are optional and do not hide other countries | Implemented |
| J2 | Home search for a known dish | Opens the dish page for that dish, with its description and any stored recipe | Verified locally for Githeri |
| J3 | Country page | Honest “Showing X of Y recorded dishes”, categories with results, Load more, search inside the country | Verified earlier for Japan and Cameroon; not re-run this pass |
| J4 | Typo and alias | `cornchaff` and `githeri` resolve to those dishes, not a different food | Alias tests exist; browser pass not repeated this session |
| J5 | Natural-language constraints | Time, meal, and diet stay attached and are not silently dropped | Implemented in catalog search; not fully re-verified |
| J6 | Missing recipe | The selected dish is kept. Failure says the writer could not prepare it. No substitute dish is saved | Implemented |
| J7 | Recipe page | Ingredients, servings, steps, save, plan, shop, cook | Implemented; not re-verified this pass |
| J8 | Pantry to groceries | Ready meals are separated from meals that still need ingredients | Implemented; not re-verified this pass |
| J9 | Plan to groceries | Servings and dates persist and quantities match | Implemented; not re-verified this pass |
| J10 | Guided cooking | One current step, timers, pause, resume, finish | Implemented; not re-verified this pass |
| J11 | Community audience | A private post is visible to its owner and hidden from another account | Verified locally for a private post. Followers and friends are not rechecked this pass |
| J12 | Cook Together | A stranger cannot read a private room's messages. The camera stays off until a person turns it on | Room list is empty without a session. Full room states are not rechecked |
| J13 | Studio | Record or upload, edit, refresh a draft, export, publish | Draft undo, last-clip removal, caption fit, and publish retry are implemented. Browser upload is not verified |
| J14 | Signed-out and private content | Another account cannot claim your id, read your private post, or keep your kitchen cache | Verified for the API identity check. The device cache clear is implemented and not browser-tested |
| J15 | Provider quota | Exhausted credits stop, explain the failure, and do not save a stand-in | Implemented for recipe writing; image generation stops on the same quota |
| J16 | Season and holiday menus | Each celebration, season, and gathering opens a list of real dishes. A dish opens a recipe with amounts and steps. The page does not call the list a complete tradition | Verified locally for Thanksgiving (14 dishes, Roast Turkey, Build a menu), Eid (7), and Brunch (Quiche still opens). See T14 |

The full cooking journey is not accepted. A browser Studio pass and the pantry, plan, and guided-cooking journeys were not re-run. Occasion menus were checked on the local preview.
