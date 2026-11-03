// Takes the lead photograph of each ingredient's own Wikipedia article and writes
// shared/ingredient-photos.js. Each row is checked in order, so specific foods ("peanut butter",
// "palm oil") come before general ones ("peanut", "oil"). Author and licence are kept for credit.
//   node scripts/fetch-ingredient-photos.mjs
import { writeFileSync } from 'node:fs';

const AGENT = { 'User-Agent': 'CuisineApp/1.0 (recipe app; ingredient photo credits)' };
const NOT_PHOTO = /(map|flag|logo|location|icon|diagram|structure|formula|\.svg$|\.gif$|\.tif)/i;

// [words that name the ingredient (regex source, matched on whole words), Wikipedia article]
export const ROWS = [
  ['tomato paste|tomato puree', 'Tomato paste'], ['cherry tomato(es)?', 'Cherry tomato'], ['tomato sauce|canned tomato(es)?|chopped tomato(es)?', 'Tomato sauce'], ['tomato(es)?', 'Tomato'],
  ['red onions?', 'Red onion'], ['green onions?|spring onions?|scallions?', 'Scallion'], ['shallots?', 'Shallot'], ['onion powder', 'Onion powder'], ['onions?', 'Onion'],
  ['garlic powder', 'Garlic powder'], ['garlic', 'Garlic'], ['leeks?', 'Leek'],
  ['ground ginger', 'Ginger'], ['ginger', 'Ginger'],
  ['scotch bonnet( peppers?)?', 'Scotch bonnet'], ['habanero( peppers?)?', 'Habanero'], ['cayenne( pepper)?', 'Cayenne pepper'], ['chil(i|li|e) flakes|red pepper flakes|crushed red pepper', 'Crushed red pepper'],
  ['chil(i|li) powder', 'Chili powder'], ['smoked paprika|paprika', 'Paprika'], ['green chil(i|li)e?s?|chil(i|li)e?s?( peppers?)?|hot peppers?', 'Chili pepper'],
  ['bell peppers?|red peppers?|green peppers?|sweet peppers?|capsicum', 'Bell pepper'], ['black pepper|ground pepper|peppercorns?|white pepper', 'Black pepper'],
  ['palm oil|red oil', 'Palm oil'], ['olive oil', 'Olive oil'], ['sesame oil', 'Sesame oil'], ['coconut oil', 'Coconut oil'], ['peanut oil|groundnut oil', 'Peanut oil'],
  ['coconut milk|coconut cream', 'Coconut milk'], ['coconut', 'Coconut'],
  ['vegetable oil|cooking oil|sunflower oil|canola oil|oil for frying|oil', 'Vegetable oil'],
  ['palm nut sauce|palm nut cream|palm nuts?|banga', 'Palm nut soup'],
  ['eru( leaves)?|okazi|afang', 'Gnetum africanum'], ['bitter ?leaf|ndole leaves', 'Vernonia amygdalina'], ['waterleaf', 'Talinum fruticosum'],
  ['ground egusi|egusi( seeds)?|ground melon seeds|melon seeds', 'Egusi'], ['ogbono', 'Irvingia gabonensis'],
  ['ground crayfish|crayfish', 'Crayfish as food'], ['stockfish', 'Stockfish'], ['smoked fish|dried fish', 'Smoked fish'],
  ['catfish', 'Catfish'], ['tilapia( fish)?', 'Tilapia'], ['salmon', 'Salmon as food'], ['tuna', 'Tuna'], ['sardines?', 'Sardine'], ['cod|salt cod|bacalhau', 'Cod as food'], ['mackerel', 'Mackerel as food'],
  ['shrimps?|prawns?', 'Shrimp'], ['fish sauce', 'Fish sauce'], ['fish stock', 'Fish stock'],
  ['locust beans?|dawadawa|iru|soumbala', 'Dawadawa'],
  ['ripe plantains?|plantains?|cooking bananas?', 'Cooking banana'], ['banana leaf|banana leaves', 'Banana leaf'], ['bananas?', 'Banana'],
  ['cassava( flour)?|manioc|tapioca', 'Cassava'], ['garri|gari', 'Garri'], ['cocoyams?|taro|macabo', 'Taro'], ['yams?', 'Yam (vegetable)'],
  ['sweet potato(es)?', 'Sweet potato'], ['potato(es)?', 'Potato'],
  ['carrots?', 'Carrot'], ['zucchini|courgettes?', 'Zucchini'], ['cucumbers?', 'Cucumber'], ['okra|gombo', 'Okra'], ['eggplants?|aubergines?|garden eggs?', 'Eggplant'],
  ['red cabbage', 'Red cabbage'], ['cabbage', 'Cabbage'], ['cauliflower', 'Cauliflower'], ['broccoli', 'Broccoli'], ['kale', 'Kale'], ['lettuce|mixed greens|salad leaves', 'Lettuce'], ['spinach', 'Spinach'],
  ['celery', 'Celery'], ['pumpkin|butternut squash|squash', 'Pumpkin'], ['avocados?', 'Avocado'], ['corn on the cob|sweet ?corn|dried corn|maize|corn kernels|corn', 'Maize'],
  ['shiitake( mushrooms?)?', 'Shiitake'], ['mushrooms?', 'Edible mushroom'],
  ['green beans?|string beans?', 'Green bean'], ['bean sprouts?', 'Bean sprout'],
  ['black[- ]eyed (peas?|beans?)|koki beans?|cowpeas?', 'Black-eyed pea'], ['black beans?', 'Black turtle bean'], ['kidney beans?', 'Kidney bean'], ['baked beans?', 'Baked beans'],
  ['fava beans?|broad beans?|ful', 'Vicia faba'], ['chickpeas?|garbanzo( beans?)?', 'Chickpea'], ['red lentils?|lentils?|dal', 'Lentil'], ['beans?', 'Common bean'], ['frozen peas?|green peas?|peas?', 'Pea'],
  ['peanut butter|groundnut paste', 'Peanut butter'], ['roasted peanuts?|peanut powder|peanuts?|groundnuts?', 'Peanut'], ['walnuts?', 'Walnut'], ['almonds?', 'Almond'], ['cashews?', 'Cashew'], ['mixed nuts|nuts', 'Nut (fruit)'],
  ['sesame seeds?|tahini', 'Sesame'],
  ['rice noodles?|rice vermicelli', 'Rice noodles'], ['noodles?|ramen', 'Noodle'], ['spaghetti', 'Spaghetti'], ['pasta|macaroni|penne', 'Pasta'], ['couscous', 'Couscous'],
  ['arborio( rice)?|risotto rice', 'Arborio rice'], ['basmati( rice)?', 'Basmati'], ['rice flour', 'Rice flour'], ['cooked rice|long grain rice|jasmine rice|white rice|brown rice|rice', 'Rice'],
  ['quinoa', 'Quinoa'], ['rolled oats|oats', 'Rolled oats'], ['cracked wheat|wheat cracked|bulgur', 'Bulgur'], ['millet', 'Millet'], ['sorghum', 'Sorghum'], ['fonio', 'Fonio'], ['teff', 'Teff'],
  ['corn tortillas?|flour tortillas?|tortillas?', 'Tortilla'], ['taco shells?', 'Taco'], ['pizza dough|dough', 'Dough'], ['flatbreads?|pita', 'Flatbread'], ['bread ?crumbs|panko', 'Bread crumbs'], ['bread( loaf)?|baguette', 'Bread'],
  ['all[- ]purpose flour|plain flour|wheat flour|flour', 'Flour'], ['active dry yeast|instant yeast|yeast', "Baker's yeast"], ['baking powder', 'Baking powder'], ['baking soda', 'Sodium bicarbonate'],
  ['brown sugar', 'Brown sugar'], ['sugar', 'Sugar'], ['honey', 'Honey'], ['vanilla( extract)?', 'Vanilla extract'], ['chocolate|cocoa', 'Chocolate'],
  ['eggs?|egg yolks?|egg whites?', 'Egg as food'], ['greek yogurt|yogh?urt', 'Yogurt'], ['sour cream', 'Sour cream'], ['cream', 'Cream'], ['ghee', 'Ghee'], ['butter', 'Butter'], ['milk', 'Milk'],
  ['parmesan( cheese)?|parmigiano', 'Parmigiano Reggiano'], ['mozzarella( cheese)?', 'Mozzarella'], ['cheddar( cheese)?', 'Cheddar cheese'], ['feta( cheese)?', 'Feta'], ['cheese', 'Cheese'], ['tofu', 'Tofu'],
  ['stock cubes?|seasoning cubes?|bouillon( cubes?)?|maggi', 'Bouillon cube'], ['stock|broth|bouillon', 'Broth'],
  ['ground beef|minced beef|beef mince', 'Ground beef'], ['beef|steak|sirloin', 'Beef'], ['chicken', 'Chicken as food'], ['turkey', 'Turkey as food'], ['pork|bacon', 'Pork'], ['lamb|mutton', 'Lamb and mutton'], ['goat( meat)?', 'Goat meat'], ['pepperoni', 'Pepperoni'], ['sausages?', 'Sausage'], ['snails?', 'Snails as food'],
  ['soy sauce', 'Soy sauce'], ['miso', 'Miso'], ['gochujang', 'Gochujang'], ['kimchi', 'Kimchi'], ['mirin', 'Mirin'], ['seaweed|nori|kombu', 'Edible seaweed'], ['curry paste|green curry paste|red curry paste', 'Curry paste'], ['curry powder', 'Curry powder'],
  ['thyme', 'Thyme'], ['bay leaf|bay leaves', 'Bay leaf'], ['basil( leaves)?', 'Basil'], ['cilantro|coriander leaves|fresh coriander', 'Coriander'], ['coriander seeds?|ground coriander', 'Coriander seed'], ['parsley', 'Parsley'], ['mint', 'Mentha'], ['rosemary', 'Rosemary'], ['oregano', 'Oregano'], ['dill', 'Dill'],
  ['cumin( seeds)?|ground cumin', 'Cumin'], ['turmeric|ground turmeric', 'Turmeric'], ['cinnamon|ground cinnamon', 'Cinnamon'], ['cardamom|ground cardamom', 'Cardamom'], ['nutmeg', 'Nutmeg'], ['cloves?', 'Clove'], ['star anise', 'Illicium verum'], ['saffron', 'Saffron'], ['italian seasoning|mixed herbs', 'Herb'],
  ['lemon juice|lemon zest|lemons?', 'Lemon'], ['lime juice|limes?', 'Lime (fruit)'], ['oranges?', 'Orange (fruit)'], ['tamarind', 'Tamarind'], ['vinegar', 'Vinegar'], ['mangoes|mangos?', 'Mango'], ['pineapples?', 'Pineapple'], ['apples?', 'Apple'], ['apricots?', 'Apricot'], ['berries|strawberr(y|ies)|blueberr(y|ies)', 'Berry'], ['olives?', 'Olive'], ['raisins?', 'Raisin'], ['dates?', 'Date palm'],
  ['ketchup', 'Ketchup'], ['mayonnaise|mayo', 'Mayonnaise'], ['mustard', 'Mustard (condiment)'], ['hot sauce|buffalo sauce', 'Hot sauce'], ['coffee', 'Coffee'], ['tea', 'Tea'],
];

