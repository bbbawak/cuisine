import { pack } from './fill-pack.js';

const mexico = pack('Mexico', 'Mexican', 'mx', `
simmer|Chiles Rellenos|Poblano 4 pcs; Cheese 1 cup; Tomato 2 cup; Onion 0.5 cup; Egg 2 pcs; Vegetable oil 2 tbsp
simmer|Mole Poblano|Chicken thighs 1 lb; Onion 1 pcs; Tomato 1 cup; Almond 0.25 cup; Chili powder 2 tbsp; Vegetable oil 2 tbsp
simmer|Carne Guisada|Beef 1 lb; Potato 1 cup; Tomato 1 cup; Cumin 1 tsp; Vegetable oil 2 tbsp
grill|Carne Asada|Beef 1 lb; Lime 2 pcs; Cumin 1 tsp; Vegetable oil 1 tbsp
simmer|Sopa de Tortilla|Tomato 2 cup; Onion 0.5 cup; Tortilla 4 pcs; Chili powder 1 tsp; Vegetable oil 1 tbsp
rice|Arroz Verde|Cilantro 1 cup; Spinach 1 cup; Onion 0.5 cup; Vegetable oil 1 tbsp
simmer|Frijoles de la Olla|Canned pinto beans 2 cup; Onion 1 pcs
simmer|Caldo de Res|Beef 1 lb; Corn 1 cup; Cabbage 1 cup; Carrot 1 cup; Potato 1 cup
fry|Flautas|Tortilla 8 pcs; Cooked chicken 1 cup; Cheese 0.5 cup; Vegetable oil 2 tbsp
salad|Pico de Gallo|Tomato 1 cup; Onion 0.5 cup; Cilantro 0.25 cup; Lime 1 pcs
simmer|Tinga de Pollo|Chicken thighs 1 lb; Tomato 1 cup; Onion 1 pcs; Chipotle 1 tbsp
grill|Pescado a la Veracruzana|Fish 1 lb; Tomato 1 cup; Olives 0.25 cup; Capers 1 tbsp; Olive oil 2 tbsp
simmer|Sopa de Lima|Chicken thighs 0.5 lb; Lime 2 pcs; Tortilla 2 pcs; Onion 0.5 cup
sweet|Arroz con Leche|Milk 3 cup; Cinnamon 1 tsp; Sugar 0.25 cup
simmer|Picadillo|Ground beef 1 lb; Potato 1 cup; Carrot 0.5 cup; Tomato 1 cup; Vegetable oil 1 tbsp
fry|Quesadilla de Flor|Squash blossom 1 cup; Cheese 0.5 cup; Tortilla 4 pcs
simmer|Calabacitas|Zucchini 3 cup; Corn 1 cup; Onion 0.5 cup; Tomato 0.5 cup; Vegetable oil 1 tbsp
grill|Camarones al Mojo|Shrimp 1 lb; Garlic 4 pcs; Lime 1 pcs; Butter 2 tbsp
simmer|Entomatadas|Tortilla 8 pcs; Tomato 2 cup; Cheese 0.5 cup; Onion 0.5 cup; Vegetable oil 1 tbsp
salad|Nopales Salad|Cactus paddle 2 cup; Tomato 1 cup; Onion 0.5 cup; Cilantro 2 tbsp; Lime 1 pcs
simmer|Pollo en Salsa Verde|Chicken thighs 1 lb; Tomatillo 2 cup; Cilantro 0.5 cup; Onion 0.5 cup
rice|Arroz a la Mexicana|Tomato 1 cup; Onion 0.5 cup; Pea 0.5 cup; Vegetable oil 1 tbsp
fry|Tostadas de Frijol|Tortilla 6 pcs; Black beans 1 cup; Lettuce 1 cup; Cheese 0.5 cup
simmer|Albóndigas Mexicanas|Ground beef 1 lb; Rice 0.25 cup; Tomato 2 cup; Mint 1 tbsp
grill|Elote Asado|Corn 4 pcs; Mayonnaise 2 tbsp; Chili powder 1 tsp; Lime 1 pcs
simmer|Sopa de Fideo|Fideo 2 cup; Tomato 1 cup; Onion 0.5 cup; Vegetable oil 1 tbsp
sweet|Capirotada|Bread 4 cup; Piloncillo 0.5 cup; Peanut 0.25 cup; Cheese 0.5 cup
simmer|Rajas con Crema|Poblano 3 pcs; Corn 1 cup; Cream 0.5 cup; Onion 0.5 cup
`);

