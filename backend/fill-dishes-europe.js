import { pack } from './fill-pack.js';

const greece = pack('Greece', 'Greek', 'gr', `
simmer|Fasolada|White beans 2 cup; Tomato 1 cup; Carrot 1 pcs; Celery 1 pcs; Olive oil 3 tbsp
simmer|Gemista|Tomato 4 pcs; Rice 0.5 cup; Onion 1 pcs; Parsley 0.25 cup; Olive oil 3 tbsp
bake|Moussaka|Eggplant 2 pcs; Potato 2 cup; Ground beef 1 lb; Tomato 1 cup; Milk 1 cup; Butter 2 tbsp; Flour 2 tbsp
grill|Souvlaki|Pork 1 lb; Lemon 1 pcs; Oregano 1 tsp; Olive oil 2 tbsp
salad|Horiatiki Plate|Tomato 2 cup; Cucumber 1 cup; Olives 0.5 cup; Feta 0.5 cup; Olive oil 2 tbsp
simmer|Gigantes Plaki|Butter beans 2 cup; Tomato 1 cup; Parsley 0.25 cup; Olive oil 3 tbsp
fry|Kolokithokeftedes|Zucchini 2 cup; Flour 0.25 cup; Feta 0.5 cup; Mint 1 tbsp; Egg 1 pcs
simmer|Youvetsi|Beef 1 lb; Orzo 1 cup; Tomato 1 cup; Cinnamon 0.25 tsp; Olive oil 2 tbsp
bake|Spanakopita|Spinach 4 cup; Feta 1 cup; Phyllo 8 pcs; Egg 1 pcs; Olive oil 2 tbsp
grill|Chicken Souvlaki|Chicken thighs 1 lb; Lemon 1 pcs; Oregano 1 tsp; Olive oil 2 tbsp
simmer|Revithia|Chickpeas 2 cup; Onion 1 pcs; Lemon 1 pcs; Olive oil 3 tbsp
salad|Dakos|Barley rusk 2 pcs; Tomato 1 cup; Feta 0.5 cup; Olive oil 2 tbsp
fry|Keftedes|Ground beef 1 lb; Breadcrumbs 0.5 cup; Mint 1 tbsp; Egg 1 pcs
simmer|Fish Plaki|Fish 1 lb; Potato 1 cup; Tomato 1 cup; Olive oil 3 tbsp
sweet|Galaktoboureko|Phyllo 8 pcs; Milk 3 cup; Semolina 0.5 cup; Egg 2 pcs; Sugar 0.5 cup
sweet|Loukoumades|Flour 1 cup; Yeast 1 tsp; Honey 0.5 cup
simmer|Prasorizo|Leek 2 cup; Dill 0.25 cup; Olive oil 2 tbsp
simmer|Fakes|Lentils 1.5 cup; Tomato 1 cup; Bay leaf 1 pcs; Olive oil 2 tbsp
grill|Lamb Chops Oregano|Lamb 1 lb; Oregano 1 tsp; Lemon 1 pcs; Olive oil 2 tbsp
salad|Beet Salad Greek|Beet 2 cup; Garlic 1 pcs; Olive oil 2 tbsp; Vinegar 1 tbsp
simmer|Bamies Latheres|Okra 3 cup; Tomato 1 cup; Onion 1 pcs; Olive oil 3 tbsp
fry|Tiganites|Flour 1 cup; Milk 1 cup; Egg 1 pcs
simmer|Artichoke à la Polita|Artichoke 2 cup; Pea 1 cup; Carrot 1 cup; Lemon 1 pcs; Olive oil 2 tbsp
bake|Pastitsio|Pasta 3 cup; Ground beef 1 lb; Tomato 1 cup; Milk 1 cup; Butter 2 tbsp; Flour 2 tbsp
salad|Maroulosalata|Lettuce 3 cup; Dill 2 tbsp; Scallion 0.5 cup; Olive oil 2 tbsp; Lemon 1 pcs
simmer|Chickpea Stew Greek|Chickpeas 2 cup; Spinach 2 cup; Lemon 1 pcs; Olive oil 2 tbsp
grill|Octopus Vinegar|Octopus 1 lb; Vinegar 2 tbsp; Olive oil 2 tbsp
sweet|Rizogalo|Milk 3 cup; Sugar 0.25 cup; Cinnamon 0.5 tsp
simmer|Lamb Fricassee|Lamb 1 lb; Lettuce 3 cup; Dill 0.25 cup; Egg 1 pcs; Lemon 1 pcs; Olive oil 2 tbsp
fry|Saganaki|Kefalotyri 0.5 lb; Flour 0.25 cup
salad|Horta|Dandelion greens 4 cup; Lemon 1 pcs; Olive oil 3 tbsp
simmer|Domatorizo|Tomato 2 cup; Olive oil 2 tbsp
`);

