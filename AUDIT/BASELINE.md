# Baseline

Date: 11 Nov 2026.

Production: `https://chefbuddy-gamma.vercel.app`, deployment `chefbuddy-b36yxcb2j`. `GET /api/system/health` returned `databaseTarget: production`, `staging: false`, `storage: postgresql`.

Local: preview `http://127.0.0.1:19006` talks to API port 5577. Staging API 5588 and preview 19007 were listening and were not used for this pass.

34 dish searches were run on the local API. These are the misses and the identity checks. They are not a 2,000-query benchmark.

| Query | Top result |
|---|---|
| githeri, githery | Githeri, Kenya |
| kenyan beans and maize | none |
| ndole, eru | Those Cameroon dishes |
| koki | Ekoki, recipe `koki` (bean koki; Koki is its alias) |
| koki corn, corn koki | Koki corn only |
| cornchaff, cinrnchaff, corn chaff | Corn Chaff |
| jollof rice | Jollof |
| egusi, waakye, benachin, domoda, thieboudienne | Those dishes |
| dempetengo, plasas, nyangkatang, kucha durango | Those dishes, with the new recipe ids |
| ramen | Ramen, recipe `chicken-shoyu-ramen` |
| miso ramen | Miso Ramen with Pork and Vegetables, not the shoyu recipe |
| feijoada, moqueca, ceviche, fufu | The dish, no recipe id |
| rice eggs tomatoes onion | none |
| what can I make with my pantry | none |

Dempetengo on the local preview opened the saved recipe: 200 g rice, medium heat, AI-assisted. The plate is flaked rice and peanuts.

The disk had about 148 MB free before cleanup and about 212 MB after. That is not enough to rebuild the web app safely, so the running preview still has the previous search code.