const jamaica = pack('Jamaica', 'Jamaican', 'jm', `
simmer|Brown Stew Chicken|Chicken thighs 1 lb; Onion 1 pcs; Bell pepper 0.5 cup; Tomato 0.5 cup; Thyme 1 tsp; Vegetable oil 2 tbsp
simmer|Escovitch Fish|Fish 1 lb; Vinegar 0.5 cup; Carrot 1 cup; Onion 1 cup; Bell pepper 0.5 cup; Vegetable oil 2 tbsp
simmer|Oxtail Stew|Oxtail 1.5 lb; Butter beans 1 cup; Thyme 1 tsp; Onion 1 pcs; Vegetable oil 1 tbsp
rice|Peas and Rice|Canned kidney beans 1 cup; Coconut milk 1 cup; Thyme 1 tsp; Scallion 2 tbsp
simmer|Callaloo|Callaloo 4 cup; Onion 0.5 cup; Thyme 1 tsp; Vegetable oil 1 tbsp
fry|Festival|Flour 1 cup; Cornmeal 0.5 cup; Sugar 1 tbsp
simmer|Stew Peas|Canned kidney beans 2 cup; Beef 0.5 lb; Coconut milk 1 cup; Yam 1 cup; Thyme 1 tsp
grill|Jerk Pork|Pork 1 lb; Allspice 1 tsp; Thyme 1 tsp; Scallion 0.25 cup; Vegetable oil 1 tbsp
simmer|Saltfish and Cabbage|Salt cod 0.5 lb; Cabbage 3 cup; Onion 0.5 cup; Tomato 0.5 cup; Vegetable oil 2 tbsp
fry|Bammy|Cassava 2 cup
simmer|Run Down|Mackerel 1 lb; Coconut milk 1 cup; Onion 0.5 cup; Thyme 1 tsp
sweet|Sweet Potato Pudding|Sweet potato 2 cup; Coconut milk 1 cup; Flour 0.5 cup; Sugar 0.25 cup
simmer|Cow Foot Stew|Cow foot 1 lb; Butter beans 1 cup; Onion 1 pcs; Thyme 1 tsp
grill|Jerk Fish|Fish 1 lb; Allspice 1 tsp; Thyme 1 tsp; Scallion 0.25 cup; Vegetable oil 1 tbsp
simmer|Gungo Peas Soup|Pigeon peas 1.5 cup; Yam 1 cup; Dumpling dough 0.5 cup; Coconut milk 1 cup
fry|Saltfish Fritters|Salt cod 0.5 lb; Flour 1 cup; Onion 0.25 cup; Scallion 2 tbsp
simmer|Pepper Pot Jamaica|Callaloo 2 cup; Beef 0.5 lb; Okra 1 cup; Coconut milk 0.5 cup
rice|Gungo Rice|Pigeon peas 1 cup; Coconut milk 1 cup; Thyme 1 tsp
simmer|Brown Stew Fish|Fish 1 lb; Onion 1 pcs; Bell pepper 0.5 cup; Tomato 0.5 cup; Vegetable oil 2 tbsp
bake|Spice Bun|Flour 2 cup; Molasses 0.25 cup; Mixed fruit 0.5 cup; Butter 4 tbsp
simmer|Ital Stew|Pumpkin 2 cup; Callaloo 2 cup; Coconut milk 1 cup; Thyme 1 tsp
grill|Roast Breadfruit|Breadfruit 1 pcs; Butter 2 tbsp
simmer|Mannish Water|Goat 1 lb; Yam 1 cup; Green banana 2 pcs; Scallion 0.25 cup; Thyme 1 tsp
fry|Johnny Cakes|Flour 2 cup; Baking powder 1 tsp; Milk 0.5 cup
simmer|Steamed Fish|Fish 1 lb; Okra 1 cup; Carrot 0.5 cup; Thyme 1 tsp; Butter 1 tbsp
fry|Festival and Fish|Fish 0.5 lb; Flour 0.5 cup; Onion 0.25 cup
simmer|Chicken Soup Jamaica|Chicken thighs 1 lb; Yam 1 cup; Carrot 0.5 cup; Dumpling dough 0.5 cup; Thyme 1 tsp
sweet|Grater Cake|Coconut 2 cup; Sugar 0.5 cup
`);

