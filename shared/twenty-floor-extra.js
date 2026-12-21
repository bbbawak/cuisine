// Extra home meals for countries whose existing lists cannot reach the floor.
// Each line is code|country|cuisine|kind|title|ingredients. Not kitchen-tested.

const TEXT = `
CN|China|Chinese|simmer|Hot and sour soup|Chicken broth 4 cup; Tofu 1 cup; Mushrooms 1 cup; Egg 1 pcs; Vinegar 2 tbsp; Soy sauce 1 tbsp
CN|China|Chinese|bake|Char siu pork|Pork shoulder 1.5 lb; Honey 2 tbsp; Soy sauce 2 tbsp; Hoisin sauce 1 tbsp; Garlic 3 pcs
CN|China|Chinese|stir|Tomato and egg stir fry|Tomato 2 cup; Egg 4 pcs; Scallion 0.25 cup; Vegetable oil 1 tbsp
CN|China|Chinese|pasta|Dan dan noodles|Noodles 8 oz; Ground pork 0.5 lb; Peanut butter 2 tbsp; Soy sauce 1 tbsp; Scallion 0.25 cup
CN|China|Chinese|pasta|Scallion oil noodles|Noodles 8 oz; Scallion 1 cup; Soy sauce 2 tbsp; Vegetable oil 3 tbsp
CN|China|Chinese|simmer|Three cup chicken|Chicken thighs 1.5 lb; Soy sauce 0.25 cup; Rice wine 0.25 cup; Sesame oil 1 tbsp; Basil 0.5 cup
CN|China|Chinese|rice|Claypot chicken rice|Chicken thighs 1 lb; Rice 1.5 cup; Soy sauce 2 tbsp; Ginger 1 tbsp; Scallion 0.25 cup
CN|China|Chinese|stir|Beef chow fun|Rice noodles 8 oz; Beef sirloin 0.5 lb; Bean sprouts 1 cup; Soy sauce 2 tbsp; Scallion 0.25 cup
CN|China|Chinese|simmer|Wonton soup|Wonton wrappers 12 pcs; Ground pork 0.5 lb; Chicken broth 6 cup; Scallion 0.25 cup; Ginger 1 tbsp
CO|Colombia|Colombian|simmer|Caldo de costilla|Beef short ribs 1.5 lb; Potato 2 cup; Onion 1 pcs; Cilantro 0.25 cup; Scallion 0.25 cup
CO|Colombia|Colombian|simmer|Frijoles antioquenos|Canned red beans 2 cup; Plantain 1 pcs; Pork shoulder 0.5 lb; Onion 1 pcs; Tomato 0.5 cup
CO|Colombia|Colombian|simmer|Posta negra|Beef 1.5 lb; Brown sugar 2 tbsp; Tomato 1 cup; Onion 1 pcs; Cumin 1 tsp
CO|Colombia|Colombian|fry|Trucha al ajillo|Trout 1.5 lb; Garlic 4 pcs; Lime 1 pcs; Butter 2 tbsp; Vegetable oil 1 tbsp
CO|Colombia|Colombian|simmer|Mazamorra|Corn 2 cup; Milk 3 cup; Cinnamon 1 tsp; Sugar 2 tbsp; Panela 2 tbsp
CO|Colombia|Colombian|fry|Arepa de choclo|Fresh corn 2 cup; Cheese 0.5 cup; Butter 2 tbsp; Sugar 1 tbsp
CO|Colombia|Colombian|simmer|Mondongo colombiano|Beef tripe 1 lb; Potato 1 cup; Yuca 1 cup; Onion 1 pcs; Cilantro 0.25 cup
PE|Peru|Peruvian|simmer|Aguadito de pollo|Chicken thighs 1.5 lb; Rice 0.5 cup; Cilantro 1 cup; Pea 0.5 cup; Potato 1 cup
PE|Peru|Peruvian|simmer|Olluquito con carne|Olluco 2 cup; Beef 0.75 lb; Onion 1 pcs; Aji amarillo paste 1 tbsp; Garlic 2 pcs
PE|Peru|Peruvian|simmer|Seco de cabrito|Goat 1.5 lb; Cilantro 1 cup; Pea 0.5 cup; Onion 1 pcs; Beer 0.5 cup
PE|Peru|Peruvian|simmer|Arroz con leche peruano|Rice 1 cup; Milk 4 cup; Sugar 0.5 cup; Cinnamon 1 tsp; Clove 0.25 tsp
PE|Peru|Peruvian|simmer|Chupe de camarones|Shrimp 1 lb; Potato 1 cup; Milk 1 cup; Egg 2 pcs; Corn 0.5 cup
PE|Peru|Peruvian|simmer|Carapulcra|Dried potato 1 cup; Pork shoulder 1 lb; Peanut 0.25 cup; Onion 1 pcs; Aji panca 1 tbsp
PE|Peru|Peruvian|simmer|Adobo arequipeno|Pork shoulder 1.5 lb; Onion 1 pcs; Chicha 1 cup; Aji panca 1 tbsp; Garlic 3 pcs
BR|Brazil|Brazilian|simmer|Moqueca baiana|Fish 1.5 lb; Coconut milk 1 cup; Tomato 1 cup; Onion 1 pcs; Dende oil 2 tbsp
BR|Brazil|Brazilian|simmer|Feijoada|Canned black beans 3 cup; Pork shoulder 0.75 lb; Sausage 0.5 lb; Onion 1 pcs; Bay leaf 2 pcs
BR|Brazil|Brazilian|simmer|Vatapa|Bread 1 cup; Shrimp 0.5 lb; Coconut milk 1 cup; Peanut 0.25 cup; Dende oil 1 tbsp
BR|Brazil|Brazilian|simmer|Canjica|Hominy 2 cup; Milk 3 cup; Coconut milk 1 cup; Sugar 0.5 cup; Cinnamon 1 tsp
BR|Brazil|Brazilian|fry|Virado a paulista|Canned black beans 1 cup; Cassava flour 1 cup; Egg 2 pcs; Sausage 0.5 lb; Collard greens 1 cup
BR|Brazil|Brazilian|simmer|Frango com quiabo|Chicken thighs 1.5 lb; Okra 2 cup; Onion 1 pcs; Tomato 0.5 cup; Garlic 2 pcs
BR|Brazil|Brazilian|simmer|Tutu de feijao|Canned black beans 2 cup; Cassava flour 0.5 cup; Onion 1 pcs; Garlic 2 pcs; Bacon 2 oz
AR|Argentina|Argentine|bake|Faina de garbanzo|Chickpea flour 1.5 cup; Water 1.5 cup; Olive oil 2 tbsp; Rosemary 1 tsp
AR|Argentina|Argentine|simmer|Vitel tone|Veal 1 lb; Canned tuna 0.5 cup; Mayonnaise 0.5 cup; Capers 1 tbsp; Egg 1 pcs
AR|Argentina|Argentine|simmer|Guiso de lentejas argentino|Lentils 1.5 cup; Sausage 0.5 lb; Potato 1 cup; Onion 1 pcs; Tomato 0.5 cup
AR|Argentina|Argentine|bake|Tarta de zapallitos|Zucchini 3 cup; Egg 2 pcs; Cheese 0.5 cup; Onion 0.5 cup; Flour 2 tbsp
AR|Argentina|Argentine|bake|Pastel de papa argentino|Potato 3 cup; Ground beef 0.75 lb; Onion 1 pcs; Cheese 0.5 cup; Milk 0.25 cup
AG|Antigua and Barbuda|Antiguan|simmer|Antiguan pineapple chicken|Chicken thighs 1.5 lb; Pineapple 1 cup; Onion 1 pcs; Thyme 1 tsp; Bell pepper 0.5 cup
AG|Antigua and Barbuda|Antiguan|simmer|Antiguan pumpkin soup|Pumpkin 3 cup; Coconut milk 1 cup; Onion 1 pcs; Thyme 1 tsp; Scotch bonnet 1 pcs
AG|Antigua and Barbuda|Antiguan|steam|Antiguan coconut dumplings|Flour 2 cup; Coconut milk 0.75 cup; Sugar 1 tbsp; Butter 1 tbsp
AG|Antigua and Barbuda|Antiguan|simmer|Antiguan stewed pigeon peas|Pigeon peas 2 cup; Onion 1 pcs; Thyme 1 tsp; Coconut milk 0.5 cup; Salt pork 2 oz
AG|Antigua and Barbuda|Antiguan|grill|Antiguan grilled lobster|Lobster tails 1.5 lb; Butter 3 tbsp; Lime 1 pcs; Thyme 1 tsp; Garlic 2 pcs
BS|Bahamas|Bahamian|simmer|Bahamian stewed conch|Conch 1.5 lb; Tomato 1 cup; Onion 1 pcs; Thyme 1 tsp; Bell pepper 0.5 cup
BS|Bahamas|Bahamian|simmer|Bahamian crawfish stew|Crawfish 1.5 lb; Tomato 1 cup; Onion 1 pcs; Thyme 1 tsp; Lime 1 pcs
BS|Bahamas|Bahamian|simmer|Bahamian pigeon pea soup|Pigeon peas 1.5 cup; Potato 1 cup; Onion 1 pcs; Thyme 1 tsp; Salt pork 2 oz
BS|Bahamas|Bahamian|bake|Bahamian coconut bread|Flour 2 cup; Coconut milk 1 cup; Sugar 0.25 cup; Yeast 1 tsp; Butter 2 tbsp
BS|Bahamas|Bahamian|grill|Bahamian grilled snapper|Snapper 1.5 lb; Lime 2 pcs; Thyme 1 tsp; Garlic 2 pcs; Vegetable oil 1 tbsp
BB|Barbados|Barbadian|simmer|Barbadian stew chicken|Chicken thighs 1.5 lb; Onion 1 pcs; Thyme 1 tsp; Tomato 0.5 cup; Potato 1 cup
BB|Barbados|Barbadian|fry|Barbadian breadfruit chips|Breadfruit 2 cup; Vegetable oil 0.5 cup; Lime 1 pcs
BB|Barbados|Barbadian|simmer|Barbadian coconut fish|Flying fish 1.5 lb; Coconut milk 1 cup; Onion 1 pcs; Thyme 1 tsp; Lime 1 pcs
BB|Barbados|Barbadian|simmer|Barbadian split pea soup|Yellow split peas 1.5 cup; Potato 1 cup; Onion 1 pcs; Thyme 1 tsp; Salt pork 2 oz
BB|Barbados|Barbadian|bake|Barbadian roast pork|Pork shoulder 2 lb; Thyme 1 tsp; Onion 1 pcs; Lime 1 pcs; Brown sugar 1 tbsp
BZ|Belize|Belizean|simmer|Belizean cow foot soup|Cow foot 1.5 lb; Onion 1 pcs; Potato 1 cup; Recado 1 tbsp; Thyme 1 tsp
BZ|Belize|Belizean|rice|Belizean coconut rice|Rice 1.5 cup; Coconut milk 1 cup; Onion 0.5 cup; Thyme 1 tsp
BZ|Belize|Belizean|simmer|Belizean stewed beans|Canned red beans 2 cup; Coconut milk 0.5 cup; Onion 1 pcs; Thyme 1 tsp; Salt pork 2 oz
BZ|Belize|Belizean|fry|Belizean fried plantain|Ripe plantain 2 cup; Vegetable oil 0.5 cup
BZ|Belize|Belizean|bake|Belizean recado pork|Pork shoulder 1.5 lb; Recado 2 tbsp; Onion 1 pcs; Vinegar 2 tbsp; Orange juice 0.25 cup
BO|Bolivia|Bolivian|simmer|Bolivian fricase|Pork shoulder 1.5 lb; Hominy 1 cup; Onion 1 pcs; Aji amarillo 1 tsp; Garlic 3 pcs
BO|Bolivia|Bolivian|fry|Silpancho paceno|Beef 1 lb; Rice 1 cup; Potato 2 cup; Egg 2 pcs; Breadcrumb 0.5 cup
BO|Bolivia|Bolivian|simmer|Sopa de mani con fideo|Peanut 1 cup; Beef 0.5 lb; Potato 1 cup; Noodles 2 oz; Onion 1 pcs
BO|Bolivia|Bolivian|fry|Pique a lo macho|Beef sirloin 1 lb; Sausage 0.5 lb; French fries 2 cup; Onion 1 pcs; Tomato 0.5 cup
BO|Bolivia|Bolivian|simmer|Chairo paceno|Beef 0.5 lb; Chuño 0.5 cup; Potato 1 cup; Cabbage 1 cup; Onion 1 pcs
CA|Canada|Canadian|bake|Pate chinois|Ground beef 1 lb; Corn 1.5 cup; Potato 3 cup; Onion 1 pcs; Butter 2 tbsp
CA|Canada|Canadian|bake|Montreal hot chicken|Cooked chicken 2 cup; Bread 4 pcs; Gravy 1 cup; Pea 0.5 cup; Coleslaw 1 cup
CA|Canada|Canadian|fry|Toutons|Bread dough 2 cup; Butter 2 tbsp; Molasses 0.25 cup
CA|Canada|Canadian|bake|Date squares|Dates 1.5 cup; Oats 1.5 cup; Flour 1 cup; Butter 0.5 cup; Brown sugar 0.25 cup
CA|Canada|Canadian|bake|Sugar pie|Brown sugar 1 cup; Cream 0.5 cup; Flour 2 tbsp; Butter 2 tbsp; Pie crust 1 pcs
CL|Chile|Chilean|simmer|Valdiviano|Beef 0.75 lb; Onion 2 cup; Oregano 1 tsp; Potato 1 cup; Beef broth 3 cup
CL|Chile|Chilean|simmer|Tomatican|Corn 2 cup; Tomato 2 cup; Onion 1 pcs; Egg 2 pcs; Basil 0.25 cup
CL|Chile|Chilean|simmer|Pantruca|Flour 1 cup; Beef broth 4 cup; Egg 1 pcs; Onion 0.5 cup; Parsley 2 tbsp
CL|Chile|Chilean|bake|Arrollado huaso|Pork belly 1.5 lb; Garlic 3 pcs; Oregano 1 tsp; Cumin 1 tsp; Red pepper 1 tsp
CL|Chile|Chilean|bake|Chupe de locos|Locos 1 lb; Bread 1 cup; Cheese 0.5 cup; Milk 0.5 cup; Onion 0.5 cup
CR|Costa Rica|Costa Rican|stir|Picadillo de chayote|Chayote 3 cup; Ground beef 0.5 lb; Onion 1 pcs; Bell pepper 0.5 cup; Cilantro 0.25 cup
CR|Costa Rica|Costa Rican|simmer|Sopa de mondongo costarricense|Beef tripe 1 lb; Potato 1 cup; Yuca 1 cup; Onion 1 pcs; Cilantro 0.25 cup
CR|Costa Rica|Costa Rican|simmer|Pollo guisado costarricense|Chicken thighs 1.5 lb; Potato 1 cup; Tomato 0.5 cup; Onion 1 pcs; Cumin 1 tsp
CR|Costa Rica|Costa Rican|simmer|Ayote en miel|Pumpkin 3 cup; Brown sugar 0.25 cup; Cinnamon 1 tsp; Butter 2 tbsp; Water 0.5 cup
CR|Costa Rica|Costa Rican|fry|Tortillas palmeadas|Masa harina 2 cup; Cheese 0.5 cup; Butter 1 tbsp; Water 0.5 cup
DM|Dominica|Dominica|simmer|Dominica callaloo soup|Callaloo 3 cup; Coconut milk 1 cup; Onion 1 pcs; Crab meat 0.5 cup; Thyme 1 tsp
DM|Dominica|Dominica|boil|Dominica provisions and saltfish|Salt cod 0.5 lb; Yam 1 cup; Green banana 1 cup; Breadfruit 1 cup; Onion 0.5 cup
DM|Dominica|Dominica|fry|Dominica codfish accra|Salt cod 0.5 lb; Flour 1 cup; Onion 0.25 cup; Thyme 1 tsp; Vegetable oil 0.5 cup
DM|Dominica|Dominica|simmer|Dominica breadfruit pottage|Breadfruit 2 cup; Coconut milk 1 cup; Salt pork 2 oz; Onion 1 pcs; Thyme 1 tsp
DM|Dominica|Dominica|bake|Dominica crab back|Crab meat 1.5 cup; Breadcrumb 0.5 cup; Onion 0.5 cup; Thyme 1 tsp; Butter 2 tbsp
EC|Ecuador|Ecuadorian|simmer|Ecuadorian caldo de pata|Cow foot 1.5 lb; Potato 1 cup; Onion 1 pcs; Peanut 0.25 cup; Cilantro 0.25 cup
EC|Ecuador|Ecuadorian|simmer|Ecuadorian seco de chivo|Goat 1.5 lb; Beer 0.5 cup; Onion 1 pcs; Pea 0.5 cup; Cilantro 0.25 cup
EC|Ecuador|Ecuadorian|simmer|Colada morada|Blueberry 1 cup; Pineapple 0.5 cup; Sugar 0.5 cup; Cinnamon 1 tsp; Cornstarch 2 tbsp
EC|Ecuador|Ecuadorian|fry|Empanadas de verde|Green plantain 2 cup; Cheese 0.5 cup; Onion 0.25 cup; Vegetable oil 0.5 cup
EC|Ecuador|Ecuadorian|rice|Arroz marinero ecuatoriano|Rice 1.5 cup; Shrimp 0.75 lb; Onion 1 pcs; Tomato 0.5 cup; Cilantro 0.25 cup
SV|El Salvador|Salvadoran|fry|Pupusas revueltas|Masa harina 2 cup; Cheese 0.5 cup; Refried beans 0.5 cup; Pork 0.25 lb; Vegetable oil 2 tbsp
SV|El Salvador|Salvadoran|fry|Yuca frita con chicharron|Yuca 2 cup; Pork 0.5 lb; Vegetable oil 0.5 cup; Curtido 1 cup
SV|El Salvador|Salvadoran|simmer|Salvadoran chilate|Corn 1 cup; Ginger 1 tbsp; Allspice 0.5 tsp; Brown sugar 0.25 cup; Water 4 cup
SV|El Salvador|Salvadoran|simmer|Salvadoran sopa de gallina|Chicken thighs 1.5 lb; Potato 1 cup; Chayote 1 cup; Onion 1 pcs; Cilantro 0.25 cup
SV|El Salvador|Salvadoran|grill|Salvadoran grilled steak|Beef sirloin 1.5 lb; Lime 1 pcs; Cumin 1 tsp; Onion 0.5 cup; Vegetable oil 1 tbsp
GD|Grenada|Grenadian|simmer|Grenadian breadfruit oil pot|Breadfruit 2 cup; Salt pork 0.5 lb; Coconut milk 1.5 cup; Callaloo 1 cup; Dumpling 1 cup
GD|Grenada|Grenadian|simmer|Grenadian lambi stew|Conch 1.5 lb; Coconut milk 1 cup; Onion 1 pcs; Thyme 1 tsp; Scotch bonnet 1 pcs
GD|Grenada|Grenadian|simmer|Grenadian ginger chicken|Chicken thighs 1.5 lb; Ginger 1 tbsp; Onion 1 pcs; Thyme 1 tsp; Coconut milk 0.5 cup
GD|Grenada|Grenadian|simmer|Grenadian nutmeg custard|Milk 2 cup; Egg 3 pcs; Sugar 0.25 cup; Nutmeg 1 tsp; Cornstarch 1 tbsp
GD|Grenada|Grenadian|simmer|Grenadian chicken roti|Chicken thighs 1 lb; Potato 1 cup; Curry powder 1 tbsp; Onion 1 pcs; Roti skins 4 pcs
GT|Guatemala|Guatemalan|simmer|Guatemalan pulique|Chicken thighs 1.5 lb; Tomato 1 cup; Potato 1 cup; Onion 1 pcs; Cilantro 0.25 cup
GT|Guatemala|Guatemalan|simmer|Kak ik|Turkey 1.5 lb; Tomato 1 cup; Onion 1 pcs; Cilantro 0.5 cup; Chili 1 pcs
GT|Guatemala|Guatemalan|steam|Tamalitos de chipilin|Masa harina 2 cup; Chipilin 1 cup; Cheese 0.5 cup; Onion 0.25 cup
GT|Guatemala|Guatemalan|simmer|Caldo de gallina guatemalteco|Chicken thighs 1.5 lb; Potato 1 cup; Carrot 0.5 cup; Onion 1 pcs; Mint 2 tbsp
GT|Guatemala|Guatemalan|steam|Guatemalan tamales|Masa harina 2 cup; Chicken 0.5 lb; Tomato 0.5 cup; Onion 0.5 cup; Bell pepper 0.25 cup
GY|Guyana|Guyanese|simmer|Guyanese pepperpot|Beef 1 lb; Cow foot 0.5 lb; Cassareep 0.25 cup; Cinnamon 1 tsp; Thyme 1 tsp
GY|Guyana|Guyanese|simmer|Guyanese stewed beef|Beef 1.5 lb; Potato 1 cup; Onion 1 pcs; Thyme 1 tsp; Tomato 0.5 cup
GY|Guyana|Guyanese|simmer|Guyanese pumpkin talkari|Pumpkin 3 cup; Onion 1 pcs; Cumin 1 tsp; Garlic 2 pcs; Coconut milk 0.5 cup
GY|Guyana|Guyanese|simmer|Guyanese coconut choka|Coconut 1 cup; Onion 0.5 cup; Garlic 2 pcs; Scotch bonnet 1 pcs; Vegetable oil 1 tbsp
GY|Guyana|Guyanese|bake|Guyanese garlic pork|Pork shoulder 1.5 lb; Garlic 6 pcs; Thyme 1 tsp; Vinegar 0.25 cup
HN|Honduras|Honduran|fry|Baleadas|Flour tortillas 4 pcs; Refried beans 1 cup; Cheese 0.5 cup; Crema 0.25 cup
HN|Honduras|Honduran|rice|Honduran arroz con pollo|Chicken thighs 1 lb; Rice 1.5 cup; Onion 1 pcs; Bell pepper 0.5 cup; Cumin 1 tsp
HN|Honduras|Honduran|fry|Tajadas con carne asada|Green plantain 2 cup; Beef 0.75 lb; Cabbage 1 cup; Vegetable oil 0.5 cup
HN|Honduras|Honduran|simmer|Honduran frijoles con chicharron|Canned red beans 2 cup; Pork 0.5 lb; Onion 1 pcs; Cumin 1 tsp
HN|Honduras|Honduran|steam|Honduran nacatamales|Masa harina 2 cup; Pork shoulder 0.5 lb; Rice 0.5 cup; Potato 0.5 cup; Onion 0.5 cup
NI|Nicaragua|Nicaraguan|simmer|Nicaraguan sopa de albondigas|Ground beef 0.75 lb; Rice 0.5 cup; Potato 1 cup; Onion 1 pcs; Mint 2 tbsp
NI|Nicaragua|Nicaraguan|simmer|Pinolillo|Cornmeal 0.5 cup; Cocoa powder 2 tbsp; Milk 3 cup; Cinnamon 0.5 tsp; Sugar 2 tbsp
NI|Nicaragua|Nicaraguan|fry|Nicaraguan repocheta|Corn tortilla 4 pcs; Cheese 0.5 cup; Cabbage 1 cup; Cream 0.25 cup; Vegetable oil 2 tbsp
NI|Nicaragua|Nicaraguan|steam|Carne en baho|Beef 1.5 lb; Yuca 1 cup; Plantain 1 pcs; Onion 1 pcs; Orange 1 pcs
NI|Nicaragua|Nicaraguan|simmer|Sopa de queso nicaraguense|Milk 3 cup; Cheese 1 cup; Onion 1 pcs; Butter 1 tbsp; Corn tortilla 2 pcs
PA|Panama|Panamanian|simmer|Sancocho panameno|Chicken thighs 1.5 lb; Yam 1 cup; Corn 1 cup; Onion 1 pcs; Cilantro 0.25 cup
PA|Panama|Panamanian|rice|Panamanian arroz con coco|Rice 1.5 cup; Coconut milk 1 cup; Raisins 0.25 cup; Onion 0.25 cup
PA|Panama|Panamanian|simmer|Panamanian sancocho de mariscos|Shrimp 0.75 lb; Fish 0.5 lb; Yam 1 cup; Onion 1 pcs; Cilantro 0.25 cup
PA|Panama|Panamanian|simmer|Panamanian pollo guisado|Chicken thighs 1.5 lb; Potato 1 cup; Onion 1 pcs; Tomato 0.5 cup; Cumin 1 tsp
PA|Panama|Panamanian|simmer|Panamanian ropa vieja|Beef 1.5 lb; Tomato 1 cup; Onion 1 pcs; Bell pepper 0.5 cup; Cumin 1 tsp
PY|Paraguay|Paraguayan|simmer|Paraguayan soyo de arroz|Rice 1 cup; Beef 0.5 lb; Onion 1 pcs; Bell pepper 0.5 cup; Tomato 0.5 cup
PY|Paraguay|Paraguayan|simmer|Paraguayan albondigas|Ground beef 1 lb; Rice 1 cup; Onion 1 pcs; Tomato 0.5 cup; Egg 1 pcs
PY|Paraguay|Paraguayan|bake|Paraguayan torta de carne|Ground beef 1 lb; Potato 2 cup; Egg 2 pcs; Onion 1 pcs; Cheese 0.5 cup
PY|Paraguay|Paraguayan|rice|Arroz kesu|Rice 1.5 cup; Cheese 1 cup; Onion 0.5 cup; Milk 0.5 cup; Butter 1 tbsp
PY|Paraguay|Paraguayan|grill|Paraguayan asado|Beef short ribs 2 lb; Coarse salt 1 tbsp; Chimichurri 0.25 cup
KN|Saint Kitts and Nevis|Kittitian|simmer|Kittitian pumpkin and goat|Goat 1 lb; Pumpkin 2 cup; Onion 1 pcs; Thyme 1 tsp; Dumpling 1 cup
KN|Saint Kitts and Nevis|Kittitian|simmer|Stewed saltfish and dumplings|Salt cod 0.5 lb; Flour dumplings 1 cup; Tomato 0.5 cup; Onion 0.5 cup; Thyme 1 tsp
KN|Saint Kitts and Nevis|Kittitian|boil|Saint Kitts breadfruit|Breadfruit 2 cup; Butter 2 tbsp; Onion 0.25 cup
KN|Saint Kitts and Nevis|Kittitian|rice|Saint Kitts pelau|Rice 1.5 cup; Pigeon peas 1 cup; Chicken 0.5 lb; Coconut milk 0.5 cup; Thyme 1 tsp
KN|Saint Kitts and Nevis|Kittitian|simmer|Saint Kitts conch stew|Conch 1.5 lb; Tomato 1 cup; Onion 1 pcs; Thyme 1 tsp; Lime 1 pcs
LC|Saint Lucia|Saint Lucian|boil|Saint Lucian dasheen and saltfish|Dasheen 2 cup; Salt cod 0.5 lb; Onion 0.5 cup; Tomato 0.5 cup; Thyme 1 tsp
LC|Saint Lucia|Saint Lucian|simmer|Saint Lucian stewed pork|Pork shoulder 1.5 lb; Onion 1 pcs; Thyme 1 tsp; Tomato 0.5 cup; Potato 1 cup
LC|Saint Lucia|Saint Lucian|fry|Saint Lucian fish cakes|Salt cod 0.5 lb; Flour 1 cup; Onion 0.25 cup; Thyme 1 tsp; Vegetable oil 0.5 cup
LC|Saint Lucia|Saint Lucian|salad|Saint Lucian christophene salad|Christophene 2 cup; Lime 1 pcs; Onion 0.5 cup; Tomato 0.5 cup; Vegetable oil 1 tbsp
LC|Saint Lucia|Saint Lucian|simmer|Saint Lucian coconut bake pot|Flour 2 cup; Coconut milk 1 cup; Sugar 1 tbsp; Butter 1 tbsp; Salt cod 0.25 lb
VC|Saint Vincent and the Grenadines|Vincentian|bake|Roasted breadfruit and jackfish|Breadfruit 2 cup; Jackfish 1 lb; Onion 0.5 cup; Thyme 1 tsp; Vegetable oil 1 tbsp
VC|Saint Vincent and the Grenadines|Vincentian|simmer|Saint Vincent saltfish|Salt cod 0.5 lb; Tomato 0.5 cup; Onion 0.5 cup; Bell pepper 0.5 cup; Vegetable oil 1 tbsp
VC|Saint Vincent and the Grenadines|Vincentian|simmer|Saint Vincent callaloo|Callaloo 3 cup; Coconut milk 1 cup; Crab meat 0.5 cup; Onion 1 pcs; Okra 0.5 cup
VC|Saint Vincent and the Grenadines|Vincentian|simmer|Vincentian breadfruit pottage|Breadfruit 2 cup; Coconut milk 1 cup; Salt pork 2 oz; Onion 1 pcs; Thyme 1 tsp
VC|Saint Vincent and the Grenadines|Vincentian|simmer|Saint Vincent stewed chicken|Chicken thighs 1.5 lb; Onion 1 pcs; Thyme 1 tsp; Tomato 0.5 cup; Potato 1 cup
SR|Suriname|Surinamese|simmer|Surinamese chicken soup|Chicken thighs 1 lb; Potato 1 cup; Onion 1 pcs; Celery 0.5 cup; Chicken broth 4 cup
SR|Suriname|Surinamese|simmer|Surinamese yellow pea soup|Yellow split peas 1.5 cup; Potato 1 cup; Onion 1 pcs; Salt beef 0.25 lb
SR|Suriname|Surinamese|rice|Surinamese corn rice|Rice 1.5 cup; Corn 1 cup; Onion 0.5 cup; Butter 1 tbsp
SR|Suriname|Surinamese|fry|Bakabana|Ripe plantain 2 cup; Sugar 1 tbsp; Cinnamon 0.5 tsp; Vegetable oil 0.5 cup
SR|Suriname|Surinamese|simmer|Surinamese stewed saltfish|Salt cod 0.5 lb; Tomato 0.5 cup; Onion 0.5 cup; Potato 1 cup; Vegetable oil 1 tbsp
UY|Uruguay|Uruguayan|grill|Chivito al plato|Beef sirloin 1 lb; Egg 2 pcs; Ham 4 oz; Cheese 0.5 cup; Potato 1 cup
UY|Uruguay|Uruguayan|simmer|Uruguayan puchero de verduras|Beef 1 lb; Potato 1 cup; Corn 1 cup; Onion 1 pcs; Carrot 0.5 cup
UY|Uruguay|Uruguayan|sweet|Uruguayan arroz con leche|Rice 1 cup; Milk 4 cup; Sugar 0.5 cup; Cinnamon 1 tsp; Lemon peel 1 pcs
UY|Uruguay|Uruguayan|fry|Bunuelos de manzana|Apple 2 cup; Flour 1 cup; Sugar 0.25 cup; Egg 1 pcs; Vegetable oil 0.5 cup
UY|Uruguay|Uruguayan|fry|Milanesa uruguaya|Beef 1.5 lb; Breadcrumb 1 cup; Egg 2 pcs; Flour 0.25 cup; Vegetable oil 0.5 cup
VE|Venezuela|Venezuelan|simmer|Venezuelan pabellon con huevo|Beef 1 lb; Canned black beans 1 cup; Rice 1 cup; Plantain 1 pcs; Egg 2 pcs
VE|Venezuela|Venezuelan|fry|Cachapas|Fresh corn 3 cup; Cheese 0.5 cup; Butter 2 tbsp; Sugar 1 tsp
VE|Venezuela|Venezuelan|steam|Hallacas|Cornmeal 2 cup; Beef 0.5 lb; Chicken 0.25 lb; Olive 0.25 cup; Onion 0.5 cup
VE|Venezuela|Venezuelan|simmer|Venezuelan pisca andina|Potato 2 cup; Egg 2 pcs; Milk 1 cup; Onion 0.5 cup; Cilantro 2 tbsp
VE|Venezuela|Venezuelan|grill|Venezuelan carne en vara|Beef sirloin 1.5 lb; Onion 0.5 cup; Cumin 1 tsp; Vegetable oil 1 tbsp; Lime 1 pcs
GP|Guadeloupe|Guadeloupean|simmer|Guadeloupean colombo de cabri|Goat 1.5 lb; Potato 1 cup; Colombo spice 1 tbsp; Onion 1 pcs; Lime 1 pcs
GP|Guadeloupe|Guadeloupean|simmer|Guadeloupean calalou|Callaloo 3 cup; Crab meat 0.5 cup; Onion 1 pcs; Thyme 1 tsp; Coconut milk 0.5 cup
GP|Guadeloupe|Guadeloupean|simmer|Guadeloupean lentil rice|Lentils 1 cup; Rice 1 cup; Onion 0.5 cup; Thyme 1 tsp; Salt pork 2 oz
GP|Guadeloupe|Guadeloupean|bake|Guadeloupean breadfruit migan|Breadfruit 2 cup; Salt pork 2 oz; Onion 0.5 cup; Garlic 2 pcs; Butter 1 tbsp
GP|Guadeloupe|Guadeloupean|grill|Guadeloupean poisson grille|Fish 1.5 lb; Lime 1 pcs; Thyme 1 tsp; Garlic 2 pcs; Vegetable oil 1 tbsp
GB|United Kingdom|British|bake|Toad in the hole|Sausages 1 lb; Flour 1 cup; Milk 1 cup; Egg 2 pcs
GB|United Kingdom|British|bake|Cottage pie|Ground beef 1 lb; Potato 3 cup; Onion 1 pcs; Carrot 1 cup; Beef broth 0.5 cup
GB|United Kingdom|British|bake|Cornish pasty|Beef 0.75 lb; Potato 1 cup; Swede 0.5 cup; Onion 0.5 cup; Flour 2 cup
GB|United Kingdom|British|simmer|Bangers and mash|Sausages 1.5 lb; Potato 3 cup; Onion 1 pcs; Butter 2 tbsp; Beef broth 0.5 cup
GB|United Kingdom|British|simmer|Lancashire hotpot|Lamb 1.5 lb; Potato 3 cup; Onion 2 cup; Carrot 1 cup; Beef broth 1 cup
GB|United Kingdom|British|simmer|Cullen skink|Smoked haddock 1 lb; Potato 2 cup; Milk 2 cup; Onion 1 pcs; Butter 1 tbsp
GB|United Kingdom|British|simmer|Welsh cawl|Lamb 1.5 lb; Potato 1 cup; Leek 1 cup; Carrot 1 cup; Swede 0.5 cup
GB|United Kingdom|British|bake|Cauliflower cheese|Cauliflower 4 cup; Milk 2 cup; Cheddar 1 cup; Flour 2 tbsp; Butter 2 tbsp
GB|United Kingdom|British|bake|Beef and ale pie|Beef 1.5 lb; Ale 1 cup; Onion 1 pcs; Flour 2 cup; Butter 3 tbsp
GB|United Kingdom|British|bake|Sticky toffee pudding|Dates 1 cup; Flour 1 cup; Brown sugar 0.5 cup; Butter 4 tbsp; Milk 0.5 cup
GB|United Kingdom|British|sweet|Eton mess|Strawberries 2 cup; Meringue 1 cup; Cream 1 cup; Sugar 1 tbsp
GB|United Kingdom|British|bake|Victoria sponge|Flour 1 cup; Sugar 0.5 cup; Butter 0.5 cup; Egg 2 pcs; Jam 0.25 cup
GB|United Kingdom|British|fry|Bubble and squeak|Potato 2 cup; Cabbage 2 cup; Butter 2 tbsp; Onion 0.5 cup
GB|United Kingdom|British|simmer|Scotch broth|Lamb 1 lb; Barley 0.5 cup; Carrot 1 cup; Leek 1 cup; Turnip 0.5 cup
GB|United Kingdom|British|bake|Sausage rolls|Sausage meat 1 lb; Flour 2 cup; Butter 0.5 cup; Egg 1 pcs
GB|United Kingdom|British|salad|Coronation chicken|Cooked chicken 2 cup; Mayonnaise 0.5 cup; Curry powder 1 tsp; Mango chutney 1 tbsp; Raisins 0.25 cup
GB|United Kingdom|British|bake|Treacle tart|Golden syrup 0.75 cup; Breadcrumb 1.5 cup; Lemon 1 pcs; Flour 1 cup; Butter 4 tbsp
GB|United Kingdom|British|bake|Apple crumble|Apple 4 cup; Flour 1 cup; Butter 0.5 cup; Sugar 0.25 cup; Oats 0.5 cup
GB|United Kingdom|British|simmer|Stovies|Potato 3 cup; Onion 1 pcs; Beef 0.5 lb; Butter 2 tbsp; Beef broth 0.5 cup
GB|United Kingdom|British|bake|Gammon and parsley sauce|Gammon 2 lb; Milk 1 cup; Flour 2 tbsp; Butter 2 tbsp; Parsley 0.25 cup
GB|United Kingdom|British|bake|Shepherd pie|Ground lamb 1 lb; Potato 3 cup; Onion 1 pcs; Carrot 1 cup; Beef broth 0.5 cup
FR|France|French|simmer|Cassoulet|Canned white beans 3 cup; Sausage 0.5 lb; Duck leg 1 lb; Onion 1 pcs; Tomato 0.5 cup
FR|France|French|simmer|Bouillabaisse|Fish 1.5 lb; Tomato 1 cup; Fennel 0.5 cup; Onion 1 pcs; Saffron 0.25 tsp
FR|France|French|fry|Croque monsieur|Bread 4 pcs; Ham 4 oz; Gruyere 1 cup; Butter 2 tbsp; Milk 0.25 cup
FR|France|French|simmer|Pot au feu|Beef 1.5 lb; Carrot 1 cup; Leek 1 cup; Potato 1 cup; Turnip 0.5 cup
FR|France|French|simmer|Blanquette de veau|Veal 1.5 lb; Carrot 1 cup; Cream 0.5 cup; Onion 1 pcs; Flour 1 tbsp
FR|France|French|bake|Gratin dauphinois|Potato 4 cup; Cream 1 cup; Garlic 2 pcs; Butter 2 tbsp; Milk 0.5 cup
FR|France|French|bake|Hachis parmentier|Ground beef 1 lb; Potato 3 cup; Onion 1 pcs; Milk 0.25 cup; Butter 2 tbsp
FR|France|French|bake|Tartiflette|Potato 3 cup; Reblochon 8 oz; Bacon 4 oz; Onion 1 pcs; Cream 0.5 cup
FR|France|French|salad|Salade nicoise|Canned tuna 1 cup; Potato 1 cup; Green beans 1 cup; Egg 2 pcs; Olive 0.25 cup
FR|France|French|simmer|Moules marinières|Mussels 2 lb; White wine 0.5 cup; Onion 1 pcs; Parsley 0.25 cup; Butter 2 tbsp
FR|France|French|grill|Steak frites|Beef sirloin 1.5 lb; Potato 3 cup; Butter 2 tbsp; Vegetable oil 2 tbsp
FR|France|French|bake|Creme brulee|Cream 2 cup; Egg yolks 4 pcs; Sugar 0.5 cup; Vanilla 1 tsp
FR|France|French|bake|Tarte tatin|Apple 4 cup; Sugar 0.5 cup; Butter 4 tbsp; Flour 1 cup
FR|France|French|simmer|Poulet basquaise|Chicken thighs 1.5 lb; Bell pepper 1 cup; Tomato 1 cup; Onion 1 pcs; Bay leaf 1 pcs
FR|France|French|simmer|Aligot|Potato 3 cup; Tomme cheese 1 cup; Garlic 2 pcs; Butter 2 tbsp; Cream 0.25 cup
FR|France|French|bake|Endives au jambon|Endive 4 pcs; Ham 4 oz; Milk 1 cup; Gruyere 0.5 cup; Flour 2 tbsp
FR|France|French|simmer|Navarin d agneau|Lamb 1.5 lb; Potato 1 cup; Carrot 1 cup; Pea 0.5 cup; Onion 1 pcs
FR|France|French|simmer|Soupe au pistou|Canned white beans 1 cup; Zucchini 1 cup; Tomato 1 cup; Basil 0.5 cup; Pasta 2 oz
FR|France|French|simmer|Brandade de morue|Salt cod 1 lb; Potato 2 cup; Olive oil 0.25 cup; Garlic 2 pcs; Milk 0.5 cup
FR|France|French|fry|Sole meuniere|Sole 1.5 lb; Flour 0.25 cup; Butter 3 tbsp; Lemon 1 pcs; Parsley 2 tbsp
FR|France|French|simmer|Boeuf carottes|Beef 1.5 lb; Carrot 2 cup; Onion 1 pcs; Beef broth 1 cup; Thyme 1 tsp
IT|Italy|Italian|rice|Risotto alla milanese|Rice 1.5 cup; Chicken broth 4 cup; Saffron 0.25 tsp; Onion 0.5 cup; Butter 2 tbsp
IT|Italy|Italian|simmer|Osso buco|Veal shanks 2 lb; White wine 0.5 cup; Onion 1 pcs; Carrot 0.5 cup; Tomato 0.5 cup
IT|Italy|Italian|pasta|Cacio e pepe|Spaghetti 12 oz; Pecorino 1 cup; Black pepper 2 tsp; Butter 1 tbsp
IT|Italy|Italian|simmer|Pasta e fagioli|Ditalini 8 oz; Canned cannellini beans 2 cup; Tomato 0.5 cup; Onion 1 pcs; Rosemary 1 tsp
IT|Italy|Italian|simmer|Minestrone|Canned cannellini beans 1 cup; Zucchini 1 cup; Carrot 0.5 cup; Pasta 2 oz; Tomato 0.5 cup
IT|Italy|Italian|fry|Saltimbocca|Veal 1 lb; Prosciutto 4 oz; Sage 8 pcs; Butter 2 tbsp; White wine 0.25 cup
IT|Italy|Italian|simmer|Pollo alla cacciatora|Chicken thighs 1.5 lb; Tomato 1 cup; Olive 0.25 cup; Onion 1 pcs; Rosemary 1 tsp
IT|Italy|Italian|pasta|Pasta al pesto|Spaghetti 12 oz; Basil 2 cup; Parmesan 0.5 cup; Pine nuts 2 tbsp; Olive oil 0.25 cup
IT|Italy|Italian|simmer|Ribollita|Canned cannellini beans 2 cup; Kale 2 cup; Bread 2 cup; Tomato 0.5 cup; Onion 1 pcs
IT|Italy|Italian|fry|Arancini|Cooked rice 2 cup; Cheese 0.5 cup; Breadcrumb 1 cup; Egg 2 pcs; Vegetable oil 0.5 cup
IT|Italy|Italian|sweet|Tiramisu|Mascarpone 1 cup; Ladyfingers 12 pcs; Espresso 0.5 cup; Egg 2 pcs; Sugar 0.25 cup
IT|Italy|Italian|sweet|Panna cotta|Cream 2 cup; Sugar 0.25 cup; Gelatin 1 tbsp; Vanilla 1 tsp
IT|Italy|Italian|pasta|Pasta alla norma|Rigatoni 12 oz; Eggplant 2 cup; Tomato 1 cup; Ricotta salata 0.5 cup; Basil 0.25 cup
IT|Italy|Italian|simmer|Tortellini in brodo|Tortellini 12 oz; Chicken broth 6 cup; Parmesan 0.5 cup
IT|Italy|Italian|simmer|Polenta con salsiccia|Polenta 1 cup; Sausage 1 lb; Tomato 1 cup; Onion 1 pcs; Milk 2 cup
IT|Italy|Italian|fry|Melanzane a funghetto|Eggplant 4 cup; Tomato 1 cup; Garlic 3 pcs; Basil 0.25 cup; Olive oil 2 tbsp
IT|Italy|Italian|simmer|Spezzatino|Beef 1.5 lb; Potato 1 cup; Carrot 1 cup; Tomato 0.5 cup; Red wine 0.5 cup
IT|Italy|Italian|pasta|Agnolotti al burro|Agnolotti 12 oz; Butter 4 tbsp; Sage 8 pcs; Parmesan 0.5 cup
IT|Italy|Italian|simmer|Stracciatella|Chicken broth 4 cup; Egg 2 pcs; Parmesan 0.25 cup; Parsley 2 tbsp
IT|Italy|Italian|grill|Bistecca fiorentina|Beef steak 2 lb; Olive oil 1 tbsp; Rosemary 1 tsp
US|United States|American|simmer|Cincinnati chili|Ground beef 1 lb; Tomato sauce 1 cup; Chili powder 1 tbsp; Cinnamon 0.5 tsp; Spaghetti 8 oz
US|United States|American|grill|Philly cheesesteak|Beef sirloin 1 lb; Hoagie rolls 4 pcs; Onion 1 pcs; Provolone 4 oz; Bell pepper 0.5 cup
US|United States|American|fry|Po boy|French bread 1 pcs; Shrimp 1 lb; Flour 0.5 cup; Lettuce 1 cup; Vegetable oil 0.5 cup
US|United States|American|grill|Reuben sandwich|Rye bread 8 pcs; Corned beef 0.75 lb; Sauerkraut 1 cup; Swiss cheese 4 oz; Russian dressing 0.25 cup
US|United States|American|salad|Cobb salad|Cooked chicken 1 cup; Bacon 4 oz; Egg 2 pcs; Avocado 1 pcs; Lettuce 3 cup
US|United States|American|simmer|Manhattan clam chowder|Clams 1 lb; Tomato 2 cup; Potato 1 cup; Onion 1 pcs; Celery 0.5 cup
US|United States|American|simmer|Sloppy joes|Ground beef 1 lb; Burger buns 4 pcs; Tomato sauce 1 cup; Onion 1 pcs; Bell pepper 0.5 cup
US|United States|American|bake|Tuna noodle casserole|Egg noodles 8 oz; Canned tuna 1 cup; Cream of mushroom soup 1 cup; Pea 0.5 cup; Milk 0.5 cup
US|United States|American|fry|Chicken fried steak|Beef cube steak 1.5 lb; Flour 1 cup; Milk 1 cup; Egg 1 pcs; Vegetable oil 0.5 cup
US|United States|American|fry|Crab cakes|Crab meat 1 lb; Breadcrumb 0.5 cup; Mayonnaise 2 tbsp; Egg 1 pcs; Vegetable oil 0.25 cup
US|United States|American|boil|Lowcountry boil|Shrimp 1.5 lb; Sausage 0.5 lb; Potato 2 cup; Corn 2 cup; Old Bay 1 tbsp
US|United States|American|simmer|Brunswick stew|Chicken thighs 1 lb; Corn 1 cup; Lima beans 1 cup; Tomato 1 cup; Potato 1 cup
US|United States|American|grill|Sonoran hot dog|Hot dogs 4 pcs; Bacon 4 pcs; Bolillo rolls 4 pcs; Pinto beans 0.5 cup; Onion 0.5 cup
US|United States|American|bake|Key lime pie|Graham crackers 1.5 cup; Sweetened condensed milk 1 cup; Key lime juice 0.5 cup; Egg yolks 3 pcs; Butter 4 tbsp
US|United States|American|bake|Whoopie pie|Flour 2 cup; Cocoa powder 0.5 cup; Sugar 1 cup; Butter 0.5 cup; Marshmallow fluff 0.5 cup
US|United States|American|bake|Shoofly pie|Flour 1.5 cup; Molasses 0.75 cup; Brown sugar 0.5 cup; Butter 4 tbsp
US|United States|American|simmer|Oyster stew|Oysters 1 lb; Milk 3 cup; Butter 3 tbsp; Celery 0.25 cup
US|United States|American|simmer|Grits and grillades|Veal 1.5 lb; Grits 1 cup; Onion 1 pcs; Bell pepper 0.5 cup; Tomato 0.5 cup
US|United States|American|bake|Hot brown|Turkey 0.75 lb; Bread 4 pcs; Milk 1 cup; Cheddar 1 cup; Bacon 4 oz
US|United States|American|simmer|Italian beef sandwich|Beef 2 lb; Hoagie rolls 4 pcs; Beef broth 2 cup; Giardiniera 0.5 cup; Oregano 1 tsp
`;

