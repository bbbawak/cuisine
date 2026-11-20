import { pack } from './fill-pack.js';

const nigeria = pack('Nigeria', 'Nigerian', 'ng', `
simmer|Efo Riro|Spinach 4 cup; Bell pepper 1 cup; Onion 1 pcs; Palm oil 3 tbsp
simmer|Ogbono Soup|Ground ogbono 0.5 cup; Spinach 2 cup; Palm oil 2 tbsp; Crayfish 1 tbsp
simmer|Edikang Ikong|Pumpkin leaves 4 cup; Waterleaf 2 cup; Palm oil 4 tbsp; Crayfish 2 tbsp
simmer|Banga Soup|Palm nut sauce 1 cup; Beef 1 lb; Crayfish 1 tbsp; Fish 0.5 lb
rice|Ofada Rice|Bell pepper 1 cup; Onion 1 pcs; Palm oil 2 tbsp
simmer|Ayamase Stew|Bell pepper 2 cup; Onion 1 pcs; Palm oil 3 tbsp; Beef 1 lb
simmer|Abacha|Cassava 3 cup; Palm oil 2 tbsp; Onion 0.5 cup; Crayfish 1 tbsp
simmer|Nkwobi|Cow foot 1 lb; Palm oil 3 tbsp; Potash water 0.25 cup; Onion 0.5 cup
steam|Moi Moi|Black eyed peas 2 cup; Bell pepper 0.5 cup; Onion 0.5 cup; Palm oil 3 tbsp
simmer|Gizdodo|Chicken gizzard 1 lb; Plantain 2 pcs; Bell pepper 1 cup; Onion 1 pcs; Vegetable oil 2 tbsp
simmer|Beans Porridge|Black eyed peas 2 cup; Palm oil 3 tbsp; Onion 1 pcs; Bell pepper 0.5 cup
simmer|Yam Porridge|Yam 3 cup; Palm oil 3 tbsp; Spinach 2 cup; Crayfish 1 tbsp
simmer|Asaro|Yam 3 cup; Palm oil 3 tbsp; Bell pepper 1 cup; Onion 1 pcs
boil|Boiled Yam|Yam 3 cup; Palm oil 1 tbsp
simmer|Ewa Riro|Black eyed peas 2 cup; Bell pepper 1 cup; Onion 1 pcs; Palm oil 2 tbsp
simmer|Adalu|Corn 1 cup; Black eyed peas 1 cup; Palm oil 2 tbsp
simmer|Ikokore|Water yam 3 cup; Palm oil 2 tbsp; Smoked fish 0.5 lb
simmer|Garden Egg Sauce|Garden egg 2 cup; Tomato 1 cup; Onion 0.5 cup; Palm oil 2 tbsp
simmer|Obe Ata|Tomato 2 cup; Bell pepper 1 cup; Onion 1 pcs; Vegetable oil 3 tbsp
simmer|Beef Stew|Beef 1 lb; Tomato 2 cup; Bell pepper 1 cup; Onion 1 pcs; Vegetable oil 2 tbsp
simmer|Chicken Stew|Chicken thighs 1 lb; Tomato 2 cup; Bell pepper 1 cup; Onion 1 pcs; Vegetable oil 2 tbsp
simmer|Fisherman Soup|Catfish 1 lb; Scotch bonnet 1 pcs; Onion 1 pcs; Crayfish 1 tbsp
simmer|Bitterleaf Soup|Bitterleaf 3 cup; Palm oil 3 tbsp; Crayfish 1 tbsp; Beef 0.5 lb
simmer|Okra Soup|Okra 2 cup; Palm oil 2 tbsp; Beef 0.5 lb; Crayfish 1 tbsp
simmer|Gbegiri|Black eyed peas 2 cup; Palm oil 2 tbsp
simmer|Ewedu|Jute leaves 4 cup; Locust bean 1 tbsp
simmer|Ila Alasepo|Okra 2 cup; Bell pepper 0.5 cup; Palm oil 2 tbsp; Locust bean 1 tbsp
rice|Coconut Rice|Coconut milk 1 cup; Onion 0.5 cup; Vegetable oil 1 tbsp
rice|Nigerian Fried Rice|Carrot 0.5 cup; Pea 0.5 cup; Beef 0.5 lb; Vegetable oil 2 tbsp; Curry powder 1 tsp
simmer|Plantain Porridge|Plantain 3 pcs; Palm oil 3 tbsp; Spinach 1 cup; Crayfish 1 tbsp
simmer|Yam Egg Sauce|Yam 2 cup; Egg 3 pcs; Tomato 1 cup; Onion 0.5 cup; Vegetable oil 2 tbsp
simmer|Spaghetti Stew|Spaghetti 3 cup; Tomato 2 cup; Bell pepper 1 cup; Beef 0.5 lb; Vegetable oil 2 tbsp
fry|Chin Chin|Flour 2 cup; Sugar 0.25 cup; Butter 3 tbsp; Milk 0.25 cup
bake|Nigerian Meat Pie|Ground beef 0.5 lb; Potato 1 cup; Carrot 0.5 cup; Flour 2 cup; Butter 4 tbsp
simmer|Peppered Snail|Snail 1 lb; Bell pepper 1 cup; Onion 1 pcs; Vegetable oil 2 tbsp
simmer|Catfish Stew|Catfish 1 lb; Tomato 1 cup; Bell pepper 1 cup; Onion 1 pcs; Palm oil 2 tbsp
simmer|Goat Meat Stew|Goat 1 lb; Tomato 1 cup; Onion 1 pcs; Bell pepper 0.5 cup; Vegetable oil 2 tbsp
simmer|Ekpang Nkukwo|Cocoyam 2 cup; Pumpkin leaves 3 cup; Palm oil 3 tbsp; Crayfish 1 tbsp
fry|Puff Puff Balls|Flour 2 cup; Sugar 0.25 cup; Yeast 1 tsp; Warm water 1 cup
simmer|Ofe Owerri|Beef 0.5 lb; Fish 0.5 lb; Spinach 2 cup; Palm oil 3 tbsp; Crayfish 1 tbsp
simmer|White Soup|Goat 1 lb; Crayfish 1 tbsp; Uziza 0.25 cup
simmer|Afang Soup|Afang leaves 3 cup; Waterleaf 2 cup; Palm oil 4 tbsp; Beef 0.5 lb; Crayfish 1 tbsp
`);