const haiti = pack('Haiti', 'Haitian', 'ht', `
simmer|Legim|Eggplant 1 cup; Cabbage 1 cup; Carrot 1 cup; Beef 0.5 lb; Vegetable oil 2 tbsp
rice|Diri ak Pwa|Canned kidney beans 1 cup; Onion 0.5 cup; Thyme 1 tsp; Vegetable oil 1 tbsp
simmer|Poulet Creole|Chicken thighs 1 lb; Tomato 1 cup; Onion 1 pcs; Bell pepper 0.5 cup; Vegetable oil 2 tbsp
grill|Tasso Cabrit|Goat 1 lb; Lime 1 pcs; Garlic 3 pcs; Thyme 1 tsp; Vegetable oil 1 tbsp
simmer|Sauce Pois|Canned kidney beans 2 cup; Onion 1 pcs; Tomato 0.5 cup; Vegetable oil 1 tbsp
fry|Bannann Peze|Green plantain 3 pcs
fry|Marinad|Flour 1 cup; Onion 0.25 cup; Egg 1 pcs
simmer|Bouillon|Beef 1 lb; Plantain 2 pcs; Cabbage 1 cup; Carrot 1 cup; Dumpling dough 0.5 cup
sweet|Pen Patat|Sweet potato 2 cup; Banana 2 pcs; Coconut milk 1 cup; Butter 2 tbsp
simmer|Poisson Gros Sel|Fish 1 lb; Lime 1 pcs; Onion 0.5 cup; Thyme 1 tsp; Vegetable oil 1 tbsp
rice|Diri Blan|Butter 2 tbsp
salad|Pikliz Side|Cabbage 2 cup; Carrot 1 cup; Scotch bonnet 1 pcs; Vinegar 0.5 cup
simmer|Mayi Moulin|Cornmeal 1 cup; Bean sauce 0.5 cup; Butter 1 tbsp
grill|Cabrit Boukannen|Goat 1 lb; Lime 2 pcs; Garlic 4 pcs; Vegetable oil 1 tbsp
simmer|Sos Pwa Nwa|Black beans 2 cup; Onion 1 pcs; Thyme 1 tsp; Vegetable oil 1 tbsp
fry|Akkra|Malanga 2 cup; Onion 0.25 cup; Egg 1 pcs
simmer|Tchaka|Corn 1 cup; Canned kidney beans 1 cup; Pork 0.5 lb; Coconut milk 0.5 cup
sweet|Doukounou|Cornmeal 1 cup; Banana 2 pcs; Milk 1 cup; Sugar 2 tbsp
simmer|Legim Berejèn|Eggplant 2 cup; Onion 0.5 cup; Tomato 0.5 cup; Vegetable oil 2 tbsp
grill|Lambi|Conch 1 lb; Lime 1 pcs; Garlic 2 pcs; Thyme 1 tsp; Vegetable oil 1 tbsp
rice|Diri djon djon Home|Dried black mushroom 0.5 cup; Onion 0.5 cup; Thyme 1 tsp; Vegetable oil 1 tbsp
simmer|Bouyon Bef|Beef 1 lb; Yam 1 cup; Cabbage 1 cup; Plantain 1 pcs
fry|Tablet Coconut|Coconut 2 cup; Sugar 1 cup
simmer|Poulet aux Noix|Chicken thighs 1 lb; Cashew 0.5 cup; Onion 1 pcs; Vegetable oil 1 tbsp
salad|Salade Russe Haiti|Potato 1 cup; Beet 0.5 cup; Pea 0.5 cup; Mayonnaise 3 tbsp
simmer|Sauce Ti Malice|Onion 2 cup; Lime 2 pcs; Scotch bonnet 1 pcs; Vegetable oil 1 tbsp
grill|Porc Grille|Pork 1 lb; Sour orange 0.25 cup; Garlic 3 pcs; Thyme 1 tsp
simmer|Mais Moulu|Cornmeal 1.5 cup; Butter 2 tbsp
`);