const spain = pack('Spain', 'Spanish', 'es', `
simmer|Tortilla Espanola|Potato 3 cup; Onion 1 cup; Egg 6 pcs; Olive oil 0.5 cup
simmer|Gazpacho|Tomato 3 cup; Cucumber 1 cup; Bell pepper 0.5 cup; Olive oil 3 tbsp; Vinegar 1 tbsp
simmer|Pisto|Zucchini 1 cup; Eggplant 1 cup; Bell pepper 1 cup; Tomato 1 cup; Olive oil 3 tbsp
simmer|Lentejas|Lentils 1.5 cup; Potato 1 cup; Carrot 1 pcs; Paprika 1 tsp; Olive oil 2 tbsp
simmer|Cocido|Chickpeas 1 cup; Beef 0.5 lb; Cabbage 2 cup; Potato 1 cup; Chorizo 0.25 lb
grill|Gambas al Ajillo|Shrimp 1 lb; Garlic 6 pcs; Chili 1 pcs; Olive oil 3 tbsp
simmer|Pollo al Ajillo|Chicken thighs 1 lb; Garlic 8 pcs; White wine 0.5 cup; Olive oil 2 tbsp
rice|Arroz con Pollo|Chicken thighs 1 lb; Bell pepper 0.5 cup; Tomato 1 cup; Saffron 0.25 tsp; Olive oil 2 tbsp
simmer|Fabada|White beans 2 cup; Chorizo 0.25 lb; Paprika 1 tsp
salad|Pan con Tomate|Bread 4 pcs; Tomato 2 cup; Olive oil 2 tbsp
simmer|Albóndigas|Ground beef 1 lb; Breadcrumbs 0.5 cup; Tomato 2 cup; Egg 1 pcs; Olive oil 2 tbsp
bake|Empanada Gallega|Flour 2 cup; Tuna 1 cup; Onion 1 cup; Bell pepper 0.5 cup; Olive oil 3 tbsp
simmer|Marmitako|Tuna 1 lb; Potato 2 cup; Bell pepper 1 cup; Paprika 1 tsp; Olive oil 2 tbsp
simmer|Caldo Gallego|White beans 1 cup; Turnip greens 2 cup; Potato 1 cup
grill|Chuletillas|Lamb 1 lb; Olive oil 1 tbsp
sweet|Flan de Huevo|Milk 2 cup; Egg 4 pcs; Sugar 0.5 cup
simmer|Espinacas con Garbanzos|Spinach 4 cup; Chickpeas 1 cup; Cumin 1 tsp; Paprika 1 tsp; Olive oil 2 tbsp
simmer|Patatas Bravas|Potato 3 cup; Tomato 1 cup; Paprika 1 tsp; Olive oil 3 tbsp
fry|Croquetas|Milk 1 cup; Flour 0.25 cup; Cooked chicken 1 cup; Butter 2 tbsp
simmer|Bacalao a la Vizcaina|Salt cod 1 lb; Tomato 1 cup; Onion 1 cup; Olive oil 3 tbsp
salad|Ensalada Rusa|Potato 2 cup; Carrot 1 cup; Pea 0.5 cup; Mayonnaise 0.5 cup
simmer|Alubias|White beans 2 cup; Tomato 1 cup; Paprika 1 tsp; Olive oil 2 tbsp
grill|Sardinas Asadas|Sardine 1 lb; Lemon 1 pcs; Olive oil 1 tbsp
simmer|Sopa de Ajo|Bread 2 cup; Garlic 6 pcs; Paprika 1 tsp; Egg 2 pcs; Olive oil 3 tbsp
rice|Arroz Negro|Squid 1 lb; Squid ink 1 tbsp; Fish stock 1 cup; Olive oil 2 tbsp
simmer|Callos|Beef tripe 1 lb; Chorizo 0.25 lb; Chickpeas 0.5 cup; Paprika 1 tsp
sweet|Churros|Flour 1 cup; Milk 1 cup; Sugar 2 tbsp
simmer|Merluza en Salsa Verde|Hake 1 lb; Parsley 0.5 cup; White wine 0.25 cup; Olive oil 2 tbsp
simmer|Esqueixada Cooked|Salt cod 1 lb; Tomato 1 cup; Onion 0.5 cup; Olive oil 2 tbsp
simmer|Judias Verdes|Green beans 3 cup; Potato 1 cup; Olive oil 2 tbsp
fry|Bunyols de Bacalla|Salt cod 0.5 lb; Flour 0.5 cup
simmer|Cordero al Horno|Lamb 1.5 lb; Potato 2 cup; Garlic 4 pcs; White wine 0.5 cup; Olive oil 2 tbsp
`);