const cameroon = pack('Cameroon', 'Cameroonian', 'cm', `
simmer|Kondre|Plantain 4 pcs; Beef 1 lb; Palm oil 2 tbsp; Ginger 1 tbsp
simmer|Achu and Yellow Soup|Cocoyam 3 cup; Palm oil 4 tbsp; Limestone water 0.25 cup; Beef 0.5 lb
steam|Ekwang|Grated cocoyam 3 cup; Cocoyam leaves 6 pcs; Palm oil 4 tbsp; Fish 0.5 lb
steam|Kwacoco|Grated cocoyam 3 cup; Cocoyam leaves 6 pcs; Palm oil 3 tbsp
simmer|Njama Njama|Huckleberry leaves 4 cup; Palm oil 2 tbsp; Garlic 2 pcs
simmer|Sauce d Arachide|Peanut butter 0.5 cup; Beef 1 lb; Tomato 1 cup; Onion 1 pcs
simmer|Sauce Gombo|Okra 2 cup; Palm oil 2 tbsp; Fish 0.5 lb
simmer|Nkui Soup|Jute leaves 4 cup; Limestone water 0.25 cup; Palm oil 1 tbsp
simmer|Folere|Roselle leaves 4 cup; Peanut butter 0.25 cup; Fish 0.5 lb
grill|Cameroon Grilled Beef|Beef 1 lb; Ginger 1 tbsp; Garlic 3 pcs; Onion 0.5 cup; Vegetable oil 2 tbsp
grill|Grilled Fish Douala|Fish 1 lb; Ginger 1 tbsp; Garlic 2 pcs; Lemon 1 pcs; Vegetable oil 1 tbsp
simmer|Smoked Fish Stew|Smoked fish 1 lb; Tomato 1 cup; Onion 1 pcs; Palm oil 2 tbsp
simmer|Macabo Stew|Taro 3 cup; Palm oil 2 tbsp; Spinach 2 cup
simmer|Banana Stew|Green banana 4 pcs; Beef 0.5 lb; Palm oil 2 tbsp; Onion 1 pcs
simmer|Ndamba Beans|Black eyed peas 2 cup; Palm oil 3 tbsp; Onion 1 pcs
fry|Plantain Chips|Plantain 3 pcs
simmer|Mintumba Plantain|Ripe plantain 3 pcs; Palm oil 2 tbsp
boil|Bobolo|Cassava 3 cup
boil|Miondo|Cassava 3 cup
simmer|Sauce Jaune|Palm oil 4 tbsp; Beef 0.5 lb; Limestone water 0.25 cup
simmer|Eru Waterleaf Pot|Eru leaves 2 cup; Waterleaf 2 cup; Palm oil 3 tbsp; Smoked fish 0.5 lb
simmer|Pepper Fish Soup|Catfish 1 lb; Ginger 1 tbsp; Garlic 2 pcs; Pepper 2 pcs
simmer|Chicken Pepper Soup|Chicken thighs 1 lb; Ginger 1 tbsp; Garlic 2 pcs; Pepper 2 pcs
simmer|Taro Leaf Stew|Taro leaves 4 cup; Palm oil 3 tbsp; Smoked fish 0.5 lb
fry|Beignets Haricots|Black eyed peas 2 cup; Onion 0.5 cup; Pepper 1 pcs
simmer|Chicken and Plantain Skillet|Chicken thighs 1 lb; Plantain 2 pcs; Carrot 1 cup; Bell pepper 1 cup; Vegetable oil 2 tbsp
simmer|Corn and Beans Pot|Corn 1 cup; Black eyed peas 1 cup; Palm oil 2 tbsp
simmer|Cassava Leaf Sauce|Cassava leaves 4 cup; Palm oil 3 tbsp; Smoked fish 0.5 lb
grill|Soya Beef Skewers|Beef 1 lb; Onion 1 cup; Ginger 1 tbsp; Peanut powder 2 tbsp; Vegetable oil 1 tbsp
simmer|Groundnut Chicken|Peanut butter 0.5 cup; Chicken thighs 1 lb; Tomato 1 cup; Onion 1 pcs
simmer|Cocoyam Porridge|Cocoyam 3 cup; Palm oil 2 tbsp; Crayfish 1 tbsp
fry|Accra Banana|Ripe banana 2 pcs; Flour 1 cup; Sugar 1 tbsp
simmer|Okra and Fish|Okra 2 cup; Fish 1 lb; Palm oil 2 tbsp
simmer|Cameroon Spinach Pot|Spinach 2 cup; Palm oil 3 tbsp; Crayfish 2 tbsp; Onion 1 pcs
`);