const cuba = pack('Cuba', 'Cuban', 'cu', `
simmer|Picadillo a la Habanera|Ground beef 1 lb; Potato 1 cup; Olive 0.25 cup; Raisin 2 tbsp; Tomato 1 cup; Cumin 1 tsp
simmer|Vaca Frita|Beef 1 lb; Onion 2 cup; Lime 1 pcs; Cumin 1 tsp; Vegetable oil 2 tbsp
rice|Arroz Congri|Black beans 1 cup; Cumin 1 tsp; Onion 0.5 cup; Vegetable oil 1 tbsp
simmer|Fricase de Pollo|Chicken thighs 1 lb; Potato 1 cup; Olive 0.25 cup; Wine 0.25 cup; Cumin 1 tsp
grill|Lechon Asado|Pork 2 lb; Sour orange 0.5 cup; Garlic 6 pcs; Cumin 1 tsp; Oregano 1 tsp
simmer|Ajiaco|Beef 0.5 lb; Pork 0.5 lb; Corn 1 cup; Plantain 2 pcs; Yam 1 cup; Cassava 1 cup
salad|Ensalada de Aguacate|Avocado 1 cup; Onion 0.25 cup; Lime 1 pcs; Olive oil 2 tbsp
simmer|Potaje de Frijoles|Black beans 2 cup; Potato 1 cup; Onion 1 pcs; Cumin 1 tsp; Olive oil 2 tbsp
fry|Tostones|Green plantain 3 pcs
fry|Mariquitas|Green plantain 2 pcs
simmer|Camarones Enchilados|Shrimp 1 lb; Tomato 1 cup; Bell pepper 0.5 cup; Cumin 1 tsp; Olive oil 2 tbsp
rice|Arroz Imperial|Cooked chicken 1 cup; Mayonnaise 0.5 cup; Cheese 0.5 cup; Pea 0.5 cup
simmer|Bistec Encebollado|Beef 1 lb; Onion 2 cup; Lime 1 pcs; Garlic 3 pcs; Vegetable oil 2 tbsp
sweet|Flan Cubano|Milk 2 cup; Egg 4 pcs; Sugar 0.5 cup
simmer|Fufu de Platano|Green plantain 3 pcs; Garlic 2 pcs; Pork cracklings 0.25 cup
grill|Pescado a la Plancha|Fish 1 lb; Lime 1 pcs; Garlic 2 pcs; Olive oil 1 tbsp
simmer|Caldo Gallego Cubano|White beans 1 cup; Collard greens 2 cup; Potato 1 cup
salad|Mojo Potatoes|Potato 3 cup; Sour orange 0.5 cup; Garlic 4 pcs; Cumin 1 tsp; Olive oil 3 tbsp
simmer|Boliche|Beef 1.5 lb; Onion 1 pcs; Wine 0.5 cup; Potato 1 cup
fry|Croquetas de Jamon|Ham 1 cup; Milk 1 cup; Flour 0.25 cup; Butter 2 tbsp
simmer|Quimbombo|Okra 2 cup; Tomato 0.5 cup; Onion 0.5 cup; Vegetable oil 1 tbsp
rice|Arroz con Maiz|Corn 1 cup; Onion 0.25 cup; Butter 1 tbsp
sweet|Boniatillo|Sweet potato 2 cup; Sugar 0.25 cup; Lime 1 pcs; Butter 1 tbsp
simmer|Chilindron|Chicken thighs 1 lb; Bell pepper 1 cup; Tomato 1 cup; Wine 0.25 cup; Olive oil 2 tbsp
grill|Masas de Puerco|Pork 1 lb; Sour orange 0.25 cup; Garlic 4 pcs; Vegetable oil 1 tbsp
salad|Ensalada de Papaya|Green papaya 2 cup; Onion 0.25 cup; Lime 1 pcs; Olive oil 1 tbsp
simmer|Sopa de Platano|Green plantain 2 pcs; Chicken thighs 0.5 lb; Onion 0.5 cup
fry|Yuca Frita|Cassava 2 cup; Mojo 0.25 cup
`);

