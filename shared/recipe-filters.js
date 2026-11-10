import { resolvedMethodText } from './recipe-quality.js';
// A diet or time filter follows the written recipe. A diet label is not enough, and a missing
// amount is not invented. This is a name check, not a certification.

const MEAT = /\b(chicken|beef|pork|lamb|goat|fish|shrimps?|prawns?|crayfish|stockfish|anchov(?:y|ies)|bacon|ham|sausage|turkey|duck|meat|tilapia|catfish|salmon|tuna|cod|sardines?|mackerel|bonito|lobsters?|mussels?|clams?|crabs?|snails?|gelatin|gelatine|aspic|lard)\b|\boyster sauce\b|\boysters?\b(?!\s+mushroom)/i;
const DAIRY = /\b(cheese|cheddar|feta|paneer|mozzarella|parmesan|parmigiano|pecorino|romano|gruy[eè]re|gouda|brie|camembert|manchego|mascarpone|cotija|queso|burrata|provolone|emmental|gorgonzola|stilton|edam|havarti|jarlsberg|halloumi|ricotta|labneh|kefir|yogh?urt|cream|crème fraîche|creme fraiche|ghee|whey|casein|buttermilk|lactose|custard)\b|\b(?<!bean )curds?\b|\b(?<!coconut )(?<!almond )(?<!oat )(?<!soy )milk\b|\b(?<!peanut )(?<!cocoa )(?<!shea )(?<!nut )butter\b/i;
const WHEAT = /\b(wheat|flour|bread|breadcrumbs?|buns?|pasta|spaghetti|tagliatelle|fettuccine|penne|macaroni|lasagn[ae]|gnocchi|noodles?|tortillas?|couscous|semolina|bulgur|barley|rye|malt|seitan|gluten)\b/i;
// Packaged foods with unknown grain composition need label review; absence of a wheat word is not proof.
const GLUTEN_UNCERTAIN = /\b(soy sauce|kecap manis|gochujang|doubanjiang|miso|oats?|stock cubes?|seasoning cubes?|bouillon)\b/i;
// Allergen and exclusion diets follow the written ingredients and method. A "Nut-Free" label never overrides a peanut line.
// Plant-based and unrelated words are removed first ("coconut milk", "nutmeg", "eggplant", "butternut").
const NOT_THE_ALLERGEN = /\b(?:vegan|plant[- ]based|dairy[- ]free|non[- ]dairy|coconut|almond|oat|soy|soya|rice|cashew|hazelnut|cocoa|shea)[ \t]+(?:\w+[ \t]+){0,1}(?:milk|cream|butter|cheese|yogh?urt|mayo(?:nnaise)?)\b|\bnutmeg\b|\bbutternut\b|\begg ?plants?\b|\bwater chestnuts?\b|\bnutritional yeast\b|\bdoughnuts?\b|\bcoconut\b|\bcream of tartar\b|\bkidney beans?\b|\bbutter ?beans?\b|\bnut-?free\b|\bpeanut-?free\b|\bdairy-?free\b|\bgluten-?free\b|\begg-?free\b|\bsoy-?free\b/gi;
const PEANUT = /\b(?:peanuts?|groundnuts?|monkey nuts?|arachide|suya (?:spice|mix|seasoning)|yaji|kuli ?kuli|satay)\b/i;
const TREE_NUT = /\b(?:almonds?|cashews?|walnuts?|pecans?|pistachios?|hazelnuts?|filberts?|macadamias?|brazil nuts?|pine nuts?|pinon|chestnuts?|marzipan|praline|gianduja|nutella|mixed nuts?|tree nuts?|nut butter|nut milk|nut flour|frangipane|orgeat)\b/i;
const EGG = /\b(?:eggs?|egg yolks?|egg whites?|mayo|mayonnaise|meringue|aioli|hollandaise|albumen|custard)\b/i;
const FISH = /\b(?:fish|salmon|tuna|cod|haddock|anchov(?:y|ies)|sardines?|mackerel|tilapia|catfish|trout|herring|bonito|bonga|stockfish|dashi|fish sauce|worcestershire|snapper|sea bass|halibut|pollock|mahi|swordfish|capelin|smoked fish|dried fish)\b/i;
const SHELLFISH = /\b(?:shrimps?|prawns?|crabs?|lobsters?|crayfish|crawfish|langoustines?|mussels?|clams?|oysters?(?!\s+mushroom)|scallops?|squid|calamari|octopus|cockles?|whelks?|abalone|belacan|ngapi|shrimp paste|oyster sauce|seafood)\b/i;
const SOY = /\b(?:soy|soya|soybeans?|tofu|tempeh|edamame|miso|tamari|shoyu|natto|kecap manis|teriyaki)\b/i;
const SESAME = /\b(?:sesame|tahini|benne|gomasio|halva|halvah|hummus)\b/i;
const LAND_MEAT = /\b(?:chicken|beef|pork|lamb|goat|mutton|veal|turkey|duck|goose|bacon|ham|sausage|chorizo|salami|pepperoni|prosciutto|meat|venison|rabbit|lard|gelatin|gelatine|oxtail|tripe|liver|kidney|brisket)\b/i;
const EXCLUSION_DIETS = {
  'peanut-free': [PEANUT],
  'nut-free': [PEANUT, TREE_NUT],
  'tree-nut-free': [TREE_NUT],
  'dairy-free': [DAIRY],
  'lactose-free': [DAIRY],
  'egg-free': [EGG],
  'fish-free': [FISH, SHELLFISH],
  'shellfish-free': [SHELLFISH],
  'soy-free': [SOY],
  'sesame-free': [SESAME],
  pescatarian: [LAND_MEAT],
};
const UNIT = { second: 1 / 60, sec: 1 / 60, minute: 1, min: 1, hour: 60, hr: 60 };
const WORDS = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, half: 0.5 };