const ghana = pack('Ghana', 'Ghanaian', 'gh', `
simmer|Light Soup|Chicken thighs 1 lb; Tomato 1 cup; Onion 1 pcs; Ginger 1 tbsp
simmer|Palm Nut Soup|Palm nut sauce 1 cup; Beef 1 lb; Tomato 0.5 cup; Onion 1 pcs
simmer|Ebunu Ebunu|Garden egg leaves 4 cup; Palm oil 2 tbsp; Fish 0.5 lb
rice|Ghanaian Stewed Rice|Tomato 2 cup; Onion 1 pcs; Bell pepper 1 cup; Vegetable oil 2 tbsp
simmer|Red Red|Black eyed peas 2 cup; Palm oil 3 tbsp; Tomato 1 cup; Onion 1 pcs
fry|Kelewele|Ripe plantain 3 pcs; Ginger 1 tbsp; Cayenne 0.5 tsp
simmer|Kontomire Stew|Cocoyam leaves 4 cup; Palm oil 3 tbsp; Smoked fish 0.5 lb; Egg 2 pcs
simmer|Fante Fante|Fish 1 lb; Tomato 1 cup; Palm oil 2 tbsp; Onion 1 pcs
simmer|Akrantie Stew|Beef 1 lb; Tomato 1 cup; Onion 1 pcs; Ginger 1 tbsp; Vegetable oil 2 tbsp
boil|Banku|Corn dough 2 cup; Cassava dough 1 cup
boil|Kenkey|Corn dough 3 cup
simmer|Abom|Kontomire 2 cup; Tomato 1 cup; Onion 0.5 cup; Palm oil 2 tbsp
fry|Tatale|Ripe plantain 2 pcs; Flour 0.25 cup; Ginger 1 tsp
simmer|Nkontomire and Yam|Yam 2 cup; Cocoyam leaves 2 cup; Palm oil 2 tbsp
rice|Waakye Rice|Black eyed peas 1 cup; Millet leaves 1 tbsp
simmer|Groundnut Stew|Peanut butter 0.5 cup; Chicken thighs 1 lb; Tomato 1 cup; Onion 1 pcs
simmer|Okro Stew|Okra 2 cup; Palm oil 2 tbsp; Fish 0.5 lb; Crab 0.5 lb
grill|Grilled Tilapia|Tilapia 1 lb; Ginger 1 tbsp; Garlic 2 pcs; Vegetable oil 1 tbsp
simmer|Garden Egg Stew|Garden egg 2 cup; Tomato 1 cup; Onion 0.5 cup; Palm oil 2 tbsp
fry|Bofrot|Flour 2 cup; Sugar 0.25 cup; Yeast 1 tsp; Warm water 1 cup
simmer|Aprapransa|Roasted corn flour 1 cup; Palm nut sauce 1 cup; Fish 0.5 lb
simmer|Yam Abomu|Yam 2 cup; Kontomire 2 cup; Palm oil 2 tbsp
salad|Ghana Salad|Cabbage 2 cup; Carrot 0.5 cup; Baked beans 1 cup; Mayonnaise 2 tbsp
simmer|Palava Sauce|Cocoyam leaves 3 cup; Palm oil 2 tbsp; Smoked fish 0.5 lb
simmer|Nkatenkwan|Peanut butter 0.5 cup; Chicken thighs 1 lb; Tomato 1 cup
rice|Angwa Mo|Coconut milk 1 cup; Ginger 1 tsp
simmer|Tuo Zaafi Soup|Ayoyo leaves 3 cup; Cassava flour 0.5 cup
boil|Tuo Zaafi|Cassava flour 1 cup; Corn flour 1 cup
simmer|Bra Soup|Fish 1 lb; Tomato 1 cup; Onion 1 pcs; Palm oil 1 tbsp
fry|Koose|Black eyed peas 2 cup; Onion 0.5 cup; Pepper 1 pcs
simmer|Eto|Ripe plantain 3 pcs; Palm oil 2 tbsp; Peanut 2 tbsp
simmer|Mpoto Mpoto|Yam 2 cup; Palm oil 2 tbsp; Smoked fish 0.5 lb
simmer|Abenkwan|Palm nut sauce 1 cup; Crab 0.5 lb; Fish 0.5 lb
grill|Kyinkyinga|Beef 1 lb; Peanut powder 2 tbsp; Ginger 1 tbsp; Vegetable oil 1 tbsp
simmer|Soybean Stew|Soybeans 1 cup; Tomato 1 cup; Onion 1 pcs; Vegetable oil 2 tbsp
simmer|Ground Melon Seed Stew|Ground melon seeds 0.5 cup; Tomato 1 cup; Fish 0.5 lb; Palm oil 2 tbsp
rice|Plain Omo Tuo|Rice flour 1 cup
simmer|Alefutu Stew|Cassava 2 cup; Palm oil 2 tbsp; Fish 0.5 lb
simmer|Wasawasa|Yam flour 1 cup; Onion 0.5 cup; Vegetable oil 1 tbsp
fry|Kaklo|Ripe plantain 2 pcs; Corn flour 0.25 cup
simmer|Nkate Cake Pot|Peanut 2 cup; Sugar 0.25 cup
`);