const puertoRico = pack('Puerto Rico', 'Puerto Rican', 'pr', `
simmer|Arroz con Gandules|Pigeon peas 1 cup; Sofrito 0.5 cup; Tomato 0.5 cup; Olive oil 2 tbsp
simmer|Pernil|Pork 2 lb; Garlic 6 pcs; Oregano 1 tsp; Sour orange 0.25 cup; Olive oil 2 tbsp
simmer|Asopao de Pollo|Chicken thighs 1 lb; Sofrito 0.25 cup; Tomato 0.5 cup; Olive oil 1 tbsp
simmer|Habichuelas Guisadas|Canned kidney beans 2 cup; Sofrito 0.25 cup; Potato 1 cup; Olive oil 1 tbsp
fry|Tostones PR|Green plantain 3 pcs
fry|Alcapurrias|Green banana 2 pcs; Ground beef 0.5 lb; Sofrito 2 tbsp
simmer|Carne Guisada PR|Beef 1 lb; Potato 1 cup; Sofrito 0.25 cup; Olive oil 1 tbsp
grill|Churrasco|Beef 1 lb; Garlic 4 pcs; Lime 1 pcs; Olive oil 1 tbsp
simmer|Bacalao Guisado|Salt cod 1 lb; Potato 1 cup; Sofrito 0.25 cup; Olive oil 2 tbsp
sweet|Tembleque|Coconut milk 2 cup; Cornstarch 0.25 cup; Sugar 0.25 cup
simmer|Sancocho|Beef 0.5 lb; Plantain 2 pcs; Yam 1 cup; Corn 1 cup; Sofrito 0.25 cup
salad|Ensalada de Bacalao|Salt cod 0.5 lb; Onion 0.5 cup; Avocado 0.5 cup; Olive oil 2 tbsp
fry|Sorullos|Cornmeal 1 cup; Cheese 0.5 cup; Butter 2 tbsp
simmer|Pollo Guisado|Chicken thighs 1 lb; Potato 1 cup; Sofrito 0.25 cup; Olive oil 1 tbsp
rice|Arroz con Salchichas|Sausage 0.5 lb; Sofrito 0.25 cup; Tomato 0.5 cup; Olive oil 1 tbsp
grill|Lechon PR|Pork 2 lb; Garlic 6 pcs; Oregano 1 tsp; Sour orange 0.5 cup
simmer|Gandules Guisados|Pigeon peas 2 cup; Sofrito 0.25 cup; Potato 0.5 cup; Olive oil 1 tbsp
fry|Bacalaitos|Salt cod 0.5 lb; Flour 1 cup; Garlic 2 pcs
sweet|Arroz con Dulce|Coconut milk 2 cup; Sugar 0.25 cup; Cinnamon 0.5 tsp; Raisin 2 tbsp
simmer|Caldo de Mariscos|Shrimp 0.5 lb; Fish 0.5 lb; Sofrito 0.25 cup; Tomato 0.5 cup
salad|Guineos en Escabeche|Green banana 3 pcs; Olive 0.25 cup; Onion 0.5 cup; Vinegar 0.25 cup; Olive oil 2 tbsp
simmer|Carne Molida|Ground beef 1 lb; Potato 1 cup; Sofrito 0.25 cup; Olive 2 tbsp
grill|Chillo Frito|Snapper 1 lb; Lime 1 pcs; Garlic 2 pcs; Olive oil 1 tbsp
simmer|Habichuelas Rosadas|Pink beans 2 cup; Sofrito 0.25 cup; Potato 0.5 cup; Olive oil 1 tbsp
fry|Rellenos de Papa|Potato 2 cup; Ground beef 0.5 lb; Flour 0.25 cup
sweet|Majarete|Corn 2 cup; Coconut milk 1 cup; Sugar 0.25 cup
simmer|Asopao de Gandules|Pigeon peas 1 cup; Sofrito 0.25 cup; Tomato 0.5 cup
salad|Ensalada de Coditos|Pasta 2 cup; Mayonnaise 0.5 cup; Pea 0.5 cup
`);

