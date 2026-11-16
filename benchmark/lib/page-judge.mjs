// Decides whether a Wikipedia introduction is actually about the dish it was attached to.
// A page that exists and names a country is not enough: "Menemen" is a Turkish district and "Tapalapa" is a Mexican town.
// Nothing here imports Cuisine's catalog or search code.

export const fold = (text) => String(text).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const escapeRe = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export const hasWord = (haystack, word) => new RegExp(`(^| )${escapeRe(fold(word))}( |$)`).test(haystack);

// First sentence of the introduction, with bracketed pronunciation and language notes removed.
export function firstSentence(intro) {
  const flat = String(intro || '').replace(/\([^()]*(?:\([^()]*\)[^()]*)*\)/g, ' ').replace(/\s+/g, ' ').trim();
  const match = /^(.{20,}?[.!?])(\s|$)/.exec(flat);
  return (match ? match[1] : flat.slice(0, 300));
}

// What kind of thing the page says it is. The word is searched in the first sentence only.
const FOOD_NOUNS = ['dish', 'dishes', 'food', 'foods', 'soup', 'stew', 'bread', 'flatbread', 'rice', 'cuisine', 'snack', 'sauce', 'dessert', 'pastry', 'salad', 'porridge', 'cake', 'drink', 'beverage', 'sausage', 'dumpling', 'dumplings', 'noodle', 'noodles', 'pancake', 'fritter', 'fritters', 'pie', 'curry', 'meal', 'sandwich', 'omelette', 'omelet', 'pudding', 'biscuit', 'cookie', 'pasta', 'casserole', 'roast', 'broth', 'gruel', 'paste', 'cheese', 'beans', 'bean', 'meat', 'fish', 'chicken', 'beef', 'pork', 'lamb', 'goat', 'egg', 'eggs', 'cereal', 'dough', 'loaf', 'bun', 'tart', 'kebab', 'fufu', 'puree', 'pottage', 'ragout', 'condiment', 'spread', 'confection', 'sweet', 'candy', 'cocktail', 'tea', 'coffee', 'wrap', 'taco', 'tortilla', 'empanada', 'ceviche', 'preparation', 'staple', 'plantain', 'plantains', 'cassava', 'maize', 'corn', 'millet', 'sorghum', 'cooked', 'fried', 'baked', 'grilled', 'steamed', 'boiled', 'pilaf', 'pulao', 'pilau', 'pulav', 'biryani', 'pasty', 'pastries', 'pasties', 'pastry', 'dip', 'product', 'dairy', 'cutlet', 'whitefish', 'cod', 'roll', 'rolls', 'pizza', 'confectionery', 'confection', 'banana', 'bananas', 'fruit', 'vegetable', 'vegetables', 'skewer', 'skewers', 'crepe', 'crepes', 'tangbao', 'bao', 'bun', 'pancakes', 'cakes', 'soups', 'stews', 'breads', 'sweets', 'cookies', 'rice', 'seafood', 'shrimp', 'prawn', 'crab', 'lobster', 'octopus', 'squid', 'liver', 'tripe', 'offal', 'ham', 'bacon', 'salami', 'yogurt', 'yoghurt', 'milk', 'butter', 'cream', 'chutney', 'relish', 'pickle', 'pickles', 'ferment', 'fermented', 'tofu', 'seaweed', 'jelly', 'custard', 'waffle', 'waffles', 'donut', 'doughnut', 'doughnuts', 'cracker', 'chips', 'crisps', 'mix', 'blend', 'seasoning', 'spice', 'flatbreads', 'topping', 'filling', 'stuffed', 'wafer', 'brew', 'liquor', 'wine', 'beer', 'juice', 'sorbet', 'ice'];
const NON_FOOD_NOUNS = ['town', 'municipality', 'district', 'village', 'province', 'arrondissement', 'commune', 'city', 'surname', 'name', 'film', 'album', 'song', 'band', 'station', 'politician', 'singer', 'footballer', 'historian', 'storyteller', 'festival', 'novel', 'television', 'river', 'mountain', 'island', 'department', 'county', 'region', 'language', 'tribe', 'ethnic', 'company', 'cultivar', 'species', 'genus', 'plant', 'cuisines'];

export function pageKind(intro) {
  const sentence = fold(firstSentence(intro));
  // Singular and plural both count: "pancakes", "soups".
  const words = new Set(sentence.split(' ').flatMap((word) => [word, word.replace(/(es|s)$/, '')]));
  const food = FOOD_NOUNS.filter((word) => words.has(word));
  const nonFood = NON_FOOD_NOUNS.filter((word) => hasWord(sentence, word));
  // "is a municipality ... Turkey" has non-food nouns and no food noun. "dish ... in a town" has both and is kept.
  if (!food.length) return { food: false, reason: nonFood.length ? `first sentence describes a ${nonFood[0]}, not a food` : 'first sentence names no food', sentence: firstSentence(intro) };
  return { food: true, sentence: firstSentence(intro) };
}

// Edit distance, for spelling variants such as "Chili crab" and "Chilli crab".
export function distance(a, b) {
  if (Math.abs(a.length - b.length) > 3) return 99;
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    let prev = row[0]; row[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const next = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = row[j]; row[j] = next;
    }
  }
  return row[b.length];
}

// Does the page talk about this dish by name or alias? Spelling variants and joined/split spellings count.
// Returns the matching name or null.
export function namesThisDish({ names, title, intro }) {
  const text = fold(`${title || ''} ${intro || ''}`);
  const joinedText = text.replace(/ /g, '');
  const folded = names.map(fold).filter((name) => name.length >= 3);
  for (const name of folded) {
    if (hasWord(text, name)) return name;
    const joined = name.replace(/ /g, '');
    if (joined.length >= 5 && joinedText.includes(joined)) return name;
  }
  const t = fold(title || '');
  for (const name of folded) {
    if (distance(t, name) <= 2 && Math.min(t.length, name.length) >= 5) return name;
    if (distance(t.replace(/ /g, ''), name.replace(/ /g, '')) <= 1 && name.length >= 5) return name;
  }
  return null;
}

// A country word that is also an ordinary word. It counts only when written as a proper noun in the original text,
// so "Turkey" the country counts and "turkey" the bird does not. "Chile pepper" is a pepper, not the country.
const PROPER_ONLY = new Set(['turkey', 'chile', 'georgia', 'guinea', 'jordan', 'chad', 'jersey', 'niger', 'china']);
export function countryNamed(rawText, word) {
  const normalized = String(rawText).normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const folded = fold(word);
  if (!PROPER_ONLY.has(folded)) return hasWord(fold(normalized), word);
  const proper = folded.charAt(0).toUpperCase() + folded.slice(1);
  const re = new RegExp(`(^|[^A-Za-z])${proper}(?![A-Za-z])(?!\\s+(?:pepper|peppers|chili|chilli|powder|relleno|con|fowl|pig|pigs|hen|hens|sandwich|breast|meat|bird|birds|legs?))`);
  return re.test(normalized);
}
