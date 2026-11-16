# Recipe page visual QA

Checked on 13 November 2026 against the rebuilt web app at 390 px, with screenshots taken in the browser.

## Layout, top to bottom

1. **Photo card.** Rounded, with Back and Save on top. A pill says where the picture came from: "AI-generated image", or the photographer and licence.
2. **Title** in the serif font.
3. **Meta line:** cuisine, diet, difficulty, servings. For example, "American · Vegetarian · Easy · Serves 4".
4. **Times with icons:** prep, cook, any wait, and the total, for example "20 min prep · 40 min cook · 1 h total".
5. **Provenance**, then the description, then the time note when there is one. For example, "The 40 minutes of cooking are the two bakes…".
6. **"Incomplete draft" notice**, only when the recipe fails the contract, with the reason in plain words.
7. **Ready to cook?**
   - The ingredient count and the pantry state, for example "Your pantry: no ingredients added yet".
   - Every ingredient with an explicit status: **Need**, **On your list**, **Have** or **Usually at home**.
   - A line naming exactly what "Add to shopping list" will add, noting that items already listed are not added twice.
   - Add to shopping list, and Add to plan.
8. **Ingredients** with the servings control, then the **method**.
9. **More with this recipe**, after the method: Customize, Share in Community, Cook together, Record a video, Nutrition.
10. **Start cooking**, pinned at the bottom of the screen at all times.

## The issues raised about Stuffed Acorn Squash

| Issue | State on the live page |
|---|---|
| No hero image | Not reproduced: the page had and has a large photo. It is now a rounded card with its source shown. |
| "Nothing saved" and "On your list" mixed together | Fixed. Pantry, shopping list and still-needed are three separate states, each labelled. |
| Ambiguous checkmarks | Replaced by Have, Need, On your list and Usually at home. |
| Shopping didn't say what it adds | Fixed. It names the items and the count, and doesn't add duplicates. |
| First bake versus second bake | Fixed in the recipe. |
| 45 min versus 48 min | Fixed. Cook time is 40 min, the two bakes; the filling is made during the first bake. |
| Portions | Fixed. One stuffed half per serving, in the description and step 3. |
| Secondary actions compete with Start cooking | Fixed. They moved below the method. Start cooking stays pinned. |
| Start cooking missing | Not reproduced: the button was and is pinned at the bottom of the screen. |

## Browser test suite (phone project)

**221 passed, 0 failed, 2 skipped** on 13 November 2026 (`npx playwright test -c staging.config.ts --project=phone`).

The 2 skipped tests are the Khachapuri cooking journeys. They write a real recipe and need a recipe-writing model, and the test API has none.