const trinidad = pack('Trinidad and Tobago', 'Trinidadian', 'tt', `
simmer|Pelau|Chicken thighs 1 lb; Pigeon peas 1 cup; Coconut milk 1 cup; Caramel 1 tbsp; Thyme 1 tsp
simmer|Callaloo Trinidad|Callaloo 4 cup; Okra 1 cup; Coconut milk 1 cup; Crab 0.5 lb
simmer|Curry Goat Trinidad|Goat 1 lb; Curry powder 2 tbsp; Onion 1 pcs; Potato 1 cup; Vegetable oil 2 tbsp
simmer|Curry Chicken|Chicken thighs 1 lb; Curry powder 2 tbsp; Potato 1 cup; Onion 1 pcs; Vegetable oil 2 tbsp
fry|Doubles|Flour 1 cup; Yeast 1 tsp; Channa 1 cup; Cumin 1 tsp
simmer|Stewed Chicken|Chicken thighs 1 lb; Caramel 2 tbsp; Onion 1 pcs; Tomato 0.5 cup; Vegetable oil 1 tbsp
grill|Bake and Shark|Fish 1 lb; Flour 1 cup; Yeast 1 tsp; Tamarind sauce 2 tbsp
simmer|Corn Soup|Corn 2 cup; Dumpling dough 0.5 cup; Coconut milk 1 cup; Onion 0.5 cup
fry|Pholourie|Split pea flour 1 cup; Curry powder 1 tsp; Yeast 1 tsp
simmer|Oil Down|Breadfruit 2 cup; Callaloo 2 cup; Coconut milk 1 cup; Salt fish 0.5 lb
rice|Peas and Rice Trinidad|Pigeon peas 1 cup; Coconut milk 1 cup; Thyme 1 tsp
simmer|Curry Duck|Duck 1 lb; Curry powder 2 tbsp; Onion 1 pcs; Potato 1 cup; Vegetable oil 2 tbsp
grill|Grilled Snapper with Lime|Fish 1 lb; Lime 1 pcs; Garlic 2 pcs; Thyme 1 tsp; Vegetable oil 1 tbsp
fry|Aloo Pie|Potato 2 cup; Cumin 1 tsp; Flour 1 cup
simmer|Stewed Red Beans|Canned kidney beans 2 cup; Caramel 1 tbsp; Onion 1 pcs; Coconut milk 0.5 cup
sweet|Sweet Bread|Flour 2 cup; Coconut 0.5 cup; Sugar 0.25 cup; Butter 4 tbsp
simmer|Cow Heel Soup|Cow foot 1 lb; Split peas 0.5 cup; Yam 1 cup; Dumpling dough 0.5 cup
fry|Saheena|Taro leaves 8 pcs; Split pea flour 0.5 cup; Curry powder 1 tsp
simmer|Channa and Aloo|Chickpeas 1 cup; Potato 1 cup; Curry powder 1 tbsp; Onion 0.5 cup; Vegetable oil 1 tbsp
grill|Buljol and Bake|Salt cod 0.5 lb; Onion 0.5 cup; Tomato 0.5 cup; Olive oil 2 tbsp; Flour 1 cup
simmer|Stewed Beef|Beef 1 lb; Caramel 2 tbsp; Onion 1 pcs; Carrot 0.5 cup
fry|Fried Bake|Flour 2 cup; Yeast 1 tsp; Sugar 1 tsp
simmer|Curry Shrimp|Shrimp 1 lb; Curry powder 1 tbsp; Onion 0.5 cup; Coconut milk 0.5 cup; Vegetable oil 1 tbsp
sweet|Pone|Cassava 2 cup; Coconut 0.5 cup; Sugar 0.25 cup; Butter 2 tbsp
simmer|Provision Soup|Yam 1 cup; Sweet potato 1 cup; Dumpling dough 0.5 cup; Coconut milk 1 cup
salad|Chow|Green mango 2 cup; Garlic 2 pcs; Chili 1 pcs; Lime 1 pcs
simmer|Stewed Lamb|Lamb 1 lb; Caramel 2 tbsp; Onion 1 pcs; Thyme 1 tsp
fry|Kachori|Split peas 1 cup; Cumin 1 tsp; Flour 0.5 cup
`);

