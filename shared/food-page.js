// Decides whether a Wikipedia introduction describes a food. Used by country discovery so that a town, a surname or a film
// that happens to sit in a cuisine category never becomes a dish. A copy of benchmark/lib/page-judge.mjs, kept separate on purpose:
// the benchmark must not import production code.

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