const senegal = pack('Senegal', 'Senegalese', 'sn', `
simmer|Yassa Poulet|Chicken thighs 1 lb; Onion 3 cup; Lemon 2 pcs; Mustard 1 tbsp; Vegetable oil 2 tbsp
simmer|Yassa Poisson|Fish 1 lb; Onion 2 cup; Lemon 2 pcs; Mustard 1 tbsp; Vegetable oil 2 tbsp
simmer|Maafe|Peanut butter 0.5 cup; Beef 1 lb; Tomato 1 cup; Sweet potato 1 cup; Onion 1 pcs
rice|Ceebu Jen Home|Fish 1 lb; Tomato 1 cup; Cabbage 1 cup; Carrot 1 cup; Cassava 1 cup; Vegetable oil 2 tbsp
simmer|Soupou Kandja|Okra 2 cup; Fish 1 lb; Palm oil 2 tbsp; Onion 1 pcs
grill|Dibi|Lamb 1 lb; Onion 1 cup; Mustard 1 tbsp; Vegetable oil 1 tbsp
simmer|Domoda|Peanut butter 0.5 cup; Beef 1 lb; Tomato 1 cup; Onion 1 pcs
fry|Fataya|Ground beef 0.5 lb; Onion 0.5 cup; Flour 1 cup; Vegetable oil 2 tbsp
fry|Pastels|Fish 0.5 lb; Flour 1 cup; Onion 0.25 cup
simmer|Bassi Salté|Millet couscous 2 cup; Beef 0.5 lb; Cabbage 1 cup; Tomato 1 cup
sweet|Thiakry|Millet couscous 1 cup; Yogurt 1 cup; Vanilla 1 tsp; Sugar 2 tbsp
sweet|Ngalakh|Millet couscous 1 cup; Peanut butter 0.25 cup; Baobab powder 2 tbsp; Sugar 1 tbsp
simmer|Lakh|Millet couscous 1 cup; Curd milk 1 cup; Sugar 1 tbsp
salad|Saladu Niebe|Black eyed peas 2 cup; Onion 0.5 cup; Tomato 1 cup; Vinegar 1 tbsp; Vegetable oil 2 tbsp
simmer|Caldo|Fish 1 lb; Cassava 1 cup; Cabbage 1 cup; Lime 1 pcs
rice|Thiebou Yapp|Beef 1 lb; Cabbage 1 cup; Carrot 1 cup; Tomato paste 2 tbsp; Vegetable oil 2 tbsp
simmer|Soupe Kandia|Okra 2 cup; Palm oil 2 tbsp; Shrimp 0.5 lb; Fish 0.5 lb
grill|Poisson Braisé|Fish 1 lb; Onion 0.5 cup; Mustard 1 tbsp; Vegetable oil 1 tbsp
simmer|Mbakhal Soup|Peanut butter 0.25 cup; Fish 1 lb; Tomato 1 cup; Rice 1 cup
fry|Beignets Mil|Millet flour 1 cup; Sugar 2 tbsp; Warm water 0.5 cup
simmer|Ragout d Agneau|Lamb 1 lb; Potato 1 cup; Carrot 1 cup; Onion 1 pcs; Vegetable oil 2 tbsp
rice|Ceebu Guinar|Chicken thighs 1 lb; Cabbage 1 cup; Carrot 1 cup; Tomato 1 cup; Vegetable oil 2 tbsp
salad|Salade Senegal|Lettuce 2 cup; Tomato 1 cup; Onion 0.5 cup; Canned tuna 1 cup; Vegetable oil 2 tbsp
simmer|Fondé|Millet couscous 1 cup; Milk 2 cup; Sugar 1 tbsp
simmer|Lakhou Bissap|Millet couscous 1 cup; Roselle 2 tbsp; Sugar 2 tbsp
grill|Choukouya|Chicken thighs 1 lb; Onion 1 cup; Mustard 1 tbsp; Vegetable oil 1 tbsp
simmer|Sauce Mafé Légume|Peanut butter 0.5 cup; Cabbage 2 cup; Sweet potato 1 cup; Tomato 1 cup
rice|Rice and Fish Yassa|Fish 1 lb; Onion 2 cup; Lemon 1 pcs; Vegetable oil 2 tbsp
fry|Accara|Black eyed peas 2 cup; Onion 0.5 cup; Chili 1 pcs
simmer|Ceebu Ketiah|Smoked fish 0.5 lb; Black eyed peas 1 cup; Tomato 1 cup; Vegetable oil 1 tbsp
sweet|Sombi|Rice 0.5 cup; Coconut milk 2 cup; Sugar 2 tbsp
simmer|Pot au Feu Senegal|Beef 1 lb; Cabbage 1 cup; Carrot 1 cup; Cassava 1 cup
salad|Avocat Poisson|Avocado 1 cup; Smoked fish 0.5 lb; Onion 0.25 cup; Lime 1 pcs; Vegetable oil 1 tbsp
simmer|Sauce Feuilles|Cassava leaves 4 cup; Palm oil 2 tbsp; Fish 0.5 lb
grill|Brochettes De Boeuf|Beef 1 lb; Onion 1 cup; Mustard 1 tbsp; Vegetable oil 1 tbsp
simmer|Thiou Rouge|Fish 1 lb; Tomato paste 2 tbsp; Cabbage 1 cup; Carrot 1 cup; Vegetable oil 2 tbsp
`);