const CUISINE_TEXT = `
IN|India|South Asian|simmer|Coconut vermicelli pudding|Vermicelli 1 cup; Coconut milk 2 cup; Sugar 0.25 cup; Cardamom 0.5 tsp; Raisins 2 tbsp
IN|India|South Asian|rice|South Asian lemon rice|Rice 2 cup; Lemon 1 pcs; Peanut 0.25 cup; Mustard seeds 1 tsp; Turmeric 0.5 tsp
US|United States|Louisianan|simmer|Crawfish etouffee|Crawfish 1.5 lb; Butter 3 tbsp; Flour 2 tbsp; Onion 1 pcs; Bell pepper 0.5 cup
US|United States|Louisianan|simmer|Maque choux|Corn 3 cup; Tomato 0.5 cup; Onion 0.5 cup; Bell pepper 0.5 cup; Butter 2 tbsp
US|United States|Louisianan|simmer|Grillades and grits|Veal 1.5 lb; Grits 1 cup; Onion 1 pcs; Bell pepper 0.5 cup; Beef broth 1 cup
US|United States|Louisianan|simmer|Shrimp creole|Shrimp 1.5 lb; Tomato 2 cup; Onion 1 pcs; Bell pepper 0.5 cup; Celery 0.5 cup
US|United States|Louisianan|bake|Crawfish pie|Crawfish 1 lb; Flour 2 cup; Butter 4 tbsp; Onion 0.5 cup; Celery 0.25 cup
US|United States|Louisianan|simmer|Chicken sauce piquante|Chicken thighs 1.5 lb; Tomato 2 cup; Onion 1 pcs; Celery 0.5 cup; Bell pepper 0.5 cup
US|United States|Louisianan|bake|Stuffed mirliton|Mirliton 4 pcs; Shrimp 0.5 lb; Breadcrumb 0.5 cup; Onion 0.5 cup; Butter 2 tbsp
US|United States|Louisianan|simmer|Smothered okra|Okra 3 cup; Tomato 1 cup; Onion 1 pcs; Shrimp 0.5 lb; Vegetable oil 1 tbsp
US|United States|Louisianan|bake|Oysters Rockefeller|Oysters 1 lb; Spinach 1 cup; Butter 3 tbsp; Breadcrumb 0.5 cup; Pernod 1 tbsp
US|United States|Louisianan|grill|Muffuletta|Olive salad 1 cup; Ham 4 oz; Salami 4 oz; Provolone 4 oz; Muffuletta bread 1 pcs
US|United States|Louisianan|sweet|Pralines|Pecan 2 cup; Brown sugar 1 cup; Cream 0.5 cup; Butter 3 tbsp; Vanilla 1 tsp
US|United States|Louisianan|fry|Calas|Cooked rice 2 cup; Flour 0.5 cup; Egg 2 pcs; Sugar 2 tbsp; Vegetable oil 0.5 cup
US|United States|Louisianan|simmer|Catfish courtbouillon|Catfish 1.5 lb; Tomato 2 cup; Onion 1 pcs; Celery 0.5 cup; Green onion 0.25 cup
US|United States|Ashkenazi|simmer|Cholent|Beef 1.5 lb; Potato 2 cup; Barley 0.5 cup; Onion 2 pcs; Canned white beans 1 cup
US|United States|Ashkenazi|simmer|Kreplach|Flour 2 cup; Egg 2 pcs; Ground beef 0.5 lb; Onion 0.5 cup; Chicken broth 6 cup
US|United States|Ashkenazi|bake|Challah|Flour 4 cup; Egg 2 pcs; Honey 2 tbsp; Yeast 1 tbsp; Water 1 cup
US|United States|Ashkenazi|simmer|Kasha varnishkes|Buckwheat groats 1 cup; Bowtie pasta 8 oz; Onion 2 pcs; Egg 1 pcs; Butter 2 tbsp
US|United States|Ashkenazi|simmer|Ashkenazi stuffed cabbage|Cabbage 1 pcs; Ground beef 1 lb; Rice 0.5 cup; Tomato 1 cup; Onion 1 pcs
US|United States|Ashkenazi|bake|Rugelach|Flour 2 cup; Cream cheese 8 oz; Butter 0.5 cup; Walnut 0.5 cup; Sugar 0.25 cup
US|United States|Ashkenazi|bake|Chocolate babka|Flour 3 cup; Cocoa powder 0.25 cup; Sugar 0.5 cup; Butter 0.5 cup; Egg 1 pcs
US|United States|Ashkenazi|simmer|Chopped liver|Chicken livers 1 lb; Egg 2 pcs; Onion 1 pcs; Schmaltz 2 tbsp
US|United States|Ashkenazi|bake|Kishke|Matzo meal 1 cup; Carrot 0.5 cup; Onion 0.5 cup; Schmaltz 3 tbsp; Paprika 1 tsp
US|United States|Ashkenazi|bake|Mandel bread|Flour 2 cup; Almond 0.5 cup; Sugar 0.5 cup; Egg 2 pcs; Vegetable oil 0.5 cup
US|United States|Jewish|bake|Honey cake|Flour 2 cup; Honey 0.75 cup; Egg 2 pcs; Vegetable oil 0.5 cup; Coffee 0.5 cup
US|United States|Jewish|bake|Hamantaschen|Flour 2 cup; Butter 0.5 cup; Apricot jam 0.5 cup; Egg 1 pcs; Sugar 0.25 cup
US|United States|Jewish|bake|Potato knish|Potato 3 cup; Flour 2 cup; Onion 1 pcs; Egg 1 pcs; Vegetable oil 2 tbsp
US|United States|Jewish|bake|Baked gefilte|White fish 1.5 lb; Matzo meal 0.5 cup; Egg 2 pcs; Onion 1 pcs; Carrot 0.5 cup
US|United States|Jewish|bake|Jewish honey chicken|Chicken thighs 1.5 lb; Honey 0.25 cup; Orange juice 0.25 cup; Onion 1 pcs; Paprika 1 tsp
US|United States|Jewish|bake|Matzo pizza|Matzo 4 pcs; Tomato sauce 0.5 cup; Cheese 1 cup; Onion 0.25 cup
US|United States|Jewish|simmer|Beet borscht|Beet 3 cup; Beef broth 4 cup; Onion 1 pcs; Cabbage 1 cup; Sour cream 0.25 cup
US|United States|Jewish|simmer|Egg barley|Egg noodles 8 oz; Chicken broth 4 cup; Carrot 0.5 cup; Onion 0.5 cup; Parsley 2 tbsp
US|United States|Jewish|bake|Noodle apple kugel|Egg noodles 8 oz; Apple 2 cup; Egg 2 pcs; Sugar 0.25 cup; Cinnamon 1 tsp
US|United States|Jewish|simmer|Jewish barley soup|Barley 0.75 cup; Beef 0.5 lb; Carrot 1 cup; Onion 1 pcs; Beef broth 6 cup
US|United States|Jewish|bake|Poppy seed cookies|Flour 2 cup; Poppy seeds 2 tbsp; Sugar 0.5 cup; Butter 0.5 cup; Egg 1 pcs
US|United States|Jewish|simmer|Matzo farfel|Matzo farfel 2 cup; Egg 2 pcs; Onion 0.5 cup; Chicken broth 1 cup
US|United States|Jewish|simmer|Flanken|Beef short ribs 2 lb; Onion 1 pcs; Carrot 1 cup; Potato 1 cup; Beef broth 4 cup
US|United States|Jewish|simmer|Schav soup|Sorrel 2 cup; Potato 1 cup; Egg 2 pcs; Sour cream 0.25 cup; Onion 0.5 cup
US|United States|Jewish|bake|Cheese danish|Flour 2 cup; Cream cheese 8 oz; Sugar 0.25 cup; Butter 4 tbsp; Egg 1 pcs
US|United States|Jewish|bake|Onion board|Flour 2 cup; Onion 1 cup; Poppy seeds 1 tbsp; Yeast 1 tsp; Water 0.75 cup
US|United States|Jewish|bake|Raisin kugel|Egg noodles 8 oz; Raisins 0.5 cup; Egg 3 pcs; Cottage cheese 1 cup; Sugar 0.25 cup
US|United States|Jewish|sweet|Teiglach|Flour 1.5 cup; Honey 1 cup; Egg 2 pcs; Ginger 1 tsp; Walnut 0.5 cup
GLB|Global|Global|simmer|Peanut butter oatmeal|Rolled oats 1 cup; Milk 2 cup; Peanut butter 2 tbsp; Banana 1 pcs
GLB|Global|Global|salad|Honey yogurt cup|Yogurt 2 cup; Honey 2 tbsp; Berries 1 cup
GLB|Global|Global|fry|Rice and egg skillet|Cooked rice 2 cup; Egg 2 pcs; Scallion 0.25 cup; Vegetable oil 1 tbsp
GLB|Global|Global|simmer|Lentil and rice bowl|Lentils 1 cup; Rice 1 cup; Onion 1 pcs; Carrot 0.5 cup; Cumin 1 tsp
GLB|Global|Global|simmer|Tomato soup with toast|Tomato 3 cup; Onion 1 pcs; Bread 4 pcs; Butter 1 tbsp; Vegetable broth 2 cup
GLB|Global|Global|simmer|Bean and rice skillet|Canned white beans 2 cup; Rice 1.5 cup; Onion 1 pcs; Tomato 0.5 cup
GLB|Global|Global|fry|Potato and egg skillet|Potato 3 cup; Egg 4 pcs; Onion 0.5 cup; Vegetable oil 1 tbsp
GLB|Global|Global|salad|Cabbage and carrot slaw|Cabbage 3 cup; Carrot 1 cup; Lemon 1 pcs; Vegetable oil 1 tbsp
GLB|Global|Global|simmer|Banana peanut porridge|Banana 2 pcs; Peanut butter 2 tbsp; Milk 1 cup; Oats 0.5 cup
GLB|Global|Global|simmer|Milk rice pudding|Rice 0.75 cup; Milk 4 cup; Sugar 0.25 cup; Cinnamon 0.5 tsp
GLB|Global|Global|stir|Garlic greens and rice|Spinach 3 cup; Cooked rice 2 cup; Garlic 3 pcs; Vegetable oil 1 tbsp
GLB|Global|Global|simmer|Cornmeal porridge|Cornmeal 0.75 cup; Milk 3 cup; Butter 1 tbsp; Honey 1 tbsp
GLB|Global|Global|bake|Mashed sweet potato bowl|Sweet potato 3 cup; Butter 2 tbsp; Milk 0.25 cup
GLB|Global|Global|simmer|Black beans and rice plate|Canned black beans 2 cup; Rice 1.5 cup; Onion 1 pcs; Cumin 1 tsp
GLB|Global|Global|simmer|Simple egg drop soup|Chicken broth 4 cup; Egg 2 pcs; Scallion 0.25 cup
GLB|Global|Global|rice|Tuna rice bowl|Canned tuna 1 cup; Rice 2 cup; Lemon 1 pcs; Celery 0.25 cup
GLB|Global|Global|simmer|Apple cinnamon oatmeal|Rolled oats 1 cup; Milk 2 cup; Apple 1 cup; Cinnamon 0.5 tsp
GLB|Global|Global|simmer|Chickpea tomato skillet|Canned chickpeas 2 cup; Tomato 1 cup; Onion 1 pcs; Spinach 1 cup
GLB|Global|Global|fry|Vegetable omelette plate|Egg 4 pcs; Bell pepper 0.5 cup; Onion 0.5 cup; Tomato 0.5 cup; Vegetable oil 1 tbsp
INT|International|International|simmer|Oat and banana porridge|Rolled oats 1 cup; Milk 2 cup; Banana 1 pcs; Honey 1 tbsp
INT|International|International|salad|Yogurt and honey bowl|Yogurt 2 cup; Honey 2 tbsp; Walnut 0.25 cup
INT|International|International|fry|Fried egg on rice|Cooked rice 2 cup; Egg 2 pcs; Soy sauce 1 tbsp; Vegetable oil 1 tbsp
INT|International|International|simmer|Lentil tomato pot|Lentils 1.5 cup; Tomato 1 cup; Onion 1 pcs; Carrot 0.5 cup
INT|International|International|simmer|Creamy tomato soup|Tomato 3 cup; Onion 1 pcs; Cream 0.25 cup; Vegetable broth 2 cup
INT|International|International|simmer|White beans and rice|Canned white beans 2 cup; Rice 1.5 cup; Onion 1 pcs; Garlic 2 pcs
INT|International|International|fry|Egg and potato hash|Potato 3 cup; Egg 3 pcs; Onion 0.5 cup; Bell pepper 0.5 cup; Vegetable oil 1 tbsp
INT|International|International|salad|Shredded carrot salad|Carrot 3 cup; Lemon 1 pcs; Parsley 0.25 cup; Olive oil 1 tbsp
INT|International|International|grill|Peanut banana toast|Bread 4 pcs; Banana 1 pcs; Peanut butter 2 tbsp
INT|International|International|simmer|Cinnamon rice pudding|Rice 0.75 cup; Milk 4 cup; Sugar 0.25 cup; Cinnamon 1 tsp
INT|International|International|stir|Greens and garlic noodles|Spinach 2 cup; Noodles 8 oz; Garlic 3 pcs; Olive oil 1 tbsp
INT|International|International|simmer|Creamy cornmeal|Cornmeal 0.75 cup; Milk 3 cup; Butter 1 tbsp; Cheese 0.25 cup
INT|International|International|bake|Roasted sweet potato plate|Sweet potato 3 cup; Olive oil 1 tbsp; Paprika 1 tsp
INT|International|International|simmer|Black eyed peas and rice plate|Canned black eyed peas 2 cup; Rice 1.5 cup; Onion 1 pcs; Thyme 1 tsp
INT|International|International|simmer|Ginger egg soup|Chicken broth 4 cup; Egg 2 pcs; Ginger 1 tbsp; Scallion 0.25 cup
INT|International|International|rice|Salmon rice bowl|Salmon 1 lb; Rice 2 cup; Lemon 1 pcs; Scallion 0.25 cup
INT|International|International|simmer|Berry oatmeal|Rolled oats 1 cup; Milk 2 cup; Berries 1 cup
INT|International|International|simmer|Chickpea spinach skillet|Canned chickpeas 2 cup; Spinach 2 cup; Onion 1 pcs; Garlic 2 pcs
INT|International|International|grill|Cheese and tomato melt|Bread 4 pcs; Cheese 1 cup; Tomato 1 cup; Butter 1 tbsp
`;