const germany = pack('Germany', 'German', 'de', `
simmer|Sauerbraten|Beef 1.5 lb; Vinegar 0.5 cup; Onion 1 pcs; Carrot 1 pcs; Ginger snap 2 tbsp
simmer|Rouladen|Beef 1 lb; Mustard 2 tbsp; Pickle 0.5 cup; Bacon 2 pcs; Onion 1 pcs
simmer|Königsberger Klopse|Ground beef 1 lb; Caper 2 tbsp; Egg 1 pcs; Milk 1 cup; Butter 2 tbsp; Flour 2 tbsp
simmer|Linsen mit Spatzle|Lentils 1.5 cup; Carrot 1 pcs; Vinegar 1 tbsp; Sausage 0.5 lb
simmer|Pichelsteiner|Beef 0.5 lb; Pork 0.5 lb; Potato 1 cup; Carrot 1 cup; Cabbage 1 cup
bake|Flammkuchen|Flour 1 cup; Sour cream 0.5 cup; Onion 1 cup; Bacon 0.25 lb
simmer|Himmel und Erde|Potato 2 cup; Apple 2 cup; Blood sausage 0.5 lb; Butter 2 tbsp
simmer|Grunkohl|Kale 4 cup; Sausage 0.5 lb; Onion 1 pcs
simmer|Labskaus|Corned beef 1 lb; Potato 2 cup; Beet 1 cup; Pickle 0.5 cup
grill|Bratwurst Grill|Bratwurst 4 pcs; Onion 1 cup
simmer|Senfeier|Egg 6 pcs; Mustard 2 tbsp; Milk 1 cup; Butter 2 tbsp; Flour 2 tbsp
salad|Gurkensalat|Cucumber 2 cup; Sour cream 0.5 cup; Dill 1 tbsp; Vinegar 1 tbsp
simmer|Kohlrouladen|Cabbage 8 pcs; Ground beef 1 lb; Onion 0.5 cup
simmer|Erbsensuppe|Split peas 1.5 cup; Carrot 1 pcs; Ham 0.25 lb
sweet|Apfelkuchen|Apple 3 cup; Flour 1.5 cup; Butter 6 tbsp; Sugar 0.5 cup; Egg 1 pcs
sweet|Rote Grutze|Mixed berries 3 cup; Sugar 0.25 cup; Cornstarch 2 tbsp
simmer|Rahmspinat|Spinach 4 cup; Cream 0.5 cup; Onion 0.5 cup; Butter 1 tbsp
simmer|Zwiebelfleisch|Beef 1 lb; Onion 3 cup; Caraway 1 tsp; Vinegar 1 tbsp
fry|Reibekuchen|Potato 3 cup; Onion 0.5 cup; Egg 1 pcs
simmer|Maultaschen Broth|Maultaschen 12 pcs; Onion 0.5 cup; Chive 2 tbsp
salad|Wurstsalat|Sausage 0.5 lb; Onion 0.5 cup; Vinegar 2 tbsp; Oil 2 tbsp
simmer|Gulasch|Beef 1 lb; Onion 1 cup; Paprika 1 tbsp; Tomato 0.5 cup
bake|Zwiebelkuchen|Onion 3 cup; Egg 2 pcs; Sour cream 0.5 cup; Bacon 0.25 lb; Flour 1 cup
simmer|Birnen Bohnen und Speck|Pear 2 cup; Green beans 2 cup; Bacon 0.25 lb
sweet|Dampfnudel|Flour 2 cup; Milk 0.5 cup; Yeast 1 tsp; Butter 3 tbsp
simmer|Frikadellen|Ground beef 1 lb; Onion 0.5 cup; Breadcrumbs 0.5 cup; Egg 1 pcs
simmer|Konigsberger style fish|Fish 1 lb; Caper 1 tbsp; Milk 0.5 cup; Butter 1 tbsp
salad|Kasespatzle Side|Spaetzle 3 cup; Cheese 1 cup; Onion 1 cup; Butter 2 tbsp
`);

