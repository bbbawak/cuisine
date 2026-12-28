// Countries are listed even when no recipe exists. Dishes are names only.
// A recipe id is set only when that recipe is already written in the catalog.
import { countryOf } from './cuisine.js';
import { shippedRecipesForDish } from './shipped-recipes.js';
import { DISH_PHOTOS } from './dish-photos.js';
import { explainPhotoCredit } from './licensed-dish-photo.js';
import { americasDishExtras, americasRecipeId } from './americas-meals.js';
import { twentyFloorDishExtras, twentyFloorRecipeId } from './twenty-floor-extra.js';
import { twentyFloorGeneratedDishes } from './twenty-floor-dishes.js';

const COUNTRIES = [
  ['AF', 'Afghanistan'], ['AL', 'Albania'], ['DZ', 'Algeria'], ['AD', 'Andorra'], ['AO', 'Angola'],
  ['AG', 'Antigua and Barbuda'], ['AR', 'Argentina'], ['AM', 'Armenia'], ['AU', 'Australia'], ['AT', 'Austria'],
  ['AZ', 'Azerbaijan'], ['BS', 'Bahamas'], ['BH', 'Bahrain'], ['BD', 'Bangladesh'], ['BB', 'Barbados'],
  ['BY', 'Belarus'], ['BE', 'Belgium'], ['BZ', 'Belize'], ['BJ', 'Benin'], ['BT', 'Bhutan'],
  ['BO', 'Bolivia'], ['BA', 'Bosnia and Herzegovina'], ['BW', 'Botswana'], ['BR', 'Brazil'], ['BN', 'Brunei'],
  ['BG', 'Bulgaria'], ['BF', 'Burkina Faso'], ['BI', 'Burundi'], ['CV', 'Cabo Verde'], ['KH', 'Cambodia'],
  ['CM', 'Cameroon'], ['CA', 'Canada'], ['CF', 'Central African Republic'], ['TD', 'Chad'], ['CL', 'Chile'],
  ['CN', 'China'], ['CO', 'Colombia'], ['KM', 'Comoros'], ['CG', 'Congo'], ['CD', 'Democratic Republic of the Congo'],
  ['CR', 'Costa Rica'], ['CI', "Côte d'Ivoire"], ['HR', 'Croatia'], ['CU', 'Cuba'], ['CY', 'Cyprus'],
  ['CZ', 'Czechia'], ['DK', 'Denmark'], ['DJ', 'Djibouti'], ['DM', 'Dominica'], ['DO', 'Dominican Republic'],
  ['EC', 'Ecuador'], ['EG', 'Egypt'], ['SV', 'El Salvador'], ['GQ', 'Equatorial Guinea'], ['ER', 'Eritrea'],
  ['EE', 'Estonia'], ['SZ', 'Eswatini'], ['ET', 'Ethiopia'], ['FJ', 'Fiji'], ['FI', 'Finland'],
  ['FR', 'France'], ['GA', 'Gabon'], ['GM', 'Gambia'], ['GE', 'Georgia'], ['DE', 'Germany'],
  ['GH', 'Ghana'], ['GR', 'Greece'], ['GD', 'Grenada'], ['GT', 'Guatemala'], ['GN', 'Guinea'],
  ['GW', 'Guinea-Bissau'], ['GY', 'Guyana'], ['HT', 'Haiti'], ['HN', 'Honduras'], ['HU', 'Hungary'],
  ['IS', 'Iceland'], ['IN', 'India'], ['ID', 'Indonesia'], ['IR', 'Iran'], ['IQ', 'Iraq'],
  ['IE', 'Ireland'], ['IL', 'Israel'], ['IT', 'Italy'], ['JM', 'Jamaica'], ['JP', 'Japan'],
  ['JO', 'Jordan'], ['KZ', 'Kazakhstan'], ['KE', 'Kenya'], ['KI', 'Kiribati'], ['KP', 'North Korea'],
  ['KR', 'South Korea'], ['KW', 'Kuwait'], ['KG', 'Kyrgyzstan'], ['LA', 'Laos'], ['LV', 'Latvia'],
  ['LB', 'Lebanon'], ['LS', 'Lesotho'], ['LR', 'Liberia'], ['LY', 'Libya'], ['LI', 'Liechtenstein'],
  ['LT', 'Lithuania'], ['LU', 'Luxembourg'], ['MG', 'Madagascar'], ['MW', 'Malawi'], ['MY', 'Malaysia'],
  ['MV', 'Maldives'], ['ML', 'Mali'], ['MT', 'Malta'], ['MH', 'Marshall Islands'], ['MR', 'Mauritania'],
  ['MU', 'Mauritius'], ['MX', 'Mexico'], ['FM', 'Micronesia'], ['MD', 'Moldova'], ['MC', 'Monaco'],
  ['MN', 'Mongolia'], ['ME', 'Montenegro'], ['MA', 'Morocco'], ['MZ', 'Mozambique'], ['MM', 'Myanmar'],
  ['NA', 'Namibia'], ['NR', 'Nauru'], ['NP', 'Nepal'], ['NL', 'Netherlands'], ['NZ', 'New Zealand'],
  ['NI', 'Nicaragua'], ['NE', 'Niger'], ['NG', 'Nigeria'], ['MK', 'North Macedonia'], ['NO', 'Norway'],
  ['OM', 'Oman'], ['PK', 'Pakistan'], ['PW', 'Palau'], ['PS', 'Palestine'], ['PA', 'Panama'],
  ['PG', 'Papua New Guinea'], ['PY', 'Paraguay'], ['PE', 'Peru'], ['PH', 'Philippines'], ['PL', 'Poland'],
  ['PT', 'Portugal'], ['QA', 'Qatar'], ['RO', 'Romania'], ['RU', 'Russia'], ['RW', 'Rwanda'],
  ['KN', 'Saint Kitts and Nevis'], ['LC', 'Saint Lucia'], ['VC', 'Saint Vincent and the Grenadines'], ['WS', 'Samoa'], ['SM', 'San Marino'],
  ['ST', 'Sao Tome and Principe'], ['SA', 'Saudi Arabia'], ['SN', 'Senegal'], ['RS', 'Serbia'], ['SC', 'Seychelles'],
  ['SL', 'Sierra Leone'], ['SG', 'Singapore'], ['SK', 'Slovakia'], ['SI', 'Slovenia'], ['SB', 'Solomon Islands'],
  ['SO', 'Somalia'], ['ZA', 'South Africa'], ['SS', 'South Sudan'], ['ES', 'Spain'], ['LK', 'Sri Lanka'],
  ['SD', 'Sudan'], ['SR', 'Suriname'], ['SE', 'Sweden'], ['CH', 'Switzerland'], ['SY', 'Syria'],
  ['TW', 'Taiwan'], ['TJ', 'Tajikistan'], ['TZ', 'Tanzania'], ['TH', 'Thailand'], ['TL', 'Timor-Leste'],
  ['TG', 'Togo'], ['TO', 'Tonga'], ['TT', 'Trinidad and Tobago'], ['TN', 'Tunisia'], ['TR', 'Turkey'],
  ['TM', 'Turkmenistan'], ['TV', 'Tuvalu'], ['UG', 'Uganda'], ['UA', 'Ukraine'], ['AE', 'United Arab Emirates'],
  ['GB', 'United Kingdom'], ['US', 'United States'], ['UY', 'Uruguay'], ['UZ', 'Uzbekistan'], ['VU', 'Vanuatu'],
  ['VA', 'Vatican City'], ['VE', 'Venezuela'], ['VN', 'Vietnam'], ['YE', 'Yemen'], ['ZM', 'Zambia'], ['ZW', 'Zimbabwe'],
  // Places already attached to imported dishes. Naming them does not create dishes.
  ['GI', 'Gibraltar'], ['GP', 'Guadeloupe'], ['NC', 'New Caledonia'], ['PR', 'Puerto Rico'], ['XK', 'Kosovo'], ['DD', 'East Germany'],
];