function fold(value) {
  return String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function slug(value) {
  return fold(value).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

function parseRows(text) {
  return text.trim().split('\n').filter(Boolean).map((line) => {
    const parts = line.split('|');
    if (parts.length !== 6) throw new Error(`Bad twenty-floor line: ${line}`);
    const [code, country, cuisine, kind, title, extra] = parts;
    return { code, country, cuisine, kind, title, extra, recipeId: `n20-${code.toLowerCase()}-${slug(title)}` };
  });
}

let rows = null;
let cuisineRows = null;

export function twentyFloorExtraRows() {
  if (!rows) rows = parseRows(TEXT);
  return rows;
}

export function twentyFloorCuisineRows() {
  if (!cuisineRows) cuisineRows = parseRows(CUISINE_TEXT);
  return cuisineRows;
}

export function twentyFloorRecipeId(name) {
  const key = fold(name);
  return [...twentyFloorExtraRows(), ...twentyFloorCuisineRows()].find((row) => fold(row.title) === key)?.recipeId || '';
}

export function twentyFloorDishExtras() {
  return [...twentyFloorExtraRows(), ...twentyFloorCuisineRows()].filter((row) => row.code.length === 2).map((row) => ({
    name: row.title,
    aliases: [],
    countries: [row.code],
    recipeId: row.recipeId,
    summary: `One home version of ${row.title} from ${row.country}. Not kitchen-tested.`,
  }));
}