const dominican = pack('Dominican Republic', 'Dominican', 'do', `
rice|Moro de Habichuelas|Canned kidney beans 1 cup; Onion 0.5 cup; Bell pepper 0.25 cup; Vegetable oil 2 tbsp
simmer|La Bandera Stew|Chicken thighs 1 lb; Tomato 1 cup; Onion 1 pcs; Bell pepper 0.5 cup; Vegetable oil 2 tbsp
simmer|Sancocho Dominicano|Beef 0.5 lb; Chicken thighs 0.5 lb; Plantain 2 pcs; Yam 1 cup; Corn 1 cup
fry|Tostones Dominicanos|Green plantain 3 pcs
simmer|Habichuelas Guisadas DO|Canned kidney beans 2 cup; Onion 0.5 cup; Bell pepper 0.25 cup; Squash 1 cup; Vegetable oil 1 tbsp
grill|Chicharron de Pollo|Chicken thighs 1 lb; Lime 1 pcs; Garlic 3 pcs; Oregano 1 tsp
simmer|Locrio de Pollo|Chicken thighs 1 lb; Tomato 0.5 cup; Onion 0.5 cup; Vegetable oil 2 tbsp
salad|Ensalada Rusa DO|Potato 1 cup; Carrot 0.5 cup; Pea 0.5 cup; Mayonnaise 0.5 cup
simmer|Asopao Dominicano|Chicken thighs 1 lb; Tomato 0.5 cup; Onion 0.5 cup; Vegetable oil 1 tbsp
fry|Yaniqueques|Flour 2 cup; Butter 3 tbsp
sweet|Habichuelas con Dulce|Canned kidney beans 2 cup; Coconut milk 1 cup; Sweet potato 0.5 cup; Cinnamon 0.5 tsp; Sugar 0.25 cup
simmer|Pescado con Coco|Fish 1 lb; Coconut milk 1 cup; Onion 0.5 cup; Bell pepper 0.25 cup
grill|Chivo Guisado|Goat 1 lb; Onion 1 pcs; Bell pepper 0.5 cup; Sour orange 0.25 cup; Vegetable oil 1 tbsp
simmer|Bistec Encebollado DO|Beef 1 lb; Onion 2 cup; Lime 1 pcs; Vegetable oil 2 tbsp
rice|Locrio de Arenque|Herring 0.5 lb; Onion 0.5 cup; Tomato 0.5 cup; Vegetable oil 1 tbsp
fry|Arepitas de Yuca|Cassava 2 cup; Egg 1 pcs; Anise 0.5 tsp
simmer|Mondongo|Beef tripe 1 lb; Onion 1 pcs; Bell pepper 0.5 cup; Plantain 1 pcs
sweet|Majarete Dominicano|Corn 2 cup; Coconut milk 1 cup; Sugar 0.25 cup
simmer|Pollo Guisado DO|Chicken thighs 1 lb; Potato 1 cup; Carrot 0.5 cup; Tomato 0.5 cup; Vegetable oil 1 tbsp
salad|Ensalada de Aguacate DO|Avocado 1 cup; Onion 0.25 cup; Lime 1 pcs; Olive oil 1 tbsp
simmer|Guandules Guisados|Pigeon peas 2 cup; Onion 0.5 cup; Coconut milk 0.5 cup; Vegetable oil 1 tbsp
grill|Pescado Frito|Fish 1 lb; Lime 1 pcs; Garlic 2 pcs; Vegetable oil 2 tbsp
simmer|Carne Mechada|Beef 1 lb; Bell pepper 0.5 cup; Onion 0.5 cup; Olive 2 tbsp; Vegetable oil 1 tbsp
fry|Platano Maduro|Ripe plantain 3 pcs
sweet|Dulce de Leche Cortada|Milk 3 cup; Lime 2 pcs; Sugar 0.5 cup
simmer|Sopa de Pollo|Chicken thighs 1 lb; Potato 1 cup; Noodles 1 cup; Carrot 0.5 cup
salad|Pico de Aguacate|Avocado 1 cup; Onion 0.25 cup; Vinegar 1 tbsp; Olive oil 1 tbsp
simmer|Habichuelas Negras|Black beans 2 cup; Onion 0.5 cup; Bell pepper 0.25 cup; Vegetable oil 1 tbsp
`);

export const americasPacks = [mexico, jamaica, haiti, cuba, puertoRico, trinidad, dominican];
