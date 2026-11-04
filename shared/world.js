// Countries are listed even when no recipe exists. Dishes are names only.
// A recipe id is set only when that recipe is already written in the catalog.
import { countryOf } from './cuisine.js';
import { DISH_PHOTOS } from './dish-photos.js';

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
  TL: ['East Timor'],
  MK: ['Macedonia'],
  VA: ['Holy See'],
};

const DISHES = [
  { name: 'Eru', aliases: [], countries: ['CM'], recipeId: 'eru' },
  { name: 'Ekwang', aliases: [], countries: ['CM'], recipeId: '' },
  { name: 'Ekoki', aliases: ['Koki', 'Koki beans', 'Cornille'], phrases: ['steamed bean pudding', 'steamed black-eyed pea pudding', 'cameroonian steamed beans'], method: 'Steaming', methodWords: ['steam', 'steamed', 'steaming'], kinds: ['Beans', 'Steamed dishes'], countries: ['CM'], recipeId: 'koki' },
  { name: 'Ndole', aliases: [], method: 'Simmering', kinds: ['Greens'], countries: ['CM'], recipeId: 'ndole' },
  { name: 'Kati Kati', aliases: [], countries: ['CM'], recipeId: 'katikati' },
  { name: 'Achu', aliases: [], countries: ['CM'], recipeId: '' },
  { name: 'Corn Chaff', aliases: ['Cinrnchaff'], kinds: ['Beans'], countries: ['CM'], recipeId: 'cornchaff' },
  { name: 'Poulet DG', aliases: [], countries: ['CM'], recipeId: '' },
  { name: 'Mbongo Tchobi', aliases: ['Mbongo', 'Bongo tchobi'], countries: ['CM'], recipeId: 'mbongotchobi' },
  { name: 'Ndomba', aliases: [], countries: ['CM'], recipeId: '' },
  { name: 'Kondre', aliases: ['Nkondre'], countries: ['CM'], recipeId: '' },
  { name: 'Egusi soup', aliases: ['Egusi', 'Agushie'], kinds: ['Soups'], countries: ['NG', 'CM', 'GH', 'BJ', 'TG'], recipeId: 'egusi' },
  { name: 'Jollof', aliases: ['Jollof rice'], kinds: ['Rice dishes'], related: ['Thieboudienne'], countries: ['NG', 'GH', 'SN', 'GM', 'CM'], recipeId: 'jollof' },
  { name: 'Fufu', aliases: ['Foufou'], countries: ['GH', 'NG', 'CM', 'CI'], recipeId: '' },
  { name: 'Njama Njama', aliases: [], countries: ['CM'], recipeId: '' },
  { name: 'Soya', aliases: ['Brochettes'], countries: ['CM'], recipeId: '' },
  { name: 'Sanga', aliases: ['Sangah'], countries: ['CM'], recipeId: '' },
  { name: 'Kwacoco', aliases: [], countries: ['CM'], recipeId: '' },
  { name: 'Banga soup', aliases: ['Mbanga soup'], countries: ['CM'], recipeId: '' },
  { name: 'Water fufu', aliases: [], countries: ['CM'], recipeId: '' },
  { name: 'Banane malaxé', aliases: [], countries: ['CM'], recipeId: '' },
  { name: 'Bobolo', aliases: [], countries: ['CM'], recipeId: '' },
  { name: 'Kwem', aliases: ['Kpwem'], countries: ['CM'], recipeId: '' },
  { name: 'Accra banana', aliases: [], countries: ['CM'], recipeId: '' },
  { name: 'Kilichi', aliases: [], countries: ['CM'], recipeId: '' },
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
  { name: 'Pepper soup', aliases: [], countries: ['CM', 'NG'], recipeId: '' },
  { name: 'Sauce gombo', aliases: ['Okra sauce'], countries: ['CM'], recipeId: '' },
  { name: 'Corn fufu', aliases: ['Couscous de maïs'], countries: ['CM'], recipeId: '' },
  { name: 'Garri', aliases: [], countries: ['CM', 'NG', 'GH'], recipeId: '' },
  { name: 'Chin chin', aliases: [], countries: ['CM', 'NG'], recipeId: '' },
  { name: 'Porc braisé', aliases: ['Braised pork'], countries: ['CM'], recipeId: '' },
  { name: 'Gésier', aliases: ['Chicken gizzard'], countries: ['CM'], recipeId: '' },
  { name: 'Bean accra', aliases: ['Accra haricot'], countries: ['CM'], recipeId: '' },
  { name: 'Suya', aliases: [], countries: ['NG'], recipeId: 'suya' },
  { name: 'Efo riro', aliases: [], countries: ['NG'], recipeId: '' },
  { name: 'Moin moin', aliases: ['Moimoi'], countries: ['NG'], recipeId: '' },
  { name: 'Waakye', aliases: [], kinds: ['Beans', 'Rice dishes'], countries: ['GH'], recipeId: 'waakye' },
  { name: 'Banku', aliases: [], countries: ['GH'], recipeId: '' },
  { name: 'Kenkey', aliases: [], countries: ['GH'], recipeId: '' },
  { name: 'Groundnut soup', aliases: ['Peanut soup'], countries: ['GH', 'ML', 'SN', 'GM', 'NG', 'GN'], recipeId: 'groundnut' },
  { name: 'Thieboudienne', aliases: ['Ceebu jen'], countries: ['SN'], recipeId: '' },
  { name: 'Yassa', aliases: [], countries: ['SN'], recipeId: '' },
  { name: 'Poulet Moambe', aliases: ['Moambe'], countries: ['CG', 'CD'], recipeId: 'moambe' },
  { name: 'Doro wat', aliases: [], countries: ['ET'], recipeId: '' },
  { name: 'Injera', aliases: [], countries: ['ET', 'ER'], recipeId: '' },
  { name: 'Griot', aliases: [], countries: ['HT'], recipeId: 'griot' },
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
  { name: 'Dosa', aliases: [], countries: ['IN'], recipeId: '' },
  { name: 'Miso soup', aliases: [], countries: ['JP'], recipeId: 'miso' },
  { name: 'Ramen', aliases: [], countries: ['JP'], recipeId: '' },
  { name: 'Pho', aliases: [], countries: ['VN'], recipeId: '' },
  { name: 'Bibimbap', aliases: [], countries: ['KR'], recipeId: '' },
  { name: 'Kimchi', aliases: [], countries: ['KR'], recipeId: '' },
  { name: 'Chicken tagine', aliases: ['Tagine'], countries: ['MA'], recipeId: 'tagine' },
  { name: 'Couscous', aliases: [], countries: ['MA', 'DZ', 'TN'], recipeId: '' },
  { name: 'Shakshuka', aliases: [], countries: ['TN', 'IL', 'PS'], recipeId: 'shakshuka' },
  { name: 'Spaghetti aglio e olio', aliases: ['Aglio e olio'], countries: ['IT'], recipeId: 'aglio' },
  { name: 'Greek salad', aliases: [], countries: ['GR'], recipeId: 'greek' },
  { name: 'Paella', aliases: [], kinds: ['Rice dishes'], countries: ['ES'], recipeId: '' },
  { name: 'Feijoada', aliases: [], countries: ['BR'], recipeId: '' },
  { name: 'Jerk chicken', aliases: [], countries: ['JM'], recipeId: '' },
  { name: 'Black bean tacos', aliases: ['Tacos'], countries: ['MX'], recipeId: 'tacos' },
  { name: 'Peking duck', aliases: [], countries: ['CN'], recipeId: '' },
  { name: 'Dumplings', aliases: ['Jiaozi'], countries: ['CN'], recipeId: '' },
  { name: 'Mapo tofu', aliases: [], countries: ['CN'], recipeId: '' },
  { name: 'Koshari', aliases: ['Koshary'], countries: ['EG'], recipeId: '' },
  { name: 'Ful medames', aliases: ['Ful'], countries: ['EG', 'SD'], recipeId: 'ful' },
  { name: 'Nyama choma', aliases: [], countries: ['KE'], recipeId: '' },
  { name: 'Ugali', aliases: [], countries: ['KE', 'TZ'], recipeId: '' },
  { name: 'Pilau', aliases: [], kinds: ['Rice dishes'], countries: ['KE', 'TZ'], recipeId: '' },
  { name: 'Ceviche', aliases: [], countries: ['PE'], recipeId: '' },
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
  { name: 'Naengmyeon', aliases: ['Raengmyon'], countries: ['KP', 'KR'], recipeId: '' },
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

export function countryByCode(code) {
  return countries.find((country) => country.code === String(code || '').toUpperCase()) || null;
}

export function matchCountry(value) {
  const needle = fold(value);
  if (!needle) return null;
  return countries.find((country) => namesOf(country).some((name) => fold(name) === needle)) || null;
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
  return {
    name: dish.name,
    countries: places,
    shared: dish.countries.length > 1,
    recipeId: dish.recipeId || '',
    recipe: Boolean(dish.recipeId),
    meals: dishMeals(dish),
    mealsVerified: dishMeals(dish).length > 0,
    aliases: dish.aliases || [],
    source: dish.source || 'cuisine',
    ...(photo ? { image: photo.image, imageCredit: photo.credit, imageSource: 'photograph', imageLabel: `${dish.name}. Wikimedia Commons photograph.` } : {}),
  };
}

export function dishRecords() {
  return DISHES.map((dish) => ({ id: fold(dish.name).replace(/ /g, '-'), countryCodes: dish.countries, kinds: dish.kinds || [], related: dish.related || [], ...presentDish(dish) }));
}

const REGION_CODES = {
  'central africa': ['CM', 'TD', 'CF', 'CG', 'CD', 'GA', 'GQ', 'ST'],
};

function mentions(name, needle) {
  const text = fold(name);
  if (!text || text.length < 4) return false;
  return needle === text || needle.startsWith(`${text} `) || needle.endsWith(` ${text}`) || needle.includes(` ${text} `);
}

function dishMatches(dish, needle) {
  const names = [dish.name, ...(dish.aliases || [])];
  if (names.some((name) => starts(name, needle) || mentions(name, needle))) return true;
  if ((dish.phrases || []).some((phrase) => needle.includes(fold(phrase)))) return true;
  if ((dish.methodWords || []).some((word) => fold(word) === needle)) return true;
  return (dish.kinds || []).some((kind) => {
    const text = fold(kind);
    return text === needle || (needle.length >= 4 && text.startsWith(needle));
  });
}

export function matchDishes(q) {
  const needle = fold(q);
  if (!needle || needle.length < 4) return [];
  if (REGION_CODES[needle]) {
    const codes = REGION_CODES[needle];
    return DISHES.filter((dish) => dish.countries.some((code) => codes.includes(code)));
  }
  return DISHES.filter((dish) => dishMatches(dish, needle));
}

export function recipePlaces(recipeId) {
  const dish = DISHES.find((item) => item.recipeId === recipeId);
  if (!dish) return [];
  return dish.countries.map((code) => countryByCode(code)?.name).filter(Boolean);
}

export function dishKnowledge(recipeId) {
  const dish = DISHES.find((item) => item.recipeId === recipeId);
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
  if (!chosen && countryHits.length === 1 && needle.length >= 3) {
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
  kenyan: 'KE', lebanese: 'LB', mexican: 'MX', moroccan: 'MA', nigerian: 'NG', norwegian: 'NO', peruvian: 'PE',
  polish: 'PL', portuguese: 'PT', russian: 'RU', senegalese: 'SN', spanish: 'ES', swedish: 'SE', thai: 'TH',
  turkish: 'TR', vietnamese: 'VN',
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
