# Holiday collections

Rebuilt on 14 November 2026. Not deployed yet.

## The problem

The Thanksgiving page had a hard-coded "From Cameroon" row (Koki, Eru, Ndolé) and a "Cameroonian holiday dishes" chip. Its "Family tables" section also listed Jollof, Egusi, Nigerian Pepper Soup, Bulgogi, Japchae and Lasagna. None of these is a Thanksgiving dish. They came from an earlier test spec that asked for a "global table".

A search for "thanksgiving dinner" also ignored the word Thanksgiving and returned 181 dinners from every cuisine.

## What changed

**Thanksgiving: 168 dishes in 13 sections:**
- The bird
- Other centerpieces
- Vegetarian centerpieces
- Appetizers
- Stuffing and dressing
- Potatoes and sweet potatoes
- Vegetables
- Southern table
- Bread, sauce, and salad
- Pies and sweets
- Drinks
- Also on many American tables (Pernil, Arroz con Gandules, Tamales, Pancit, Lumpia, Gumbo, Macaroni Pie)
- The day after

The Cameroon row and chip are gone. The non-Thanksgiving dishes were removed from the menu and lost their Thanksgiving tag. Each now belongs to a fitting collection instead:

| Dish | Now in |
|---|---|
| Japchae | Lunar New Year, Korean Seollal |
| Bulgogi | Barbecues |
| Pepper Soup | Warming meals |
| Fried Plantains, Rice and Peas | Kwanzaa |
| Pumpkin Spice Latte | Halloween |

**42 new recipes** in `backend/holiday-classics.js`. All are AI-assisted and not kitchen-tested, all pass every mechanical check in the recipe contract, and none has a picture yet.

| Occasion | Added |
|---|---|
| Thanksgiving | Pumpkin Cheesecake, Chess Pie, Pumpkin Roll, Southern Squash Casserole, Creamed Pearl Onions, Succotash, Ambrosia Salad, Stuffed Mushrooms, Cheddar Pecan Cheese Ball, Leftover Turkey Pot Pie, Leftover Turkey Noodle Soup |
| Passover | Potato Kugel, Matzo Brei, Tzimmes, Flourless Chocolate Cake, Coconut Macaroons |
| Hanukkah | Sweet Noodle Kugel, Cheese Blintzes |
| Diwali | Onion Pakoras, Coconut Ladoo, Paneer Butter Masala, Puri |
| Eid | Lamb Kofta Kebabs, Date Maamoul, Chicken Korma |
| Lunar New Year | Red-Braised Pork Belly, Tangyuan, Thịt Kho Trứng |
| Nowruz | Mahi (fish for sabzi polo), Ash Reshteh. The Chinese steamed fish was removed. |
| Oktoberfest | Soft Pretzels, Obatzda, German Potato Salad, Rotkohl |
| Father's Day | Grilled Ribeye Steaks |
| Cinco de Mayo | Arroz Rojo, Refried Beans, Chicken Enchiladas Rojas |
| St. Patrick's Day | Shepherd's Pie |
| Valentine's Day | Chocolate Lava Cakes |
| New Year's | Pork and Sauerkraut, Toshikoshi Soba |

Collection sizes, before → after:

| Collection | Dishes |
|---|---|
| Passover | 3 → 9 |
| Nowruz | 3 → 4 |
| Diwali | 5 → 9 |
| Hanukkah | 5 → 8 |
| Lunar New Year | 6 → 10 |
| Eid | 7 → 10 |
| Oktoberfest | 1 → 5 |
| Father's Day | 1 → 8 |
| Cinco de Mayo | 3 → 9 |
| Valentine's Day | 5 → 9 |
| New Year's | 10 → 13 |
| Spring meals | 2 → 5 |

**One source of truth.** The final curation is in `shared/occasion-menus.js` (`CURATION`). Every holiday recipe carries the tag of each menu it is on, so search and the collection pages list the same dishes.

## Search

- **Holiday words now keep the search inside that holiday.** "Thanksgiving dinner", "Thanksgiving pie", "Diwali sweets", "Christmas sides" and "Easter menu" search only that holiday's recipes.
- **Course words pick the course.** Sweets, desserts, sides, appetizers, drinks and mains filter by the recipe's course. For example, "Diwali sweets" returns Gulab Jamun, Kheer, Besan Ladoo and Coconut Ladoo.
- **Lunar new year names.** "Chinese new year", "Korean new year", "Vietnamese new year", "Tết", "Seollal" and "Spring Festival" all open Lunar New Year.
- **Course labels corrected.** Savory pies (pot pie, shepherd's pie, macaroni pie) are no longer classed as desserts.
- **Unchanged:** a search that names Cameroon and a holiday ("Cameroonian holiday dishes") still shows Cameroon recipes, because that is what was asked.

## A matching bug found by the browser tests

Adding Puri made the Khachapuri dish page list Puri as a Khachapuri recipe. The dish matcher (`sameDish` in `shared/recipe-pipeline.js`) compared names letter by letter, so "puri" matched inside "khachapuri". It now compares whole words only. Classic Jollof Rice still matches Jollof Rice, and Puri no longer matches Khachapuri. The same mistake could have paired other short names, for example Eru with Peru.

## Not done

- **No pictures yet.** The 42 new recipes need reviewed pictures, which requires the paid image sample or licensed photos.
- **Christmas, Easter and Kwanzaa** were left as they were, apart from the dishes above. Christmas keeps tamales, pancit and lumpia, which many families cook for Noche Buena and Christmas Eve.