const ireland = pack('Ireland', 'Irish', 'ie', `
simmer|Coddle|Sausage 0.5 lb; Bacon 0.25 lb; Potato 2 cup; Onion 1 pcs
simmer|Boxty|Potato 2 cup; Flour 0.5 cup; Milk 0.5 cup; Butter 2 tbsp
simmer|Seafood Chowder Ireland|Fish 0.5 lb; Potato 1 cup; Milk 2 cup; Onion 0.5 cup; Butter 2 tbsp
bake|Brown Bread|Whole wheat flour 2 cup; Buttermilk 1.5 cup; Baking soda 1 tsp
simmer|Bacon and Cabbage|Bacon 1 lb; Cabbage 4 cup; Potato 2 cup
simmer|Beef and Guinness Stew|Beef 1 lb; Onion 1 pcs; Carrot 1 cup; Potato 1 cup
grill|Dublin Bay Prawns|Prawn 1 lb; Butter 2 tbsp; Lemon 1 pcs
simmer|Champ|Potato 3 cup; Scallion 1 cup; Milk 0.5 cup; Butter 3 tbsp
sweet|Apple Amber|Apple 3 cup; Breadcrumbs 1 cup; Butter 2 tbsp; Sugar 2 tbsp
simmer|Celeriac Soup|Celeriac 2 cup; Potato 1 cup; Onion 1 pcs; Butter 2 tbsp
salad|Dressed Crab|Crab 1 cup; Bread 2 pcs; Lemon 1 pcs; Butter 2 tbsp
simmer|Lamb Stew with Barley|Lamb 1 lb; Barley 0.5 cup; Carrot 1 cup; Onion 1 pcs
fry|Boxty Cakes|Potato 2 cup; Flour 0.5 cup; Egg 1 pcs
simmer|Smoked Haddock Chowder|Smoked haddock 1 lb; Potato 1 cup; Milk 2 cup; Onion 0.5 cup
bake|Tea Brack|Tea 1 cup; Mixed fruit 1 cup; Flour 1.5 cup; Egg 1 pcs
simmer|Leek and Potato Ireland|Leek 2 cup; Potato 2 cup; Milk 1 cup; Butter 2 tbsp
grill|Grilled Mackerel|Mackerel 1 lb; Lemon 1 pcs; Butter 1 tbsp
simmer|Yellowman Toffee Pot|Butter 4 tbsp; Brown sugar 1 cup; Golden syrup 0.5 cup
salad|Pickled Beet Ireland|Beet 2 cup; Vinegar 0.5 cup; Onion 0.5 cup
simmer|Rabbit Stew|Rabbit 1 lb; Onion 1 pcs; Cider 1 cup; Bacon 2 pcs
simmer|Oxtail Ireland|Oxtail 1.5 lb; Carrot 1 cup; Onion 1 pcs; Barley 0.25 cup
fry|Potato Farls|Potato 2 cup; Flour 0.5 cup; Butter 2 tbsp
simmer|Creamed Cabbage|Cabbage 4 cup; Milk 0.5 cup; Butter 2 tbsp
sweet|Porter Cake|Flour 2 cup; Mixed fruit 1 cup; Butter 0.5 cup; Porter 0.5 cup; Egg 2 pcs
simmer|Mussel Soup|Mussel 2 lb; Onion 0.5 cup; Cream 0.5 cup; Parsley 2 tbsp
bake|Soda Farls|Flour 2 cup; Buttermilk 1 cup; Baking soda 1 tsp
simmer|Turnip and Bacon|Turnip 2 cup; Bacon 0.5 lb; Onion 0.5 cup
simmer|Watercress Soup|Watercress 2 cup; Potato 1 cup; Onion 0.5 cup; Butter 1 tbsp
`);

