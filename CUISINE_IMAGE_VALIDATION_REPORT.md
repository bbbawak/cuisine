# Image validation

Checked November 11, 2026, on the local API (`127.0.0.1:5577`) and the local preview (`127.0.0.1:19006`). Production was not updated.

## Ramen photograph

The stored Commons file was downloaded (`Shoyu_Ramen（Tokyo_Ramen）_-_01.jpg`, 3299×2474 JPEG). The picture is a bowl of noodles in a brown broth with pork, menma, scallion, and narutomaki. It is not an oak tree.

`chooseLicensedPhoto('Ramen')` keeps that file. The credit returned by `GET /api/dishes/ramen` is:

`Wikimedia Commons photograph of Ramen. Photographer: Quercus acuta. License: CC BY-SA 4.0.`

The dish page shows that sentence and the bowl. A fixture whose file is `Quercus_acuta.jpg` and whose article is the oak page returns null for Ramen. That case is in `backend/test/licensed-photo.test.js`.

## Generated miso ramen

The miso draft saved as `recipe-4c36e88fb7ff744094333a2f` has no photograph. Validation recorded `image-missing`. The recipe page shows the leaf placeholder, not the shoyu bowl and not an unrelated plant. A shoyu photograph was not attached to the miso recipe.

## Not done

No sample of 1,000 dish images was reviewed. No new image was generated in this pass. The November image budget was left where the holiday batch left it (about $11.55 of $25).