export function canonicalDiet(value) {
  const folded = String(value || '').trim().toLowerCase().replace(/[\s_]+/g, '-');
  return folded === 'glutenfree' ? 'gluten-free' : folded;
}

export function dietTitle(value) {
  const key = canonicalDiet(value);
  if (!key) return '';
  return key.split('-').map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join('-');
}

function ingredientLines(recipe) {
  // A label warning still counts. "Check the label: classic dashi uses fish" keeps the recipe out of vegetarian.
  return (recipe?.ingredients || []).map((item) => `${item?.name || ''} ${item?.note || ''}`.trim()).filter(Boolean);
}

function methodLines(recipe) {
  return (recipe?.steps || []).map((step) => String(step || '').trim()).filter(Boolean);
}

// A written "cooked" or "canned" ingredient is not the same task as soaking or cooking that food from raw.
export function prepFact(recipe) {
  const foods = (recipe?.ingredients || []).map((item) => `${item?.name || ''} ${item?.note || ''}`).join(' ');
  if (/\b(cooked|canned|tinned)\b/i.test(foods)) return 'Uses food the recipe already calls cooked or canned. The total does not include cooking that food from raw.';
  if (Number(recipe?.waitMinutes) > 0) return 'The total includes required waiting.';
  return '';
}

const TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50 };

function wordNumber(token) {
  const text = String(token || '').toLowerCase();
  const parts = text.split('-');
  if (parts.length === 2 && TENS[parts[0]] && WORDS[parts[1]]) return TENS[parts[0]] + WORDS[parts[1]];
  if (TENS[text]) return TENS[text];
  return WORDS[text] != null ? WORDS[text] : Number(text);
}

// Longest duration one step names. "5 to 7 minutes" is 7. Overnight is 8 hours. No duration is 0.
function namedMinutes(step) {
  const text = String(step || '').toLowerCase()
    .replace(/\b(an?|one) hour and a half\b|\b1\.5 hours?\b|\b1 1\/2 hours?\b/g, '90 minutes')
    .replace(/\bhalf an hour\b/g, '30 minutes');
  if (/\bovernight\b/.test(text)) return 480;
  const number = String.raw`(?:(?:twenty|thirty|forty|fifty)-(?:one|two|three|four|five|six|seven|eight|nine)|\d+(?:\.\d+)?|an?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty|fifty|half)`;
  const pattern = new RegExp(String.raw`\b(${number})(?:\s*(?:to|-|–|or)\s*(${number}))?\s*(hours?|hrs?|minutes?|mins?|seconds?|secs?)\b(?:\s*(?:and\s*)?(\d+)\s*(minutes?|mins?))?`, 'g');
  let best = 0;
  let match;
  while ((match = pattern.exec(text))) {
    const unit = UNIT[match[3].replace(/s$/, '')] || 0;
    const high = wordNumber(match[2] || match[1]);
    let total = (Number.isFinite(high) ? high : 0) * unit;
    if (match[4]) total += Number(match[4]);
    best = Math.max(best, total);
  }
  return Math.round(best);
}