const sweden = pack('Sweden', 'Swedish', 'se', `
simmer|Kottbullar|Ground beef 1 lb; Breadcrumbs 0.5 cup; Milk 0.25 cup; Onion 0.5 cup; Cream 0.5 cup; Butter 2 tbsp
simmer|Kalops|Beef 1 lb; Onion 1 pcs; Bay leaf 2 pcs; Allspice 0.5 tsp
simmer|Artsoppa|Yellow peas 2 cup; Onion 1 pcs; Thyme 1 tsp
simmer|Toast Skagen|Shrimp 1 cup; Mayonnaise 3 tbsp; Dill 1 tbsp; Bread 4 pcs
bake|Baked Salmon with Dill|Salmon 1 lb; Dill 0.25 cup; Butter 2 tbsp
simmer|Janssons Frestelse|Potato 3 cup; Onion 1 cup; Anchovy 2 tbsp; Cream 1 cup
simmer|Pannbiff|Ground beef 1 lb; Onion 1 cup; Beet 0.5 cup
simmer|Raggmunk|Potato 2 cup; Flour 0.25 cup; Milk 0.5 cup; Egg 1 pcs
simmer|Korv Stroganoff|Sausage 1 lb; Tomato paste 2 tbsp; Cream 0.5 cup; Onion 1 pcs
sweet|Kladdkaka|Butter 0.5 cup; Cocoa 0.25 cup; Sugar 1 cup; Egg 2 pcs; Flour 0.5 cup
sweet|Kanelbullar|Flour 3 cup; Milk 1 cup; Butter 4 tbsp; Sugar 0.25 cup; Cinnamon 1 tbsp; Yeast 1 tsp
simmer|Fiskgryta|Fish 1 lb; Potato 1 cup; Cream 0.5 cup; Dill 2 tbsp
salad|Rostat Brodsallad|Bread 2 cup; Tomato 1 cup; Olive oil 2 tbsp
simmer|Kåldolmar|Cabbage 8 pcs; Ground beef 1 lb; Rice 0.5 cup; Milk 0.5 cup
simmer|Rotmos|Rutabaga 2 cup; Carrot 1 cup; Potato 1 cup; Butter 2 tbsp
grill|Stekt Stromming|Herring 1 lb; Dill 1 tbsp; Butter 2 tbsp
simmer|Blodpudding|Blood pudding 1 lb; Lingonberry jam 0.25 cup
sweet|Semla|Cardamom 1 tsp; Flour 2 cup; Milk 0.5 cup; Almond paste 0.5 cup; Cream 0.5 cup
simmer|Pyttipanna|Potato 2 cup; Onion 1 cup; Beef 0.5 lb; Beet 0.5 cup
simmer|Laxpudding|Salmon 1 lb; Potato 2 cup; Dill 2 tbsp; Egg 2 pcs; Milk 1 cup
salad|Sillsallad|Pickled herring 1 cup; Potato 1 cup; Beet 1 cup; Apple 0.5 cup
simmer|Makaronipudding|Pasta 2 cup; Egg 2 pcs; Milk 1 cup; Cheese 0.5 cup
fry|Rarakor|Potato 2 cup; Onion 0.5 cup
simmer|Dilkopott|Fish 1 lb; Dill 0.25 cup; Potato 1 cup; Cream 0.25 cup
sweet|Ugnspannkaka|Milk 2 cup; Flour 1 cup; Egg 2 pcs; Bacon 0.25 lb
simmer|Kalvsylta Plate|Veal 1 lb; Onion 1 pcs; Allspice 0.5 tsp
salad|Gurka Dill|Cucumber 2 cup; Dill 2 tbsp; Vinegar 1 tbsp; Sugar 1 tsp
simmer|Falukorv Stew|Falukorv 1 lb; Potato 2 cup; Onion 0.5 cup
`);