const ethiopia = pack('Ethiopia', 'Ethiopian', 'et', `
simmer|Doro Wat|Chicken thighs 1 lb; Onion 2 cup; Berbere 2 tbsp; Tomato 0.5 cup; Vegetable oil 3 tbsp
simmer|Sega Wat|Beef 1 lb; Onion 2 cup; Berbere 2 tbsp; Vegetable oil 2 tbsp
simmer|Misir Wat|Red lentils 1 cup; Onion 1 cup; Berbere 1 tbsp; Vegetable oil 2 tbsp
simmer|Kik Alicha|Yellow split peas 1 cup; Onion 1 cup; Turmeric 1 tsp; Vegetable oil 2 tbsp
simmer|Gomen|Collard greens 4 cup; Onion 0.5 cup; Garlic 2 pcs; Vegetable oil 2 tbsp
simmer|Gomen Be Sega|Collard greens 3 cup; Beef 0.5 lb; Onion 0.5 cup; Vegetable oil 2 tbsp
simmer|Atakilt Wat|Cabbage 2 cup; Potato 1 cup; Carrot 1 cup; Turmeric 1 tsp; Vegetable oil 2 tbsp
simmer|Shiro Wat|Chickpea flour 0.5 cup; Onion 1 cup; Berbere 1 tbsp; Tomato 0.5 cup; Vegetable oil 2 tbsp
salad|Timatim Fitfit|Tomato 2 cup; Injera 2 pcs; Berbere 1 tsp; Lime 1 pcs; Vegetable oil 1 tbsp
simmer|Fosolia|Green beans 3 cup; Carrot 1 cup; Onion 0.5 cup; Vegetable oil 2 tbsp
simmer|Dinich Alicha|Potato 3 cup; Onion 1 cup; Turmeric 1 tsp; Vegetable oil 2 tbsp
grill|Tibs|Beef 1 lb; Onion 1 cup; Rosemary 1 tbsp; Vegetable oil 2 tbsp
simmer|Bozena Shiro|Beef 0.5 lb; Chickpea flour 0.5 cup; Onion 1 cup; Tomato 0.5 cup; Vegetable oil 2 tbsp
simmer|Ye Beg Alicha|Lamb 1 lb; Onion 1 cup; Turmeric 1 tsp; Vegetable oil 2 tbsp
salad|Azifa|Lentils 2 cup; Onion 0.5 cup; Lemon 1 pcs; Mustard 1 tsp; Vegetable oil 1 tbsp
simmer|Ye Tsom Beyaynetu Stew|Red lentils 0.5 cup; Cabbage 1 cup; Collard greens 1 cup; Berbere 1 tbsp; Vegetable oil 2 tbsp
fry|Kategna|Injera 2 pcs; Berbere 1 tsp; Vegetable oil 1 tbsp
simmer|Dullet|Beef 0.5 lb; Liver 0.25 lb; Onion 1 cup; Berbere 1 tbsp; Cardamom 0.5 tsp; Vegetable oil 2 tbsp
simmer|Ye Asa Gulash|Fish 1 lb; Onion 1 cup; Berbere 1 tbsp; Tomato 0.5 cup; Vegetable oil 2 tbsp
simmer|Buticha|Chickpea flour 1 cup; Onion 0.5 cup; Lemon 1 pcs; Olive oil 3 tbsp
boil|Genfo|Barley flour 1 cup; Butter 3 tbsp
simmer|Chechebsa|Flatbread 4 pcs; Berbere 1 tsp; Butter 2 tbsp
simmer|Firfir|Injera 3 pcs; Berbere 1 tbsp; Onion 0.5 cup; Tomato 0.5 cup; Vegetable oil 1 tbsp
simmer|Ye Abesha Gomen|Collard greens 4 cup; Niter kibbeh 2 tbsp; Garlic 2 pcs
simmer|Key Sir Alicha|Beet 2 cup; Potato 1 cup; Onion 0.5 cup; Vegetable oil 1 tbsp
salad|Selata|Tomato 1 cup; Onion 0.5 cup; Jalapeno 1 pcs; Lime 1 pcs; Vegetable oil 1 tbsp
simmer|Ye Tikil Gomen|Cabbage 3 cup; Potato 1 cup; Carrot 0.5 cup; Turmeric 1 tsp; Vegetable oil 1 tbsp
simmer|Suf Fitfit|Sunflower paste 0.25 cup; Injera 2 pcs; Berbere 1 tsp
simmer|Ye Miser Kik|Red lentils 1 cup; Onion 0.5 cup; Garlic 2 pcs; Vegetable oil 1 tbsp
grill|Kurt Beef|Beef 1 lb; Mitmita 1 tsp; Niter kibbeh 1 tbsp
simmer|Ye Denich Wot|Potato 2 cup; Onion 1 cup; Berbere 1 tbsp; Vegetable oil 2 tbsp
simmer|Ingudai Tibs|Mushroom 3 cup; Onion 0.5 cup; Berbere 1 tsp; Vegetable oil 2 tbsp
salad|Ayib Be Gomen|Collard greens 2 cup; Fresh cheese 0.5 cup; Lemon 1 pcs
simmer|Ye Suf Wot|Sunflower paste 0.5 cup; Onion 1 cup; Berbere 1 tbsp; Vegetable oil 1 tbsp
boil|Kinche|Cracked wheat 1 cup; Butter 2 tbsp
simmer|Ye Telba Fitfit|Flax meal 0.25 cup; Injera 2 pcs; Onion 0.25 cup; Lemon 1 pcs
`);