export function fitsDiet(recipe, diet) {
  const asked = canonicalDiet(diet);
  if (!asked) return true;
  const food = ingredientLines(recipe);
  const method = methodLines(recipe);
  if (!food.length) return false;
  const blob = [...food, ...method].join('\n');
  const badStock = (line) => /\bstock\b|\bbroth\b/i.test(line) && (MEAT.test(line) || !/\bvegetable\b|\bveggie\b|\bveg\b/i.test(line));
  const hasWheat = (line) => {
    let text = String(line);
    // Remove only the explicitly qualified food, not an entire mixed ingredient line.
    text = text.replace(/\b(?:certified\s+)?gluten[ -]free\s+(?:soy sauce|kecap manis|gochujang|doubanjiang|miso|oats?|stock cubes?|seasoning cubes?|bouillon|burger buns?|buns?|rice noodles?|noodles?|bread(?:crumbs?)?|flour|pasta|spaghetti|tagliatelle|fettuccine|penne|macaroni|lasagn[ae]|gnocchi|tortillas?)\b/gi, '');
    text = text.replace(/\b(?:rice|corn|maize|chickpea|gram|almond|cassava|coconut|plantain|teff) flour\b|\brice noodles?\b/gi, '');
    return WHEAT.test(text) || GLUTEN_UNCERTAIN.test(text);
  };
  if (asked === 'vegetarian' || asked === 'vegan') {
    if (MEAT.test(blob)) return false;
    if (food.some(line => /\b(curry paste|worcestershire)\b/i.test(line) && !/\b(?:vegan|vegetarian)\b/i.test(line))) return false;
    if (food.some(badStock)) return false;
    if (!food.some((line) => /\bstock\b|\bbroth\b/i.test(line)) && method.some(badStock)) return false;
  }
  if (asked === 'vegan' && (DAIRY.test(blob) || /\beggs?\b/i.test(blob) || /\bhoney\b/i.test(blob))) return false;
  if (asked === 'gluten-free' && [...food, resolvedMethodText(recipe)].some(hasWheat)) return false;
  if (EXCLUSION_DIETS[asked]) {
    const text = [...food, ...method].join('\n').replace(NOT_THE_ALLERGEN, ' ');
    return !EXCLUSION_DIETS[asked].some((pattern) => pattern.test(text));
  }
  if (!['vegetarian', 'vegan', 'gluten-free'].includes(asked)) {
    return (recipe?.diet || []).some((name) => String(name).toLowerCase() === asked);
  }
  return true;
}

// A diet label is shown only when the written ingredients and method agree with it.
// Labels the checks cannot judge ("Halal", "Keto") are left as written.
const JUDGED_LABELS = new Set(['vegan', 'vegetarian', 'gluten-free', ...Object.keys(EXCLUSION_DIETS)]);
const verifiedLabels = new WeakMap();
export function verifiedDietLabels(recipe) {
  const labels = Array.isArray(recipe?.diet) ? recipe.diet : [];
  if (!labels.length || typeof recipe !== 'object') return labels;
  const cached = verifiedLabels.get(recipe);
  if (cached && cached.source === labels) return cached.kept;
  const kept = labels.filter((label) => { const key = canonicalDiet(label); return !JUDGED_LABELS.has(key) || fitsDiet(recipe, key); });
  verifiedLabels.set(recipe, { source: labels, kept });
  return kept;
}

export function fitsTime(recipe, limit) {
  const max = Number(limit) || 0;
  if (max <= 0) return true;
  const total = Number(recipe?.minutes) || 0;
  if (!(total > 0 && total <= max)) return false;
  return (recipe?.steps || []).every((step) => namedMinutes(step) <= max);
}