const turkey = pack('Turkey', 'Turkish', 'tr', `
simmer|Mercimek Corbasi|Red lentils 1 cup; Onion 1 pcs; Cumin 1 tsp; Lemon 1 pcs; Olive oil 2 tbsp
simmer|Kuru Fasulye|White beans 2 cup; Tomato 1 cup; Onion 1 pcs; Bell pepper 0.5 cup; Olive oil 2 tbsp
grill|Adana Kebap|Ground lamb 1 lb; Onion 0.5 cup; Paprika 1 tsp; Olive oil 1 tbsp
grill|Tavuk Sis|Chicken thighs 1 lb; Yogurt 0.5 cup; Paprika 1 tsp; Olive oil 1 tbsp
simmer|Hunkar Begendi|Beef 1 lb; Eggplant 2 pcs; Milk 0.5 cup; Butter 2 tbsp; Flour 2 tbsp
simmer|Imam Bayildi|Eggplant 3 pcs; Onion 1 cup; Tomato 1 cup; Parsley 0.25 cup; Olive oil 4 tbsp
salad|Coban Salata|Tomato 1 cup; Cucumber 1 cup; Onion 0.5 cup; Parsley 0.25 cup; Olive oil 2 tbsp
simmer|Yayla Corbasi|Yogurt 1 cup; Rice 0.25 cup; Mint 1 tbsp; Butter 1 tbsp
rice|Pilav|Orzo 0.25 cup; Butter 2 tbsp
simmer|Menemen|Tomato 2 cup; Bell pepper 1 cup; Egg 4 pcs; Olive oil 2 tbsp
fry|Mucver|Zucchini 2 cup; Flour 0.25 cup; Egg 1 pcs; Dill 1 tbsp
simmer|Karniyarik|Eggplant 3 pcs; Ground beef 0.5 lb; Tomato 1 cup; Onion 0.5 cup; Olive oil 3 tbsp
grill|Kofte|Ground beef 1 lb; Onion 0.5 cup; Parsley 0.25 cup; Cumin 1 tsp
simmer|Etli Nohut|Chickpeas 2 cup; Beef 0.5 lb; Tomato 1 cup; Onion 1 pcs; Olive oil 2 tbsp
salad|Cacik|Yogurt 1 cup; Cucumber 1 cup; Garlic 1 pcs; Mint 1 tbsp
simmer|Ispanak Yemegi|Spinach 4 cup; Onion 1 pcs; Rice 0.25 cup; Olive oil 2 tbsp
sweet|Sutlac|Milk 3 cup; Sugar 0.25 cup
sweet|Revani|Semolina 1 cup; Yogurt 0.5 cup; Egg 2 pcs; Sugar 0.5 cup
simmer|Taze Fasulye|Green beans 3 cup; Tomato 1 cup; Onion 1 pcs; Olive oil 3 tbsp
grill|Balik Izgara|Fish 1 lb; Lemon 1 pcs; Olive oil 1 tbsp
simmer|Ali Nazik|Beef 1 lb; Eggplant 2 pcs; Yogurt 0.5 cup; Garlic 2 pcs; Butter 2 tbsp
fry|Sigara Boregi|Phyllo 8 pcs; Feta 1 cup; Parsley 0.25 cup
simmer|Ezogelin|Red lentils 0.5 cup; Bulgur 0.5 cup; Tomato paste 1 tbsp; Mint 1 tbsp; Olive oil 1 tbsp
rice|Ic Pilav|Pine nut 2 tbsp; Currant 2 tbsp; Onion 0.5 cup; Cinnamon 0.25 tsp; Butter 2 tbsp
simmer|Patlican Musakka|Eggplant 2 pcs; Ground beef 0.5 lb; Tomato 1 cup; Onion 0.5 cup; Olive oil 2 tbsp
salad|Piyaz|White beans 2 cup; Onion 0.5 cup; Parsley 0.25 cup; Olive oil 2 tbsp; Vinegar 1 tbsp
simmer|Tavuk Sote|Chicken thighs 1 lb; Bell pepper 1 cup; Tomato 1 cup; Olive oil 2 tbsp
grill|Kuzu Pirzola|Lamb 1 lb; Oregano 1 tsp; Olive oil 1 tbsp
simmer|Barbunya|Cranberry beans 2 cup; Tomato 1 cup; Onion 1 pcs; Olive oil 2 tbsp
sweet|Kazandibi|Milk 3 cup; Sugar 0.5 cup; Cornstarch 3 tbsp
simmer|Lahana Sarmasi|Cabbage 8 pcs; Ground beef 0.5 lb; Rice 0.5 cup; Olive oil 1 tbsp
fry|Peynirli Pide|Flour 2 cup; Yeast 1 tsp; Cheese 1 cup
`);