const morocco = pack('Morocco', 'Moroccan', 'ma', `
simmer|Kefta Tagine|Ground beef 1 lb; Tomato 2 cup; Onion 1 pcs; Cumin 1 tsp; Paprika 1 tsp; Olive oil 2 tbsp
simmer|Chicken Mqalli|Chicken thighs 1 lb; Onion 1 cup; Saffron 0.25 tsp; Ginger 1 tsp; Olive oil 2 tbsp
simmer|Lamb Tagine with Prunes|Lamb 1 lb; Prune 1 cup; Onion 1 pcs; Cinnamon 0.5 tsp; Olive oil 2 tbsp
simmer|Vegetable Tagine|Zucchini 1 cup; Carrot 1 cup; Chickpeas 1 cup; Tomato 1 cup; Cumin 1 tsp; Olive oil 2 tbsp
simmer|Loubia|White beans 2 cup; Tomato 1 cup; Cumin 1 tsp; Paprika 1 tsp; Olive oil 2 tbsp
salad|Zaalouk|Eggplant 2 pcs; Tomato 1 cup; Garlic 3 pcs; Cumin 1 tsp; Olive oil 2 tbsp
salad|Taktouka|Bell pepper 2 cup; Tomato 1 cup; Paprika 1 tsp; Olive oil 2 tbsp
salad|Moroccan Carrot Salad|Carrot 3 cup; Lemon 1 pcs; Cumin 1 tsp; Olive oil 2 tbsp
salad|Orange and Olive Salad|Orange 2 cup; Olives 0.5 cup; Olive oil 1 tbsp
simmer|Bissara|Fava beans 2 cup; Cumin 1 tsp; Olive oil 3 tbsp; Garlic 3 pcs
simmer|Lentil Harira|Lentils 1 cup; Chickpeas 0.5 cup; Tomato 1 cup; Cilantro 0.25 cup; Olive oil 1 tbsp
rice|Rfissa|Chicken thighs 1 lb; Lentils 1 cup; Fenugreek 1 tbsp; Onion 1 pcs; Olive oil 2 tbsp
grill|Kefta Brochettes|Ground lamb 1 lb; Cumin 1 tsp; Paprika 1 tsp; Parsley 0.25 cup; Olive oil 1 tbsp
simmer|Sardine Tagine|Sardine 1 lb; Tomato 1 cup; Potato 1 cup; Cumin 1 tsp; Olive oil 2 tbsp
bake|Pastilla|Chicken thighs 1 lb; Almond 0.5 cup; Egg 2 pcs; Phyllo 8 pcs; Cinnamon 0.5 tsp; Butter 3 tbsp
simmer|Chicken with Preserved Lemon|Chicken thighs 1 lb; Preserved lemon 1 pcs; Olives 0.5 cup; Onion 1 pcs; Olive oil 2 tbsp
fry|Maakouda|Potato 2 cup; Cumin 1 tsp; Egg 1 pcs
simmer|Seven Vegetable Couscous|Couscous 2 cup; Carrot 1 cup; Zucchini 1 cup; Chickpeas 1 cup; Cabbage 1 cup; Olive oil 2 tbsp
sweet|Sellou|Almond 1 cup; Sesame 0.5 cup; Flour 0.5 cup; Honey 2 tbsp; Cinnamon 1 tsp
sweet|Mhalbi|Rice 0.25 cup; Milk 3 cup; Orange blossom water 1 tbsp; Sugar 2 tbsp
salad|Beet Salad Morocco|Beet 2 cup; Lemon 1 pcs; Cumin 0.5 tsp; Olive oil 1 tbsp
simmer|Lamb with Artichoke|Lamb 1 lb; Artichoke 2 cup; Pea 1 cup; Lemon 1 pcs; Olive oil 2 tbsp
grill|Merguez|Lamb sausage 1 lb; Cumin 0.5 tsp; Olive oil 1 tbsp
simmer|Tomato Kefta|Ground beef 1 lb; Tomato 2 cup; Paprika 1 tsp; Cilantro 0.25 cup; Olive oil 2 tbsp
simmer|Pumpkin Tagine|Pumpkin 3 cup; Chickpeas 1 cup; Cinnamon 0.5 tsp; Honey 1 tbsp; Olive oil 2 tbsp
fry|Briouat|Almond 0.5 cup; Phyllo 6 pcs; Honey 2 tbsp; Cinnamon 0.5 tsp
salad|Cucumber Salad Morocco|Cucumber 2 cup; Yogurt 0.5 cup; Mint 1 tbsp; Olive oil 1 tbsp
simmer|Fish Chermoula|Fish 1 lb; Cilantro 0.5 cup; Paprika 1 tsp; Lemon 1 pcs; Olive oil 3 tbsp
simmer|Beef with Chickpeas|Beef 1 lb; Chickpeas 1 cup; Onion 1 pcs; Cumin 1 tsp; Olive oil 2 tbsp
sweet|Chebakia|Flour 2 cup; Sesame 2 tbsp; Honey 0.5 cup; Cinnamon 1 tsp; Orange blossom water 1 tbsp
simmer|Lentil Stew Morocco|Lentils 1.5 cup; Tomato 1 cup; Cumin 1 tsp; Olive oil 2 tbsp
salad|Fennel Orange Salad|Fennel 1 cup; Orange 1 cup; Olives 0.25 cup; Olive oil 1 tbsp
`);