const ALIASES = {
  CI: ['Ivory Coast', "Cote d'Ivoire", 'Cote dIvoire'],
  CD: ['DR Congo', 'DRC', 'Congo Kinshasa'],
  CG: ['Republic of the Congo', 'Congo Brazzaville'],
  CZ: ['Czech Republic'],
  GB: ['UK', 'Britain', 'United Kingdom of Great Britain'],
  KR: ['Korea', 'Republic of Korea'],
  KP: ['DPRK'],
  US: ['USA', 'United States of America'],
  AE: ['UAE', 'Emirates'],
  NL: ['Holland'],
  MM: ['Burma'],
  SZ: ['Swaziland'],
  TR: ['Turkiye', 'Türkiye'],
  CV: ['Cape Verde'],
  ST: ['São Tomé', 'Sao Tome', 'São Tomé and Príncipe', 'Sao Tome and Principe'],
  TL: ['East Timor'],
  MK: ['Macedonia'],
  VA: ['Holy See'],
};

const GAMBIA_FOOD_TABLE = 'https://www.fao.org/fileadmin/templates/food_composition/documents/pdf/Gambia04082011.pdf';
const GAMBIA_FOOD_GUIDE = 'https://moh.gov.gm/wp-content/uploads/2026/01/Final-Gambia-Food-Based-Dietary-Guidelines-2023-final.pdf';
const GAMBIA_COOKING = 'https://accessgambia.com/information/food-recipes.html';