const israel = pack('Israel', 'Israeli', 'il', `
salad|Israeli Salad|Tomato 1 cup; Cucumber 1 cup; Onion 0.25 cup; Lemon 1 pcs; Olive oil 2 tbsp
simmer|Pepper Tomato Eggs|Tomato 2 cup; Bell pepper 1 cup; Egg 4 pcs; Cumin 1 tsp; Olive oil 2 tbsp
simmer|Mujadara|Lentils 1 cup; Onion 2 cup; Cumin 1 tsp; Olive oil 3 tbsp
grill|Israeli Spiced Chicken|Chicken thighs 1 lb; Cumin 1 tsp; Paprika 1 tsp; Yogurt 0.5 cup; Olive oil 1 tbsp
simmer|Chraime|Fish 1 lb; Tomato 1 cup; Paprika 1 tsp; Cilantro 0.25 cup; Olive oil 2 tbsp
salad|Matbucha|Tomato 2 cup; Bell pepper 1 cup; Garlic 3 pcs; Paprika 1 tsp; Olive oil 2 tbsp
fry|Falafel|Chickpeas 2 cup; Parsley 0.5 cup; Cumin 1 tsp; Garlic 3 pcs
simmer|Lentil Soup Israel|Red lentils 1 cup; Cumin 1 tsp; Lemon 1 pcs; Olive oil 2 tbsp
salad|Hummus Bowl|Chickpeas 2 cup; Tahini 3 tbsp; Lemon 1 pcs; Garlic 2 pcs; Olive oil 2 tbsp
grill|Kebabim|Ground beef 1 lb; Onion 0.5 cup; Parsley 0.25 cup; Cumin 1 tsp
simmer|Mafroum|Potato 2 cup; Ground beef 0.5 lb; Tomato 1 cup; Cumin 1 tsp; Olive oil 2 tbsp
sweet|Malabi|Milk 3 cup; Cornstarch 3 tbsp; Sugar 0.25 cup; Rose water 1 tbsp
salad|Baba Ganoush|Eggplant 2 pcs; Tahini 2 tbsp; Lemon 1 pcs; Garlic 2 pcs; Olive oil 2 tbsp
simmer|Orez Shu'it|White beans 1 cup; Tomato 1 cup; Onion 1 pcs; Paprika 1 tsp; Olive oil 1 tbsp
fry|Bourekas|Phyllo 8 pcs; Potato 1 cup; Egg 1 pcs
simmer|Kibbeh Soup|Ground beef 0.5 lb; Bulgur 0.5 cup; Onion 1 pcs; Lemon 1 pcs
salad|Tabbouleh Israel|Bulgur 1 cup; Parsley 2 cup; Tomato 1 cup; Lemon 1 pcs; Olive oil 2 tbsp
grill|Fish in Chraime Spice|Fish 1 lb; Paprika 1 tsp; Cumin 1 tsp; Olive oil 2 tbsp
simmer|Ptitim and Chicken|Chicken thighs 1 lb; Tomato 1 cup; Onion 0.5 cup; Paprika 1 tsp; Olive oil 1 tbsp
sweet|Kugel Yerushalmi|Noodles 3 cup; Egg 2 pcs; Black pepper 1 tsp; Oil 2 tbsp
simmer|Hraime Tomato|Fish 1 lb; Tomato 2 cup; Cilantro 0.25 cup; Paprika 1 tsp; Olive oil 2 tbsp
salad|Carrot Salad Cumin|Carrot 2 cup; Lemon 1 pcs; Cumin 1 tsp; Olive oil 2 tbsp
fry|Sabich Plate|Egg 2 pcs; Eggplant 1 cup; Tahini 2 tbsp; Pita 2 pcs
simmer|Green Beans and Tomato|Green beans 3 cup; Tomato 1 cup; Onion 0.5 cup; Olive oil 2 tbsp
grill|Parjot|Chicken thighs 1 lb; Paprika 1 tsp; Cumin 1 tsp; Olive oil 1 tbsp
salad|Labneh Plate|Labneh 1 cup; Olive oil 2 tbsp; Zaatar 1 tbsp; Cucumber 1 cup
simmer|Pumpkin and Chickpeas|Pumpkin 2 cup; Chickpeas 1 cup; Cumin 1 tsp; Olive oil 2 tbsp
sweet|Tahini Cookies|Tahini 0.5 cup; Flour 1 cup; Sugar 0.5 cup
`);