const egypt = pack('Egypt', 'Egyptian', 'eg', `
simmer|Koshari|Lentils 1 cup; Chickpeas 0.5 cup; Pasta 1 cup; Tomato 2 cup; Onion 1 pcs; Cumin 1 tsp; Vegetable oil 2 tbsp
simmer|Molokhia|Molokhia leaves 4 cup; Chicken thighs 1 lb; Garlic 4 pcs; Coriander 1 tsp; Vegetable oil 2 tbsp
simmer|Bamya|Okra 3 cup; Beef 0.5 lb; Tomato 1 cup; Onion 1 pcs; Vegetable oil 2 tbsp
simmer|Roz Meammar|Milk 2 cup; Butter 3 tbsp; Cream 0.5 cup
simmer|Alexandrian Liver|Liver 1 lb; Cumin 1 tsp; Garlic 4 pcs; Bell pepper 1 cup; Vegetable oil 2 tbsp
grill|Kofta Meshweya|Ground beef 1 lb; Parsley 0.25 cup; Onion 0.5 cup; Cumin 1 tsp; Vegetable oil 1 tbsp
simmer|Fattah|Beef 1 lb; Rice vinegar 2 tbsp; Garlic 4 pcs; Pita 3 pcs; Butter 2 tbsp
salad|Salata Baladi|Tomato 1 cup; Cucumber 1 cup; Onion 0.5 cup; Lemon 1 pcs; Olive oil 2 tbsp
simmer|Shorbet Ads|Red lentils 1 cup; Onion 1 pcs; Cumin 1 tsp; Lemon 1 pcs; Olive oil 2 tbsp
fry|Taameya|Fava beans 2 cup; Parsley 0.5 cup; Cilantro 0.5 cup; Cumin 1 tsp
simmer|Besara|Fava beans 2 cup; Molokhia leaves 1 cup; Cumin 1 tsp; Olive oil 3 tbsp
rice|Sayadiya|Fish 1 lb; Onion 2 cup; Cumin 1 tsp; Vegetable oil 3 tbsp
simmer|Torly|Zucchini 1 cup; Potato 1 cup; Eggplant 1 cup; Tomato 1 cup; Beef 0.5 lb; Vegetable oil 2 tbsp
grill|Hawawshi|Ground beef 0.5 lb; Pita 4 pcs; Onion 0.5 cup; Bell pepper 0.5 cup; Vegetable oil 1 tbsp
simmer|Kaware|Cow foot 1 lb; Onion 1 pcs; Bay leaf 2 pcs
sweet|Basbousa|Semolina 2 cup; Yogurt 0.5 cup; Coconut 0.25 cup; Sugar syrup 0.5 cup
sweet|Om Ali|Puff pastry 2 cup; Milk 3 cup; Almond 0.25 cup; Sugar 0.25 cup
simmer|Dukka Potatoes|Potato 3 cup; Dukkah 2 tbsp; Olive oil 2 tbsp
salad|Baba Ghanoush Egypt|Eggplant 2 pcs; Tahini 2 tbsp; Lemon 1 pcs; Garlic 2 pcs; Olive oil 2 tbsp
simmer|Macarona Bechamel|Pasta 3 cup; Ground beef 0.5 lb; Milk 2 cup; Butter 3 tbsp; Flour 3 tbsp
fry|Eggplant Mezzaluna|Eggplant 2 pcs; Ground beef 0.5 lb; Flour 0.25 cup; Vegetable oil 2 tbsp
simmer|Bamia Bel Lahme|Okra 2 cup; Lamb 0.5 lb; Tomato 1 cup; Onion 1 pcs; Vegetable oil 1 tbsp
rice|Egyptian Vermicelli Rice|Vermicelli 0.5 cup; Butter 2 tbsp
simmer|Chicken Pane|Chicken thighs 1 lb; Milk 1 cup; Butter 2 tbsp; Flour 2 tbsp
salad|Pickled Turnip Side|Turnip 2 cup; Beet 0.5 cup; Vinegar 0.5 cup
simmer|Fish Tagine Egypt|Fish 1 lb; Potato 1 cup; Tomato 1 cup; Cumin 1 tsp; Olive oil 2 tbsp
grill|Shish Tawook Egypt|Chicken thighs 1 lb; Yogurt 0.5 cup; Garlic 3 pcs; Lemon 1 pcs; Olive oil 1 tbsp
simmer|Spinach Stew Egypt|Spinach 4 cup; Beef 0.5 lb; Onion 1 pcs; Cilantro 0.25 cup; Vegetable oil 2 tbsp
sweet|Qatayef|Flour 1 cup; Yeast 1 tsp; Walnut 0.5 cup; Sugar syrup 0.5 cup
fry|Sambousek|Ground beef 0.5 lb; Onion 0.5 cup; Flour 1 cup
simmer|Lentil Stew Egypt|Brown lentils 1.5 cup; Onion 1 pcs; Cumin 1 tsp; Olive oil 2 tbsp
salad|Tahini Salad|Tahini 3 tbsp; Lemon 1 pcs; Parsley 0.5 cup; Tomato 1 cup
`);