const wait = (ms) => new Promise((done) => setTimeout(done, ms));
async function json(url) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const response = await fetch(url, { headers: AGENT }).catch(() => null);
    if (response?.ok) return response.json();
    await wait(1500 * (attempt + 1));
  }
  return {};
}

const titles = [...new Set(ROWS.map(([, title]) => title))];
const files = new Map();
for (let index = 0; index < titles.length; index += 40) {
  const batch = titles.slice(index, index + 40);
  const body = await json(`https://en.wikipedia.org/w/api.php?action=query&format=json&redirects=1&prop=pageimages&piprop=name&titles=${encodeURIComponent(batch.join('|'))}`);
  const back = new Map();
  for (const step of [...(body.query?.normalized || []), ...(body.query?.redirects || [])]) back.set(step.to, back.get(step.from) || step.from);
  for (const page of Object.values(body.query?.pages || {})) if (page.pageimage && !NOT_PHOTO.test(page.pageimage)) files.set(back.get(page.title) || page.title, page.pageimage);
}
const info = new Map();
const names = [...new Set(files.values())];
for (let index = 0; index < names.length; index += 40) {
  const body = await json(`https://en.wikipedia.org/w/api.php?action=query&format=json&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=240&titles=${encodeURIComponent(names.slice(index, index + 40).map((name) => `File:${name}`).join('|'))}`);
  const back = new Map((body.query?.normalized || []).map((step) => [step.to, step.from]));
  for (const page of Object.values(body.query?.pages || {})) {
    const row = page.imageinfo?.[0];
    const license = String(row?.extmetadata?.LicenseShortName?.value || '').trim();
    if (!row?.thumburl || !license || /fair use|non-free/i.test(license)) continue;
    const artist = String(row.extmetadata?.Artist?.value || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim().slice(0, 80) || 'Unknown author';
    info.set((back.get(page.title) || page.title).replace(/^File:/, ''), { image: row.thumburl, credit: `Photo: ${artist} · ${license} · Wikimedia Commons` });
  }
}
const out = [];
const missing = [];
for (const [match, title] of ROWS) {
  const photo = info.get(files.get(title)) || info.get(String(files.get(title) || '').replace(/_/g, ' '));
  if (photo) out.push({ match, name: title, ...photo });
  else missing.push(title);
}
writeFileSync(new URL('../shared/ingredient-photos.js', import.meta.url), `// Freely licensed ingredient photographs from Wikimedia Commons, one per ingredient article.
// Written by scripts/fetch-ingredient-photos.mjs. Rows are checked in order: specific foods first.
export const INGREDIENT_PHOTOS = ${JSON.stringify(out, null, 1)};

const fold = (value) => String(value || '').normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const PATTERNS = INGREDIENT_PHOTOS.map((row) => [new RegExp(\`(^| )(\${row.match})( |$)\`), row]);

export function ingredientPhoto(name) {
  const text = fold(name);
  if (!text) return null;
  return PATTERNS.find(([pattern]) => pattern.test(text))?.[1] || null;
}
`);
console.log(`${out.length} of ${ROWS.length} rows have photos; missing: ${missing.join(', ')}`);
