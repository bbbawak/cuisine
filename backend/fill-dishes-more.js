import { pack } from './fill-pack.js';

export const morePacks = [
  pack('South Korea', 'Korean', 'kr2', `
simmer|Dakdoritang|Chicken thighs 1 lb; Potato 1 cup; Gochujang 2 tbsp; Onion 1 pcs
simmer|Kongguksu|Soy milk 2 cup; Somyeon noodles 3 cup; Cucumber 1 cup
salad|Sangchu Geotjeori|Lettuce 3 cup; Sesame oil 1 tbsp; Garlic 1 pcs
`),
  pack('Vietnam', 'Vietnamese', 'vn2', `
simmer|Canh Cai Be|Bok choy 3 cup; Tofu 1 cup; Fish sauce 1 tbsp
fry|Banh Khot|Rice flour 1 cup; Coconut milk 0.5 cup; Shrimp 0.5 lb
`),
  pack('Philippines', 'Filipino', 'ph2', `
simmer|Ginataang Mais|Corn 2 cup; Coconut milk 1 cup; Shrimp 0.5 lb
simmer|Pork Binagoongan|Pork 1 lb; Dried shrimp 2 tbsp; Tomato 1 cup; Onion 1 pcs
fry|Banana Cue|Ripe plantain 3 pcs; Brown sugar 2 tbsp
simmer|Misua Soup|Wheat noodles 2 cup; Egg 1 pcs; Garlic 2 pcs; Fish sauce 1 tbsp
grill|Inihaw na Pusit|Squid 1 lb; Lime 1 pcs; Soy sauce 1 tbsp; Vegetable oil 1 tbsp
`),
  pack('Indonesia', 'Indonesian', 'id2', `
simmer|Gulai Kambing Daging|Goat 1 lb; Coconut milk 1 cup; Lemongrass 1 tbsp; Chili paste 1 tbsp
simmer|Sayur Bobor|Spinach 3 cup; Coconut milk 1 cup; Corn 0.5 cup
fry|Cireng|Tapioca flour 1 cup; Garlic 2 pcs
simmer|Soto Mie|Noodles 3 cup; Beef 0.5 lb; Tomato 0.5 cup; Cabbage 1 cup
rice|Nasi Kucing|Tempeh 0.5 lb; Chili paste 1 tbsp; Shallot 0.25 cup
simmer|Gulai Telur|Egg 6 pcs; Coconut milk 1 cup; Chili paste 1 tbsp
fry|Mendoan|Tempeh 1 lb; Flour 0.5 cup; Coriander 1 tsp
`),
  pack('Iran', 'Iranian', 'ir2', `
simmer|Khoresh Bamieh|Okra 2 cup; Beef 0.5 lb; Tomato 1 cup; Vegetable oil 1 tbsp
rice|Kalam Polo|Cabbage 2 cup; Ground beef 0.5 lb; Tomato paste 1 tbsp; Vegetable oil 1 tbsp
simmer|Ash e Doogh|Yogurt 1 cup; Chickpeas 0.5 cup; Rice 0.25 cup; Mint 1 tbsp
salad|Shirazi Cucumber|Cucumber 2 cup; Tomato 1 cup; Lime 1 pcs; Olive oil 1 tbsp
simmer|Khoresh Gheymeh Bademjan Home|Split peas 1 cup; Eggplant 1 cup; Beef 0.5 lb; Tomato paste 1 tbsp; Vegetable oil 1 tbsp
sweet|Shir Berenj|Milk 3 cup; Sugar 2 tbsp; Rose water 1 tbsp
grill|Joojeh Kabab Bone|Chicken thighs 1 lb; Lemon 1 pcs; Saffron 0.25 tsp; Olive oil 1 tbsp
`),
  pack('Nigeria', 'Nigerian', 'ng2', `
simmer|Ofada Stew|Bell pepper 2 cup; Onion 1 pcs; Palm oil 3 tbsp; Beef 0.5 lb
simmer|Ukodo|Yam 2 cup; Plantain 2 pcs; Goat 0.5 lb; Palm oil 2 tbsp
`),
  pack('Cameroon', 'Cameroonian', 'cm2', `
simmer|Eru and Crayfish Pot|Eru leaves 2 cup; Waterleaf 2 cup; Crayfish 2 tbsp; Palm oil 3 tbsp
simmer|Koki Corn|Fresh corn 2 cup; Palm oil 3 tbsp; Pepper 1 pcs
grill|Grilled Plantain and Fish|Plantain 2 pcs; Fish 1 lb; Ginger 1 tbsp; Vegetable oil 1 tbsp
`),
  pack('Ghana', 'Ghanaian', 'gh2', `
simmer|Nkontomire Mpotompoto|Cocoyam 2 cup; Cocoyam leaves 2 cup; Palm oil 2 tbsp
simmer|Abom with Yam|Yam 2 cup; Garden egg 1 cup; Palm oil 2 tbsp
fry|Kaklo Plantain|Ripe plantain 3 pcs; Ginger 1 tsp
simmer|Groundnut Soup with Goat|Peanut butter 0.5 cup; Goat 1 lb; Tomato 1 cup; Onion 1 pcs
rice|Omo Tuo Rice Balls|Rice flour 1.5 cup
simmer|Ebunuebunu Stew|Garden egg leaves 3 cup; Palm oil 2 tbsp; Smoked fish 0.5 lb
fry|Poloo|Ripe plantain 2 pcs; Ginger 1 tsp; Chili 1 pcs
`),
  pack('Senegal', 'Senegalese', 'sn2', `
simmer|Yassa Crevette|Shrimp 1 lb; Onion 2 cup; Lemon 1 pcs; Mustard 1 tbsp; Vegetable oil 2 tbsp
simmer|Suppu Kanja|Okra 2 cup; Palm oil 2 tbsp; Fish 1 lb; Onion 1 pcs
rice|Ceebu Yap|Lamb 1 lb; Cabbage 1 cup; Carrot 1 cup; Tomato paste 1 tbsp; Vegetable oil 2 tbsp
grill|Poisson Yassa|Fish 1 lb; Onion 2 cup; Lemon 2 pcs; Vegetable oil 2 tbsp
sweet|Lakh au Lait|Millet couscous 1 cup; Milk 1 cup; Sugar 1 tbsp
simmer|Mbakhal u Niebe|Black eyed peas 1 cup; Peanut butter 0.25 cup; Tomato 1 cup
fry|Fataya Poisson|Fish 0.5 lb; Onion 0.25 cup; Flour 1 cup
simmer|Soupe Kandja Crevette|Okra 2 cup; Shrimp 0.5 lb; Palm oil 1 tbsp
salad|Salade d Avocat|Avocado 1 cup; Onion 0.25 cup; Lime 1 pcs; Vegetable oil 1 tbsp
simmer|Domoda au Poulet|Peanut butter 0.5 cup; Chicken thighs 1 lb; Tomato 1 cup; Sweet potato 1 cup
rice|Thiebou Guinar|Chicken thighs 1 lb; Cabbage 1 cup; Carrot 1 cup; Vegetable oil 2 tbsp
grill|Dibi Agneau|Lamb 1 lb; Onion 1 cup; Mustard 1 tbsp; Vegetable oil 1 tbsp
simmer|Caldo de Poisson|Fish 1 lb; Cassava 1 cup; Lime 1 pcs; Cabbage 1 cup
`),
  pack('Ethiopia', 'Ethiopian', 'et2', `
simmer|Ye Beg Tibs|Lamb 1 lb; Onion 1 cup; Rosemary 1 tbsp; Vegetable oil 2 tbsp
simmer|Ye Asa Wot|Fish 1 lb; Onion 1 cup; Berbere 1 tbsp; Tomato 0.5 cup; Vegetable oil 1 tbsp
simmer|Gomen Kitfo Style|Collard greens 3 cup; Butter 2 tbsp; Mitmita 0.5 tsp
salad|Timatim Salata|Tomato 2 cup; Onion 0.5 cup; Jalapeno 1 pcs; Lime 1 pcs
simmer|Ye Dinich Tibs|Potato 2 cup; Onion 0.5 cup; Berbere 1 tsp; Vegetable oil 2 tbsp
simmer|Misir Kik|Red lentils 1 cup; Onion 0.5 cup; Garlic 2 pcs; Vegetable oil 1 tbsp
boil|Kinche Barley|Barley flour 1 cup; Butter 2 tbsp
simmer|Ye Tikel Gomen Alicha|Cabbage 2 cup; Potato 1 cup; Carrot 1 cup; Turmeric 1 tsp; Vegetable oil 1 tbsp
salad|Azifa Lentils|Lentils 2 cup; Mustard 1 tsp; Onion 0.5 cup; Lemon 1 pcs; Olive oil 1 tbsp
simmer|Doro Tibs|Chicken thighs 1 lb; Onion 1 cup; Berbere 1 tbsp; Vegetable oil 2 tbsp
simmer|Ye Kik Alicha Peas|Yellow split peas 1 cup; Onion 0.5 cup; Turmeric 1 tsp; Vegetable oil 1 tbsp
sweet|Injera Firfir Sweet|Injera 2 pcs; Berbere 1 tsp; Butter 1 tbsp
simmer|Ye Suf Fitfit|Sunflower paste 0.25 cup; Injera 2 pcs; Lemon 1 pcs
`),
  pack('Morocco', 'Moroccan', 'ma2', `
simmer|Chicken with Apricot|Chicken thighs 1 lb; Dried apricot 1 cup; Onion 1 pcs; Cinnamon 0.5 tsp; Olive oil 2 tbsp
simmer|Kefta and Egg Tagine|Ground beef 1 lb; Tomato 1 cup; Egg 4 pcs; Cumin 1 tsp; Olive oil 2 tbsp
salad|Carrot and Orange|Carrot 2 cup; Orange 1 cup; Cinnamon 0.25 tsp; Olive oil 1 tbsp
simmer|Loubia with Lamb|White beans 2 cup; Lamb 0.5 lb; Tomato 1 cup; Cumin 1 tsp; Olive oil 2 tbsp
grill|Sardine Balls|Sardine 1 lb; Potato 0.5 cup; Cumin 1 tsp; Parsley 0.25 cup
sweet|Sellou Sesame|Sesame 1 cup; Almond 0.5 cup; Honey 3 tbsp; Cinnamon 1 tsp
simmer|Beef with Quince|Beef 1 lb; Quince 2 cup; Onion 1 pcs; Cinnamon 0.5 tsp; Olive oil 1 tbsp
salad|Tomato and Pepper Salad|Tomato 2 cup; Bell pepper 1 cup; Cumin 0.5 tsp; Olive oil 2 tbsp
simmer|Lentil and Pumpkin|Lentils 1 cup; Pumpkin 2 cup; Cumin 1 tsp; Olive oil 2 tbsp
fry|Potato Maakouda|Potato 2 cup; Cumin 1 tsp; Parsley 2 tbsp; Egg 1 pcs
simmer|Fish with Chermoula Potatoes|Fish 1 lb; Potato 2 cup; Cilantro 0.5 cup; Paprika 1 tsp; Olive oil 2 tbsp
salad|Olive and Orange|Orange 2 cup; Olives 0.5 cup; Olive oil 1 tbsp
simmer|Chickpea and Spinach Tagine|Chickpeas 1 cup; Spinach 3 cup; Tomato 1 cup; Cumin 1 tsp; Olive oil 2 tbsp
sweet|Mhalbi Orange|Milk 3 cup; Rice 0.25 cup; Orange blossom water 1 tbsp; Sugar 2 tbsp
grill|Lamb Kefta Skewers|Ground lamb 1 lb; Parsley 0.25 cup; Cumin 1 tsp; Olive oil 1 tbsp
simmer|Artichoke and Pea Tagine|Artichoke 2 cup; Pea 1 cup; Lemon 1 pcs; Olive oil 2 tbsp
`),
  pack('Egypt', 'Egyptian', 'eg2', `
simmer|Koshari Lentils|Lentils 1 cup; Pasta 1 cup; Tomato 1 cup; Onion 1 cup; Cumin 1 tsp; Vegetable oil 2 tbsp
simmer|Molokhia with Rabbit|Molokhia leaves 4 cup; Rabbit 1 lb; Garlic 4 pcs; Coriander 1 tsp; Vegetable oil 2 tbsp
fry|Taameya Plate|Fava beans 2 cup; Cilantro 0.5 cup; Cumin 1 tsp
simmer|Shorbet Khodar|Zucchini 1 cup; Potato 1 cup; Carrot 1 cup; Onion 0.5 cup; Vegetable oil 1 tbsp
grill|Kofta with Tahini|Ground beef 1 lb; Tahini 3 tbsp; Parsley 0.25 cup; Onion 0.5 cup
sweet|Basbousa Coconut|Semolina 2 cup; Coconut 0.5 cup; Yogurt 0.5 cup; Sugar syrup 0.5 cup
simmer|Bamya with Lamb|Okra 2 cup; Lamb 0.5 lb; Tomato 1 cup; Onion 1 pcs; Vegetable oil 1 tbsp
rice|Roz bel Shaaryia|Vermicelli 0.5 cup; Butter 2 tbsp
salad|Salata Tahina|Tahini 3 tbsp; Lemon 1 pcs; Tomato 1 cup; Parsley 0.25 cup
simmer|Fish Sayadiya|Fish 1 lb; Onion 2 cup; Cumin 1 tsp; Vegetable oil 3 tbsp
fry|Eggplant Sambousek|Eggplant 1 cup; Onion 0.5 cup; Flour 1 cup
simmer|Spinach Fatta|Spinach 3 cup; Pita 2 pcs; Garlic 3 pcs; Vinegar 1 tbsp; Olive oil 2 tbsp
sweet|Om Ali Nuts|Puff pastry 2 cup; Milk 2 cup; Almond 0.25 cup; Raisin 2 tbsp
simmer|Potato Tagine Egypt|Potato 2 cup; Beef 0.5 lb; Tomato 1 cup; Onion 1 pcs; Vegetable oil 1 tbsp
grill|Chicken Pane Grill|Chicken thighs 1 lb; Lemon 1 pcs; Garlic 2 pcs; Olive oil 1 tbsp
salad|Beet and Tahini|Beet 2 cup; Tahini 2 tbsp; Lemon 1 pcs
`),
  pack('Congo', 'Congolese', 'cg2', `
simmer|Saka Saka with Peanut|Cassava leaves 3 cup; Peanut butter 0.25 cup; Palm oil 2 tbsp; Smoked fish 0.5 lb
simmer|Liboke de Viande|Beef 1 lb; Spinach 2 cup; Onion 0.5 cup; Palm oil 2 tbsp
grill|Makayabu Grille|Salt fish 1 lb; Onion 0.5 cup; Chili 1 pcs; Vegetable oil 1 tbsp
simmer|Madesu with Plantain|Canned kidney beans 1 cup; Plantain 2 pcs; Onion 0.5 cup; Vegetable oil 1 tbsp
fry|Mikate Sucre|Flour 2 cup; Sugar 0.25 cup; Warm water 0.75 cup
simmer|Pondu with Eggplant|Cassava leaves 3 cup; Eggplant 1 cup; Palm oil 3 tbsp
simmer|Ntaba Sauce Tomate|Goat 1 lb; Tomato 1 cup; Onion 1 pcs; Garlic 2 pcs; Vegetable oil 2 tbsp
rice|Riz a la Sauce Arachide|Peanut butter 0.5 cup; Chicken thighs 0.5 lb; Tomato 0.5 cup; Onion 0.5 cup
simmer|Fumbwa Peanut|Spinach 3 cup; Peanut butter 0.25 cup; Palm oil 1 tbsp
grill|Brochettes de Porc|Pork 1 lb; Onion 1 cup; Garlic 2 pcs; Vegetable oil 1 tbsp
simmer|Soupe de Legumes|Cabbage 1 cup; Carrot 1 cup; Fish 0.5 lb; Palm oil 1 tbsp
boil|Fufu Manioc|Cassava flour 2 cup
simmer|Sauce Graine Legumes|Palm nut sauce 1 cup; Spinach 2 cup; Onion 0.5 cup
`),
  pack('Greece', 'Greek', 'gr2', `
simmer|Gigantes with Greens|Butter beans 2 cup; Spinach 2 cup; Tomato 1 cup; Olive oil 2 tbsp
grill|Pork Souvlaki Lemon|Pork 1 lb; Lemon 1 pcs; Oregano 1 tsp; Olive oil 2 tbsp
salad|Tomato and Feta|Tomato 2 cup; Feta 0.5 cup; Oregano 1 tsp; Olive oil 2 tbsp
simmer|Chickpeas with Spinach|Chickpeas 2 cup; Spinach 2 cup; Lemon 1 pcs; Olive oil 2 tbsp
fry|Zucchini Fritters|Zucchini 2 cup; Flour 0.25 cup; Mint 1 tbsp; Egg 1 pcs
sweet|Rizogalo Cinnamon|Milk 3 cup; Sugar 0.25 cup; Cinnamon 1 tsp
simmer|Green Beans Lathera|Green beans 3 cup; Tomato 1 cup; Potato 1 cup; Olive oil 3 tbsp
bake|Tyropita|Feta 1 cup; Phyllo 6 pcs; Egg 1 pcs; Milk 0.5 cup
simmer|Fish Soup Kakavia|Fish 1 lb; Potato 1 cup; Carrot 1 cup; Olive oil 2 tbsp
salad|Cabbage Salad Greek|Cabbage 3 cup; Lemon 1 pcs; Olive oil 2 tbsp
grill|Lamb Souvlaki|Lamb 1 lb; Lemon 1 pcs; Oregano 1 tsp; Olive oil 1 tbsp
simmer|Orzo and Tomato|Orzo 1.5 cup; Tomato 1 cup; Olive oil 2 tbsp
sweet|Loukoumades Honey|Flour 1 cup; Yeast 1 tsp; Honey 0.5 cup
simmer|Lentil and Carrot|Lentils 1.5 cup; Carrot 1 cup; Olive oil 2 tbsp
fry|Cheese Saganaki|Kefalotyri 0.5 lb; Flour 2 tbsp
simmer|Peas and Potato|Pea 2 cup; Potato 1 cup; Dill 1 tbsp; Olive oil 2 tbsp
`),
  pack('Spain', 'Spanish', 'es2', `
simmer|Potaje de Lentejas|Lentils 1.5 cup; Potato 1 cup; Paprika 1 tsp; Olive oil 2 tbsp
grill|Gambas a la Plancha|Shrimp 1 lb; Garlic 3 pcs; Olive oil 2 tbsp; Lemon 1 pcs
simmer|Pollo en Pepitoria|Chicken thighs 1 lb; Almond 0.25 cup; Egg 1 pcs; Saffron 0.25 tsp; Olive oil 2 tbsp
rice|Arroz Caldoso|Fish 0.5 lb; Shrimp 0.5 lb; Tomato 0.5 cup; Saffron 0.25 tsp; Olive oil 1 tbsp
salad|Pipirrana|Tomato 1 cup; Bell pepper 1 cup; Onion 0.5 cup; Tuna 0.5 cup; Olive oil 2 tbsp
simmer|Albondigas en Salsa|Ground beef 1 lb; Breadcrumbs 0.5 cup; Tomato 1 cup; Almond 2 tbsp; Olive oil 2 tbsp
fry|Patatas a lo Pobre|Potato 3 cup; Onion 1 cup; Bell pepper 1 cup; Olive oil 3 tbsp
simmer|Cocido de Garbanzos|Chickpeas 2 cup; Cabbage 1 cup; Potato 1 cup; Paprika 1 tsp
sweet|Leche Frita|Milk 2 cup; Cornstarch 0.25 cup; Sugar 0.25 cup; Egg 1 pcs
grill|Chuleton|Beef 1 lb; Olive oil 1 tbsp
simmer|Judias con Chorizo|White beans 2 cup; Chorizo 0.25 lb; Paprika 1 tsp; Olive oil 1 tbsp
salad|Remojon|Orange 2 cup; Salt cod 0.5 lb; Olive 0.25 cup; Olive oil 2 tbsp
simmer|Sopa Castellana|Bread 2 cup; Garlic 4 pcs; Paprika 1 tsp; Egg 2 pcs; Olive oil 2 tbsp
fry|Boquerones|Anchovy 1 lb; Flour 0.5 cup
simmer|Cordero Estofado|Lamb 1 lb; Potato 1 cup; White wine 0.5 cup; Garlic 3 pcs; Olive oil 2 tbsp
sweet|Torrijas|Bread 4 pcs; Milk 1 cup; Egg 2 pcs; Sugar 2 tbsp
simmer|Menestra|Artichoke 1 cup; Pea 1 cup; Green beans 1 cup; Egg 1 pcs; Olive oil 2 tbsp
`),
  pack('Germany', 'German', 'de2', `
simmer|Linseneintopf|Lentils 1.5 cup; Carrot 1 cup; Potato 1 cup; Sausage 0.5 lb
simmer|Weisskohl Eintopf|Cabbage 3 cup; Potato 1 cup; Caraway 1 tsp; Sausage 0.5 lb
grill|Nurnberger|Pork sausage 1 lb; Sauerkraut 1 cup
simmer|Senfgurken|Cucumber 2 cup; Mustard 1 tbsp; Dill 1 tbsp; Vinegar 2 tbsp
sweet|Streuselkuchen|Flour 2 cup; Butter 0.5 cup; Sugar 0.5 cup
simmer|Hackbraten|Ground beef 1 lb; Onion 0.5 cup; Egg 1 pcs; Breadcrumbs 0.5 cup
salad|Krautsalat|Cabbage 3 cup; Vinegar 2 tbsp; Oil 1 tbsp; Caraway 0.5 tsp
simmer|Pilzragout|Mushroom 3 cup; Cream 0.5 cup; Onion 0.5 cup; Butter 1 tbsp
fry|Kartoffelpuffer|Potato 3 cup; Onion 0.25 cup; Egg 1 pcs
simmer|Bohneneintopf|Green beans 2 cup; Potato 1 cup; Bacon 0.25 lb
sweet|Quarkkeulchen|Potato 1 cup; Quark 1 cup; Flour 0.5 cup; Egg 1 pcs
simmer|Selleriesuppe|Celeriac 2 cup; Potato 1 cup; Onion 0.5 cup; Butter 1 tbsp
grill|Kasseler|Smoked pork 1 lb; Sauerkraut 2 cup
simmer|Erbseneintopf|Split peas 1.5 cup; Carrot 1 cup; Potato 1 cup
salad|Gurkensalat Dill|Cucumber 2 cup; Dill 1 tbsp; Sour cream 0.25 cup; Vinegar 1 tbsp
simmer|Rindergulasch|Beef 1 lb; Onion 1 cup; Paprika 1 tbsp; Tomato 0.5 cup
sweet|Apfelkuchlein|Apple 2 cup; Flour 0.5 cup; Milk 0.5 cup; Sugar 1 tbsp
`),
  pack('Ireland', 'Irish', 'ie2', `
simmer|Beef and Barley|Beef 1 lb; Barley 0.5 cup; Carrot 1 cup; Onion 1 pcs
simmer|Bacon and Potato|Bacon 1 lb; Potato 2 cup; Cabbage 2 cup
bake|Wheaten Bread|Whole wheat flour 2 cup; Buttermilk 1 cup; Baking soda 1 tsp
simmer|Smoked Cod Chowder|Smoked cod 1 lb; Potato 1 cup; Milk 2 cup; Onion 0.5 cup
grill|Grilled Herring|Herring 1 lb; Lemon 1 pcs; Butter 1 tbsp
simmer|Leek Soup|Leek 2 cup; Potato 1 cup; Butter 2 tbsp
sweet|Apple and Oat Crumble|Apple 3 cup; Oats 1 cup; Butter 3 tbsp; Sugar 2 tbsp
simmer|Lamb and Turnip|Lamb 1 lb; Turnip 2 cup; Onion 1 pcs
fry|Boxty Pancake|Potato 2 cup; Flour 0.5 cup; Milk 0.5 cup
simmer|Mussel and Leek|Mussel 2 lb; Leek 1 cup; Cream 0.5 cup
salad|Beet and Cabbage|Beet 1 cup; Cabbage 2 cup; Vinegar 1 tbsp; Butter 1 tbsp
simmer|Yellow Split Pea|Yellow split peas 1.5 cup; Bacon 0.25 lb; Onion 1 pcs
bake|Barmbrack|Flour 2 cup; Tea 1 cup; Mixed fruit 1 cup; Egg 1 pcs
simmer|Celeriac and Apple|Celeriac 2 cup; Apple 1 cup; Onion 0.5 cup; Butter 1 tbsp
grill|Lamb Chops Mint|Lamb 1 lb; Mint 1 tbsp; Butter 1 tbsp
simmer|Potato and Kale|Potato 2 cup; Kale 2 cup; Butter 2 tbsp
sweet|Brown Soda|Whole wheat flour 2 cup; Buttermilk 1.5 cup; Molasses 1 tbsp
simmer|Rabbit and Cider|Rabbit 1 lb; Cider 1 cup; Onion 1 pcs; Bacon 2 pcs
`),
  pack('Sweden', 'Swedish', 'se2', `
simmer|Kottfarssas|Ground beef 1 lb; Cream 0.5 cup; Soy sauce 1 tbsp; Onion 0.5 cup
simmer|Fiskbullar|Fish 1 lb; Potato 1 cup; Dill 2 tbsp; Cream 0.25 cup
sweet|Pepparkaksdeg Bake|Flour 2 cup; Butter 0.5 cup; Molasses 0.25 cup; Ginger 1 tsp
simmer|Morotssoppa|Carrot 3 cup; Onion 0.5 cup; Ginger 1 tsp; Butter 1 tbsp
grill|Stekt Falukorv|Falukorv 1 lb; Mustard 1 tbsp
simmer|Potatissoppa|Potato 3 cup; Leek 1 cup; Butter 1 tbsp
salad|Rodbetssallad|Beet 2 cup; Apple 1 cup; Vinegar 1 tbsp
simmer|Kalsoppa|Cabbage 3 cup; Potato 1 cup; Allspice 0.5 tsp
sweet|Kladdkaka Cocoa|Butter 0.5 cup; Cocoa 0.25 cup; Sugar 0.75 cup; Egg 2 pcs; Flour 0.5 cup
simmer|Laxsallad|Cooked salmon 1 cup; Potato 1 cup; Dill 2 tbsp; Sour cream 0.25 cup
fry|Raggmunk Bacon|Potato 2 cup; Flour 0.25 cup; Bacon 0.25 lb; Egg 1 pcs
simmer|Korv med Broccoli|Sausage 1 lb; Broccoli 2 cup; Cream 0.25 cup
salad|Gurksallad|Cucumber 2 cup; Dill 1 tbsp; Vinegar 1 tbsp; Sugar 1 tsp
simmer|Bruna Bonor|Brown beans 2 cup; Vinegar 1 tbsp; Syrup 1 tbsp
sweet|Semla Cardamom|Flour 2 cup; Milk 0.5 cup; Cardamom 1 tsp; Almond paste 0.5 cup; Cream 0.5 cup
simmer|Kycklinggryta|Chicken thighs 1 lb; Leek 1 cup; Cream 0.5 cup; Potato 1 cup
grill|Torsk med Agg|Cod 1 lb; Egg 2 pcs; Butter 2 tbsp; Dill 1 tbsp
simmer|Rotmos Butter|Rutabaga 2 cup; Carrot 1 cup; Potato 1 cup; Butter 2 tbsp
sweet|Ugnspannkaka Bacon|Milk 2 cup; Flour 1 cup; Egg 2 pcs; Bacon 0.25 lb
simmer|Soppa med Kottfars|Ground beef 0.5 lb; Cabbage 2 cup; Potato 1 cup
salad|Sill och Potatis|Pickled herring 1 cup; Potato 2 cup; Onion 0.5 cup
`),
  pack('Turkey', 'Turkish', 'tr2', `
simmer|Ezogelin Soup|Red lentils 0.5 cup; Bulgur 0.5 cup; Mint 1 tbsp; Tomato paste 1 tbsp; Olive oil 1 tbsp
grill|Adana Style Kofte|Ground lamb 1 lb; Paprika 1 tsp; Onion 0.5 cup
simmer|Turlu|Eggplant 1 cup; Zucchini 1 cup; Potato 1 cup; Tomato 1 cup; Olive oil 2 tbsp
salad|Piyaz Beans|White beans 2 cup; Onion 0.5 cup; Parsley 0.25 cup; Olive oil 2 tbsp
fry|Mucver Dill|Zucchini 2 cup; Flour 0.25 cup; Dill 2 tbsp; Egg 1 pcs
simmer|Etli Bamya|Okra 2 cup; Beef 0.5 lb; Tomato 1 cup; Onion 0.5 cup; Olive oil 1 tbsp
sweet|Sutlac Firin|Milk 3 cup; Sugar 0.25 cup
rice|Domatesli Pilav|Tomato 1 cup; Butter 2 tbsp
simmer|Kereviz Yemegi|Celeriac 2 cup; Carrot 1 cup; Olive oil 2 tbsp; Lemon 1 pcs
grill|Levrek Izgara|Sea bass 1 lb; Lemon 1 pcs; Olive oil 1 tbsp
salad|Roka Salata|Arugula 3 cup; Tomato 1 cup; Olive oil 2 tbsp; Lemon 1 pcs
simmer|Karnabahar|Cauliflower 3 cup; Tomato 1 cup; Onion 0.5 cup; Olive oil 2 tbsp
fry|Sigara with Potato|Phyllo 6 pcs; Potato 1 cup; Parsley 2 tbsp
simmer|Tavuk Haslama|Chicken thighs 1 lb; Carrot 1 cup; Potato 1 cup
sweet|Revani Yogurt|Semolina 1 cup; Yogurt 0.5 cup; Sugar 0.5 cup; Egg 2 pcs
simmer|Barbunya Pilaki|Cranberry beans 2 cup; Carrot 0.5 cup; Olive oil 2 tbsp; Tomato 0.5 cup
grill|Kuzu Sis|Lamb 1 lb; Olive oil 1 tbsp; Oregano 1 tsp
`),
  pack('Israel', 'Israeli', 'il2', `
simmer|Mujadara with Rice|Lentils 1 cup; Onion 2 cup; Cumin 1 tsp; Olive oil 3 tbsp
salad|Israeli Chopped Salad|Tomato 1 cup; Cucumber 1 cup; Parsley 0.25 cup; Lemon 1 pcs; Olive oil 2 tbsp
grill|Chicken Thighs Paprika|Chicken thighs 1 lb; Paprika 1 tsp; Cumin 1 tsp; Olive oil 1 tbsp
simmer|White Bean Tomato|White beans 2 cup; Tomato 1 cup; Onion 1 pcs; Paprika 1 tsp; Olive oil 1 tbsp
fry|Falafel Herbs|Chickpeas 2 cup; Parsley 0.5 cup; Cilantro 0.5 cup; Cumin 1 tsp
sweet|Malabi Rose|Milk 3 cup; Cornstarch 3 tbsp; Sugar 0.25 cup; Rose water 1 tbsp
salad|Matbucha Pepper|Tomato 2 cup; Bell pepper 1 cup; Garlic 2 pcs; Olive oil 2 tbsp
simmer|Orez with Chicken|Chicken thighs 1 lb; Onion 0.5 cup; Paprika 1 tsp; Olive oil 1 tbsp
grill|Kebab with Parsley|Ground beef 1 lb; Parsley 0.25 cup; Onion 0.5 cup; Cumin 1 tsp
salad|Cabbage Salad Lemon|Cabbage 3 cup; Lemon 1 pcs; Olive oil 2 tbsp
simmer|Pumpkin and Lentils|Pumpkin 2 cup; Red lentils 0.5 cup; Cumin 1 tsp; Olive oil 2 tbsp
fry|Bourekas Cheese|Phyllo 6 pcs; Cheese 1 cup; Egg 1 pcs
simmer|Green Bean Stew|Green beans 3 cup; Tomato 1 cup; Onion 0.5 cup; Olive oil 2 tbsp
sweet|Date and Tahini|Date 1 cup; Tahini 3 tbsp; Sesame 1 tbsp
salad|Beet and Labneh|Beet 2 cup; Labneh 0.5 cup; Olive oil 1 tbsp
simmer|Fish in Tomato|Fish 1 lb; Tomato 2 cup; Cilantro 0.25 cup; Paprika 1 tsp; Olive oil 2 tbsp
grill|Eggplant and Tahini|Eggplant 2 pcs; Tahini 2 tbsp; Lemon 1 pcs; Olive oil 1 tbsp
simmer|Chickpea and Spinach|Chickpeas 1 cup; Spinach 3 cup; Cumin 1 tsp; Olive oil 2 tbsp
sweet|Honey Semolina|Semolina 1 cup; Yogurt 0.5 cup; Honey 3 tbsp
`),
  pack('Lebanon', 'Lebanese', 'lb2', `
simmer|Loubieh bil Zeit|Green beans 3 cup; Tomato 1 cup; Onion 1 pcs; Olive oil 3 tbsp
salad|Tabbouleh Parsley|Parsley 3 cup; Bulgur 0.5 cup; Tomato 1 cup; Lemon 1 pcs; Olive oil 3 tbsp
grill|Kafta with Tomato|Ground lamb 1 lb; Tomato 1 cup; Parsley 0.25 cup; Onion 0.5 cup
simmer|Adas bil Hamod|Lentils 1 cup; Chard 2 cup; Lemon 1 pcs; Olive oil 2 tbsp
fry|Falafel Greens|Chickpeas 2 cup; Parsley 0.5 cup; Cumin 1 tsp
sweet|Namoura Syrup|Semolina 2 cup; Yogurt 0.5 cup; Sugar syrup 0.5 cup
simmer|Bamia bil Lahme|Okra 2 cup; Lamb 0.5 lb; Tomato 1 cup; Olive oil 1 tbsp
salad|Fattoush Radish|Lettuce 2 cup; Radish 0.5 cup; Pita 1 pcs; Sumac 1 tsp; Olive oil 2 tbsp
grill|Samak with Tahini|Fish 1 lb; Tahini 3 tbsp; Lemon 1 pcs; Olive oil 1 tbsp
simmer|Freekeh with Chicken|Freekeh 1 cup; Chicken thighs 1 lb; Cinnamon 0.25 tsp; Olive oil 1 tbsp
salad|Salata with Mint|Tomato 1 cup; Cucumber 1 cup; Mint 2 tbsp; Lemon 1 pcs; Olive oil 2 tbsp
simmer|Potato Cilantro Stew|Potato 3 cup; Cilantro 0.5 cup; Lemon 1 pcs; Olive oil 2 tbsp
fry|Cheese Rolls|Phyllo 6 pcs; Akkawi cheese 1 cup
sweet|Maamoul Walnut|Semolina 2 cup; Walnut 0.5 cup; Butter 0.5 cup
simmer|Fasolia with Beef|White beans 2 cup; Beef 0.5 lb; Tomato 1 cup; Olive oil 1 tbsp
grill|Lahem with Onion|Lamb 1 lb; Onion 1 cup; Olive oil 1 tbsp
simmer|Spinach and Chickpeas|Spinach 3 cup; Chickpeas 1 cup; Lemon 1 pcs; Olive oil 2 tbsp
`),
  pack('Mexico', 'Mexican', 'mx2', `
simmer|Pollo en Adobo|Chicken thighs 1 lb; Chili powder 2 tbsp; Tomato 1 cup; Onion 0.5 cup; Vegetable oil 1 tbsp
simmer|Caldo Tlalpeno|Chicken thighs 1 lb; Chickpeas 0.5 cup; Carrot 0.5 cup; Chipotle 1 tbsp
fry|Sopes|Masa 1 cup; Black beans 0.5 cup; Cheese 0.5 cup; Lettuce 1 cup
simmer|Entomatado de Huevo|Egg 4 pcs; Tomato 2 cup; Onion 0.5 cup; Vegetable oil 1 tbsp
grill|Carne Asada con Cebolla|Beef 1 lb; Onion 1 cup; Lime 1 pcs; Vegetable oil 1 tbsp
rice|Arroz Blanco|Onion 0.25 cup; Vegetable oil 1 tbsp
simmer|Frijoles Charros|Canned pinto beans 2 cup; Bacon 0.25 lb; Onion 0.5 cup; Tomato 0.5 cup
salad|Xec de Cebolla|Onion 1 cup; Sour orange 0.25 cup; Cilantro 2 tbsp
simmer|Costillas en Salsa|Pork ribs 1.5 lb; Tomato 1 cup; Chili powder 1 tbsp; Vegetable oil 1 tbsp
sweet|Arroz con Leche Canela|Milk 3 cup; Cinnamon 1 tsp; Sugar 0.25 cup
fry|Gorditas de Frijol|Masa 1 cup; Black beans 0.5 cup
simmer|Sopa de Elote|Corn 2 cup; Milk 1 cup; Onion 0.25 cup; Butter 1 tbsp
`),
  pack('Jamaica', 'Jamaican', 'jm2', `
simmer|Brown Stew Beef|Beef 1 lb; Onion 1 pcs; Bell pepper 0.5 cup; Thyme 1 tsp; Vegetable oil 2 tbsp
simmer|Stew Pork|Pork 1 lb; Onion 1 pcs; Thyme 1 tsp; Tomato 0.5 cup; Vegetable oil 1 tbsp
rice|Coconut Rice|Coconut milk 1 cup; Thyme 1 tsp; Scallion 1 tbsp
fry|Festival Dumpling|Flour 1 cup; Cornmeal 0.5 cup; Sugar 1 tbsp
simmer|Callaloo and Saltfish|Callaloo 3 cup; Salt cod 0.5 lb; Onion 0.5 cup; Tomato 0.5 cup; Vegetable oil 1 tbsp
grill|Jerk Chicken Thighs|Chicken thighs 1 lb; Allspice 1 tsp; Thyme 1 tsp; Scallion 0.25 cup; Vegetable oil 1 tbsp
simmer|Red Peas Soup|Canned kidney beans 1.5 cup; Yam 1 cup; Dumpling dough 0.5 cup; Coconut milk 1 cup
sweet|Sweet Potato Pone|Sweet potato 2 cup; Coconut milk 1 cup; Sugar 0.25 cup; Flour 0.25 cup
simmer|Escovitch Kingfish|Fish 1 lb; Carrot 1 cup; Onion 1 cup; Vinegar 0.5 cup; Vegetable oil 2 tbsp
fry|Bammy Cakes|Cassava 2 cup
simmer|Pumpkin Soup|Pumpkin 3 cup; Coconut milk 1 cup; Thyme 1 tsp; Scallion 2 tbsp
grill|Roast Yam|Yam 2 cup; Butter 1 tbsp
simmer|Chicken Foot Soup|Chicken 1 lb; Yam 1 cup; Carrot 0.5 cup; Thyme 1 tsp
fry|Saltfish Accra|Salt cod 0.5 lb; Flour 1 cup; Onion 0.25 cup
simmer|Ital Pumpkin|Pumpkin 2 cup; Callaloo 2 cup; Coconut milk 1 cup
sweet|Coconut Drops|Coconut 2 cup; Ginger 1 tbsp; Sugar 0.5 cup
simmer|Pepper Shrimp|Shrimp 1 lb; Scotch bonnet 1 pcs; Thyme 1 tsp; Butter 1 tbsp
grill|Grilled Breadfruit|Breadfruit 1 pcs; Butter 2 tbsp
simmer|Mannish Water|Goat 1 lb; Yam 1 cup; Scallion 2 tbsp; Thyme 1 tsp
fry|Gizzada Coconut|Coconut 1 cup; Sugar 0.25 cup; Flour 0.25 cup
`),
  pack('Haiti', 'Haitian', 'ht2', `
simmer|Poulet aux Champignons|Chicken thighs 1 lb; Mushroom 2 cup; Onion 1 pcs; Vegetable oil 2 tbsp
rice|Diri ak Sos Pwa|Canned kidney beans 1 cup; Onion 0.5 cup; Thyme 1 tsp; Vegetable oil 1 tbsp
fry|Bannann Fri|Ripe plantain 3 pcs
simmer|Bouyon Kabrit|Goat 1 lb; Plantain 2 pcs; Cabbage 1 cup; Yam 1 cup
grill|Tasso Beef|Beef 1 lb; Lime 1 pcs; Garlic 3 pcs; Thyme 1 tsp; Vegetable oil 1 tbsp
simmer|Sos Pwa Rouj|Canned kidney beans 2 cup; Onion 1 pcs; Tomato 0.5 cup; Vegetable oil 1 tbsp
sweet|Pen Patat Banana|Sweet potato 2 cup; Banana 2 pcs; Coconut milk 1 cup
fry|Marinad Cod|Salt cod 0.5 lb; Flour 1 cup; Onion 0.25 cup
simmer|Legim Chade|Chayote 2 cup; Cabbage 1 cup; Carrot 1 cup; Beef 0.5 lb; Vegetable oil 1 tbsp
grill|Lambi Creole|Conch 1 lb; Lime 1 pcs; Thyme 1 tsp; Butter 1 tbsp
rice|Diri Cole|Onion 0.5 cup; Butter 2 tbsp
salad|Pikliz Chou|Cabbage 2 cup; Carrot 1 cup; Vinegar 0.5 cup; Scotch bonnet 1 pcs
simmer|Mayi ak Sòs|Cornmeal 1 cup; Bean sauce 0.5 cup; Butter 1 tbsp
fry|Tablet Pistache|Peanut 2 cup; Sugar 0.5 cup
simmer|Poisson en Sauce|Fish 1 lb; Tomato 1 cup; Onion 0.5 cup; Thyme 1 tsp; Vegetable oil 1 tbsp
sweet|Doukounou Banana|Cornmeal 1 cup; Banana 2 pcs; Milk 1 cup; Sugar 2 tbsp
grill|Porc Boucane|Pork 1 lb; Sour orange 0.25 cup; Garlic 3 pcs; Thyme 1 tsp
simmer|Soup Joumou Beans|Beef 0.5 lb; Cabbage 1 cup; Carrot 1 cup; Potato 1 cup
`),
  pack('Cuba', 'Cuban', 'cu2', `
simmer|Picadillo with Olives|Ground beef 1 lb; Potato 1 cup; Olive 0.25 cup; Tomato 1 cup; Cumin 1 tsp
simmer|Ropa Style Beef|Beef 1 lb; Bell pepper 1 cup; Onion 1 cup; Tomato 1 cup; Cumin 1 tsp
rice|Moros Home|Black beans 1 cup; Onion 0.5 cup; Cumin 1 tsp; Olive oil 2 tbsp
grill|Lechon Mojo|Pork 2 lb; Sour orange 0.5 cup; Garlic 6 pcs; Oregano 1 tsp
simmer|Fricase de Puerco|Pork 1 lb; Potato 1 cup; Olive 0.25 cup; Cumin 1 tsp; Olive oil 1 tbsp
fry|Tostones de Platano|Green plantain 3 pcs
simmer|Camarones a la Criolla|Shrimp 1 lb; Tomato 1 cup; Bell pepper 0.5 cup; Cumin 1 tsp; Olive oil 2 tbsp
salad|Ensalada de Tomate|Tomato 2 cup; Onion 0.5 cup; Olive oil 2 tbsp; Vinegar 1 tbsp
sweet|Flan de Leche|Milk 2 cup; Egg 4 pcs; Sugar 0.5 cup
simmer|Potaje de Garbanzos|Chickpeas 2 cup; Potato 1 cup; Spinach 1 cup; Paprika 1 tsp; Olive oil 1 tbsp
grill|Pescado Encebollado|Fish 1 lb; Onion 1 cup; Lime 1 pcs; Olive oil 1 tbsp
simmer|Quimbombo con Pollo|Okra 2 cup; Chicken thighs 0.5 lb; Tomato 0.5 cup; Vegetable oil 1 tbsp
rice|Arroz Amarillo|Saffron 0.25 tsp; Onion 0.25 cup; Olive oil 1 tbsp
fry|Yuca con Mojo|Cassava 2 cup; Garlic 4 pcs; Sour orange 0.25 cup; Olive oil 2 tbsp
simmer|Boliche de Res|Beef 1.5 lb; Onion 1 pcs; Wine 0.5 cup; Potato 1 cup
sweet|Boniatillo de Coco|Sweet potato 2 cup; Coconut milk 0.5 cup; Sugar 0.25 cup
simmer|Chilindron de Cerdo|Pork 1 lb; Bell pepper 1 cup; Tomato 1 cup; Olive oil 2 tbsp
salad|Ensalada de Repollo|Cabbage 3 cup; Lime 1 pcs; Olive oil 1 tbsp
fry|Mariquitas de Platano|Green plantain 2 pcs
`),
  pack('Puerto Rico', 'Puerto Rican', 'pr2', `
simmer|Arroz con Pollo Criollo|Chicken thighs 1 lb; Sofrito 0.25 cup; Pea 0.5 cup; Olive oil 1 tbsp
simmer|Habichuelas Rosadas Guisadas|Pink beans 2 cup; Sofrito 0.25 cup; Potato 0.5 cup; Olive oil 1 tbsp
fry|Tostones con Ajo|Green plantain 3 pcs; Garlic 2 pcs
simmer|Carne Guisada con Papas|Beef 1 lb; Potato 1 cup; Sofrito 0.25 cup; Olive oil 1 tbsp
grill|Chuletas|Pork 1 lb; Garlic 3 pcs; Oregano 1 tsp; Olive oil 1 tbsp
sweet|Tembleque de Coco|Coconut milk 2 cup; Cornstarch 0.25 cup; Sugar 0.25 cup
simmer|Asopao de Camarones|Shrimp 1 lb; Sofrito 0.25 cup; Tomato 0.5 cup
fry|Alcapurrias de Yautia|Taro 2 cup; Ground beef 0.5 lb; Sofrito 2 tbsp
simmer|Pollo en Fricasé|Chicken thighs 1 lb; Potato 1 cup; Olive 0.25 cup; Sofrito 0.25 cup
rice|Arroz Mamposteao|Canned kidney beans 1 cup; Sofrito 0.25 cup; Olive oil 1 tbsp
salad|Ensalada de Coditos Fria|Pasta 2 cup; Mayonnaise 0.5 cup; Pea 0.5 cup
grill|Chillo al Ajillo|Snapper 1 lb; Garlic 4 pcs; Lime 1 pcs; Olive oil 2 tbsp
simmer|Gandules con Calabaza|Pigeon peas 1 cup; Squash 1 cup; Sofrito 0.25 cup; Olive oil 1 tbsp
sweet|Arroz con Coco|Coconut milk 2 cup; Sugar 0.25 cup; Cinnamon 0.5 tsp
fry|Sorullitos|Cornmeal 1 cup; Cheese 0.5 cup; Butter 1 tbsp
simmer|Bacalao a la Vizcaina PR|Salt cod 1 lb; Potato 1 cup; Sofrito 0.25 cup; Olive oil 2 tbsp
grill|Pernil de Cerdo|Pork 2 lb; Garlic 6 pcs; Oregano 1 tsp; Sour orange 0.25 cup
simmer|Sancocho de Pollo|Chicken thighs 0.5 lb; Plantain 2 pcs; Yam 1 cup; Corn 1 cup
sweet|Majarete de Maiz|Corn 2 cup; Coconut milk 1 cup; Sugar 0.25 cup
salad|Guineos en Escabeche Verde|Green banana 3 pcs; Olive 0.25 cup; Vinegar 0.25 cup; Olive oil 2 tbsp
simmer|Carne Molida con Papas|Ground beef 1 lb; Potato 1 cup; Sofrito 0.25 cup
`),
  pack('Trinidad and Tobago', 'Trinidadian', 'tt2', `
simmer|Pelau with Beef|Beef 1 lb; Pigeon peas 1 cup; Coconut milk 1 cup; Caramel 1 tbsp; Thyme 1 tsp
simmer|Curry Channa|Chickpeas 2 cup; Curry powder 1 tbsp; Onion 0.5 cup; Potato 1 cup; Vegetable oil 1 tbsp
fry|Doubles Barra|Flour 1 cup; Yeast 1 tsp; Channa 1 cup
simmer|Stewed Lamb Trinidad|Lamb 1 lb; Caramel 2 tbsp; Onion 1 pcs; Thyme 1 tsp
grill|Bake and Fish|Fish 1 lb; Flour 1 cup; Tamarind sauce 2 tbsp
simmer|Callaloo with Crab|Callaloo 3 cup; Okra 1 cup; Coconut milk 1 cup; Crab 0.5 lb
sweet|Sweet Coconut Bread|Flour 2 cup; Coconut 0.5 cup; Sugar 0.25 cup; Butter 3 tbsp
simmer|Cow Heel and Peas|Cow foot 1 lb; Split peas 0.5 cup; Yam 1 cup
fry|Pholourie Split Pea|Split pea flour 1 cup; Curry powder 1 tsp
simmer|Oil Down Breadfruit|Breadfruit 2 cup; Callaloo 2 cup; Coconut milk 1 cup; Salt fish 0.5 lb
rice|Pigeon Peas and Rice|Pigeon peas 1 cup; Coconut milk 1 cup; Thyme 1 tsp
simmer|Curry Duck Potato|Duck 1 lb; Curry powder 2 tbsp; Potato 1 cup; Onion 1 pcs; Vegetable oil 2 tbsp
fry|Aloo and Channa Pie|Potato 1 cup; Chickpeas 0.5 cup; Flour 1 cup; Cumin 1 tsp
simmer|Stewed Red Beans Coconut|Canned kidney beans 2 cup; Coconut milk 0.5 cup; Onion 1 pcs; Caramel 1 tbsp
sweet|Cassava Pone|Cassava 2 cup; Coconut 0.5 cup; Sugar 0.25 cup; Butter 2 tbsp
simmer|Corn Soup with Dumpling|Corn 2 cup; Dumpling dough 0.5 cup; Coconut milk 1 cup
grill|Shark with Garlic|Fish 1 lb; Garlic 4 pcs; Lime 1 pcs; Vegetable oil 1 tbsp
fry|Saheena Leaves|Taro leaves 8 pcs; Split pea flour 0.5 cup
simmer|Provision and Saltfish|Yam 1 cup; Salt cod 0.5 lb; Coconut milk 0.5 cup; Onion 0.5 cup
`),
  pack('Dominican Republic', 'Dominican', 'do2', `
rice|Moro de Guandules|Pigeon peas 1 cup; Onion 0.5 cup; Coconut milk 0.5 cup; Vegetable oil 1 tbsp
simmer|Pollo Guisado con Papas|Chicken thighs 1 lb; Potato 1 cup; Onion 0.5 cup; Bell pepper 0.25 cup; Vegetable oil 1 tbsp
fry|Tostones con Sal|Green plantain 3 pcs
simmer|Habichuelas con Calabaza|Canned kidney beans 2 cup; Squash 1 cup; Onion 0.5 cup; Vegetable oil 1 tbsp
grill|Chicharron Picante|Pork 1 lb; Lime 1 pcs; Garlic 3 pcs; Oregano 1 tsp
sweet|Habichuelas Dulces|Canned kidney beans 1 cup; Coconut milk 1 cup; Cinnamon 0.5 tsp; Sugar 0.25 cup
simmer|Sancocho de Siete Carnes|Beef 0.5 lb; Pork 0.5 lb; Plantain 2 pcs; Yam 1 cup; Corn 1 cup
salad|Ensalada Verde|Lettuce 2 cup; Tomato 1 cup; Onion 0.25 cup; Olive oil 2 tbsp
fry|Yaniqueque|Flour 2 cup; Butter 2 tbsp
simmer|Pescado con Coco y Yuca|Fish 1 lb; Coconut milk 1 cup; Cassava 1 cup; Onion 0.5 cup
grill|Chivo Liniero|Goat 1 lb; Sour orange 0.25 cup; Onion 1 pcs; Bell pepper 0.5 cup; Vegetable oil 1 tbsp
simmer|Locrio de Cerdo|Pork 0.5 lb; Tomato 0.5 cup; Onion 0.5 cup; Vegetable oil 1 tbsp
sweet|Dulce de Coco|Coconut 2 cup; Sugar 0.5 cup; Cinnamon 0.5 tsp
simmer|Asopao de Cerdo|Pork 0.5 lb; Tomato 0.5 cup; Bell pepper 0.25 cup; Vegetable oil 1 tbsp
fry|Arepitas de Maiz|Corn 1 cup; Flour 0.25 cup; Sugar 1 tbsp
simmer|Carne de Res Guisada|Beef 1 lb; Potato 1 cup; Carrot 0.5 cup; Onion 0.5 cup; Vegetable oil 1 tbsp
salad|Aguacate con Cebolla|Avocado 1 cup; Onion 0.5 cup; Lime 1 pcs; Olive oil 1 tbsp
simmer|Guandules con Coco|Pigeon peas 2 cup; Coconut milk 1 cup; Onion 0.5 cup
sweet|Majarete de Maiz Tierno|Corn 2 cup; Milk 1 cup; Sugar 0.25 cup
grill|Pescado Frito al Limon|Fish 1 lb; Lime 2 pcs; Garlic 2 pcs; Vegetable oil 2 tbsp
simmer|Sopa de Res|Beef 1 lb; Potato 1 cup; Noodles 1 cup; Carrot 0.5 cup
`),
];