const congo = pack('Congo', 'Congolese', 'cg', `
simmer|Saka Saka|Cassava leaves 4 cup; Palm oil 3 tbsp; Smoked fish 0.5 lb; Onion 1 pcs
simmer|Liboke de Poisson|Fish 1 lb; Spinach 2 cup; Onion 0.5 cup; Palm oil 2 tbsp
simmer|Madesu|Canned kidney beans 2 cup; Onion 1 pcs; Tomato 1 cup; Vegetable oil 2 tbsp
simmer|Fumbwa|Spinach 4 cup; Peanut butter 0.25 cup; Smoked fish 0.5 lb; Palm oil 2 tbsp
grill|Brochettes Congolaises|Beef 1 lb; Onion 1 cup; Garlic 2 pcs; Vegetable oil 1 tbsp
simmer|Makayabu|Salt fish 1 lb; Onion 1 pcs; Tomato 1 cup; Vegetable oil 2 tbsp
simmer|Ntaba|Goat 1 lb; Onion 1 pcs; Tomato 1 cup; Garlic 3 pcs; Vegetable oil 2 tbsp
simmer|Biteku Teku|Amaranth leaves 4 cup; Onion 0.5 cup; Tomato 0.5 cup; Palm oil 2 tbsp
boil|Chikwangue|Cassava 3 cup
fry|Mikate|Flour 2 cup; Yeast 1 tsp; Sugar 2 tbsp; Warm water 1 cup
simmer|Poulet a la Moambe|Chicken thighs 1 lb; Palm nut sauce 1 cup; Onion 1 pcs; Garlic 2 pcs
simmer|Sauce Graine|Palm nut sauce 1 cup; Beef 0.5 lb; Onion 1 pcs
simmer|Pondu|Cassava leaves 4 cup; Palm oil 3 tbsp; Eggplant 1 cup; Smoked fish 0.5 lb
simmer|Mwambe Legumes|Palm nut sauce 0.75 cup; Spinach 2 cup; Onion 0.5 cup
grill|Poisson Grille|Fish 1 lb; Lemon 1 pcs; Garlic 2 pcs; Vegetable oil 1 tbsp
simmer|Soso|Chicken thighs 1 lb; Tomato 1 cup; Onion 1 pcs; Garlic 2 pcs; Vegetable oil 2 tbsp
rice|Riz Gras|Beef 0.5 lb; Tomato 1 cup; Onion 1 pcs; Carrot 0.5 cup; Vegetable oil 2 tbsp
simmer|Ngulu|Pork 1 lb; Onion 1 pcs; Tomato 1 cup; Garlic 2 pcs; Vegetable oil 2 tbsp
simmer|Mbika|Squash seeds 0.5 cup; Spinach 2 cup; Palm oil 2 tbsp
simmer|Lituma Stew|Plantain 3 pcs; Beef 0.5 lb; Onion 0.5 cup; Palm oil 2 tbsp
fry|Beignets Congolais|Flour 2 cup; Sugar 0.25 cup; Warm water 0.75 cup
simmer|Sauce Arachide Congo|Peanut butter 0.5 cup; Chicken thighs 1 lb; Tomato 1 cup; Onion 1 pcs
simmer|Feuilles de Patate|Sweet potato leaves 4 cup; Palm oil 2 tbsp; Smoked fish 0.5 lb
boil|Fufu de Manioc|Cassava flour 2 cup
simmer|Soupe de Poisson|Fish 1 lb; Tomato 1 cup; Onion 1 pcs; Okra 1 cup; Palm oil 1 tbsp
grill|Capitaine Grille|Fish 1 lb; Onion 0.5 cup; Chili 1 pcs; Vegetable oil 1 tbsp
simmer|Maboke|Fish 1 lb; Tomato 1 cup; Onion 0.5 cup; Eggplant 1 cup; Palm oil 2 tbsp
simmer|Loso na Madesu|Canned kidney beans 1 cup; Tomato 0.5 cup; Onion 0.5 cup; Vegetable oil 1 tbsp
simmer|Poulet Nyembwe|Chicken thighs 1 lb; Palm nut sauce 1 cup; Garlic 2 pcs; Onion 1 pcs
fry|Plantain Vapeur|Plantain 3 pcs
simmer|Sauce Tomate Congo|Tomato 2 cup; Onion 1 pcs; Beef 0.5 lb; Vegetable oil 2 tbsp
salad|Avocat Piment|Avocado 1 cup; Onion 0.25 cup; Chili 1 pcs; Lime 1 pcs; Vegetable oil 1 tbsp
simmer|Kosa Kosa|Cassava leaves 3 cup; Peanut butter 0.25 cup; Palm oil 2 tbsp
grill|Viande Boucanée|Beef 1 lb; Onion 1 cup; Garlic 3 pcs; Vegetable oil 1 tbsp
simmer|Soupe aux Gombos|Okra 2 cup; Fish 0.5 lb; Palm oil 2 tbsp
simmer|Haricots au Poisson|Canned kidney beans 1 cup; Smoked fish 0.5 lb; Tomato 1 cup; Onion 0.5 cup; Vegetable oil 1 tbsp
`);

export const africaPacks = [nigeria, cameroon, ghana, senegal, ethiopia, morocco, egypt, congo];