const DISHES = [
  { name: 'Domoda', aliases: ['Tio durango'], countries: ['GM'], kinds: ['Stews and sauces'], related: ['Groundnut soup'], summary: 'A Gambian groundnut sauce or stew, commonly served with rice.', sourceUrl: GAMBIA_FOOD_TABLE },
  { name: 'Supakanja', aliases: ['Superkanja', 'Supa kanja'], countries: ['GM'], kinds: ['Stews and sauces'], summary: 'A Gambian okra stew.', sourceUrl: GAMBIA_COOKING },
  { name: 'Mbahal', aliases: [], countries: ['GM'], kinds: ['Rice dishes'], summary: 'Rice mixed with grated peanuts and dried fish such as bonga.', sourceUrl: GAMBIA_COOKING },
  { name: 'Benachin', aliases: [], countries: ['GM'], kinds: ['Rice dishes'], related: ['Jollof'], summary: 'The Gambian name for jollof rice.', sourceUrl: GAMBIA_COOKING },
  { name: 'Plasas', aliases: [], countries: ['GM'], kinds: ['Stews and sauces'], summary: 'A Gambian leaf stew made with spinach or cassava leaves.', sourceUrl: GAMBIA_COOKING },
  { name: 'Cheereh', aliases: ['Chere', 'Cherreh'], countries: ['GM'], kinds: ['Grain dishes'], summary: 'Steamed millet served as a staple in The Gambia.', sourceUrl: GAMBIA_FOOD_GUIDE },
  { name: 'Tapalapa', aliases: [], countries: ['GM'], kinds: ['Breads'], sourceUrl: GAMBIA_FOOD_GUIDE },
  { name: 'Dempetengo', aliases: ['Dempeteng'], countries: ['GM'], kinds: ['Snacks'], summary: 'A snack made with parched, flaked rice.', sourceUrl: GAMBIA_FOOD_TABLE },
  { name: 'Findi mono', aliases: ['Ruyi findi'], countries: ['GM'], kinds: ['Porridges'], summary: 'A thin porridge made from findo grain.', sourceUrl: GAMBIA_FOOD_TABLE },
  { name: 'Churrah gerteh', aliases: ['Tiakere churo'], countries: ['GM'], kinds: ['Porridges'], summary: 'A thick rice and groundnut porridge.', sourceUrl: GAMBIA_FOOD_TABLE },
  { name: 'Nyangkatang', aliases: ['Nyankantango'], countries: ['GM'], kinds: ['Rice dishes'], summary: 'Rice steamed with groundnuts.', sourceUrl: GAMBIA_FOOD_TABLE },
  { name: 'Kucha durango', aliases: ['Domoda bissap'], countries: ['GM'], kinds: ['Stews and sauces'], summary: 'A sauce made from sour leaves or sorrel.', sourceUrl: GAMBIA_FOOD_TABLE },
  { name: 'Eru', aliases: [], countries: ['CM'], recipeId: 'eru' },
  { name: 'Ekwang', aliases: [], countries: ['CM'], recipeId: '' },
  { name: 'Ekoki', aliases: ['Koki', 'Koki beans', 'Cornille'], phrases: ['steamed bean pudding', 'steamed black-eyed pea pudding', 'cameroonian steamed beans'], method: 'Steaming', methodWords: ['steam', 'steamed', 'steaming'], kinds: ['Beans', 'Steamed dishes'], countries: ['CM'], recipeId: 'koki' },
  { name: 'Ndole', aliases: [], method: 'Simmering', kinds: ['Greens'], countries: ['CM'], recipeId: 'ndole' },
  { name: 'Ofe Onugbu', aliases: ['Igbo bitterleaf soup', 'Nigerian bitterleaf soup'], countries: ['NG'], recipeId: '', sourceUrl: 'https://www.allnigerianrecipes.com/soups/bitterleaf-soup/' },
  { name: 'Bitterleaf soup', aliases: ['Bitter leaf soup'], countries: ['CM', 'NG'], broad: true, versions: [{ name: 'Ndole', label: 'Ndolé (Cameroon)' }, { name: 'Ofe Onugbu', label: 'Ofe Onugbu (Nigeria)' }] },
  { name: 'Kati Kati', aliases: [], countries: ['CM'], recipeId: 'katikati' },
  { name: 'Achu', aliases: [], countries: ['CM'], recipeId: '' },
  { name: 'Corn Chaff', aliases: ['Cinrnchaff'], kinds: ['Beans'], countries: ['CM'], recipeId: 'cornchaff' },
  { name: 'Poulet DG', aliases: [], countries: ['CM'], recipeId: 'poulet-dg' },
  { name: 'Mbongo Tchobi', aliases: ['Mbongo', 'Bongo tchobi', 'Bongo jobi', 'Bongo Chobi', 'Bongo Choppy', 'Mbongo’o Tchobi', "Bongo'o Tjobi"], phrases: ['black soup', 'black fish stew'], countries: ['CM'], recipeId: 'mbongotchobi' },
  { name: 'Ndomba', aliases: [], countries: ['CM'], recipeId: '' },
  { name: 'Kondre', aliases: ['Nkondre'], countries: ['CM'], recipeId: '' },
  { name: 'Egusi soup', aliases: ['Egusi', 'Agushie'], kinds: ['Soups'], countries: ['NG', 'CM', 'GH', 'BJ', 'TG'], recipeId: 'egusi' },
  { name: 'Jollof', aliases: ['Jollof rice'], kinds: ['Rice dishes'], related: ['Thieboudienne'], countries: ['NG', 'GH', 'SN', 'GM', 'CM'], recipeId: 'jollof' },
  { name: 'Fufu', aliases: ['Foufou'], countries: ['GH', 'NG', 'CM', 'CI'], recipeId: 'recipe-fufu' },
  { name: 'Njama Njama', aliases: [], countries: ['CM'], recipeId: '' },
  { name: 'Soya', aliases: ['Brochettes'], countries: ['CM'], recipeId: '' },
  { name: 'Sanga', aliases: ['Sangah'], countries: ['CM'], recipeId: '' },
  { name: 'Kwacoco', aliases: [], countries: ['CM'], recipeId: '' },
  { name: 'Banga soup', aliases: ['Mbanga soup'], countries: ['CM'], recipeId: '' },
  { name: 'Water fufu', aliases: [], countries: ['CM'], recipeId: '' },
  { name: 'Banane malaxé', aliases: [], countries: ['CM'], recipeId: '' },
  { name: 'Bobolo', aliases: ['Ibobo'], countries: ['CM'], recipeId: '' },
  { name: 'Kwem', aliases: ['Kpwem'], countries: ['CM'], recipeId: '' },
  { name: 'Accra banana', aliases: [], countries: ['CM'], recipeId: '' },
  { name: 'Kilichi', aliases: ['Kilishi'], countries: ['CM'], recipeId: '' },
  { name: 'Nnam Ngon', aliases: ['Nnam Ngön'], countries: ['CM'], recipeId: '' },
  { name: 'Mbokko be Ngniiri', aliases: [], countries: ['CM'], recipeId: '' },
  { name: 'Domba', aliases: [], countries: ['CM'], recipeId: '' },
  { name: 'Nkui', aliases: [], countries: ['CM'], recipeId: '' },
  { name: 'Mintumba', aliases: ['Mintoumba'], countries: ['CM'], recipeId: '' },
  { name: 'Folere sauce', aliases: ['Sauce foléré'], countries: ['CM'], recipeId: '' },
  { name: 'Millet ball', aliases: [], countries: ['CM'], recipeId: '' },
  { name: 'Puff-Puff', aliases: ['Beignet'], countries: ['CM', 'NG'], recipeId: 'puffpuff' },
  { name: 'Beans and fried plantain', aliases: ['Beans and plantain'], countries: ['CM', 'NG'], recipeId: 'beansplantain' },
  { name: 'Miondo', aliases: [], countries: ['CM'], recipeId: '' },
  { name: 'Poisson braisé', aliases: ['Braised fish'], countries: ['CM'], recipeId: '' },
  { name: 'Pepper soup', aliases: ['Goat pepper soup'], countries: ['CM', 'NG'], recipeId: 'goat-pepper-soup' },
  { name: 'Peppered goat meat', aliases: ['Asun', 'Nigerian peppered goat'], countries: ['NG'], recipeId: 'peppered-goat-meat' },
  { name: 'Sauce gombo', aliases: ['Okra sauce'], countries: ['CM'], recipeId: '' },
  { name: 'Corn fufu', aliases: ['Couscous de maïs'], countries: ['CM'], recipeId: '' },
  { name: 'Garri', aliases: [], countries: ['CM', 'NG', 'GH'], recipeId: '' },
  { name: 'Chin chin', aliases: [], countries: ['CM', 'NG'], recipeId: '' },
  { name: 'Porc braisé', aliases: ['Braised pork'], countries: ['CM'], recipeId: '' },
  { name: 'Gésier', aliases: ['Chicken gizzard'], countries: ['CM'], recipeId: '' },
  { name: 'Bean accra', aliases: ['Accra haricot'], countries: ['CM'], recipeId: '' },
  // A recorded selection of Cameroon dishes that were missing from the shorter index. Not a census of Cameroonian cooking.
  { name: 'Koki corn', aliases: ['Koki de maïs'], countries: ['CM'], summary: 'Fresh corn mixed with palm oil and steamed in leaves. This is not bean koki.', recipeId: 'recipe-koki-corn' },
  { name: 'Ekomba', aliases: ['Komba', 'Ekomba de maïs', 'Ekomba de mais'], countries: ['CM'], summary: 'A Beti steamed cake of ground maize and roasted peanuts, wrapped in banana leaves. This is not bean koki and it is not koki corn.', recipeId: 'recipe-ekomba' },
  { name: 'Kwacoco bible', aliases: [], countries: ['CM'], summary: 'Grated cocoyam with smoked fish and greens, wrapped in leaves and steamed.', recipeId: '' },
  { name: 'Folon', aliases: [], countries: ['CM'], summary: 'A leafy green stew, often finished with peanut sauce or palm oil.', recipeId: '' },
  { name: 'Keleng keleng', aliases: ['Keleng-keleng'], countries: ['CM'], summary: 'A jute-mallow leaf stew.', recipeId: '' },
  { name: 'Fumbwa', aliases: [], countries: ['CM'], summary: 'A wild-leaf stew from forest regions.', recipeId: '' },
  { name: 'Sese plantains', aliases: ['Turning plantains'], countries: ['CM'], summary: 'Green plantains simmered with red oil, crayfish, and smoked fish.', recipeId: '' },
  { name: 'Ntouba ekon', aliases: [], countries: ['CM'], summary: 'Pounded plantain mash.', recipeId: '' },
  { name: 'Accra cassava', aliases: [], countries: ['CM'], summary: 'Fried fritters made from grated cassava.', recipeId: '' },
  { name: 'Mekala mbass', aliases: [], countries: ['CM'], summary: 'Fried cornmeal dough sold as street food.', recipeId: '' },
  { name: 'Maïs braisé', aliases: ['Roasted corn'], countries: ['CM'], summary: 'Fresh corn roasted over charcoal.', recipeId: '' },
  { name: 'Manioc grillé', aliases: ['Grilled cassava'], countries: ['CM'], summary: 'Cassava roasted over charcoal.', recipeId: '' },
  { name: 'Folere juice', aliases: ['Bissap'], countries: ['CM'], summary: 'A cold drink made from dried hibiscus flowers.', recipeId: '' },
  { name: 'Palm wine', aliases: ['Matango'], countries: ['CM'], summary: 'Fermented sap tapped from a palm tree.', recipeId: '' },
  { name: 'Assok bitetam', aliases: [], countries: ['CM'], summary: 'A steamed or baked okra cake.', recipeId: '' },
  { name: 'Suya', aliases: [], countries: ['NG'], recipeId: 'suya' },
  { name: 'Efo riro', aliases: [], countries: ['NG'], recipeId: '' },
  { name: 'Moin moin', aliases: ['Moimoi'], countries: ['NG'], recipeId: '' },
  { name: 'Waakye', aliases: [], kinds: ['Beans', 'Rice dishes'], countries: ['GH'], recipeId: 'waakye' },
  { name: 'Banku', aliases: [], countries: ['GH'], recipeId: '' },
  { name: 'Kenkey', aliases: [], countries: ['GH'], recipeId: '' },
  { name: 'Groundnut soup', aliases: ['Peanut soup', 'Maafe'], countries: ['GH', 'NG', 'CM', 'SN', 'ML', 'GM', 'GN', 'GW', 'SL', 'LR', 'CI', 'BF', 'BJ', 'TG'], recipeId: 'groundnut' },
  { name: 'Thieboudienne', aliases: ['Ceebu jen', 'Chebujen', 'Thieboujen', 'Jeboudienne'], countries: ['SN'], recipeId: 'thieboudienne' },
  { name: 'Yassa', aliases: ['Chicken Yassa'], countries: ['SN', 'GM'], recipeId: '', sourceUrl: 'https://visitthegambia.com/?page_id=3493' },
  { name: 'Poulet Moambe', aliases: ['Moambe'], countries: ['CG', 'CD'], recipeId: 'moambe' },
  { name: 'Doro wat', aliases: [], countries: ['ET'], recipeId: '' },
  { name: 'Injera', aliases: [], countries: ['ET', 'ER'], recipeId: '' },
  { name: 'Griot', aliases: ['griyo', 'griyo pork'], countries: ['HT'], recipeId: 'griot' },
  { name: 'Soup joumou', aliases: [], countries: ['HT'], recipeId: '' },
  { name: 'Bobotie', aliases: [], countries: ['ZA'], recipeId: '' },
  { name: 'Chakalaka', aliases: [], countries: ['ZA'], recipeId: '' },
  { name: 'Bunny chow', aliases: [], countries: ['ZA'], recipeId: '' },
  { name: 'Biltong', aliases: [], countries: ['ZA'], recipeId: '' },
  { name: 'Potjiekos', aliases: [], countries: ['ZA'], recipeId: '' },
  { name: 'Machboos', aliases: ['Machbous'], countries: ['KW', 'BH', 'QA', 'AE'], recipeId: '' },
  { name: 'Harees', aliases: [], countries: ['KW', 'AE', 'SA'], recipeId: '' },
  { name: 'Kabsa', aliases: [], countries: ['SA'], recipeId: '' },
  { name: 'Pad Thai', aliases: [], countries: ['TH'], recipeId: 'padthai' },
  { name: 'Green curry', aliases: [], countries: ['TH'], recipeId: 'curry' },
  { name: 'Tom yum', aliases: [], countries: ['TH'], recipeId: '' },
  { name: 'Chana masala', aliases: [], countries: ['IN'], recipeId: 'chana' },
  { name: 'Arroz con pollo', aliases: [], countries: ['ES', 'PE', 'CO', 'CU', 'PR'], broad: true, versions: [{ name: 'Arroz con pollo peruano', label: 'Peruvian arroz con pollo' }, { name: 'Arroz con pollo puertorriqueño', label: 'Puerto Rican arroz con pollo' }] },
  { name: 'Arroz con pollo peruano', aliases: ['Peruvian arroz con pollo'], countries: ['PE'], recipeId: '', sourceUrl: 'https://peru.un.org/sites/default/files/2021-08/Hambre%20Cera%20Libro%20WFP.pdf' },
  { name: 'Arroz con pollo puertorriqueño', aliases: ['Puerto Rican arroz con pollo'], countries: ['PR'], recipeId: '', sourceUrl: 'https://recetariodeaqui.com/receta/arroz-pollo' },
  { name: 'Dosa', aliases: [], countries: ['IN'], recipeId: '' },
  { name: 'Miso soup', aliases: [], countries: ['JP'], recipeId: 'miso' },
  // Sushi is a broad food. Nigiri and Maki are styles of it, not other names for it, so they are not aliases.
  { name: 'Sushi', aliases: [], countries: ['JP'], recipeId: '', broad: true },
  { name: 'Ramen', aliases: [], countries: ['JP'], recipeId: 'chicken-shoyu-ramen' },
  { name: 'Pho', aliases: [], countries: ['VN'], recipeId: '' },
  { name: 'Bibimbap', aliases: [], countries: ['KR'], recipeId: '' },
  { name: 'Kimchi', aliases: [], countries: ['KR'], recipeId: '' },
  { name: 'Kimchi fried rice', aliases: [], countries: ['KR'], recipeId: '' },
  { name: 'Chicken tagine', aliases: ['Tagine'], countries: ['MA'], recipeId: 'tagine' },
  { name: 'Couscous', aliases: [], countries: ['MA', 'DZ', 'TN'], recipeId: '' },
  { name: 'Shakshuka', aliases: [], countries: ['TN', 'IL', 'PS'], recipeId: '' },
  { name: 'Spaghetti aglio e olio', aliases: ['Aglio e olio'], countries: ['IT'], recipeId: 'aglio' },
  { name: 'Greek salad', aliases: [], countries: ['GR'], recipeId: 'greek' },
  { name: 'Paella', aliases: [], kinds: ['Rice dishes'], countries: ['ES'], recipeId: '' },
  { name: 'Feijoada', aliases: [], countries: ['BR'], recipeId: 'recipe-feijoada' },
  { name: 'Jerk chicken', aliases: [], countries: ['JM'], recipeId: '' },
  { name: 'Black bean tacos', aliases: ['Tacos'], countries: ['MX'], recipeId: 'tacos' },
  { name: 'Peking duck', aliases: [], countries: ['CN'], recipeId: '' },
  { name: 'Dumplings', aliases: [], countries: ['CN'], recipeId: '', broad: true, versions: [{ name: 'Jiaozi', label: 'Chinese dumplings (jiaozi)' }, { name: 'Pierogi', label: 'Pierogi' }, { name: 'Momos', label: 'Momos' }] },
  { name: 'Jiaozi', aliases: ['Chinese dumplings'], countries: ['CN'], recipeId: '' },
  { name: 'Mapo tofu', aliases: [], countries: ['CN'], recipeId: '' },
  { name: 'Koshari', aliases: ['Koshary'], countries: ['EG'], recipeId: '' },
  { name: 'Ful medames', aliases: ['Ful'], countries: ['EG', 'SD'], recipeId: 'ful' },
  { name: 'Egg tart', aliases: ['Egg tarts', 'Dan tat', 'Daan tat'], summary: 'A crisp pastry shell filled with baked egg custard, sold in Hong Kong and Macau bakeries.', countries: ['HK', 'MO'], recipeId: '' },
  { name: 'Githeri', aliases: ['Githeri beans', 'Nyoyo', 'Kenyan beans and maize', 'Maize and beans'], summary: 'A maize-and-bean dish. Dried maize and dried beans take much longer than precooked or canned ones.', countries: ['KE'], recipeId: '' },
  { name: 'Nyama choma', aliases: [], countries: ['KE'], recipeId: '' },
  { name: 'Ugali', aliases: [], countries: ['KE', 'TZ'], recipeId: '' },
  { name: 'Pilau', aliases: [], kinds: ['Rice dishes'], countries: ['KE', 'TZ'], recipeId: '' },
  { name: 'Ceviche', aliases: [], countries: ['PE'], recipeId: 'recipe-ceviche' },
  { name: 'Empanadas', aliases: [], countries: ['AR'], recipeId: '' },
  { name: 'Asado', aliases: [], countries: ['AR'], recipeId: '' },
  { name: 'Arepas', aliases: [], countries: ['CO', 'VE'], recipeId: '' },
  { name: 'Bandeja paisa', aliases: [], countries: ['CO'], recipeId: '' },
  { name: 'Adobo', aliases: [], countries: ['PH'], recipeId: '' },
  // Fried-rice classification: Indonesia Travel, 5 Popular Fried Rice Varieties at Jakarta’s Food Stalls.
  { name: 'Nasi goreng', aliases: [], kinds: ['Rice dishes', 'Fried rice dishes'], countries: ['ID'], recipeId: '' },
  { name: 'Rendang', aliases: [], countries: ['ID', 'MY'], recipeId: '' },
  { name: 'Laksa', aliases: [], countries: ['MY', 'SG'], recipeId: '' },
  { name: 'Pho bo', aliases: [], countries: ['VN'], recipeId: '' },
  { name: 'Banh mi', aliases: [], countries: ['VN'], recipeId: '' },
  { name: 'Croissant', aliases: [], countries: ['FR'], recipeId: '' },
  { name: 'Coq au vin', aliases: [], countries: ['FR'], recipeId: '' },
  { name: 'Fish and chips', aliases: [], countries: ['GB'], recipeId: '' },
  { name: 'Pierogi', aliases: [], countries: ['PL'], recipeId: '' },
  { name: 'Borscht', aliases: [], countries: ['UA', 'RU'], recipeId: '' },
  { name: 'Moussaka', aliases: [], countries: ['GR'], recipeId: '' },
  { name: 'Kebab', aliases: ['Kebap'], countries: ['TR'], recipeId: '' },
  { name: 'Hummus', aliases: [], countries: ['LB', 'PS', 'SY', 'IL'], recipeId: '' },
  { name: 'Falafel', aliases: [], countries: ['LB', 'PS', 'IL', 'EG'], recipeId: '' },
  { name: 'Mansaf', aliases: [], countries: ['JO'], recipeId: '' },
  { name: 'Biryani', aliases: [], kinds: ['Rice dishes'], countries: ['IN', 'PK', 'BD'], recipeId: '' },
  { name: 'Naan', aliases: [], countries: ['IN', 'PK'], recipeId: '' },
  { name: 'Dal', aliases: [], countries: ['IN', 'NP'], recipeId: '' },
  { name: 'Momos', aliases: [], countries: ['NP', 'CN'], recipeId: '' },
  { name: 'Kabuli pulao', aliases: [], kinds: ['Rice dishes'], countries: ['AF'], recipeId: '' },
  { name: 'Tavë kosi', aliases: [], countries: ['AL'], recipeId: '' },
  { name: 'Trinxat', aliases: [], countries: ['AD'], recipeId: '' },
  { name: 'Muamba de galinha', aliases: [], countries: ['AO'], recipeId: '' },
  { name: 'Fungee', aliases: [], countries: ['AG'], recipeId: '' },
  { name: 'Khorovats', aliases: [], countries: ['AM'], recipeId: '' },
  { name: 'Meat pie', aliases: [], countries: ['AU'], recipeId: '' },
  { name: 'Pavlova', aliases: [], countries: ['AU', 'NZ'], recipeId: '' },
  { name: 'Wiener schnitzel', aliases: [], countries: ['AT'], recipeId: '' },
  { name: 'Plov', aliases: [], countries: ['AZ', 'UZ'], recipeId: '' },
  { name: 'Conch salad', aliases: [], countries: ['BS'], recipeId: '' },
  { name: 'Cou-cou', aliases: [], countries: ['BB'], recipeId: '' },
  { name: 'Draniki', aliases: [], countries: ['BY'], recipeId: '' },
  { name: 'Carbonnade', aliases: [], countries: ['BE'], recipeId: '' },
  { name: 'Boil up', aliases: [], countries: ['BZ'], recipeId: '' },
  { name: 'Ema datshi', aliases: [], countries: ['BT'], recipeId: '' },
  { name: 'Salteña', aliases: [], countries: ['BO'], recipeId: '' },
  { name: 'Ćevapi', aliases: ['Cevapi'], countries: ['BA', 'RS'], recipeId: '' },
  { name: 'Seswaa', aliases: [], countries: ['BW'], recipeId: '' },
  { name: 'Ambuyat', aliases: [], countries: ['BN'], recipeId: '' },
  { name: 'Banitsa', aliases: [], countries: ['BG'], recipeId: '' },
  { name: 'Riz gras', aliases: [], countries: ['BF'], recipeId: '' },
  { name: 'Ibiharage', aliases: [], countries: ['BI'], recipeId: '' },
  { name: 'Cachupa', aliases: [], countries: ['CV'], recipeId: '' },
  { name: 'Amok', aliases: ['Fish amok'], countries: ['KH'], recipeId: '' },
  { name: 'Poutine', aliases: [], countries: ['CA'], recipeId: '' },
  { name: 'Gozo', aliases: [], countries: ['CF'], recipeId: '' },
  { name: 'Daraba', aliases: [], countries: ['TD'], recipeId: '' },
  { name: 'Pastel de choclo', aliases: [], countries: ['CL'], recipeId: '' },
  { name: 'Langouste à la vanille', aliases: [], countries: ['KM'], recipeId: '' },
  { name: 'Gallo pinto', aliases: [], countries: ['CR', 'NI'], recipeId: '' },
  { name: 'Pašticada', aliases: ['Pasticada'], countries: ['HR'], recipeId: '' },
  { name: 'Ropa vieja', aliases: [], countries: ['CU'], recipeId: '' },
  { name: 'Souvla', aliases: [], countries: ['CY'], recipeId: '' },
  { name: 'Svíčková', aliases: ['Svickova'], countries: ['CZ'], recipeId: '' },
  { name: 'Smørrebrød', aliases: ['Smorrebrod'], countries: ['DK'], recipeId: '' },
  { name: 'Skoudehkaris', aliases: [], countries: ['DJ'], recipeId: '' },
  { name: 'Callaloo', aliases: [], countries: ['DM'], recipeId: '' },
  { name: 'La bandera', aliases: [], countries: ['DO'], recipeId: '' },
  { name: 'Encebollado', aliases: [], countries: ['EC'], recipeId: '' },
  { name: 'Pupusa', aliases: [], countries: ['SV'], recipeId: '' },
  { name: 'Pepesup', aliases: [], countries: ['GQ'], recipeId: '' },
  { name: 'Verivorst', aliases: [], countries: ['EE'], recipeId: '' },
  { name: 'Sishwala', aliases: [], countries: ['SZ'], recipeId: '' },
  { name: 'Kokoda', aliases: [], countries: ['FJ'], recipeId: '' },
  { name: 'Karjalanpiirakka', aliases: [], countries: ['FI'], recipeId: '' },
  { name: 'Poulet nyembwe', aliases: [], countries: ['GA'], recipeId: '' },
  { name: 'Khachapuri', aliases: [], countries: ['GE'], recipeId: '' },
  { name: 'Sauerbraten', aliases: [], countries: ['DE'], recipeId: '' },
  { name: 'Oil down', aliases: [], countries: ['GD'], recipeId: '' },
  { name: 'Pepián', aliases: ['Pepian'], countries: ['GT'], recipeId: '' },
  { name: 'Caldo de mancarra', aliases: [], countries: ['GW'], recipeId: '' },
  { name: 'Pepperpot', aliases: [], countries: ['GY'], recipeId: '' },
  { name: 'Baleada', aliases: [], countries: ['HN'], recipeId: '' },
  { name: 'Goulash', aliases: [], countries: ['HU'], recipeId: '' },
  { name: 'Plokkfiskur', aliases: [], countries: ['IS'], recipeId: '' },
  { name: 'Ghormeh sabzi', aliases: [], countries: ['IR'], recipeId: '' },
  { name: 'Masgouf', aliases: [], countries: ['IQ'], recipeId: '' },
  { name: 'Irish stew', aliases: [], countries: ['IE'], recipeId: '' },
  { name: 'Beshbarmak', aliases: [], countries: ['KZ', 'KG'], recipeId: '' },
  { name: 'Larb', aliases: [], countries: ['LA'], recipeId: '' },
  { name: 'Pelēkie zirņi', aliases: ['Grey peas'], countries: ['LV'], recipeId: '' },
  { name: 'Likhobe', aliases: [], countries: ['LS'], recipeId: '' },
  { name: 'Palm butter soup', aliases: [], countries: ['LR'], recipeId: '' },
  { name: 'Bazin', aliases: [], countries: ['LY'], recipeId: '' },
  { name: 'Käsknöpfle', aliases: ['Kasknopfle'], countries: ['LI'], recipeId: '' },
  { name: 'Cepelinai', aliases: [], countries: ['LT'], recipeId: '' },
  { name: 'Gromperekichelcher', aliases: [], countries: ['LU'], recipeId: '' },
  { name: 'Romazava', aliases: [], countries: ['MG'], recipeId: '' },
  { name: 'Chambo', aliases: [], countries: ['MW'], recipeId: '' },
  { name: 'Garudhiya', aliases: [], countries: ['MV'], recipeId: '' },
  { name: 'Lakh', aliases: [], countries: ['MR'], recipeId: '' },
  { name: 'Dholl puri', aliases: [], countries: ['MU'], recipeId: '' },
  { name: 'Mămăligă', aliases: ['Mamaliga'], countries: ['MD', 'RO'], recipeId: '' },
  { name: 'Barbagiuan', aliases: [], countries: ['MC'], recipeId: '' },
  { name: 'Buuz', aliases: [], countries: ['MN'], recipeId: '' },
  { name: 'Kačamak', aliases: ['Kacamak'], countries: ['ME'], recipeId: '' },
  { name: 'Matapa', aliases: [], countries: ['MZ'], recipeId: '' },
  { name: 'Mohinga', aliases: [], countries: ['MM'], recipeId: '' },
  { name: 'Kapana', aliases: [], countries: ['NA'], recipeId: '' },
  { name: 'Stamppot', aliases: [], countries: ['NL'], recipeId: '' },
  { name: 'Dambou', aliases: [], countries: ['NE'], recipeId: '' },
  { name: 'Tavče gravče', aliases: ['Tavce gravce'], countries: ['MK'], recipeId: '' },
  { name: 'Fårikål', aliases: ['Farikal'], countries: ['NO'], recipeId: '' },
  { name: 'Shuwa', aliases: [], countries: ['OM'], recipeId: '' },
  { name: 'Sancocho', aliases: [], countries: ['PA'], recipeId: '' },
  { name: 'Mumu', aliases: [], countries: ['PG'], recipeId: '' },
  { name: 'Sopa paraguaya', aliases: [], countries: ['PY'], recipeId: '' },
  { name: 'Bacalhau', aliases: [], countries: ['PT'], recipeId: '' },
  { name: 'Isombe', aliases: [], countries: ['RW'], recipeId: '' },
  { name: 'Goat water', aliases: [], countries: ['KN'], recipeId: '' },
  { name: 'Green fig and saltfish', aliases: [], countries: ['LC'], recipeId: '' },
  { name: 'Roasted breadfruit', aliases: [], countries: ['VC'], recipeId: '' },
  { name: 'Palusami', aliases: [], countries: ['WS'], recipeId: '' },
  { name: 'Torta tre monti', aliases: [], countries: ['SM'], recipeId: '' },
  { name: 'Calulu', aliases: [], countries: ['ST'], recipeId: '' },
  { name: 'Pljeskavica', aliases: [], countries: ['RS'], recipeId: '' },
  { name: 'Ladob', aliases: [], countries: ['SC'], recipeId: '' },
  { name: 'Cassava leaf plasas', aliases: [], countries: ['SL'], recipeId: '' },
  { name: 'Bryndzové halušky', aliases: ['Bryndzove halusky'], countries: ['SK'], recipeId: '' },
  { name: 'Potica', aliases: [], countries: ['SI'], recipeId: '' },
  { name: 'Cassava pudding', aliases: [], countries: ['SB'], recipeId: '' },
  { name: 'Canjeero', aliases: [], countries: ['SO'], recipeId: '' },
  { name: 'Kisra', aliases: [], countries: ['SS', 'SD'], recipeId: '' },
  { name: 'Hoppers', aliases: [], countries: ['LK'], recipeId: '' },
  { name: 'Pom', aliases: [], countries: ['SR'], recipeId: '' },
  { name: 'Gravlax', aliases: [], countries: ['SE'], recipeId: '' },
  { name: 'Rösti', aliases: ['Rosti'], countries: ['CH'], recipeId: '' },
  { name: 'Kibbeh', aliases: [], countries: ['SY', 'LB'], recipeId: '' },
  { name: 'Beef noodle soup', aliases: [], countries: ['TW'], recipeId: '' },
  { name: 'Qurutob', aliases: [], countries: ['TJ'], recipeId: '' },
  { name: 'Batar daan', aliases: [], countries: ['TL'], recipeId: '' },
  { name: 'Lu pulu', aliases: [], countries: ['TO'], recipeId: '' },
  { name: 'Doubles', aliases: [], countries: ['TT'], recipeId: '' },
  { name: 'Dograma', aliases: [], countries: ['TM'], recipeId: '' },
  { name: 'Matoke', aliases: [], countries: ['UG'], recipeId: '' },
  { name: 'Hamburger', aliases: [], countries: ['US'], recipeId: '' },
  { name: 'Chivito', aliases: [], countries: ['UY'], recipeId: '' },
  { name: 'Lap lap', aliases: [], countries: ['VU'], recipeId: '' },
  { name: 'Saltah', aliases: [], countries: ['YE'], recipeId: '' },
  { name: 'Nshima', aliases: [], countries: ['ZM'], recipeId: '' },
  { name: 'Sadza', aliases: [], countries: ['ZW'], recipeId: '' },
  { name: 'Bwiro', aliases: [], countries: ['MH'], recipeId: '' },
  { name: 'Umai', aliases: [], countries: ['FM'], recipeId: '' },
  { name: 'Fekei', aliases: [], countries: ['TV'], recipeId: '' },
  { name: 'Pastizzi', aliases: [], countries: ['MT'], recipeId: '' },
  { name: 'Biscuits and gravy', aliases: ['Biscuits with gravy', 'Gravy and biscuits'], countries: ['US'], recipeId: '', source: 'wikidata', image: 'https://upload.wikimedia.org/wikipedia/commons/8/8d/Biscuits_and_sausage_gravy_%288006401964%29.jpg', imageCredit: 'jeffreyw · CC BY 2.0 · Wikimedia Commons' },
  { name: 'Naengmyeon', aliases: ['Raengmyon'], countries: ['KP', 'KR'], recipeId: '' },
  { name: 'Gumbo', aliases: [], countries: ['US'], recipeId: '' },
  { name: 'Mofongo', aliases: [], countries: ['PR'], recipeId: '' },
  { name: 'Nasi lemak', aliases: [], countries: ['MY'], recipeId: '' },
  { name: 'Palak paneer', aliases: [], countries: ['IN'], recipeId: '' },
  { name: 'Shawarma', aliases: [], countries: ['LB', 'SY'], recipeId: '' },
  { name: "Shepherd's pie", aliases: ['Shepherds pie'], countries: ['GB'], recipeId: '' },
  { name: 'Bulgogi', aliases: [], countries: ['KR'], recipeId: '' },
  { name: 'Pozole', aliases: [], countries: ['MX'], recipeId: '' },
  { name: 'Moqueca', aliases: [], countries: ['BR'], recipeId: 'recipe-moqueca' },
  { name: 'Okonomiyaki', aliases: [], countries: ['JP'], recipeId: '' },
  { name: 'Sinigang', aliases: [], countries: ['PH'], recipeId: '' },
  ...americasDishExtras(),
  ...twentyFloorDishExtras(),
  ...twentyFloorGeneratedDishes,
];

