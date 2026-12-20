// Home meals for the Americas countries that showed only a few indexed dishes.
// Amounts are US cups (240 ml), tablespoons, teaspoons, pieces, or pounds.
// These are home versions. Not kitchen-tested. A photograph is attached only when
// Wikimedia Commons has a freely licensed picture of that dish.

function fold(value) {
  return String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function slug(value) {
  return fold(value).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

// code|country|cuisine|add|kind|title|ingredients
// add 1 creates a new dish. add 0 writes a recipe for a dish already in the directory.
const TEXT = `
CO|Colombia|Colombian|0|simmer|Bandeja paisa|Red beans 1 cup; Rice 1 cup; Ground beef 0.5 lb; Egg 1 pcs; Plantain 1 pcs; Avocado 1 pcs
CO|Colombia|Colombian|1|simmer|Ajiaco|Chicken thighs 1 lb; Potato 2 cup; Corn 1 cup; Capers 1 tbsp; Cream 0.5 cup
CO|Colombia|Colombian|1|simmer|Sancocho de gallina|Chicken thighs 1 lb; Yuca 1 cup; Plantain 1 pcs; Corn 1 cup; Onion 1 pcs
CO|Colombia|Colombian|1|rice|Lechona|Pork shoulder 1 lb; Rice 1.5 cup; Pea 0.5 cup; Onion 1 pcs; Cumin 1 tsp
CO|Colombia|Colombian|1|simmer|Changua|Milk 2 cup; Egg 2 pcs; Scallion 0.25 cup; Cilantro 2 tbsp
CO|Colombia|Colombian|1|fry|Empanadas colombianas|Ground beef 0.5 lb; Potato 1 cup; Flour 1 cup; Cumin 1 tsp; Vegetable oil 0.5 cup
CO|Colombia|Colombian|1|fry|Patacones|Green plantain 2 cup; Vegetable oil 0.5 cup
CO|Colombia|Colombian|1|steam|Tamal tolimense|Pork shoulder 0.5 lb; Rice 1 cup; Pea 0.5 cup; Cornmeal 1 cup; Egg 1 pcs
CO|Colombia|Colombian|1|simmer|Sudado de pollo|Chicken thighs 1 lb; Tomato 1 cup; Potato 1 cup; Onion 1 pcs
CO|Colombia|Colombian|1|fry|Aborrajados|Ripe plantain 2 cup; Cheese 0.5 cup; Flour 0.25 cup; Vegetable oil 0.5 cup
CO|Colombia|Colombian|1|simmer|Cazuela de frijoles|Red beans 2 cup; Plantain 1 pcs; Pork shoulder 0.5 lb; Onion 1 pcs
CO|Colombia|Colombian|1|rice|Arroz con coco|Rice 1.5 cup; Coconut milk 1 cup; Raisins 0.25 cup; Onion 0.5 cup
CO|Colombia|Colombian|1|simmer|Sobrebarriga|Beef 1 lb; Tomato 1 cup; Potato 1 cup; Onion 1 pcs; Cumin 1 tsp
PE|Peru|Peruvian|0|rice|Arroz con pollo peruano|Chicken thighs 1 lb; Rice 1.5 cup; Cilantro 1 cup; Pea 0.5 cup; Onion 1 pcs
PE|Peru|Peruvian|1|stir|Lomo saltado|Beef sirloin 1 lb; Tomato 1 cup; Onion 1 pcs; French fries 2 cup; Soy sauce 1 tbsp
PE|Peru|Peruvian|1|simmer|Aji de gallina|Cooked chicken 2 cup; Bread 1 cup; Walnut 0.25 cup; Onion 1 pcs; Parmesan 0.25 cup
PE|Peru|Peruvian|1|salad|Causa rellena|Potato 3 cup; Lime 2 pcs; Cooked chicken 1 cup; Avocado 1 pcs; Vegetable oil 2 tbsp
PE|Peru|Peruvian|1|grill|Anticuchos|Beef heart 1 lb; Vinegar 0.25 cup; Garlic 3 pcs; Cumin 1 tsp; Vegetable oil 1 tbsp
PE|Peru|Peruvian|1|salad|Papa a la huancaina|Potato 3 cup; Cheese 0.5 cup; Cracker 0.25 cup; Milk 0.5 cup; Lime 1 pcs
PE|Peru|Peruvian|1|simmer|Seco de cordero|Lamb 1 lb; Cilantro 1 cup; Pea 0.5 cup; Onion 1 pcs; Beer 0.5 cup
PE|Peru|Peruvian|1|stir|Arroz chaufa|Cooked rice 3 cup; Egg 2 pcs; Scallion 0.25 cup; Soy sauce 1 tbsp; Vegetable oil 1 tbsp
PE|Peru|Peruvian|1|grill|Pollo a la brasa|Chicken thighs 1 lb; Soy sauce 2 tbsp; Cumin 1 tsp; Garlic 3 pcs; Vegetable oil 1 tbsp
PE|Peru|Peruvian|1|simmer|Cau cau|Beef tripe 1 lb; Potato 1 cup; Pea 0.5 cup; Mint 2 tbsp; Onion 1 pcs
PE|Peru|Peruvian|1|fry|Tacu tacu|Cooked rice 1.5 cup; Canary beans 1 cup; Onion 0.5 cup; Vegetable oil 2 tbsp
PE|Peru|Peruvian|1|fry|Picarones|Sweet potato 1 cup; Squash 1 cup; Flour 1 cup; Sugar 0.5 cup; Vegetable oil 0.5 cup
PE|Peru|Peruvian|1|bake|Rocoto relleno|Rocoto pepper 4 pcs; Ground beef 0.5 lb; Cheese 0.5 cup; Onion 0.5 cup; Peanut 0.25 cup
PR|Puerto Rico|Puerto Rican|0|rice|Arroz con pollo puertorriqueño|Chicken thighs 1 lb; Rice 1.5 cup; Tomato 1 cup; Olives 0.25 cup; Onion 1 pcs
PR|Puerto Rico|Puerto Rican|0|fry|Mofongo|Green plantain 3 cup; Garlic 4 pcs; Pork crackling 0.5 cup; Vegetable oil 0.5 cup
PR|Puerto Rico|Puerto Rican|1|bake|Pernil|Pork shoulder 2 lb; Garlic 6 pcs; Oregano 1 tsp; Vegetable oil 1 tbsp
PR|Puerto Rico|Puerto Rican|1|rice|Arroz con gandules|Rice 1.5 cup; Pigeon peas 1 cup; Sofrito 0.25 cup; Olives 0.25 cup; Onion 0.5 cup
PR|Puerto Rico|Puerto Rican|1|steam|Pasteles puertorriqueños|Green banana 2 cup; Yautia 1 cup; Pork shoulder 0.5 lb; Olives 0.25 cup; Sofrito 2 tbsp
PR|Puerto Rico|Puerto Rican|1|simmer|Asopao de pollo|Chicken thighs 1 lb; Rice 1 cup; Tomato 1 cup; Olives 0.25 cup; Onion 1 pcs
PR|Puerto Rico|Puerto Rican|1|fry|Alcapurrias|Green banana 1 cup; Yautia 1 cup; Ground beef 0.5 lb; Vegetable oil 0.5 cup
PR|Puerto Rico|Puerto Rican|1|sweet|Tembleque|Coconut milk 2 cup; Sugar 0.5 cup; Cornstarch 0.5 cup; Cinnamon 0.5 tsp
PR|Puerto Rico|Puerto Rican|1|bake|Pinon|Ripe plantain 2 cup; Ground beef 0.5 lb; Green beans 1 cup; Egg 2 pcs
PR|Puerto Rico|Puerto Rican|1|salad|Serenata de bacalao|Salt cod 0.5 lb; Potato 2 cup; Onion 0.5 cup; Olive oil 2 tbsp; Avocado 1 pcs
PR|Puerto Rico|Puerto Rican|1|fry|Bacalaitos|Salt cod 0.5 lb; Flour 1 cup; Garlic 2 pcs; Vegetable oil 0.5 cup
PR|Puerto Rico|Puerto Rican|1|grill|Lechon asado|Pork shoulder 2 lb; Garlic 4 pcs; Oregano 1 tsp; Vegetable oil 1 tbsp
PR|Puerto Rico|Puerto Rican|1|fry|Sorullos|Cornmeal 1 cup; Cheese 0.5 cup; Sugar 1 tbsp; Vegetable oil 0.5 cup
PR|Puerto Rico|Puerto Rican|1|grill|Tripleta|Bread 4 pcs; Steak 0.5 lb; Ham 0.25 lb; Potato 1 cup
US|United States|American|0|grill|Hamburger|Ground beef 1 lb; Burger bun 4 pcs; Lettuce 1 cup; Tomato 1 pcs; Onion 0.5 cup
US|United States|American|0|bake|Biscuits and gravy|Flour 2 cup; Butter 4 tbsp; Breakfast sausage 0.5 lb; Milk 1.5 cup
US|United States|American|0|simmer|Gumbo|Chicken thighs 0.5 lb; Shrimp 0.5 lb; Okra 1 cup; Flour 0.25 cup; Onion 1 pcs; Rice 1 cup
US|United States|American|1|bake|Macaroni and cheese|Macaroni 2 cup; Cheddar cheese 1.5 cup; Milk 1 cup; Butter 2 tbsp
US|United States|American|1|fry|Southern fried chicken|Chicken thighs 1 lb; Flour 1 cup; Buttermilk 0.5 cup; Paprika 1 tsp; Vegetable oil 0.5 cup
US|United States|American|1|simmer|New England clam chowder|Clam 1 lb; Potato 2 cup; Onion 1 pcs; Milk 1 cup; Bacon 2 tbsp
US|United States|American|1|bake|Meatloaf|Ground beef 1 lb; Breadcrumb 0.5 cup; Egg 1 pcs; Onion 0.5 cup; Ketchup 2 tbsp
US|United States|American|1|bake|Cornbread|Cornmeal 1 cup; Flour 0.5 cup; Buttermilk 1 cup; Egg 1 pcs; Butter 2 tbsp
US|United States|American|1|bake|Apple pie|Apple 4 cup; Flour 2 cup; Butter 0.5 cup; Sugar 0.5 cup; Cinnamon 1 tsp
US|United States|American|1|simmer|Chicken and dumplings|Chicken thighs 1 lb; Flour 1 cup; Carrot 1 cup; Celery 0.5 cup; Milk 0.5 cup
US|United States|American|1|rice|Jambalaya|Chicken thighs 0.5 lb; Shrimp 0.5 lb; Rice 1.5 cup; Tomato 1 cup; Onion 1 pcs
US|United States|American|1|simmer|Shrimp and grits|Shrimp 1 lb; Grits 1 cup; Cheddar cheese 0.5 cup; Butter 2 tbsp
US|United States|American|1|simmer|Pot roast|Beef chuck 2 lb; Potato 2 cup; Carrot 1 cup; Onion 1 pcs
US|United States|American|1|grill|Smoked brisket|Beef brisket 2 lb; Paprika 1 tbsp; Brown sugar 1 tbsp; Black pepper 1 tsp
US|United States|American|1|salad|Lobster roll|Lobster meat 1 lb; Hot dog bun 4 pcs; Mayonnaise 3 tbsp; Celery 0.25 cup; Lemon 1 pcs
AR|Argentina|Argentine|0|bake|Empanadas|Ground beef 0.5 lb; Flour 2 cup; Onion 1 cup; Cumin 1 tsp; Butter 3 tbsp
AR|Argentina|Argentine|0|grill|Asado|Short rib 2 lb; Chimichurri 0.25 cup; Black pepper 1 tsp
AR|Argentina|Argentine|1|fry|Milanesa|Beef 1 lb; Breadcrumb 1 cup; Egg 2 pcs; Flour 0.25 cup; Vegetable oil 0.5 cup
AR|Argentina|Argentine|1|grill|Choripan|Sausage 1 lb; Baguette 2 pcs; Chimichurri 0.25 cup
AR|Argentina|Argentine|1|simmer|Locro|Hominy 1 cup; White beans 1 cup; Pork shoulder 0.5 lb; Squash 1 cup; Onion 1 pcs
AR|Argentina|Argentine|1|steam|Humita|Corn 3 cup; Onion 0.5 cup; Cheese 0.5 cup; Milk 0.25 cup
AR|Argentina|Argentine|1|grill|Provoleta|Provolone 0.5 lb; Oregano 1 tsp; Olive oil 1 tbsp
AR|Argentina|Argentine|1|bake|Matambre|Flank steak 1 lb; Carrot 0.5 cup; Egg 2 pcs; Bell pepper 0.5 cup
AR|Argentina|Argentine|1|simmer|Carbonada|Beef 1 lb; Potato 1 cup; Peach 1 cup; Corn 0.5 cup; Onion 1 pcs
AR|Argentina|Argentine|1|bake|Fugazzeta|Pizza dough 1 lb; Onion 2 cup; Cheese 1 cup; Olive oil 1 tbsp
AR|Argentina|Argentine|1|fry|Revuelto gramajo|Potato 2 cup; Ham 0.5 cup; Egg 3 pcs; Vegetable oil 2 tbsp
AR|Argentina|Argentine|1|sweet|Alfajores|Flour 1.5 cup; Butter 0.5 cup; Dulce de leche 0.5 cup; Sugar 0.25 cup
AR|Argentina|Argentine|1|bake|Milanesa napolitana|Beef 1 lb; Breadcrumb 1 cup; Tomato 0.5 cup; Cheese 0.5 cup; Ham 0.25 cup
AR|Argentina|Argentine|1|simmer|Puchero argentino|Beef 1 lb; Chickpea 1 cup; Potato 1 cup; Corn 1 cup; Cabbage 1 cup
AR|Argentina|Argentine|1|bake|Medialunas|Flour 2 cup; Butter 0.5 cup; Milk 0.5 cup; Sugar 2 tbsp; Yeast 1 tsp
BR|Brazil|Brazilian|1|bake|Pao de queijo|Tapioca starch 2 cup; Cheese 1 cup; Milk 0.5 cup; Egg 2 pcs; Vegetable oil 0.25 cup
BR|Brazil|Brazilian|1|fry|Coxinha|Cooked chicken 1 cup; Potato 2 cup; Flour 0.5 cup; Breadcrumb 1 cup; Vegetable oil 0.5 cup
BR|Brazil|Brazilian|1|grill|Picanha|Picanha 2 lb; Coarse salt 1 tbsp
BR|Brazil|Brazilian|1|stir|Farofa|Cassava flour 1 cup; Butter 2 tbsp; Onion 0.5 cup; Egg 1 pcs
BR|Brazil|Brazilian|1|simmer|Bobo de camarao|Shrimp 1 lb; Yuca 2 cup; Coconut milk 1 cup; Onion 1 pcs; Dendê 2 tbsp
BR|Brazil|Brazilian|1|fry|Acaraje|Black eyed peas 2 cup; Onion 0.5 cup; Dendê 0.5 cup; Shrimp 0.5 cup
BR|Brazil|Brazilian|1|simmer|Feijao tropeiro|Black beans 1 cup; Cassava flour 1 cup; Egg 2 pcs; Sausage 0.5 cup; Collard greens 1 cup
BR|Brazil|Brazilian|1|bake|Escondidinho|Yuca 2 cup; Dried beef 0.5 lb; Cheese 0.5 cup; Butter 2 tbsp
BR|Brazil|Brazilian|1|sweet|Brigadeiro|Sweetened condensed milk 1 cup; Cocoa powder 3 tbsp; Butter 1 tbsp
BR|Brazil|Brazilian|1|rice|Galinhada|Chicken thighs 1 lb; Rice 1.5 cup; Saffron 0.25 tsp; Pea 0.5 cup; Onion 1 pcs
BR|Brazil|Brazilian|1|rice|Baiao de dois|Rice 1 cup; Black eyed peas 1 cup; Cheese 0.5 cup; Onion 0.5 cup
BR|Brazil|Brazilian|1|steam|Pamonha|Corn 3 cup; Milk 0.5 cup; Sugar 2 tbsp; Butter 1 tbsp
BR|Brazil|Brazilian|1|simmer|Xinxim de galinha|Chicken thighs 1 lb; Dried shrimp 2 tbsp; Peanut 0.25 cup; Dendê 2 tbsp; Onion 1 pcs
CU|Cuba|Cuban|0|simmer|Ropa vieja|Flank steak 1 lb; Tomato 1 cup; Bell pepper 1 cup; Onion 1 pcs; Cumin 1 tsp
CU|Cuba|Cuban|1|rice|Moros y cristianos|Black beans 1 cup; Rice 1.5 cup; Onion 1 pcs; Cumin 1 tsp; Bell pepper 0.5 cup
CU|Cuba|Cuban|1|simmer|Picadillo cubano|Ground beef 1 lb; Potato 1 cup; Raisins 0.25 cup; Tomato 0.5 cup; Olives 0.25 cup
CU|Cuba|Cuban|1|simmer|Yuca con mojo|Yuca 3 cup; Garlic 4 pcs; Lime 2 pcs; Orange juice 0.25 cup; Vegetable oil 2 tbsp
CU|Cuba|Cuban|1|fry|Tostones cubanos|Green plantain 2 cup; Garlic 2 pcs; Vegetable oil 0.5 cup
CU|Cuba|Cuban|1|grill|Lechon asado cubano|Pork shoulder 2 lb; Garlic 6 pcs; Orange juice 0.5 cup; Oregano 1 tsp
CU|Cuba|Cuban|1|fry|Vaca frita|Flank steak 1 lb; Onion 2 cup; Lime 1 pcs; Vegetable oil 2 tbsp
CU|Cuba|Cuban|1|fry|Platano maduro frito|Ripe plantain 2 cup; Vegetable oil 0.25 cup
CU|Cuba|Cuban|1|rice|Congri|Black beans 1 cup; Rice 1.5 cup; Bacon 2 tbsp; Onion 0.5 cup; Cumin 1 tsp
CU|Cuba|Cuban|1|simmer|Fricasé de pollo|Chicken thighs 1 lb; Potato 1 cup; Tomato 0.5 cup; Wine 0.25 cup; Onion 1 pcs
CU|Cuba|Cuban|1|grill|Medianoche|Egg bread 4 pcs; Roast pork 0.5 lb; Ham 0.25 lb; Swiss cheese 0.5 cup; Pickle 0.25 cup
CU|Cuba|Cuban|1|fry|Croquetas de jamon|Ham 1 cup; Flour 0.5 cup; Milk 1 cup; Breadcrumb 1 cup; Vegetable oil 0.5 cup
CU|Cuba|Cuban|1|fry|Bistec encebollado|Steak 1 lb; Onion 2 cup; Lime 1 pcs; Vegetable oil 1 tbsp
CU|Cuba|Cuban|1|simmer|Tamal en cazuela|Cornmeal 1 cup; Pork shoulder 0.5 lb; Milk 1 cup; Onion 0.5 cup
HT|Haiti|Haitian|0|simmer|Soup joumou|Squash 3 cup; Beef 0.5 lb; Cabbage 1 cup; Potato 1 cup; Pasta 0.5 cup; Lime 1 pcs
HT|Haiti|Haitian|1|rice|Diri ak djon djon|Rice 1.5 cup; Black mushroom 0.5 cup; Lima beans 0.5 cup; Onion 0.5 cup; Thyme 1 tsp
HT|Haiti|Haitian|1|salad|Pikliz|Cabbage 2 cup; Carrot 0.5 cup; Scotch bonnet 1 pcs; Vinegar 0.5 cup
HT|Haiti|Haitian|1|fry|Tassot|Goat 1 lb; Lime 2 pcs; Garlic 3 pcs; Thyme 1 tsp; Vegetable oil 0.25 cup
HT|Haiti|Haitian|1|fry|Bannann peze|Green plantain 2 cup; Vegetable oil 0.5 cup
HT|Haiti|Haitian|1|simmer|Legim|Eggplant 1 cup; Cabbage 1 cup; Spinach 1 cup; Beef 0.5 lb; Onion 1 pcs
HT|Haiti|Haitian|1|simmer|Poulet en sauce|Chicken thighs 1 lb; Tomato paste 2 tbsp; Onion 1 pcs; Thyme 1 tsp
HT|Haiti|Haitian|1|fry|Akra|Malanga 2 cup; Scotch bonnet 1 pcs; Garlic 2 pcs; Vegetable oil 0.5 cup
HT|Haiti|Haitian|1|simmer|Bouyon|Beef 1 lb; Plantain 1 pcs; Yam 1 cup; Dumpling 1 cup; Lime 1 pcs
HT|Haiti|Haitian|1|simmer|Mayi moulen|Cornmeal 1 cup; Milk 1 cup; Butter 2 tbsp; Black beans 0.5 cup
HT|Haiti|Haitian|1|sweet|Pain patate|Sweet potato 2 cup; Banana 1 cup; Coconut milk 1 cup; Butter 2 tbsp; Evaporated milk 0.5 cup
HT|Haiti|Haitian|1|boil|Tomtom|Breadfruit 2 cup; Okra 0.5 cup
HT|Haiti|Haitian|1|rice|Riz colle|Rice 1.5 cup; Red beans 1 cup; Onion 0.5 cup; Thyme 1 tsp
HT|Haiti|Haitian|1|grill|Poisson gros sel|Fish 1 lb; Lime 2 pcs; Shallot 0.5 cup; Vegetable oil 1 tbsp
MX|Mexico|Mexican|0|simmer|Pozole|Pork shoulder 1 lb; Hominy 2 cup; Onion 1 pcs; Oregano 1 tsp; Cabbage 1 cup; Radish 0.5 cup
MX|Mexico|Mexican|1|simmer|Chiles rellenos|Poblano 4 pcs; Cheese 1 cup; Tomato 1 cup; Egg 2 pcs; Vegetable oil 0.25 cup
MX|Mexico|Mexican|1|simmer|Mole poblano|Chicken thighs 1 lb; Tomato 1 cup; Almond 0.25 cup; Chili powder 2 tbsp; Chocolate 1 oz; Onion 1 pcs
MX|Mexico|Mexican|1|steam|Tamales|Masa harina 2 cup; Pork shoulder 0.5 lb; Lard 0.5 cup; Chili powder 1 tbsp
MX|Mexico|Mexican|1|bake|Enchiladas rojas|Tortilla 8 pcs; Chicken 1 cup; Tomato 1 cup; Chili powder 1 tbsp; Cheese 0.5 cup
MX|Mexico|Mexican|1|fry|Chilaquiles|Tortilla 2 cup; Tomato 1 cup; Egg 2 pcs; Onion 0.5 cup; Vegetable oil 2 tbsp
MX|Mexico|Mexican|1|grill|Elote|Corn 4 pcs; Mayonnaise 2 tbsp; Chili powder 1 tsp; Cheese 0.25 cup; Lime 1 pcs
MX|Mexico|Mexican|1|bake|Cochinita pibil|Pork shoulder 2 lb; Orange juice 0.5 cup; Annatto 1 tbsp; Onion 1 pcs
MX|Mexico|Mexican|1|simmer|Carnitas|Pork shoulder 2 lb; Orange 1 pcs; Milk 0.5 cup; Lard 2 tbsp
MX|Mexico|Mexican|1|simmer|Birria|Goat 1.5 lb; Tomato 1 cup; Chili powder 1 tbsp; Onion 1 pcs; Cumin 1 tsp
MX|Mexico|Mexican|1|bake|Chile en nogada|Poblano 4 pcs; Ground pork 0.5 lb; Walnut 0.5 cup; Cream 0.5 cup; Pomegranate 0.25 cup
MX|Mexico|Mexican|1|fry|Sopes|Masa harina 1.5 cup; Refried beans 1 cup; Lettuce 1 cup; Cheese 0.5 cup; Vegetable oil 2 tbsp
MX|Mexico|Mexican|1|fry|Quesadillas de queso|Tortilla 8 pcs; Cheese 1 cup; Vegetable oil 1 tbsp
MX|Mexico|Mexican|1|simmer|Sopa de tortilla|Tomato 2 cup; Tortilla 4 pcs; Onion 0.5 cup; Chili powder 1 tsp; Vegetable oil 1 tbsp
AG|Antigua and Barbuda|Antiguan|0|simmer|Fungee|Cornmeal 1 cup; Okra 0.5 cup; Butter 1 tbsp
AG|Antigua and Barbuda|Antiguan|1|steam|Ducana|Sweet potato 1 cup; Coconut 1 cup; Sugar 2 tbsp; Ginger 1 tsp; Flour 0.25 cup
AG|Antigua and Barbuda|Antiguan|1|simmer|Antiguan saltfish|Salt cod 0.5 lb; Tomato 0.5 cup; Onion 0.5 cup; Bell pepper 0.5 cup; Vegetable oil 1 tbsp
AG|Antigua and Barbuda|Antiguan|1|rice|Antiguan seasoned rice|Rice 1.5 cup; Salt beef 0.25 lb; Onion 0.5 cup; Thyme 1 tsp; Tomato 0.5 cup
AG|Antigua and Barbuda|Antiguan|1|simmer|Chop up|Spinach 2 cup; Eggplant 1 cup; Okra 0.5 cup; Salt cod 0.25 lb; Onion 0.5 cup
AG|Antigua and Barbuda|Antiguan|1|simmer|Antiguan pepperpot|Spinach 2 cup; Eggplant 1 cup; Salt pork 0.25 lb; Okra 0.5 cup; Onion 1 pcs
AG|Antigua and Barbuda|Antiguan|1|bake|Antiguan macaroni pie|Macaroni 2 cup; Cheese 1 cup; Milk 1 cup; Egg 1 pcs; Butter 1 tbsp
AG|Antigua and Barbuda|Antiguan|1|fry|Antiguan conch fritters|Conch 0.5 lb; Flour 1 cup; Onion 0.25 cup; Bell pepper 0.25 cup; Vegetable oil 0.5 cup
AG|Antigua and Barbuda|Antiguan|1|fry|Antiguan johnny cakes|Flour 2 cup; Baking powder 1 tsp; Butter 2 tbsp; Milk 0.5 cup; Vegetable oil 0.5 cup
AG|Antigua and Barbuda|Antiguan|1|boil|Antiguan souse|Pork trotter 1 lb; Lime 2 pcs; Onion 1 cup; Cucumber 1 cup; Scotch bonnet 1 pcs
AG|Antigua and Barbuda|Antiguan|1|fry|Antiguan fried fish|Fish 1 lb; Flour 0.5 cup; Lime 1 pcs; Thyme 1 tsp; Vegetable oil 0.5 cup
AG|Antigua and Barbuda|Antiguan|1|rice|Antiguan peas and rice|Pigeon peas 1 cup; Rice 1.5 cup; Coconut milk 0.5 cup; Onion 0.5 cup; Thyme 1 tsp
AG|Antigua and Barbuda|Antiguan|1|sweet|Antiguan bread pudding|Bread 3 cup; Milk 1 cup; Egg 2 pcs; Sugar 0.25 cup; Raisins 0.25 cup; Butter 2 tbsp
AG|Antigua and Barbuda|Antiguan|1|bake|Antiguan sweet potato pudding|Sweet potato 2 cup; Coconut milk 1 cup; Flour 0.25 cup; Sugar 0.25 cup; Ginger 1 tsp
AG|Antigua and Barbuda|Antiguan|1|simmer|Antiguan goat stew|Goat 1 lb; Onion 1 pcs; Thyme 1 tsp; Tomato 0.5 cup; Potato 1 cup
BS|Bahamas|Bahamian|0|salad|Conch salad|Conch 1 lb; Onion 0.5 cup; Bell pepper 0.5 cup; Tomato 0.5 cup; Lime 2 pcs
BS|Bahamas|Bahamian|1|rice|Bahamian peas and rice|Pigeon peas 1 cup; Rice 1.5 cup; Tomato 0.5 cup; Onion 0.5 cup; Thyme 1 tsp
BS|Bahamas|Bahamian|1|fry|Bahamian fried fish|Fish 1 lb; Lime 2 pcs; Flour 0.5 cup; Thyme 1 tsp; Vegetable oil 0.5 cup
BS|Bahamas|Bahamian|1|fry|Bahamian johnny cake|Flour 2 cup; Milk 0.5 cup; Butter 2 tbsp; Sugar 1 tbsp; Vegetable oil 0.25 cup
BS|Bahamas|Bahamian|1|fry|Cracked conch|Conch 1 lb; Flour 0.5 cup; Egg 1 pcs; Lime 1 pcs; Vegetable oil 0.5 cup
BS|Bahamas|Bahamian|1|steam|Guava duff|Flour 2 cup; Guava 1 cup; Butter 4 tbsp; Sugar 0.25 cup
BS|Bahamas|Bahamian|1|bake|Bahamian baked macaroni|Macaroni 2 cup; Cheese 1 cup; Milk 1 cup; Egg 1 pcs; Butter 1 tbsp
BS|Bahamas|Bahamian|1|simmer|Bahamian stewed fish|Fish 1 lb; Tomato 1 cup; Onion 1 pcs; Thyme 1 tsp; Lime 1 pcs
BS|Bahamas|Bahamian|1|boil|Chicken souse|Chicken thighs 1 lb; Lime 2 pcs; Onion 1 cup; Potato 1 cup; Allspice 1 tsp
BS|Bahamas|Bahamian|1|sweet|Bahamian coconut tart|Flour 1.5 cup; Coconut 1 cup; Sugar 0.5 cup; Butter 4 tbsp; Evaporated milk 0.25 cup
BS|Bahamas|Bahamian|1|boil|Boiled fish|Fish 1 lb; Lime 2 pcs; Onion 0.5 cup; Allspice 0.5 tsp; Potato 1 cup
BS|Bahamas|Bahamian|1|grill|Bahamian grilled chicken|Chicken thighs 1 lb; Lime 1 pcs; Thyme 1 tsp; Vegetable oil 1 tbsp
BS|Bahamas|Bahamian|1|rice|Bahamian crab and rice|Crab meat 1 cup; Rice 1.5 cup; Onion 0.5 cup; Thyme 1 tsp; Tomato 0.5 cup
BS|Bahamas|Bahamian|1|bake|Bahamian potato bread|Potato 1 cup; Flour 2 cup; Yeast 1 tsp; Butter 2 tbsp; Sugar 1 tbsp
BS|Bahamas|Bahamian|1|fry|Bahamian conch fritters|Conch 0.5 lb; Flour 1 cup; Onion 0.25 cup; Bell pepper 0.25 cup; Vegetable oil 0.5 cup
BB|Barbados|Barbadian|0|simmer|Cou-cou|Cornmeal 1 cup; Okra 1 cup; Butter 1 tbsp
BB|Barbados|Barbadian|1|bake|Barbadian macaroni pie|Macaroni 2 cup; Cheese 1 cup; Milk 1 cup; Egg 2 pcs; Mustard 1 tsp
BB|Barbados|Barbadian|1|steam|Flying fish and cou-cou|Flying fish 1 lb; Cornmeal 1 cup; Okra 0.5 cup; Onion 0.5 cup; Lime 1 pcs
BB|Barbados|Barbadian|1|boil|Pudding and souse|Sweet potato 1 cup; Pork trotter 1 lb; Lime 2 pcs; Onion 1 cup; Cucumber 1 cup
BB|Barbados|Barbadian|1|fry|Barbadian fish cakes|Salt cod 0.5 lb; Flour 1 cup; Onion 0.25 cup; Thyme 1 tsp; Vegetable oil 0.5 cup
BB|Barbados|Barbadian|1|simmer|Barbadian pepperpot|Spinach 2 cup; Beef 0.5 lb; Okra 0.5 cup; Onion 1 pcs; Thyme 1 tsp
BB|Barbados|Barbadian|1|sweet|Barbadian sweet bread|Flour 2 cup; Coconut milk 0.5 cup; Sugar 0.25 cup; Raisins 0.25 cup; Butter 2 tbsp
BB|Barbados|Barbadian|1|grill|Barbadian cutter|Salt bread 4 pcs; Ham 0.5 lb; Cheese 0.5 cup; Lettuce 1 cup
BB|Barbados|Barbadian|1|steam|Conkies|Cornmeal 1 cup; Coconut 1 cup; Pumpkin 0.5 cup; Raisins 0.25 cup; Sugar 2 tbsp
BB|Barbados|Barbadian|1|rice|Barbadian rice and peas|Pigeon peas 1 cup; Rice 1.5 cup; Coconut milk 0.5 cup; Onion 0.5 cup; Thyme 1 tsp
BB|Barbados|Barbadian|1|fry|Fried flying fish|Flying fish 1 lb; Bajan seasoning 2 tbsp; Flour 0.5 cup; Lime 1 pcs; Vegetable oil 0.5 cup
BB|Barbados|Barbadian|1|boil|Pickled breadfruit|Breadfruit 2 cup; Lime 2 pcs; Onion 0.5 cup; Cucumber 0.5 cup; Scotch bonnet 1 pcs
BB|Barbados|Barbadian|1|simmer|Jug jug|Pigeon peas 1 cup; Guinea corn flour 0.5 cup; Salt beef 0.25 lb; Onion 0.5 cup; Thyme 1 tsp
BB|Barbados|Barbadian|1|sweet|Barbadian coconut turnovers|Flour 1.5 cup; Coconut 1 cup; Sugar 0.25 cup; Butter 3 tbsp
BB|Barbados|Barbadian|1|grill|Barbadian grilled mahi|Mahi mahi 1 lb; Lime 1 pcs; Thyme 1 tsp; Garlic 2 pcs; Vegetable oil 1 tbsp
BZ|Belize|Belizean|0|boil|Boil up|Yam 1 cup; Cassava 1 cup; Fish 0.5 lb; Plantain 1 pcs; Egg 2 pcs
BZ|Belize|Belizean|1|rice|Belizean rice and beans|Red beans 1 cup; Rice 1.5 cup; Coconut milk 0.5 cup; Onion 0.5 cup; Thyme 1 tsp
BZ|Belize|Belizean|1|simmer|Belizean stew chicken|Chicken thighs 1 lb; Onion 1 pcs; Tomato 0.5 cup; Recado 1 tbsp; Potato 1 cup
BZ|Belize|Belizean|1|fry|Fry jacks|Flour 2 cup; Coconut milk 0.5 cup; Baking powder 1 tsp; Sugar 1 tbsp; Vegetable oil 0.5 cup
BZ|Belize|Belizean|1|simmer|Hudut|Fish 1 lb; Coconut milk 1 cup; Mashed plantain 2 cup; Onion 0.5 cup; Thyme 1 tsp
BZ|Belize|Belizean|1|fry|Garnaches|Corn tortilla 8 pcs; Refried beans 1 cup; Cabbage 1 cup; Cheese 0.5 cup; Vegetable oil 2 tbsp
BZ|Belize|Belizean|1|fry|Panades|Corn masa 1.5 cup; Fish 0.5 lb; Onion 0.25 cup; Vegetable oil 0.5 cup
BZ|Belize|Belizean|1|steam|Belizean tamales|Masa harina 2 cup; Chicken 0.5 lb; Recado 1 tbsp; Tomato 0.5 cup
BZ|Belize|Belizean|1|salad|Belizean ceviche|Fish 1 lb; Lime 4 pcs; Onion 0.5 cup; Cilantro 0.25 cup; Tomato 0.5 cup
BZ|Belize|Belizean|1|simmer|Chimole|Chicken thighs 1 lb; Corn tortilla 1 cup; Tomato 1 cup; Oregano 1 tsp; Onion 1 pcs
BZ|Belize|Belizean|1|simmer|Belizean escabeche|Onion 2 cup; Vinegar 0.5 cup; Chicken thighs 1 lb; Oregano 1 tsp; Allspice 0.5 tsp
BZ|Belize|Belizean|1|steam|Dukunu|Corn 2 cup; Coconut milk 0.5 cup; Sugar 1 tbsp; Butter 1 tbsp
BZ|Belize|Belizean|1|bake|Powder buns|Flour 2 cup; Sugar 0.25 cup; Butter 3 tbsp; Milk 0.5 cup; Cinnamon 0.5 tsp
BZ|Belize|Belizean|1|bake|Belizean meat pie|Flour 1.5 cup; Ground beef 0.5 lb; Potato 0.5 cup; Onion 0.5 cup; Butter 3 tbsp
BZ|Belize|Belizean|1|simmer|Belizean conch soup|Conch 0.5 lb; Coconut milk 1 cup; Onion 0.5 cup; Potato 0.5 cup; Thyme 1 tsp
BO|Bolivia|Bolivian|0|bake|Salteña|Flour 2 cup; Beef 0.5 lb; Potato 0.5 cup; Pea 0.25 cup; Egg 1 pcs; Aji 1 tsp
BO|Bolivia|Bolivian|1|fry|Silpancho|Beef 1 lb; Rice 1 cup; Potato 1 cup; Egg 2 pcs; Breadcrumb 0.5 cup; Vegetable oil 2 tbsp
BO|Bolivia|Bolivian|1|grill|Pique macho|Beef 1 lb; French fries 2 cup; Sausage 0.5 lb; Onion 1 cup; Tomato 0.5 cup
BO|Bolivia|Bolivian|1|simmer|Fricasé paceño|Pork shoulder 1 lb; Hominy 1 cup; Aji 1 tsp; Onion 1 pcs; Mint 1 tbsp
BO|Bolivia|Bolivian|1|simmer|Sopa de mani|Peanut 0.5 cup; Beef 0.5 lb; Potato 1 cup; Pea 0.5 cup; Pasta 0.5 cup
BO|Bolivia|Bolivian|1|simmer|Sajta de pollo|Chicken thighs 1 lb; Aji 1 tbsp; Pea 0.5 cup; Onion 1 pcs; Potato 1 cup
BO|Bolivia|Bolivian|1|fry|Bolivian chicharrón|Pork ribs 1.5 lb; Garlic 3 pcs; Cumin 1 tsp; Vegetable oil 1 tbsp
BO|Bolivia|Bolivian|1|steam|Huminta|Corn 3 cup; Cheese 0.5 cup; Onion 0.25 cup; Anise 0.25 tsp
BO|Bolivia|Bolivian|1|rice|Majadito|Rice 1.5 cup; Dried beef 0.5 lb; Plantain 1 pcs; Onion 0.5 cup; Urucú 1 tsp
BO|Bolivia|Bolivian|1|fry|Charque|Dried beef 0.5 lb; Hominy 1 cup; Potato 1 cup; Egg 1 pcs; Vegetable oil 1 tbsp
BO|Bolivia|Bolivian|1|simmer|Picante de pollo|Chicken thighs 1 lb; Aji 1 tbsp; Potato 1 cup; Onion 1 pcs; Pea 0.5 cup
BO|Bolivia|Bolivian|1|simmer|Chairo|Beef 0.5 lb; Chuño 1 cup; Wheat 0.5 cup; Carrot 0.5 cup; Onion 0.5 cup
BO|Bolivia|Bolivian|1|grill|Bolivian anticuchos|Beef heart 1 lb; Vinegar 0.25 cup; Garlic 2 pcs; Cumin 1 tsp; Vegetable oil 1 tbsp
BO|Bolivia|Bolivian|1|simmer|Api morado|Purple corn 2 cup; Cinnamon 1 tsp; Sugar 0.25 cup; Clove 0.25 tsp
BO|Bolivia|Bolivian|1|grill|Plato paceño|Corn 2 pcs; Potato 1 cup; Fava beans 1 cup; Cheese 0.5 cup
CA|Canada|Canadian|0|fry|Poutine|French fries 4 cup; Cheese curds 1 cup; Beef gravy 1 cup
CA|Canada|Canadian|1|bake|Tourtière|Ground pork 1 lb; Potato 1 cup; Onion 1 pcs; Flour 2 cup; Butter 0.5 cup; Cinnamon 0.25 tsp
CA|Canada|Canadian|1|sweet|Butter tarts|Flour 1.5 cup; Butter 0.5 cup; Brown sugar 0.5 cup; Raisins 0.25 cup; Egg 1 pcs
CA|Canada|Canadian|1|sweet|Nanaimo bars|Butter 0.5 cup; Cocoa powder 3 tbsp; Graham cracker 1 cup; Custard powder 2 tbsp; Sugar 0.5 cup
CA|Canada|Canadian|1|fry|Bannock|Flour 2 cup; Baking powder 1 tbsp; Butter 3 tbsp; Milk 0.75 cup; Vegetable oil 2 tbsp
CA|Canada|Canadian|1|boil|Jiggs dinner|Salt beef 1 lb; Cabbage 2 cup; Potato 2 cup; Carrot 1 cup; Turnip 1 cup
CA|Canada|Canadian|1|grill|Montreal smoked meat|Beef brisket 1 lb; Rye bread 4 pcs; Mustard 1 tbsp; Coriander 1 tsp
CA|Canada|Canadian|1|simmer|Canadian split pea soup|Yellow split peas 1 cup; Ham hock 0.5 lb; Carrot 0.5 cup; Onion 1 pcs
CA|Canada|Canadian|1|bake|Maple baked beans|Navy beans 2 cup; Maple syrup 0.25 cup; Salt pork 0.25 lb; Onion 1 pcs; Mustard 1 tsp
CA|Canada|Canadian|1|bake|Cod au gratin|Cod 1 lb; Milk 1 cup; Flour 2 tbsp; Cheddar cheese 0.5 cup; Butter 2 tbsp
CA|Canada|Canadian|1|simmer|Cretons|Ground pork 1 lb; Onion 0.5 cup; Milk 0.5 cup; Cinnamon 0.25 tsp; Clove 0.25 tsp
CA|Canada|Canadian|1|bake|Rappie pie|Potato 4 cup; Chicken thighs 1 lb; Onion 1 pcs; Butter 2 tbsp
CA|Canada|Canadian|1|grill|Halifax donair|Ground beef 1 lb; Pita 4 pcs; Condensed milk 0.25 cup; Garlic 2 pcs; Onion 0.5 cup
CA|Canada|Canadian|1|bake|Saskatoon berry pie|Saskatoon berries 3 cup; Flour 2 cup; Butter 0.5 cup; Sugar 0.5 cup
CA|Canada|Canadian|1|grill|Cedar plank salmon|Salmon 1 lb; Maple syrup 1 tbsp; Black pepper 0.5 tsp; Lemon 1 pcs
CL|Chile|Chilean|0|bake|Pastel de choclo|Corn 3 cup; Ground beef 0.5 lb; Chicken 0.5 cup; Onion 1 pcs; Egg 1 pcs; Olive 0.25 cup
CL|Chile|Chilean|1|simmer|Cazuela|Beef 1 lb; Potato 1 cup; Corn 1 cup; Squash 1 cup; Rice 0.25 cup
CL|Chile|Chilean|1|bake|Empanadas de pino|Flour 2 cup; Ground beef 0.5 lb; Onion 1 cup; Olive 0.25 cup; Egg 1 pcs; Cumin 1 tsp
CL|Chile|Chilean|1|simmer|Pastel de jaiba|Crab meat 1 cup; Milk 0.5 cup; Bread 1 cup; Cheese 0.5 cup; Butter 1 tbsp
CL|Chile|Chilean|1|simmer|Porotos granados|Cranberry beans 1 cup; Corn 1 cup; Squash 1 cup; Basil 2 tbsp; Onion 0.5 cup
CL|Chile|Chilean|1|simmer|Charquicán|Beef 0.5 lb; Potato 2 cup; Squash 1 cup; Corn 0.5 cup; Onion 1 pcs
CL|Chile|Chilean|1|steam|Chilean humitas|Corn 3 cup; Basil 2 tbsp; Onion 0.25 cup; Butter 1 tbsp
CL|Chile|Chilean|1|simmer|Caldillo de congrio|Conger eel 1 lb; Potato 1 cup; Tomato 0.5 cup; Onion 1 pcs; Cream 0.25 cup
CL|Chile|Chilean|1|grill|Completo|Hot dog bun 4 pcs; Sausage 4 pcs; Avocado 1 pcs; Tomato 0.5 cup; Sauerkraut 0.5 cup
CL|Chile|Chilean|1|fry|Chorrillana|French fries 3 cup; Steak 0.5 lb; Onion 1 cup; Egg 2 pcs; Vegetable oil 1 tbsp
CL|Chile|Chilean|1|grill|Plateada|Beef brisket 2 lb; Garlic 3 pcs; Cumin 1 tsp; Vegetable oil 1 tbsp
CL|Chile|Chilean|1|steam|Curanto|Mussel 1 lb; Chicken thighs 0.5 lb; Potato 1 cup; Sausage 0.5 lb
CL|Chile|Chilean|1|simmer|Mote con huesillos|Wheat berries 1 cup; Dried peach 1 cup; Sugar 0.25 cup; Cinnamon 1 tsp
CL|Chile|Chilean|1|bake|Chupe de jaiba|Crab meat 1 cup; Bread 1 cup; Milk 0.5 cup; Cheese 0.5 cup; Butter 1 tbsp
CL|Chile|Chilean|1|fry|Sopaipillas|Squash 1 cup; Flour 1.5 cup; Vegetable oil 0.5 cup; Sugar 1 tbsp
CR|Costa Rica|Costa Rican|1|grill|Casado|Rice 1 cup; Black beans 1 cup; Plantain 1 pcs; Beef 0.5 lb; Cabbage 1 cup
CR|Costa Rica|Costa Rican|1|simmer|Olla de carne|Beef 1 lb; Yuca 1 cup; Potato 1 cup; Corn 1 cup; Plantain 1 pcs; Chayote 1 cup
CR|Costa Rica|Costa Rican|1|fry|Chifrijo|Rice 1 cup; Red beans 1 cup; Pork crackling 0.5 cup; Tomato 0.5 cup; Cilantro 2 tbsp
CR|Costa Rica|Costa Rican|1|steam|Costa Rican tamal|Masa harina 2 cup; Pork shoulder 0.5 lb; Rice 0.5 cup; Bell pepper 0.25 cup
CR|Costa Rica|Costa Rican|1|simmer|Picadillo de papa|Potato 2 cup; Ground beef 0.5 lb; Onion 0.5 cup; Bell pepper 0.5 cup
CR|Costa Rica|Costa Rican|1|rice|Arroz con pollo costarricense|Chicken thighs 1 lb; Rice 1.5 cup; Pea 0.5 cup; Onion 1 pcs; Bell pepper 0.5 cup
CR|Costa Rica|Costa Rican|1|simmer|Sopa negra|Black beans 2 cup; Onion 0.5 cup; Cilantro 2 tbsp; Egg 2 pcs
CR|Costa Rica|Costa Rican|1|fry|Costa Rican patacones|Green plantain 2 cup; Vegetable oil 0.5 cup
CR|Costa Rica|Costa Rican|1|fry|Chorreadas|Corn 2 cup; Flour 2 tbsp; Milk 0.25 cup; Sugar 1 tsp; Vegetable oil 2 tbsp
CR|Costa Rica|Costa Rican|1|sweet|Costa Rican tres leches|Flour 1 cup; Egg 3 pcs; Milk 1 cup; Evaporated milk 0.5 cup; Sweetened condensed milk 0.5 cup; Sugar 0.5 cup
CR|Costa Rica|Costa Rican|1|salad|Ceviche de corvina|Corvina 1 lb; Lime 4 pcs; Onion 0.5 cup; Cilantro 0.25 cup; Bell pepper 0.25 cup
CR|Costa Rica|Costa Rican|1|simmer|Picadillo de arracache|Arracache 2 cup; Ground beef 0.5 lb; Onion 0.5 cup; Bell pepper 0.25 cup
CR|Costa Rica|Costa Rican|1|fry|Maduros|Ripe plantain 2 cup; Vegetable oil 0.25 cup
CR|Costa Rica|Costa Rican|1|simmer|Costa Rican rice and beans|Rice 1.5 cup; Black beans 1 cup; Onion 0.5 cup; Bell pepper 0.5 cup; Lizano 1 tbsp
CR|Costa Rica|Costa Rican|1|grill|Chicharrones costarricenses|Pork belly 1 lb; Lime 1 pcs; Vegetable oil 1 tbsp
DM|Dominica|Dominica|0|simmer|Callaloo|Callaloo leaves 4 cup; Okra 0.5 cup; Crab 0.5 cup; Onion 0.5 cup; Coconut milk 0.5 cup
DM|Dominica|Dominica|1|boil|Ground provisions|Yam 1 cup; Dasheen 1 cup; Green banana 2 pcs; Dumpling 1 cup
DM|Dominica|Dominica|1|simmer|Braf|Fish 1 lb; Green banana 2 pcs; Dumpling 1 cup; Onion 0.5 cup; Thyme 1 tsp
DM|Dominica|Dominica|1|bake|Crab backs|Crab meat 1 cup; Breadcrumb 0.5 cup; Onion 0.25 cup; Thyme 1 tsp; Butter 1 tbsp
DM|Dominica|Dominica|1|simmer|Dominica sancoche|Salt cod 0.25 lb; Coconut milk 1 cup; Dasheen 1 cup; Green banana 2 pcs; Dumpling 1 cup
DM|Dominica|Dominica|1|fry|Dominica accras|Salt cod 0.5 lb; Flour 1 cup; Scallion 2 tbsp; Scotch bonnet 1 pcs; Vegetable oil 0.5 cup
DM|Dominica|Dominica|1|grill|Dominica roast breadfruit|Breadfruit 1 pcs; Butter 1 tbsp
DM|Dominica|Dominica|1|simmer|Dominica saltfish|Salt cod 0.5 lb; Tomato 0.5 cup; Onion 0.5 cup; Bell pepper 0.5 cup; Vegetable oil 1 tbsp
DM|Dominica|Dominica|1|boil|Boiled dasheen|Dasheen 2 cup; Butter 1 tbsp
DM|Dominica|Dominica|1|simmer|Mango chicken|Chicken thighs 1 lb; Green mango 1 cup; Onion 1 pcs; Thyme 1 tsp
DM|Dominica|Dominica|1|simmer|Dominica pumpkin soup|Pumpkin 3 cup; Coconut milk 0.5 cup; Onion 0.5 cup; Thyme 1 tsp; Dumpling 0.5 cup
DM|Dominica|Dominica|1|fry|Dominica fried jackfish|Jackfish 1 lb; Lime 1 pcs; Flour 0.5 cup; Thyme 1 tsp; Vegetable oil 0.5 cup
DM|Dominica|Dominica|1|fry|Dominica bakes|Flour 2 cup; Baking powder 1 tsp; Butter 1 tbsp; Vegetable oil 0.5 cup
DM|Dominica|Dominica|1|simmer|Dominica fish broth|Fish 1 lb; Green banana 2 pcs; Dumpling 1 cup; Onion 0.5 cup; Thyme 1 tsp
DM|Dominica|Dominica|1|simmer|Titiri accras|Titiri 0.5 cup; Flour 0.5 cup; Scallion 2 tbsp; Vegetable oil 0.5 cup
DO|Dominican Republic|Dominican|0|grill|La bandera|Rice 1 cup; Red beans 1 cup; Chicken thighs 0.5 lb; Salad greens 1 cup
DO|Dominican Republic|Dominican|1|boil|Mangu|Green plantain 3 cup; Onion 0.5 cup; Butter 2 tbsp; Vegetable oil 1 tbsp
DO|Dominican Republic|Dominican|1|simmer|Sancocho dominicano|Beef 0.5 lb; Chicken thighs 0.5 lb; Yuca 1 cup; Plantain 1 pcs; Corn 1 cup
DO|Dominican Republic|Dominican|1|fry|Chicharron de pollo|Chicken thighs 1 lb; Lime 2 pcs; Garlic 3 pcs; Oregano 1 tsp; Vegetable oil 0.5 cup
DO|Dominican Republic|Dominican|1|fry|Tostones dominicanos|Green plantain 2 cup; Vegetable oil 0.5 cup
DO|Dominican Republic|Dominican|1|simmer|Habichuelas guisadas|Red beans 2 cup; Squash 0.5 cup; Onion 0.5 cup; Tomato paste 1 tbsp
DO|Dominican Republic|Dominican|1|rice|Locrio de pollo|Chicken thighs 1 lb; Rice 1.5 cup; Tomato 0.5 cup; Onion 1 pcs; Olives 0.25 cup
DO|Dominican Republic|Dominican|1|fry|Pica pollo|Chicken thighs 1 lb; Flour 0.5 cup; Lime 1 pcs; Oregano 1 tsp; Vegetable oil 0.5 cup
DO|Dominican Republic|Dominican|1|bake|Pastelon|Ripe plantain 3 cup; Ground beef 0.5 lb; Cheese 0.5 cup; Egg 1 pcs
DO|Dominican Republic|Dominican|1|fry|Quipes|Bulgur 1 cup; Ground beef 0.5 lb; Flour 0.25 cup; Vegetable oil 0.5 cup
DO|Dominican Republic|Dominican|1|fry|Yaniqueques|Flour 2 cup; Baking powder 1 tsp; Butter 2 tbsp; Vegetable oil 0.5 cup
DO|Dominican Republic|Dominican|1|simmer|Pescado con coco|Fish 1 lb; Coconut milk 1 cup; Onion 0.5 cup; Bell pepper 0.5 cup; Lime 1 pcs
DO|Dominican Republic|Dominican|1|simmer|Mondongo dominicano|Beef tripe 1 lb; Yuca 1 cup; Plantain 1 pcs; Onion 1 pcs; Lime 1 pcs
DO|Dominican Republic|Dominican|1|rice|Moro de guandules|Rice 1.5 cup; Pigeon peas 1 cup; Coconut milk 0.5 cup; Onion 0.5 cup
DO|Dominican Republic|Dominican|1|rice|Moro de habichuelas|Rice 1.5 cup; Canned red beans 1 cup; Onion 0.5 cup; Bell pepper 0.25 cup; Oregano 0.5 tsp
EC|Ecuador|Ecuadorian|0|simmer|Encebollado|Tuna 1 lb; Yuca 1 cup; Onion 2 cup; Tomato 0.5 cup; Lime 2 pcs; Cilantro 2 tbsp
EC|Ecuador|Ecuadorian|1|fry|Llapingachos|Potato 3 cup; Cheese 0.5 cup; Onion 0.5 cup; Annatto 1 tsp; Vegetable oil 2 tbsp
EC|Ecuador|Ecuadorian|1|salad|Ceviche de camaron|Shrimp 1 lb; Lime 4 pcs; Tomato 0.5 cup; Onion 0.5 cup; Cilantro 2 tbsp
EC|Ecuador|Ecuadorian|1|bake|Hornado|Pork shoulder 2 lb; Beer 0.5 cup; Cumin 1 tsp; Garlic 4 pcs; Onion 1 pcs
EC|Ecuador|Ecuadorian|1|fry|Fritada|Pork shoulder 1 lb; Orange juice 0.5 cup; Cumin 1 tsp; Onion 1 pcs; Garlic 3 pcs
EC|Ecuador|Ecuadorian|1|simmer|Seco de pollo ecuatoriano|Chicken thighs 1 lb; Beer 0.5 cup; Cilantro 0.5 cup; Onion 1 pcs; Bell pepper 0.5 cup
EC|Ecuador|Ecuadorian|1|fry|Bolon de verde|Green plantain 2 cup; Cheese 0.5 cup; Vegetable oil 0.25 cup
EC|Ecuador|Ecuadorian|1|simmer|Fanesca|Cod 0.5 lb; Squash 1 cup; Corn 0.5 cup; Bean 0.5 cup; Pea 0.5 cup; Milk 1 cup
EC|Ecuador|Ecuadorian|1|simmer|Locro de papa|Potato 3 cup; Cheese 0.5 cup; Milk 0.5 cup; Avocado 1 pcs; Onion 0.5 cup
EC|Ecuador|Ecuadorian|1|grill|Churrasco ecuatoriano|Steak 1 lb; Rice 1 cup; Egg 2 pcs; Avocado 1 pcs; French fries 1 cup
EC|Ecuador|Ecuadorian|1|fry|Empanadas de viento|Flour 2 cup; Cheese 0.5 cup; Sugar 1 tbsp; Vegetable oil 0.5 cup
EC|Ecuador|Ecuadorian|1|simmer|Guatita|Beef tripe 1 lb; Potato 1 cup; Peanut 0.25 cup; Onion 1 pcs; Cumin 1 tsp
EC|Ecuador|Ecuadorian|1|rice|Arroz con menestra|Rice 1.5 cup; Lentils 1 cup; Plantain 1 pcs; Onion 0.5 cup
EC|Ecuador|Ecuadorian|1|simmer|Encocado de pescado|Fish 1 lb; Coconut milk 1 cup; Onion 0.5 cup; Bell pepper 0.5 cup; Lime 1 pcs
EC|Ecuador|Ecuadorian|1|fry|Tigrillo|Green plantain 2 cup; Egg 2 pcs; Cheese 0.5 cup; Onion 0.5 cup; Vegetable oil 1 tbsp
SV|El Salvador|Salvadoran|0|grill|Pupusa|Masa harina 2 cup; Refried beans 1 cup; Cheese 0.5 cup
SV|El Salvador|Salvadoran|1|fry|Yuca frita|Yuca 2 cup; Vegetable oil 0.5 cup; Curtido 1 cup
SV|El Salvador|Salvadoran|1|salad|Curtido|Cabbage 2 cup; Carrot 0.5 cup; Onion 0.5 cup; Vinegar 0.25 cup; Oregano 0.5 tsp
SV|El Salvador|Salvadoran|1|bake|Panes con pollo|Bread roll 4 pcs; Chicken 1 cup; Watercress 1 cup; Tomato 0.5 cup
SV|El Salvador|Salvadoran|1|steam|Salvadoran tamales|Masa harina 2 cup; Chicken 0.5 lb; Potato 0.5 cup; Olives 0.25 cup
SV|El Salvador|Salvadoran|1|simmer|Sopa de pata|Beef foot 1 lb; Corn 1 cup; Plantain 1 pcs; Cabbage 1 cup; Lime 1 pcs
SV|El Salvador|Salvadoran|1|fry|Nuegados|Yuca 1 cup; Egg 1 pcs; Sugar 0.5 cup; Vegetable oil 0.5 cup
SV|El Salvador|Salvadoran|1|fry|Platanos fritos salvadorenos|Ripe plantain 2 cup; Vegetable oil 0.25 cup; Crema 0.25 cup
SV|El Salvador|Salvadoran|1|simmer|Gallo en chicha|Chicken thighs 1 lb; Pineapple 1 cup; Raisins 0.25 cup; Onion 1 pcs; Panela 2 tbsp
SV|El Salvador|Salvadoran|1|grill|Riguas|Corn 2 cup; Cheese 0.25 cup; Milk 0.25 cup
SV|El Salvador|Salvadoran|1|simmer|Atol de elote|Corn 2 cup; Milk 1 cup; Sugar 2 tbsp; Cinnamon 0.5 tsp
SV|El Salvador|Salvadoran|1|fry|Empanadas de platano|Ripe plantain 2 cup; Refried beans 0.5 cup; Vegetable oil 0.25 cup
SV|El Salvador|Salvadoran|1|simmer|Sopa de res salvadorena|Beef 1 lb; Yuca 1 cup; Corn 1 cup; Cabbage 1 cup; Plantain 1 pcs
SV|El Salvador|Salvadoran|1|fry|Enchiladas salvadorenas|Corn tortilla 8 pcs; Ground beef 0.5 lb; Cabbage 1 cup; Egg 1 pcs; Vegetable oil 0.25 cup
SV|El Salvador|Salvadoran|1|sweet|Quesadilla salvadorena|Rice flour 1 cup; Cheese 0.5 cup; Sour cream 0.5 cup; Egg 2 pcs; Sugar 0.5 cup; Sesame seed 1 tbsp
GD|Grenada|Grenadian|0|simmer|Oil down|Breadfruit 2 cup; Coconut milk 1 cup; Salted meat 0.5 lb; Dumpling 1 cup; Turmeric 1 tsp; Callaloo leaves 1 cup
GD|Grenada|Grenadian|1|grill|Grenadian roti|Flour 2 cup; Curry chicken 1 cup; Potato 0.5 cup; Butter 2 tbsp
GD|Grenada|Grenadian|1|simmer|Grenadian callaloo|Callaloo leaves 3 cup; Okra 0.5 cup; Crab 0.5 cup; Coconut milk 0.5 cup; Onion 0.5 cup
GD|Grenada|Grenadian|1|fry|Grenadian bakes|Flour 2 cup; Baking powder 1 tsp; Sugar 1 tbsp; Vegetable oil 0.5 cup
GD|Grenada|Grenadian|1|fry|Bakes and saltfish|Flour 2 cup; Salt cod 0.5 lb; Onion 0.5 cup; Tomato 0.5 cup; Vegetable oil 0.5 cup
GD|Grenada|Grenadian|1|rice|Grenadian pelau|Chicken thighs 1 lb; Rice 1.5 cup; Pigeon peas 0.5 cup; Coconut milk 0.5 cup; Brown sugar 1 tbsp
GD|Grenada|Grenadian|1|simmer|Lambi|Conch 1 lb; Onion 1 pcs; Thyme 1 tsp; Coconut milk 0.5 cup; Lime 1 pcs
GD|Grenada|Grenadian|1|boil|Grenadian saltfish souse|Salt cod 0.5 lb; Lime 2 pcs; Onion 0.5 cup; Cucumber 0.5 cup; Scotch bonnet 1 pcs
GD|Grenada|Grenadian|1|grill|Roast breadfruit|Breadfruit 1 pcs; Butter 1 tbsp
GD|Grenada|Grenadian|1|simmer|Grenadian stewed chicken|Chicken thighs 1 lb; Onion 1 pcs; Thyme 1 tsp; Tomato 0.5 cup; Potato 1 cup
GD|Grenada|Grenadian|1|bake|Grenadian macaroni pie|Macaroni 2 cup; Cheese 1 cup; Milk 1 cup; Egg 1 pcs; Mustard 1 tsp
GD|Grenada|Grenadian|1|simmer|Grenadian fish broth|Fish 1 lb; Green banana 2 pcs; Dumpling 1 cup; Onion 0.5 cup; Thyme 1 tsp
GD|Grenada|Grenadian|1|simmer|Crab and callaloo|Crab 0.5 lb; Callaloo leaves 2 cup; Okra 0.5 cup; Coconut milk 0.5 cup; Onion 0.5 cup
GD|Grenada|Grenadian|1|sweet|Coconut drops|Coconut 2 cup; Ginger 1 tsp; Sugar 0.5 cup
GD|Grenada|Grenadian|1|simmer|Smoked herring and provision|Smoked herring 0.5 lb; Green banana 2 pcs; Breadfruit 1 cup; Onion 0.5 cup
GT|Guatemala|Guatemalan|0|simmer|Pepián|Chicken thighs 1 lb; Tomato 1 cup; Sesame seed 2 tbsp; Pumpkin seed 0.25 cup; Onion 1 pcs
GT|Guatemala|Guatemalan|1|simmer|Kakik|Turkey 1 lb; Tomato 1 cup; Cilantro 0.5 cup; Onion 1 pcs; Chili powder 1 tsp
GT|Guatemala|Guatemalan|1|fry|Rellenitos|Ripe plantain 2 cup; Refried black beans 0.5 cup; Sugar 1 tbsp; Vegetable oil 0.25 cup
GT|Guatemala|Guatemalan|1|steam|Tamales colorados|Masa harina 2 cup; Pork shoulder 0.5 lb; Tomato 0.5 cup; Chili powder 1 tbsp
GT|Guatemala|Guatemalan|1|simmer|Hilachas|Beef 1 lb; Tomato 1 cup; Potato 1 cup; Guajillo 1 tbsp; Onion 1 pcs
GT|Guatemala|Guatemalan|1|simmer|Jocon|Chicken thighs 1 lb; Tomatillo 1 cup; Cilantro 0.5 cup; Pumpkin seed 0.25 cup; Onion 0.5 cup
GT|Guatemala|Guatemalan|1|fry|Guatemalan enchiladas|Corn tortilla 8 pcs; Ground beef 0.5 lb; Beet 0.5 cup; Cabbage 1 cup; Vegetable oil 2 tbsp
GT|Guatemala|Guatemalan|1|simmer|Guatemalan chiles rellenos|Poblano 4 pcs; Ground pork 0.5 lb; Tomato 0.5 cup; Vegetable oil 2 tbsp
GT|Guatemala|Guatemalan|1|simmer|Platanos en mole|Ripe plantain 2 cup; Chocolate 1 oz; Sesame seed 1 tbsp; Sugar 1 tbsp
GT|Guatemala|Guatemalan|1|simmer|Subanik|Beef 0.5 lb; Pork 0.5 lb; Tomato 1 cup; Chili powder 1 tbsp; Onion 1 pcs
GT|Guatemala|Guatemalan|1|fry|Guatemalan tostadas|Corn tortilla 8 pcs; Refried beans 1 cup; Guacamole 0.5 cup; Cheese 0.25 cup
GT|Guatemala|Guatemalan|1|simmer|Guatemalan atol|Corn 2 cup; Milk 1 cup; Cinnamon 0.5 tsp; Sugar 2 tbsp
GT|Guatemala|Guatemalan|1|steam|Chuchitos|Masa harina 1.5 cup; Pork shoulder 0.5 lb; Tomato 0.5 cup
GT|Guatemala|Guatemalan|1|simmer|Revolcado|Pork 1 lb; Tomato 1 cup; Mint 1 tbsp; Onion 1 pcs; Corn tortilla 1 cup
GT|Guatemala|Guatemalan|1|simmer|Caldo de res guatemalteco|Beef 1 lb; Chayote 1 cup; Corn 1 cup; Carrot 0.5 cup; Potato 1 cup
GY|Guyana|Guyanese|0|simmer|Pepperpot|Cow heel 1 lb; Cassareep 0.25 cup; Cinnamon 1 tsp; Beef 0.5 lb; Scotch bonnet 1 pcs
GY|Guyana|Guyanese|1|rice|Cook-up rice|Rice 1.5 cup; Black eyed peas 0.5 cup; Coconut milk 0.5 cup; Chicken thighs 0.5 lb; Thyme 1 tsp
GY|Guyana|Guyanese|1|grill|Guyanese roti|Flour 2 cup; Curry chicken 1 cup; Potato 0.5 cup; Butter 2 tbsp
GY|Guyana|Guyanese|1|boil|Metemgee|Coconut milk 1 cup; Yam 1 cup; Plantain 1 pcs; Dumpling 1 cup; Fish 0.5 lb
GY|Guyana|Guyanese|1|fry|Pholourie|Split pea flour 1 cup; Flour 0.5 cup; Curry powder 1 tsp; Vegetable oil 0.5 cup
GY|Guyana|Guyanese|1|simmer|Garlic pork|Pork shoulder 1 lb; Garlic 6 pcs; Thyme 1 tsp; Vinegar 0.25 cup
GY|Guyana|Guyanese|1|stir|Guyanese chow mein|Noodle 2 cup; Chicken 0.5 lb; Cabbage 1 cup; Soy sauce 1 tbsp; Vegetable oil 1 tbsp
GY|Guyana|Guyanese|1|fry|Guyanese bake and saltfish|Flour 2 cup; Salt cod 0.5 lb; Onion 0.5 cup; Vegetable oil 0.5 cup
GY|Guyana|Guyanese|1|sweet|Pine tart|Flour 1.5 cup; Pineapple 1 cup; Sugar 0.25 cup; Butter 3 tbsp
GY|Guyana|Guyanese|1|sweet|Guyanese black cake|Flour 1 cup; Dried fruit 1 cup; Butter 0.5 cup; Rum 2 tbsp; Egg 2 pcs; Sugar 0.5 cup
GY|Guyana|Guyanese|1|simmer|Guyanese dhal|Yellow split peas 1 cup; Garlic 2 pcs; Cumin 1 tsp; Onion 0.5 cup
GY|Guyana|Guyanese|1|simmer|Guyanese curry chicken|Chicken thighs 1 lb; Curry powder 1 tbsp; Potato 1 cup; Onion 1 pcs; Coconut milk 0.5 cup
GY|Guyana|Guyanese|1|fry|Guyanese fry fish|Fish 1 lb; Lime 1 pcs; Flour 0.5 cup; Thyme 1 tsp; Vegetable oil 0.5 cup
GY|Guyana|Guyanese|1|bake|Cassava pone|Cassava 2 cup; Coconut 1 cup; Sugar 0.25 cup; Ginger 1 tsp; Butter 2 tbsp
GY|Guyana|Guyanese|1|fry|Egg ball|Potato 1 cup; Egg 2 pcs; Salt cod 0.25 lb; Flour 0.25 cup; Vegetable oil 0.5 cup
HN|Honduras|Honduran|0|grill|Baleada|Flour tortilla 4 pcs; Refried beans 1 cup; Cheese 0.5 cup; Crema 0.25 cup
HN|Honduras|Honduran|1|grill|Honduran carne asada|Steak 1 lb; Lime 2 pcs; Garlic 2 pcs; Cumin 1 tsp
HN|Honduras|Honduran|1|fry|Tajadas|Green plantain 2 cup; Vegetable oil 0.5 cup; Cabbage 1 cup
HN|Honduras|Honduran|1|simmer|Sopa de caracol|Conch 1 lb; Coconut milk 1 cup; Yuca 1 cup; Onion 0.5 cup; Cilantro 2 tbsp
HN|Honduras|Honduran|1|grill|Pollo con tajadas|Chicken thighs 1 lb; Green plantain 2 cup; Cabbage 1 cup; Vegetable oil 0.25 cup
HN|Honduras|Honduran|1|fry|Honduran enchiladas|Corn tortilla 8 pcs; Ground beef 0.5 lb; Cabbage 1 cup; Cheese 0.25 cup; Vegetable oil 2 tbsp
HN|Honduras|Honduran|1|steam|Honduran tamales|Masa harina 2 cup; Pork shoulder 0.5 lb; Potato 0.5 cup; Rice 0.25 cup
HN|Honduras|Honduran|1|rice|Casamiento|Rice 1.5 cup; Black beans 1 cup; Onion 0.5 cup; Bell pepper 0.25 cup
HN|Honduras|Honduran|1|fry|Yuca con chicharron|Yuca 2 cup; Pork crackling 0.5 cup; Cabbage 1 cup; Lime 1 pcs
HN|Honduras|Honduran|1|simmer|Anafre|Refried beans 2 cup; Cheese 0.5 cup; Chorizo 0.25 lb
HN|Honduras|Honduran|1|simmer|Tapado|Fish 1 lb; Coconut milk 1 cup; Plantain 1 pcs; Yuca 1 cup; Onion 0.5 cup
HN|Honduras|Honduran|1|fry|Torrejas|Bread 4 pcs; Egg 2 pcs; Milk 0.5 cup; Cinnamon 0.5 tsp; Sugar 2 tbsp; Vegetable oil 2 tbsp
HN|Honduras|Honduran|1|salad|Chimol|Tomato 1 cup; Onion 0.5 cup; Cilantro 2 tbsp; Lime 1 pcs
HN|Honduras|Honduran|1|sweet|Rosquillas|Cornmeal 1 cup; Cheese 0.5 cup; Sugar 2 tbsp; Butter 2 tbsp
HN|Honduras|Honduran|1|steam|Montucas|Corn 2 cup; Pork shoulder 0.25 lb; Milk 0.25 cup
JM|Jamaica|Jamaican|0|grill|Jerk chicken|Chicken thighs 1 lb; Allspice 1 tbsp; Scotch bonnet 1 pcs; Thyme 1 tsp; Scallion 0.25 cup; Soy sauce 1 tbsp
JM|Jamaica|Jamaican|1|simmer|Ackee and saltfish|Ackee 2 cup; Salt cod 0.5 lb; Onion 0.5 cup; Tomato 0.5 cup; Scotch bonnet 1 pcs; Vegetable oil 1 tbsp
JM|Jamaica|Jamaican|1|rice|Jamaican rice and peas|Rice 1.5 cup; Canned kidney beans 1 cup; Coconut milk 1 cup; Thyme 1 tsp; Scallion 2 tbsp
JM|Jamaica|Jamaican|1|simmer|Curry goat|Goat 1 lb; Curry powder 1 tbsp; Potato 1 cup; Onion 1 pcs; Scotch bonnet 1 pcs
JM|Jamaica|Jamaican|1|simmer|Brown stew chicken|Chicken thighs 1 lb; Onion 1 pcs; Bell pepper 0.5 cup; Tomato 0.5 cup; Thyme 1 tsp; Vegetable oil 1 tbsp
JM|Jamaica|Jamaican|1|fry|Festival|Flour 1 cup; Cornmeal 0.5 cup; Sugar 1 tbsp; Vegetable oil 0.5 cup
JM|Jamaica|Jamaican|1|bake|Jamaican patty|Flour 2 cup; Ground beef 0.5 lb; Curry powder 1 tsp; Thyme 1 tsp; Butter 4 tbsp
JM|Jamaica|Jamaican|1|fry|Escovitch fish|Fish 1 lb; Vinegar 0.5 cup; Carrot 1 cup; Onion 1 cup; Bell pepper 0.5 cup; Vegetable oil 0.25 cup
JM|Jamaica|Jamaican|1|simmer|Jamaican oxtail|Oxtail 1.5 lb; Butter beans 1 cup; Thyme 1 tsp; Onion 1 pcs; Scallion 2 tbsp
JM|Jamaica|Jamaican|1|simmer|Jamaican callaloo|Callaloo 4 cup; Onion 0.5 cup; Thyme 1 tsp; Tomato 0.5 cup; Vegetable oil 1 tbsp
JM|Jamaica|Jamaican|1|fry|Bammy|Cassava 2 cup; Vegetable oil 2 tbsp
JM|Jamaica|Jamaican|1|simmer|Mannish water|Goat head 1 lb; Green banana 2 pcs; Dumpling 1 cup; Yam 1 cup; Thyme 1 tsp
JM|Jamaica|Jamaican|1|simmer|Run down|Mackerel 0.5 lb; Coconut milk 1 cup; Onion 0.5 cup; Tomato 0.5 cup; Thyme 1 tsp
JM|Jamaica|Jamaican|1|fry|Stamp and go|Salt cod 0.5 lb; Flour 1 cup; Scallion 2 tbsp; Scotch bonnet 1 pcs; Vegetable oil 0.5 cup
JM|Jamaica|Jamaican|1|sweet|Gizzada|Flour 1 cup; Coconut 1 cup; Brown sugar 0.5 cup; Ginger 0.5 tsp; Butter 2 tbsp
NI|Nicaragua|Nicaraguan|1|steam|Nacatamal|Masa harina 2 cup; Pork shoulder 0.5 lb; Rice 0.5 cup; Potato 0.5 cup; Olive 0.25 cup
NI|Nicaragua|Nicaraguan|1|boil|Vigoron|Yuca 2 cup; Cabbage 2 cup; Pork crackling 0.5 cup; Tomato 0.5 cup
NI|Nicaragua|Nicaraguan|1|simmer|Indio viejo|Cornmeal 1 cup; Beef 0.5 lb; Onion 1 pcs; Mint 1 tbsp; Orange juice 0.25 cup
NI|Nicaragua|Nicaraguan|1|grill|Quesillo|Corn tortilla 4 pcs; Cheese 0.5 cup; Cream 0.25 cup; Onion 0.5 cup
NI|Nicaragua|Nicaraguan|1|steam|Baho|Beef 1 lb; Yuca 1 cup; Plantain 1 pcs; Onion 1 cup
NI|Nicaragua|Nicaraguan|1|simmer|Sopa de mondongo|Beef tripe 1 lb; Yuca 1 cup; Cabbage 1 cup; Onion 1 pcs; Lime 1 pcs
NI|Nicaragua|Nicaraguan|1|grill|Nicaraguan carne asada|Steak 1 lb; Chimichurri 0.25 cup; Lime 1 pcs
NI|Nicaragua|Nicaraguan|1|fry|Nicaraguan tajadas|Green plantain 2 cup; Cabbage 1 cup; Cheese 0.25 cup; Vegetable oil 0.5 cup
NI|Nicaragua|Nicaraguan|1|sweet|Nicaraguan tres leches|Flour 1 cup; Egg 3 pcs; Milk 1 cup; Evaporated milk 0.5 cup; Sweetened condensed milk 0.5 cup; Sugar 0.5 cup
NI|Nicaragua|Nicaraguan|1|rice|Arroz a la valenciana|Rice 1.5 cup; Chicken thighs 0.5 lb; Pea 0.5 cup; Bell pepper 0.5 cup; Onion 1 pcs
NI|Nicaragua|Nicaraguan|1|boil|Chancho con yuca|Pork shoulder 1 lb; Yuca 2 cup; Onion 0.5 cup; Lime 1 pcs
NI|Nicaragua|Nicaraguan|1|grill|Guirilas|Corn 2 cup; Cheese 0.25 cup; Milk 0.25 cup
NI|Nicaragua|Nicaraguan|1|fry|Nicaraguan enchiladas|Corn tortilla 8 pcs; Ground beef 0.5 lb; Cabbage 1 cup; Vegetable oil 2 tbsp
NI|Nicaragua|Nicaraguan|1|simmer|Rondon|Fish 1 lb; Coconut milk 1 cup; Yam 1 cup; Dumpling 1 cup; Onion 0.5 cup
NI|Nicaragua|Nicaraguan|1|grill|Caballo bayo|Corn tortilla 8 pcs; Beef 0.5 lb; Cabbage 1 cup; Cheese 0.25 cup; Avocado 1 pcs
PA|Panama|Panamanian|0|simmer|Sancocho|Chicken thighs 1 lb; Yuca 1 cup; Corn 1 cup; Onion 1 pcs; Cilantro 2 tbsp
PA|Panama|Panamanian|1|fry|Carimañolas|Yuca 2 cup; Ground beef 0.5 lb; Vegetable oil 0.5 cup
PA|Panama|Panamanian|1|steam|Panamanian tamales|Masa harina 2 cup; Chicken 0.5 lb; Bell pepper 0.25 cup; Olive 0.25 cup
PA|Panama|Panamanian|1|rice|Arroz con pollo panameño|Chicken thighs 1 lb; Rice 1.5 cup; Pea 0.5 cup; Onion 1 pcs; Cilantro 2 tbsp
PA|Panama|Panamanian|1|salad|Panamanian ceviche|Corvina 1 lb; Lime 4 pcs; Onion 0.5 cup; Cilantro 2 tbsp; Bell pepper 0.25 cup
PA|Panama|Panamanian|1|fry|Panamanian patacones|Green plantain 2 cup; Vegetable oil 0.5 cup
PA|Panama|Panamanian|1|fry|Hojaldres|Flour 2 cup; Sugar 1 tbsp; Vegetable oil 0.5 cup; Milk 0.25 cup
PA|Panama|Panamanian|1|grill|Panamanian corn tortillas|Corn 2 cup; Cheese 0.25 cup
PA|Panama|Panamanian|1|simmer|Ropa vieja panameña|Flank steak 1 lb; Tomato 1 cup; Bell pepper 0.5 cup; Onion 1 pcs
PA|Panama|Panamanian|1|rice|Arroz con guandu|Rice 1.5 cup; Pigeon peas 1 cup; Coconut milk 0.5 cup; Onion 0.5 cup
PA|Panama|Panamanian|1|boil|Panamanian souse|Pork trotter 1 lb; Lime 2 pcs; Onion 1 cup; Cucumber 0.5 cup
PA|Panama|Panamanian|1|steam|Bollo|Corn 2 cup; Butter 1 tbsp
PA|Panama|Panamanian|1|simmer|Platanos en tentacion|Ripe plantain 2 cup; Brown sugar 2 tbsp; Cinnamon 0.5 tsp; Butter 1 tbsp
PA|Panama|Panamanian|1|bake|Corvina al horno|Corvina 1 lb; Onion 0.5 cup; Bell pepper 0.5 cup; Lime 1 pcs; Olive oil 1 tbsp
PA|Panama|Panamanian|1|simmer|Guacho de mariscos|Rice 1 cup; Shrimp 0.5 lb; Clam 0.5 lb; Onion 0.5 cup; Cilantro 2 tbsp
PY|Paraguay|Paraguayan|0|bake|Sopa paraguaya|Cornmeal 1 cup; Cheese 1 cup; Onion 1 cup; Milk 1 cup; Egg 3 pcs
PY|Paraguay|Paraguayan|1|bake|Chipa|Cassava starch 2 cup; Cheese 1 cup; Egg 2 pcs; Milk 0.5 cup; Anise 0.5 tsp
PY|Paraguay|Paraguayan|1|simmer|So'o yosopy|Ground beef 0.5 lb; Cornmeal 0.25 cup; Onion 0.5 cup; Bell pepper 0.5 cup
PY|Paraguay|Paraguayan|1|fry|Mbeju|Cassava starch 1 cup; Cheese 0.5 cup; Butter 2 tbsp; Milk 0.25 cup
PY|Paraguay|Paraguayan|1|bake|Chipa guasu|Corn 2 cup; Cheese 1 cup; Onion 0.5 cup; Egg 2 pcs; Milk 0.5 cup
PY|Paraguay|Paraguayan|1|simmer|Vori vori|Cornmeal 0.5 cup; Cheese 0.5 cup; Chicken thighs 0.5 lb; Onion 0.5 cup
PY|Paraguay|Paraguayan|1|simmer|Soyo|Ground beef 0.5 lb; Rice 0.25 cup; Onion 0.5 cup; Tomato 0.5 cup
PY|Paraguay|Paraguayan|1|fry|Payagua mascada|Cassava 2 cup; Ground beef 0.5 lb; Onion 0.25 cup; Vegetable oil 0.5 cup
PY|Paraguay|Paraguayan|1|bake|Chipa so'o|Cassava starch 2 cup; Ground beef 0.5 lb; Cheese 0.5 cup; Egg 1 pcs
PY|Paraguay|Paraguayan|1|simmer|Mbaipy|Corn 2 cup; Cheese 0.5 cup; Milk 0.5 cup; Onion 0.25 cup
PY|Paraguay|Paraguayan|1|simmer|Locro paraguayo|Corn 1 cup; White beans 1 cup; Beef 0.5 lb; Squash 1 cup; Onion 1 pcs
PY|Paraguay|Paraguayan|1|grill|Asado paraguayo|Short rib 2 lb; Chimichurri 0.25 cup
PY|Paraguay|Paraguayan|1|simmer|Kiveve|Squash 3 cup; Cheese 0.5 cup; Milk 0.5 cup; Cornmeal 0.25 cup
PY|Paraguay|Paraguayan|1|fry|Pastel mandio|Cassava 2 cup; Ground beef 0.5 lb; Vegetable oil 0.5 cup
PY|Paraguay|Paraguayan|1|sweet|Dulce de mamon|Papaya 3 cup; Sugar 1 cup; Cinnamon 0.5 tsp
KN|Saint Kitts and Nevis|Kittitian|0|simmer|Goat water|Goat 1 lb; Breadfruit 1 cup; Dumpling 1 cup; Onion 1 pcs; Thyme 1 tsp; Clove 0.25 tsp
KN|Saint Kitts and Nevis|Kittitian|1|simmer|Kittitian stewed saltfish|Salt cod 0.5 lb; Tomato 0.5 cup; Onion 0.5 cup; Bell pepper 0.5 cup; Vegetable oil 1 tbsp
KN|Saint Kitts and Nevis|Kittitian|1|rice|Kittitian rice and peas|Pigeon peas 1 cup; Rice 1.5 cup; Coconut milk 0.5 cup; Onion 0.5 cup; Thyme 1 tsp
KN|Saint Kitts and Nevis|Kittitian|1|fry|Kittitian johnny cakes|Flour 2 cup; Baking powder 1 tsp; Butter 1 tbsp; Vegetable oil 0.5 cup
KN|Saint Kitts and Nevis|Kittitian|1|simmer|Conch water|Conch 1 lb; Dumpling 1 cup; Onion 1 pcs; Thyme 1 tsp; Lime 1 pcs
KN|Saint Kitts and Nevis|Kittitian|1|fry|Kittitian blood pudding|Rice 1 cup; Blood sausage 0.5 lb; Thyme 1 tsp; Onion 0.25 cup
KN|Saint Kitts and Nevis|Kittitian|1|fry|Kittitian fried plantain|Ripe plantain 2 cup; Vegetable oil 0.25 cup
KN|Saint Kitts and Nevis|Kittitian|1|boil|Kittitian breadfruit|Breadfruit 2 cup; Butter 1 tbsp
KN|Saint Kitts and Nevis|Kittitian|1|boil|Kittitian coconut dumplings|Flour 1 cup; Coconut milk 0.5 cup; Sugar 1 tsp
KN|Saint Kitts and Nevis|Kittitian|1|rice|Kittitian pelau|Chicken thighs 1 lb; Rice 1.5 cup; Pigeon peas 0.5 cup; Coconut milk 0.5 cup; Brown sugar 1 tbsp
KN|Saint Kitts and Nevis|Kittitian|1|simmer|Kittitian fish broth|Fish 1 lb; Green banana 2 pcs; Dumpling 1 cup; Onion 0.5 cup; Thyme 1 tsp
KN|Saint Kitts and Nevis|Kittitian|1|bake|Kittitian sweet potato pudding|Sweet potato 2 cup; Coconut milk 1 cup; Flour 0.25 cup; Sugar 0.25 cup; Ginger 1 tsp
KN|Saint Kitts and Nevis|Kittitian|1|rice|Kittitian crab and rice|Crab meat 1 cup; Rice 1.5 cup; Onion 0.5 cup; Thyme 1 tsp
KN|Saint Kitts and Nevis|Kittitian|1|rice|Kittitian seasoned rice|Rice 1.5 cup; Salt beef 0.25 lb; Onion 0.5 cup; Thyme 1 tsp; Tomato 0.5 cup
KN|Saint Kitts and Nevis|Kittitian|1|bake|Kittitian macaroni pie|Macaroni 2 cup; Cheese 1 cup; Milk 1 cup; Egg 1 pcs; Mustard 1 tsp
LC|Saint Lucia|Saint Lucian|0|boil|Green fig and saltfish|Green banana 4 pcs; Salt cod 0.5 lb; Onion 0.5 cup; Bell pepper 0.5 cup; Vegetable oil 1 tbsp
LC|Saint Lucia|Saint Lucian|1|simmer|Saint Lucian bouyon|Beef 0.5 lb; Green banana 2 pcs; Dumpling 1 cup; Yam 1 cup; Thyme 1 tsp
LC|Saint Lucia|Saint Lucian|1|fry|Saint Lucian accra|Salt cod 0.5 lb; Flour 1 cup; Scallion 2 tbsp; Vegetable oil 0.5 cup
LC|Saint Lucia|Saint Lucian|1|simmer|Saint Lucian lambi|Conch 1 lb; Onion 1 pcs; Thyme 1 tsp; Lime 1 pcs; Coconut milk 0.5 cup
LC|Saint Lucia|Saint Lucian|1|simmer|Saint Lucian cocoa tea|Cocoa stick 2 pcs; Milk 2 cup; Cinnamon 0.5 tsp; Nutmeg 0.25 tsp; Sugar 1 tbsp
LC|Saint Lucia|Saint Lucian|1|simmer|Saint Lucian callaloo|Callaloo leaves 3 cup; Okra 0.5 cup; Crab 0.5 cup; Coconut milk 0.5 cup
LC|Saint Lucia|Saint Lucian|1|fry|Saint Lucian fried bakes|Flour 2 cup; Baking powder 1 tsp; Vegetable oil 0.5 cup
LC|Saint Lucia|Saint Lucian|1|rice|Saint Lucian pelau|Chicken thighs 1 lb; Rice 1.5 cup; Pigeon peas 0.5 cup; Coconut milk 0.5 cup; Brown sugar 1 tbsp
LC|Saint Lucia|Saint Lucian|1|bake|Saint Lucian crab backs|Crab meat 1 cup; Breadcrumb 0.5 cup; Onion 0.25 cup; Thyme 1 tsp; Butter 1 tbsp
LC|Saint Lucia|Saint Lucian|1|grill|Saint Lucian roast breadfruit|Breadfruit 1 pcs; Butter 1 tbsp
LC|Saint Lucia|Saint Lucian|1|simmer|Smoked herring breakfast|Smoked herring 0.5 lb; Onion 0.5 cup; Tomato 0.5 cup; Vegetable oil 1 tbsp
LC|Saint Lucia|Saint Lucian|1|bake|Saint Lucian macaroni pie|Macaroni 2 cup; Cheese 1 cup; Milk 1 cup; Egg 1 pcs
LC|Saint Lucia|Saint Lucian|1|simmer|Saint Lucian fish broth|Fish 1 lb; Green banana 2 pcs; Dumpling 1 cup; Onion 0.5 cup; Thyme 1 tsp
LC|Saint Lucia|Saint Lucian|1|fry|Saint Lucian johnny cakes|Flour 2 cup; Baking powder 1 tsp; Butter 1 tbsp; Vegetable oil 0.5 cup
LC|Saint Lucia|Saint Lucian|1|boil|Saint Lucian provision|Yam 1 cup; Dasheen 1 cup; Green banana 2 pcs; Dumpling 1 cup
VC|Saint Vincent and the Grenadines|Vincentian|0|grill|Roasted breadfruit|Breadfruit 1 pcs; Butter 1 tbsp
VC|Saint Vincent and the Grenadines|Vincentian|1|fry|Fried jackfish|Jackfish 1 lb; Lime 1 pcs; Flour 0.5 cup; Thyme 1 tsp; Vegetable oil 0.5 cup
VC|Saint Vincent and the Grenadines|Vincentian|1|salad|Buljol|Salt cod 0.5 lb; Tomato 0.5 cup; Onion 0.5 cup; Bell pepper 0.5 cup; Olive oil 1 tbsp
VC|Saint Vincent and the Grenadines|Vincentian|1|grill|Breadfruit and jackfish|Breadfruit 1 pcs; Jackfish 1 lb; Lime 1 pcs; Vegetable oil 1 tbsp
VC|Saint Vincent and the Grenadines|Vincentian|1|simmer|Vincentian callaloo|Callaloo leaves 3 cup; Okra 0.5 cup; Coconut milk 0.5 cup; Crab 0.25 cup
VC|Saint Vincent and the Grenadines|Vincentian|1|simmer|Arrowroot porridge|Arrowroot starch 0.25 cup; Milk 2 cup; Cinnamon 0.5 tsp; Sugar 1 tbsp; Nutmeg 0.25 tsp
VC|Saint Vincent and the Grenadines|Vincentian|1|boil|Vincentian dumplings|Flour 1 cup; Water 0.5 cup
VC|Saint Vincent and the Grenadines|Vincentian|1|simmer|Vincentian saltfish|Salt cod 0.5 lb; Tomato 0.5 cup; Onion 0.5 cup; Bell pepper 0.5 cup; Vegetable oil 1 tbsp
VC|Saint Vincent and the Grenadines|Vincentian|1|rice|Vincentian pelau|Chicken thighs 1 lb; Rice 1.5 cup; Pigeon peas 0.5 cup; Coconut milk 0.5 cup; Brown sugar 1 tbsp
VC|Saint Vincent and the Grenadines|Vincentian|1|fry|Vincentian bakes|Flour 2 cup; Baking powder 1 tsp; Vegetable oil 0.5 cup
VC|Saint Vincent and the Grenadines|Vincentian|1|boil|Vincentian coconut dumplings|Flour 1 cup; Coconut milk 0.5 cup
VC|Saint Vincent and the Grenadines|Vincentian|1|simmer|Vincentian stewed chicken|Chicken thighs 1 lb; Onion 1 pcs; Thyme 1 tsp; Tomato 0.5 cup; Potato 1 cup
VC|Saint Vincent and the Grenadines|Vincentian|1|fry|Vincentian fried plantain|Ripe plantain 2 cup; Vegetable oil 0.25 cup
VC|Saint Vincent and the Grenadines|Vincentian|1|simmer|Vincentian fish broth|Fish 1 lb; Green banana 2 pcs; Dumpling 1 cup; Onion 0.5 cup
VC|Saint Vincent and the Grenadines|Vincentian|1|boil|Vincentian conch souse|Conch 0.5 lb; Lime 2 pcs; Onion 0.5 cup; Cucumber 0.5 cup; Scotch bonnet 1 pcs
SR|Suriname|Surinamese|0|bake|Pom|Pomtajer 3 cup; Chicken thighs 0.5 lb; Orange juice 0.25 cup; Sugar 1 tbsp; Butter 2 tbsp
SR|Suriname|Surinamese|1|grill|Surinamese roti|Flour 2 cup; Curry chicken 1 cup; Potato 0.5 cup; Butter 2 tbsp
SR|Suriname|Surinamese|1|simmer|Bakkeljauw|Salt cod 0.5 lb; Tomato 1 cup; Onion 1 pcs; Bell pepper 0.5 cup
SR|Suriname|Surinamese|1|rice|Moksi alesi|Rice 1.5 cup; Salt beef 0.25 lb; Yellow split peas 0.5 cup; Onion 0.5 cup
SR|Suriname|Surinamese|1|simmer|Saoto soup|Chicken thighs 1 lb; Bean sprouts 1 cup; Rice 1 cup; Celery 0.25 cup; Lime 1 pcs
SR|Suriname|Surinamese|1|fry|Bara|Split pea flour 1 cup; Flour 0.5 cup; Vegetable oil 0.5 cup; Cumin 1 tsp
SR|Suriname|Surinamese|1|boil|Heri heri|Sweet potato 1 cup; Plantain 1 pcs; Cassava 1 cup; Salt cod 0.5 lb; Egg 2 pcs
SR|Suriname|Surinamese|1|simmer|Pinda soep|Peanut butter 0.5 cup; Chicken thighs 0.5 lb; Tomato 0.5 cup; Onion 0.5 cup
SR|Suriname|Surinamese|1|fry|Teloh|Plantain 2 cup; Vegetable oil 0.5 cup
SR|Suriname|Surinamese|1|simmer|Surinamese brown beans|Brown beans 2 cup; Salt beef 0.25 lb; Onion 0.5 cup; Tomato 0.5 cup
SR|Suriname|Surinamese|1|stir|Kousenband|Long beans 2 cup; Salt cod 0.25 lb; Onion 0.5 cup; Tomato 0.5 cup; Vegetable oil 1 tbsp
SR|Suriname|Surinamese|1|bake|Surinamese pastei|Chicken thighs 0.5 lb; Flour 1.5 cup; Pea 0.5 cup; Butter 4 tbsp; Egg 1 pcs
SR|Suriname|Surinamese|1|stir|Bami|Noodle 2 cup; Chicken 0.5 lb; Cabbage 1 cup; Soy sauce 1 tbsp; Vegetable oil 1 tbsp
SR|Suriname|Surinamese|1|stir|Surinamese nasi|Cooked rice 3 cup; Chicken 0.5 lb; Egg 1 pcs; Soy sauce 1 tbsp; Vegetable oil 1 tbsp
SR|Suriname|Surinamese|1|simmer|Pom soup|Pomtajer 1 cup; Chicken thighs 0.5 lb; Onion 0.5 cup; Celery 0.25 cup
TT|Trinidad and Tobago|Trinidadian|0|fry|Doubles|Flour 2 cup; Channa 1 cup; Cumin 1 tsp; Curry powder 1 tsp; Vegetable oil 0.5 cup
TT|Trinidad and Tobago|Trinidadian|1|rice|Trinidadian pelau|Chicken thighs 1 lb; Rice 1.5 cup; Pigeon peas 0.5 cup; Coconut milk 0.5 cup; Brown sugar 1 tbsp
TT|Trinidad and Tobago|Trinidadian|1|simmer|Trinidadian callaloo|Callaloo leaves 3 cup; Okra 1 cup; Crab 0.5 cup; Coconut milk 0.5 cup; Onion 0.5 cup
TT|Trinidad and Tobago|Trinidadian|1|grill|Trinidadian roti|Flour 2 cup; Curry chicken 1 cup; Potato 0.5 cup; Butter 2 tbsp
TT|Trinidad and Tobago|Trinidadian|1|fry|Bake and shark|Flour 2 cup; Shark 1 lb; Lime 1 pcs; Vegetable oil 0.5 cup; Shadow beni 2 tbsp
TT|Trinidad and Tobago|Trinidadian|1|simmer|Crab and dumpling|Crab 1 lb; Flour 1 cup; Coconut milk 0.5 cup; Onion 0.5 cup; Thyme 1 tsp
TT|Trinidad and Tobago|Trinidadian|1|bake|Trinidadian macaroni pie|Macaroni 2 cup; Cheese 1 cup; Milk 1 cup; Egg 2 pcs; Mustard 1 tsp
TT|Trinidad and Tobago|Trinidadian|1|simmer|Trinidadian curry goat|Goat 1 lb; Curry powder 1 tbsp; Potato 1 cup; Onion 1 pcs; Coconut milk 0.5 cup
TT|Trinidad and Tobago|Trinidadian|1|fry|Pholourie and tamarind|Split pea flour 1 cup; Flour 0.5 cup; Tamarind 2 tbsp; Vegetable oil 0.5 cup
TT|Trinidad and Tobago|Trinidadian|1|fry|Aloo pie|Potato 2 cup; Flour 1 cup; Cumin 1 tsp; Vegetable oil 0.5 cup
TT|Trinidad and Tobago|Trinidadian|1|simmer|Trinidadian corn soup|Corn 2 cup; Split peas 0.5 cup; Dumpling 0.5 cup; Coconut milk 0.5 cup
TT|Trinidad and Tobago|Trinidadian|1|simmer|Trinidadian oil down|Breadfruit 2 cup; Coconut milk 1 cup; Salted pigtail 0.25 lb; Dumpling 1 cup; Callaloo leaves 1 cup
TT|Trinidad and Tobago|Trinidadian|1|simmer|Trinidadian stew chicken|Chicken thighs 1 lb; Brown sugar 1 tbsp; Onion 1 pcs; Tomato 0.5 cup; Thyme 1 tsp
TT|Trinidad and Tobago|Trinidadian|1|simmer|Trinidadian coo coo|Cornmeal 1 cup; Okra 0.5 cup; Butter 1 tbsp
TT|Trinidad and Tobago|Trinidadian|1|fry|Trinidadian accra|Salt cod 0.5 lb; Flour 1 cup; Scallion 2 tbsp; Vegetable oil 0.5 cup
UY|Uruguay|Uruguayan|0|grill|Chivito|Steak 1 lb; Bread roll 4 pcs; Ham 0.25 lb; Cheese 0.5 cup; Egg 2 pcs; Olive 0.25 cup
UY|Uruguay|Uruguayan|1|grill|Uruguayan asado|Short rib 2 lb; Chimichurri 0.25 cup
UY|Uruguay|Uruguayan|1|bake|Uruguayan empanadas|Flour 2 cup; Ground beef 0.5 lb; Onion 1 cup; Olive 0.25 cup; Cumin 1 tsp
UY|Uruguay|Uruguayan|1|fry|Uruguayan milanesa|Beef 1 lb; Breadcrumb 1 cup; Egg 2 pcs; Vegetable oil 0.5 cup
UY|Uruguay|Uruguayan|1|grill|Uruguayan choripan|Sausage 1 lb; Baguette 2 pcs; Chimichurri 0.25 cup
UY|Uruguay|Uruguayan|1|sweet|Pasta frola|Flour 2 cup; Quince paste 1 cup; Butter 0.5 cup; Egg 1 pcs; Sugar 0.25 cup
UY|Uruguay|Uruguayan|1|sweet|Dulce de leche pancakes|Flour 1 cup; Milk 1 cup; Egg 2 pcs; Dulce de leche 0.5 cup
UY|Uruguay|Uruguayan|1|fry|Revuelto de papas|Potato 2 cup; Egg 3 pcs; Onion 0.5 cup; Vegetable oil 1 tbsp
UY|Uruguay|Uruguayan|1|simmer|Puchero uruguayo|Beef 1 lb; Chickpea 1 cup; Potato 1 cup; Corn 1 cup; Cabbage 1 cup
UY|Uruguay|Uruguayan|1|grill|Morcilla|Blood sausage 1 lb
UY|Uruguay|Uruguayan|1|bake|Faina|Chickpea flour 1 cup; Olive oil 2 tbsp; Rosemary 0.5 tsp
UY|Uruguay|Uruguayan|1|fry|Tortas fritas|Flour 2 cup; Butter 3 tbsp; Vegetable oil 0.5 cup; Sugar 1 tbsp
UY|Uruguay|Uruguayan|1|simmer|Buseca|Beef tripe 1 lb; White beans 1 cup; Potato 1 cup; Onion 1 pcs
UY|Uruguay|Uruguayan|1|bake|Pascualina|Spinach 2 cup; Flour 2 cup; Egg 3 pcs; Cheese 0.5 cup; Butter 3 tbsp
UY|Uruguay|Uruguayan|1|sweet|Chaja|Sponge cake 2 cup; Peach 1 cup; Whipped cream 1 cup; Meringue 0.5 cup
VE|Venezuela|Venezuelan|1|grill|Pabellon criollo|Flank steak 1 lb; Black beans 1 cup; Rice 1 cup; Ripe plantain 1 pcs
VE|Venezuela|Venezuelan|1|steam|Hallaca|Cornmeal 2 cup; Beef 0.5 lb; Chicken 0.25 lb; Olive 0.25 cup; Raisins 0.25 cup; Bell pepper 0.25 cup
VE|Venezuela|Venezuelan|1|grill|Cachapa|Corn 2 cup; Cheese 0.5 cup; Butter 1 tbsp
VE|Venezuela|Venezuelan|1|fry|Tequeños|Flour 2 cup; Cheese 1 cup; Vegetable oil 0.5 cup
VE|Venezuela|Venezuelan|1|simmer|Asado negro|Beef 1.5 lb; Papelon 2 tbsp; Onion 1 pcs; Red wine 0.25 cup
VE|Venezuela|Venezuelan|1|fry|Venezuelan empanadas|Cornmeal 2 cup; Ground beef 0.5 lb; Vegetable oil 0.5 cup
VE|Venezuela|Venezuelan|1|simmer|Mondongo venezolano|Beef tripe 1 lb; Potato 1 cup; Chickpea 0.5 cup; Onion 1 pcs
VE|Venezuela|Venezuelan|1|fry|Patacones venezolanos|Green plantain 2 cup; Vegetable oil 0.5 cup
VE|Venezuela|Venezuelan|1|fry|Perico|Egg 4 pcs; Tomato 0.5 cup; Onion 0.5 cup; Bell pepper 0.25 cup; Vegetable oil 1 tbsp
VE|Venezuela|Venezuelan|1|sweet|Venezuelan quesillo|Sweetened condensed milk 1 cup; Evaporated milk 1 cup; Egg 4 pcs; Sugar 0.25 cup
VE|Venezuela|Venezuelan|1|simmer|Carne mechada|Flank steak 1 lb; Tomato 1 cup; Bell pepper 0.5 cup; Onion 1 pcs
VE|Venezuela|Venezuelan|1|simmer|Hervido|Beef 0.5 lb; Yuca 1 cup; Corn 1 cup; Potato 1 cup; Onion 0.5 cup
VE|Venezuela|Venezuelan|1|fry|Mandoca|Cornmeal 1 cup; Ripe plantain 1 cup; Cheese 0.25 cup; Sugar 1 tbsp; Vegetable oil 0.5 cup
VE|Venezuela|Venezuelan|1|salad|Venezuelan ceviche|Fish 1 lb; Lime 4 pcs; Onion 0.5 cup; Cilantro 2 tbsp
VE|Venezuela|Venezuelan|1|rice|Venezuelan rice and beans|Rice 1.5 cup; Black beans 1 cup; Onion 0.5 cup
GP|Guadeloupe|Guadeloupean|1|fry|Accras de morue|Salt cod 0.5 lb; Flour 1 cup; Scallion 2 tbsp; Scotch bonnet 1 pcs; Vegetable oil 0.5 cup
GP|Guadeloupe|Guadeloupean|1|simmer|Colombo de poulet|Chicken thighs 1 lb; Colombo powder 1 tbsp; Potato 1 cup; Eggplant 1 cup; Onion 1 pcs
GP|Guadeloupe|Guadeloupean|1|salad|Feroce d'avocat|Avocado 2 pcs; Salt cod 0.5 lb; Cassava flour 0.25 cup; Lime 1 pcs; Scotch bonnet 1 pcs
GP|Guadeloupe|Guadeloupean|1|simmer|Bebele|Tripe 1 lb; Green banana 2 pcs; Yam 1 cup; Dumpling 1 cup; Spinach 1 cup
GP|Guadeloupe|Guadeloupean|1|simmer|Dombres et ouassous|Flour 1 cup; Prawn 1 lb; Onion 0.5 cup; Tomato 0.5 cup
GP|Guadeloupe|Guadeloupean|1|simmer|Lambi fricassee|Conch 1 lb; Onion 1 pcs; Lime 1 pcs; Thyme 1 tsp; Tomato 0.5 cup
GP|Guadeloupe|Guadeloupean|1|grill|Bokit|Flour 2 cup; Salt cod 0.5 lb; Vegetable oil 0.5 cup; Lettuce 1 cup
GP|Guadeloupe|Guadeloupean|1|simmer|Pate en pot|Goat offal 1 lb; Capers 1 tbsp; Onion 1 pcs; Bread 1 cup
GP|Guadeloupe|Guadeloupean|1|sweet|Blanc manger coco|Coconut milk 2 cup; Sugar 0.5 cup; Gelatin 1 tbsp; Lime 1 pcs; Cinnamon 0.5 tsp
GP|Guadeloupe|Guadeloupean|1|simmer|Court-bouillon de poisson|Fish 1 lb; Tomato 1 cup; Onion 1 pcs; Thyme 1 tsp; Lime 1 pcs
GP|Guadeloupe|Guadeloupean|1|bake|Crabe farci|Crab meat 1 cup; Breadcrumb 0.5 cup; Onion 0.25 cup; Scotch bonnet 1 pcs; Butter 1 tbsp
GP|Guadeloupe|Guadeloupean|1|grill|Poulet boucane|Chicken thighs 1 lb; Lime 1 pcs; Garlic 3 pcs; Thyme 1 tsp; Vegetable oil 1 tbsp
GP|Guadeloupe|Guadeloupean|1|bake|Gratin de christophine|Christophine 2 cup; Cheese 0.5 cup; Onion 0.5 cup; Milk 0.25 cup; Butter 1 tbsp
GP|Guadeloupe|Guadeloupean|1|grill|Boudin creole|Boudin 1 lb
GP|Guadeloupe|Guadeloupean|1|fry|Marinades guadeloupeennes|Flour 1 cup; Salt cod 0.25 lb; Scallion 2 tbsp; Vegetable oil 0.5 cup
`;

let rows = null;

export function americasMealRows() {
  if (rows) return rows;
  rows = TEXT.trim().split('\n').filter(Boolean).map((line) => {
    const parts = line.split('|');
    if (parts.length !== 7) throw new Error(`Bad Americas meal line: ${line}`);
    const [code, country, cuisine, add, kind, title, extra] = parts;
    return {
      code,
      country,
      cuisine,
      add: add === '1',
      kind,
      title,
      extra,
      recipeId: `am15-${code.toLowerCase()}-${slug(title)}`,
    };
  });
  return rows;
}

export function americasRecipeId(name) {
  const key = fold(name);
  return americasMealRows().find((row) => fold(row.title) === key)?.recipeId || '';
}

export function americasDishExtras() {
  return americasMealRows().filter((row) => row.add).map((row) => ({
    name: row.title,
    aliases: [],
    countries: [row.code],
    recipeId: row.recipeId,
    summary: `One home version of ${row.title} from ${row.country}. Not kitchen-tested.`,
  }));
}