const lebanon = pack('Lebanon', 'Lebanese', 'lb', `
salad|Tabbouleh|Parsley 2 cup; Bulgur 0.5 cup; Tomato 1 cup; Lemon 1 pcs; Olive oil 3 tbsp
salad|Fattoush Home|Lettuce 2 cup; Tomato 1 cup; Cucumber 1 cup; Pita 1 pcs; Sumac 1 tsp; Olive oil 2 tbsp
simmer|Mujadara Lebanon|Lentils 1 cup; Onion 2 cup; Cumin 1 tsp; Olive oil 3 tbsp
grill|Kafta Meshwi|Ground lamb 1 lb; Parsley 0.25 cup; Onion 0.5 cup; Olive oil 1 tbsp
simmer|Loubieh|Green beans 3 cup; Tomato 1 cup; Onion 1 pcs; Olive oil 2 tbsp
simmer|Bazella|Pea 2 cup; Carrot 1 cup; Beef 0.5 lb; Tomato 0.5 cup; Olive oil 1 tbsp
salad|Hummus Beiruti|Chickpeas 2 cup; Tahini 3 tbsp; Lemon 1 pcs; Garlic 2 pcs; Olive oil 2 tbsp
fry|Falafel Beirut|Chickpeas 2 cup; Parsley 0.5 cup; Cumin 1 tsp
simmer|Shorbet Adas|Red lentils 1 cup; Lemon 1 pcs; Cumin 1 tsp; Olive oil 2 tbsp
grill|Shish Barak Bake|Yogurt 1 cup; Ground beef 0.5 lb; Onion 0.5 cup; Flour 1 cup
salad|Baba Ghanouj|Eggplant 2 pcs; Tahini 2 tbsp; Lemon 1 pcs; Garlic 2 pcs; Olive oil 2 tbsp
simmer|Sayadieh|Fish 1 lb; Onion 2 cup; Cumin 1 tsp; Olive oil 3 tbsp
sweet|Knafeh|Kataifi 2 cup; Cheese 1 cup; Butter 4 tbsp; Sugar syrup 0.5 cup
sweet|Namoura|Semolina 2 cup; Yogurt 0.5 cup; Coconut 0.25 cup; Sugar syrup 0.5 cup
simmer|Mlokhia Lebanon|Molokhia leaves 4 cup; Chicken thighs 1 lb; Garlic 4 pcs; Cilantro 0.25 cup; Olive oil 2 tbsp
grill|Lahem Meshwi|Lamb 1 lb; Onion 0.5 cup; Olive oil 1 tbsp
salad|Fattoush with Sumac|Lettuce 2 cup; Radish 0.5 cup; Pita 1 pcs; Sumac 1 tsp; Olive oil 2 tbsp
simmer|Sheikh el Mahshi|Zucchini 4 pcs; Ground beef 0.5 lb; Yogurt 1 cup; Mint 1 tbsp
fry|Raqaqat|Phyllo 8 pcs; Cheese 1 cup
simmer|Fasolia Yabseh|White beans 2 cup; Tomato 1 cup; Onion 1 pcs; Olive oil 2 tbsp
salad|Salata Lebnaniye|Tomato 1 cup; Cucumber 1 cup; Mint 2 tbsp; Lemon 1 pcs; Olive oil 2 tbsp
grill|Samak Meshwi|Fish 1 lb; Lemon 1 pcs; Olive oil 1 tbsp; Tahini 2 tbsp
simmer|Kibbeh bil Sanieh|Bulgur 1 cup; Ground lamb 1 lb; Onion 1 pcs; Pine nut 2 tbsp; Olive oil 2 tbsp
sweet|Maamoul Date|Semolina 2 cup; Date 1 cup; Butter 0.5 cup
simmer|Freekeh Soup|Freekeh 1 cup; Chicken thighs 0.5 lb; Cinnamon 0.25 tsp; Olive oil 1 tbsp
salad|Warqa Salad|Grape leaves 12 pcs; Lemon 1 pcs; Olive oil 2 tbsp
simmer|Bamia Lebanon|Okra 2 cup; Tomato 1 cup; Onion 0.5 cup; Olive oil 2 tbsp
fry|Akkawi Fries|Akkawi cheese 0.5 lb; Flour 0.25 cup
simmer|Potato and Cilantro|Potato 3 cup; Cilantro 0.5 cup; Lemon 1 pcs; Olive oil 2 tbsp
salad|Labneh Zaatar|Labneh 1 cup; Zaatar 2 tbsp; Olive oil 3 tbsp; Cucumber 1 cup
`);

export const europePacks = [greece, spain, germany, ireland, sweden, turkey, israel, lebanon];