function fold(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const countries = COUNTRIES.map(([code, name]) => ({
  code,
  name,
  aliases: ALIASES[code] || [],
}));

function namesOf(country) {
  return [country.name, ...country.aliases];
}

function starts(name, needle) {
  const text = fold(name);
  return text === needle || text.startsWith(needle) || text.startsWith(`${needle} `);
}

function rankName(name, needle) {
  const text = fold(name);
  if (text === needle) return 0;
  if (text.startsWith(needle)) return 1;
  return 2;
}

const COUNTRY_BY_CODE = new Map(countries.map((country) => [country.code, country]));
export function countryByCode(code) {
  return COUNTRY_BY_CODE.get(String(code || '').toUpperCase()) || null;
}

// The first country in list order that owns a name wins, as the earlier linear scan did.
const COUNTRY_BY_NAME = new Map();
for (const country of countries) for (const name of namesOf(country)) { const key = fold(name); if (!COUNTRY_BY_NAME.has(key)) COUNTRY_BY_NAME.set(key, country); }
export function matchCountry(value) {
  const needle = fold(value);
  if (!needle) return null;
  // "the Gambia", "the Netherlands", "the Philippines": the article is part of how the country is written, not of its name.
  return COUNTRY_BY_NAME.get(needle) || (needle.startsWith('the ') ? COUNTRY_BY_NAME.get(needle.slice(4)) : null) || null;
}

// Only meals that are part of the dish's known eating pattern are recorded.
// Every other dish stays untagged so a lunch filter cannot pretend it is lunch.
const BREAKFAST = new Set(['Croissant', 'Karjalanpiirakka', 'Banitsa']);
const BREAKFAST_LUNCH = new Set(['Miso soup', 'Ful medames', 'Dosa', 'Accra banana', 'Gallo pinto', 'Hoppers']);
const ALL_MEALS = new Set(['Shakshuka']);

function dishMeals(dish) {
  if (Array.isArray(dish.meals) && dish.meals.length) return dish.meals;
  if (ALL_MEALS.has(dish.name)) return ['breakfast', 'lunch', 'dinner'];
  if (BREAKFAST.has(dish.name)) return ['breakfast'];
  if (BREAKFAST_LUNCH.has(dish.name)) return ['breakfast', 'lunch'];
  return [];
}

function presentDish(dish) {
  const photo = DISH_PHOTOS[fold(dish.name).replace(/ /g, '-')];
  const places = dish.countries.map((code) => countryByCode(code)?.name).filter(Boolean);
  const recipeId = dish.recipeId || americasRecipeId(dish.name) || (dish.countries.length === 1 ? twentyFloorRecipeId(dish.name) : '') || '';
  return {
    name: dish.name,
    countries: places,
    shared: dish.countries.length > 1,
    recipeId,
    recipe: Boolean(recipeId),
    meals: dishMeals(dish),
    mealsVerified: dishMeals(dish).length > 0,
    aliases: dish.aliases || [],
    summary: dish.summary || '',
    source: dish.source || 'cuisine',
    ...(dish.sourceUrl ? { sourceUrl: dish.sourceUrl } : {}),
    ...(dish.broad ? { broad: true, versions: dish.versions || [] } : {}),
    ...(photo ? { image: photo.image, imageCredit: explainPhotoCredit(photo.credit, dish.name), imageSource: 'photograph', imageLabel: `${dish.name}. Wikimedia Commons photograph of this dish.` } : dish.image ? { image: dish.image, imageCredit: explainPhotoCredit(dish.imageCredit || '', dish.name), imageSource: 'photograph', imageLabel: `${dish.name}. Photograph of this dish.` } : {}),
  };
}

// The bundled dish table does not change while the process runs, so the records are built once.
// Records are frozen so a caller that edits one fails loudly instead of changing what every later search sees.
let DISH_RECORDS = null;
export function dishRecords() {
  if (!DISH_RECORDS) {
    const seen = new Set();
    DISH_RECORDS = DISHES.filter((dish) => {
      const id = fold(dish.name).replace(/ /g, '-');
      if (seen.has(id)) return false;
      seen.add(id);
      return true;
    }).map((dish) => Object.freeze({ id: fold(dish.name).replace(/ /g, '-'), countryCodes: dish.countries, kinds: dish.kinds || [], related: dish.related || [], broad: Boolean(dish.broad), ...presentDish(dish) }));
  }
  return DISH_RECORDS.slice();
}

// The saved database row can be older than the dish record. The page shows every country on the record.
export function recordedCountryCodes(dishId) {
  return dishRecords().find((dish) => dish.id === dishId)?.countryCodes || [];
}

// A dish page for a recorded food that is not in the search database yet.
export function catalogDishPage(id) {
  const record = dishRecords().find((dish) => dish.id === id);
  if (!record) return null;
  const countries = (record.countryCodes || []).map((code) => ({ code, name: countryByCode(code)?.name || code }));
  const titleFor = (code, country) => {
    const adjective = (cuisineNamesFor(code) || [])[0];
    const label = adjective ? adjective[0].toUpperCase() + adjective.slice(1) : country;
    return `${label} ${record.name}`;
  };
  return {
    id: record.id, name: record.name, aliases: record.aliases || [], countries,
    regional: countries.map((country) => ({ ...country, recipeTitle: titleFor(country.code, country.name), recipeIds: shippedRecipesForDish(record.id).map((recipe) => recipe.id) })),
    image: record.image || '', imageCredit: record.imageCredit || '', description: record.summary || '',
    sourceUrl: record.sourceUrl || '', source: record.source || 'cuisine', license: '',
    meals: record.meals || [], recipes: shippedRecipesForDish(record.id), related: [],
  };
}

const REGION_CODES = {
  'central africa': ['CM', 'TD', 'CF', 'CG', 'CD', 'GA', 'GQ', 'ST'],
};

// Words a cook wraps around a dish name. They do not change which dish is meant.
export const REQUEST_WORDS = new Set(['a', 'an', 'the', 'of', 'for', 'to', 'with', 'and', 'in', 'on', 'at', 'my', 'me', 'i', 'id', 'd', 'we', 'you', 'is', 'are', 'am', 'do', 'does', 'can', 'could', 'would', 'will', 'should', 'how', 'what', 'need', 'want', 'like', 'love', 'make', 'making', 'cook', 'cooking', 'prepare', 'try', 'teach', 'show', 'give', 'find', 'tell', 'get', 'have', 'having', 'recipe', 'recipes', 'dish', 'dishes', 'food', 'meal', 'please', 'tonight', 'today', 'tomorrow', 'sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'weekend', 'lunch', 'dinner', 'breakfast', 'best', 'easy', 'simple', 'quick', 'authentic', 'traditional', 'homemade', 'classic', 'real', 'good', 'ideas', 'instructions', 'steps', 'ingredients', 'guests', 'people', 'persons', 'servings', 'under', 'minutes', 'mins', 'min', 'hour', 'hours', 'vegan', 'vegetarian', 'spicy', 'mild', 'style', 'version', 'from']);

// A stored dish name inside a longer request names that dish: "pork adobo" and "masala dosa" are Adobo and Dosa.
// Benchmark iteration 5 tried to require that the other words be request words. That lost 76 correct answers for
// 3 fixes ("kimchi jjigae" still shows Kimchi), so the rule was reverted.
function mentions(name, needle) {
  const text = fold(name);
  if (!text || text.length < 4) return false;
  return needle === text || needle.startsWith(`${text} `) || needle.endsWith(` ${text}`) || needle.includes(` ${text} `);
}

const QUALIFIER = new Set(['soup', 'sauce', 'rice', 'bean', 'beans', 'stew', 'salad', 'bread', 'noodle', 'noodles', 'curry', 'pie', 'cake', 'porridge', 'dish', 'dishes']);

// "jollof" opens Jollof. "couscous" does not open Corn fufu just because one alias is "Couscous de maïs".
function aliasOpens(alias, needle, dishName) {
  const text = fold(alias);
  if (text !== needle && !text.startsWith(`${needle} `)) return false;
  const own = fold(dishName);
  if (own.includes(needle)) return true;
  const rest = text.slice(needle.length).trim().split(' ').filter(Boolean);
  return rest.length > 0 && rest.every((word) => QUALIFIER.has(word));
}

function dishMatches(dish, needle) {
  const names = [dish.name, ...(dish.aliases || [])];
  const bare = (value) => fold(value).replace(/\band\b/g, ' ').replace(/\s+/g, ' ').trim();
  const asked = bare(needle);
  if (names.some((name) => fold(name) === needle || bare(name) === asked || mentions(name, needle))) return true;
  if (starts(dish.name, needle) || (dish.aliases || []).some((alias) => aliasOpens(alias, needle, dish.name) || (needle.length >= 4 && !fold(alias).includes(' ') && fold(alias).startsWith(needle)))) return true;
  if ((dish.phrases || []).some((phrase) => needle.includes(fold(phrase)))) return true;
  if ((dish.methodWords || []).some((word) => fold(word) === needle)) return true;
  return (dish.kinds || []).some((kind) => {
    const text = fold(kind);
    return text === needle || (needle.length >= 4 && text.startsWith(needle) && !cuisinePlace(text));
  });
}

export function mergeBundledDishes(results, query) {
  const seen = new Set((results || []).map((hit) => fold(hit?.name)));
  const extra = matchDishes(query).filter((dish) => !seen.has(fold(dish.name))).map((dish) => {
    const presented = presentDish(dish);
    const id = fold(dish.name).replace(/ /g, '-');
    return {
      kind: 'dish', id: `dish:${id}`, dishId: id, name: presented.name,
      countries: presented.countries, countryCodes: dish.countries, aliases: presented.aliases || [],
      image: presented.image || '', imageCredit: presented.imageCredit || '',
      recipeId: presented.recipeId || '', recipeCount: presented.recipeId ? 1 : 0,
      minutes: null, recipeSource: presented.recipeId ? 'Cuisine kitchen' : '',
      ingredients: [], servings: null, matched: fold(query), score: 90,
    };
  });
  return { results: [...(results || []), ...extra], added: extra.length };
}

export function matchDishes(q) {
  const needle = fold(q);
  if (!needle || needle.length < 4) return [];
  if (REGION_CODES[needle]) {
    const codes = REGION_CODES[needle];
    return DISHES.filter((dish) => dish.countries.some((code) => codes.includes(code)));
  }
  const hits = DISHES.filter((dish) => dishMatches(dish, needle));
  const bare = (value) => fold(value).replace(/\band\b/g, ' ').replace(/\s+/g, ' ').trim();
  const asked = bare(needle);
  const exact = hits.filter((dish) => [dish.name, ...(dish.aliases || [])].some((name) => fold(name) === needle || bare(name) === asked));
  return exact.length ? exact : hits;
}

export function recipePlaces(recipeId) {
  const dish = DISHES.find((item) => item.recipeId === recipeId);
  if (!dish) return [];
  return dish.countries.map((code) => countryByCode(code)?.name).filter(Boolean);
}

let dishByRecipe = null;
export function dishKnowledge(recipeId) {
  // The first dish that names a recipe is the one that counts.
  if (!dishByRecipe) dishByRecipe = new Map([...DISHES].reverse().map((item) => [item.recipeId, item]));
  const dish = dishByRecipe.get(recipeId);
  if (!dish) return null;
  return {
    names: [...new Set([dish.name, ...(dish.aliases || [])])],
    method: dish.method || '',
    kinds: dish.kinds || [],
  };
}

export function discover({ q = '', country = '' } = {}) {
  const needle = fold(q);
  const chosen = countryByCode(country) || matchCountry(country);
  const exact = !chosen && needle ? matchCountry(q) : null;
  const scope = chosen || exact;
  if (scope && (!needle || namesOf(scope).some((name) => fold(name) === needle))) {
    const dishes = DISHES.filter((dish) => dish.countries.includes(scope.code)).map(presentDish);
    return { countries: [{ code: scope.code, name: scope.name }], dishes, country: { code: scope.code, name: scope.name } };
  }
  const countryHits = needle
    ? countries
      .filter((item) => namesOf(item).some((name) => starts(name, needle)))
      .sort((a, b) => rankName(a.name, needle) - rankName(b.name, needle) || a.name.localeCompare(b.name))
      .map((item) => ({ code: item.code, name: item.name }))
    : [];
  const namesADish = needle && knownDishNames().some((name) => {
    const folded = fold(name);
    return folded === needle || folded.startsWith(`${needle} `) || folded.split(' ').includes(needle);
  });
  if (!chosen && !namesADish && countryHits.length === 1 && needle.length >= 3) {
    const only = countryHits[0];
    const dishes = DISHES.filter((dish) => dish.countries.includes(only.code)).map(presentDish);
    return { countries: countryHits, dishes, country: only };
  }
  const dishHits = DISHES.filter((dish) => {
    if (chosen && !dish.countries.includes(chosen.code)) return false;
    if (!needle) return Boolean(chosen);
    return dishMatches(dish, needle);
  }).map(presentDish);
  return { countries: countryHits, dishes: dishHits, country: chosen ? { code: chosen.code, name: chosen.name } : null };
}

export function countryDirectory() {
  return countries.map((country) => ({ code: country.code, name: country.name }));
}

export function countryNames() {
  return countries.map((country) => country.name);
}

// Adjectives used on cuisine labels. They point at a country only when the label is that cuisine.
const CUISINE_CODES = {
  american: 'US', argentinian: 'AR', argentine: 'AR', australian: 'AU', austrian: 'AT', brazilian: 'BR', british: 'GB',
  cameroonian: 'CM', canadian: 'CA', chilean: 'CL', czech: 'CZ', danish: 'DK', dutch: 'NL', egyptian: 'EG',
  ethiopian: 'ET', filipino: 'PH', finnish: 'FI', french: 'FR', german: 'DE', ghanaian: 'GH', greek: 'GR',
  guatemalan: 'GT', haitian: 'HT', hungarian: 'HU', indian: 'IN', italian: 'IT', jamaican: 'JM', japanese: 'JP',
  gambian: 'GM', kenyan: 'KE', lebanese: 'LB', mexican: 'MX', moroccan: 'MA', nigerian: 'NG', norwegian: 'NO', peruvian: 'PE',
  polish: 'PL', portuguese: 'PT', russian: 'RU', senegalese: 'SN', spanish: 'ES', swedish: 'SE', thai: 'TH',
  turkish: 'TR', vietnamese: 'VN',
  'south african': 'ZA', 'ivory coast': 'CI', beninese: 'BJ', togolese: 'TG', ivorian: 'CI', liberian: 'LR', malian: 'ML', sudanese: 'SD', tanzanian: 'TZ', ugandan: 'UG',
  zambian: 'ZM', indonesian: 'ID', korean: 'KR', chinese: 'CN', burkinabe: 'BF', guinean: 'GN', congolese: 'CD',
};

export function cuisineNamesFor(code) {
  const country = String(code || '').toUpperCase();
  return Object.entries(CUISINE_CODES).filter(([, value]) => value === country).map(([name]) => name);
}

export function cuisinePlace(value) {
  const direct = matchCountry(value);
  if (direct) return direct;
  const named = matchCountry(countryOf(value));
  if (named) return named;
  const code = CUISINE_CODES[fold(value)];
  return code ? countryByCode(code) : null;
}

// Dish vocabulary is metadata, never evidence that a cookable recipe exists.
export function knownDishNames() { return DISHES.flatMap(dish => [dish.name,...(dish.aliases||[])]); }

// Other dishes that share a country. They are related, not extra names for the dish that was asked for.
export function relatedDishes(name, limit = 6) {
  const needle = fold(name);
  const dish = DISHES.find((item) => fold(item.name) === needle || (item.aliases || []).some((alias) => fold(alias) === needle));
  if (!dish) return [];
  return DISHES.filter((item) => item !== dish && item.countries.some((code) => dish.countries.includes(code))).slice(0, limit).map(presentDish);
}

/** Resolve only complete, exact names or recorded aliases in an explicit cooking request. */
export function resolveCookDish(utterance) {
  const request = fold(utterance);
  const name = request.replace(/^(?:(?:hey )?chloe )?(?:i (?:want to|wanna|would like to) (?:cook|make)|(?:help me|how do i|can you help me) (?:cook|make)|(?:open|find) (?:a |the )?recipe for) /, '');
  if (!name || (name === request && name.split(' ').length > 4)) return null;
  const matches = DISHES.filter(dish => dish.recipeId && [dish.name, ...(dish.aliases || [])].some(alias => fold(alias) === name));
  return matches.length === 1 ? { name: matches[0].name, recipeId: matches[0].recipeId } : null;
}
