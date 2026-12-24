import { resolvedMethodText } from './recipe-quality.js';
import { nutritionFloor, proteinFloor } from './recipe-nutrition.js';
import { documentedKitchenTest, matchesRecipeSource, recipeProvenance } from './recipe-provenance.js';
// A diet or time filter follows the written recipe. A diet label is not enough, and a missing
// amount is not invented. This is a name check, not a certification.

const MEAT = /\b(chicken|beef|pork|lamb|goat|fish|[a-z]+fish|bangus|shrimps?|prawns?|crayfish|stockfish|anchov(?:y|ies)|bacon|ham|sausage|turkey|duck|meat|tilapia|catfish|salmon|tuna|cod|sardines?|mackerel|bonito|lobsters?|mussels?|clams?|crabs?|snails?|gelatin|gelatine|aspic|lard|guanciale|pancetta|prosciutto|chorizo|salami|pepperoni|mortadella|bologna|mutton|veal|venison|rabbit|goose|oxtail|tripe|liver|brisket|suet|jerky|meatballs?|hot dogs?|foie gras|caviar|eels?|trout|haddock|snapper|herring|halibut|bass|squid|calamari|octopus|scallops?|crawfish|langoustines?|cockles?|whelks?|abalone|belacan|ngapi|bone broth|(?<!cauliflower )steaks?|(?:spare|short|pork|beef|baby back) ribs?)\b|\boyster sauce\b|\boysters?\b(?!\s+mushroom)/i;
const DAIRY = /\b(cheese|cheddar|feta|paneer|mozzarella|parmesan|parmigiano|pecorino|romano|gruy[eè]re|gouda|brie|camembert|manchego|mascarpone|cotija|queso|burrata|provolone|emmental|gorgonzola|stilton|edam|havarti|jarlsberg|halloumi|ricotta|labneh|kefir|yogh?urt|cream|crème fraîche|creme fraiche|ghee|whey|casein|buttermilk|lactose|custard)\b|\b(?<!bean )curds?\b|\b(?<!coconut )(?<!almond )(?<!oat )(?<!soy )milk\b|\b(?<!peanut )(?<!cocoa )(?<!shea )(?<!nut )butter\b/i;
const WHEAT = /\b(wheat|flour|bread|breadcrumbs?|buns?|pasta|spaghetti|rigatoni|linguine|ziti|fusilli|farfalle|bucatini|pappardelle|orecchiette|conchiglie|paccheri|tortellini|ravioli|(?<!rice )vermicelli|tagliatelle|fettuccine|penne|macaroni|lasagn[ae]|gnocchi|noodles?|tortillas?|couscous|semolina|bulgur|barley|rye|malt|seitan|gluten|brioche|sourdough|baguettes?|ciabatta|focaccia|challah|pita|naan|chapati|roti|paratha|croissants?|crackers?|pastry|phyllo|filo|dough|crusts?|panko|orzo|udon|ramen|farro|spelt|kamut|freekeh|cornbread|wontons?|wrappers?|biscuits?|beer)\b/i;
// Packaged foods with unknown grain composition need label review; absence of a wheat word is not proof.
const GLUTEN_UNCERTAIN = /\b(soy sauce|kecap manis|gochujang|doubanjiang|miso|oats?|stock cubes?|seasoning cubes?|bouillon)\b/i;
// Allergen and exclusion diets follow the written ingredients and method. A "Nut-Free" label never overrides a peanut line.
// Plant-based and unrelated words are removed first ("coconut milk", "nutmeg", "eggplant", "butternut").
const NOT_THE_ALLERGEN = /\b(?:vegan|plant[- ]based|dairy[- ]free|non[- ]dairy|coconut|almond|oat|soy|soya|rice|cashew|hazelnut|cocoa|shea)[ \t]+(?:\w+[ \t]+){0,1}(?:milk|cream|butter|cheese|yogh?urt|mayo(?:nnaise)?)\b|\bnutmeg\b|\bbutternut\b|\begg ?plants?\b|\bwater chestnuts?\b|\bnutritional yeast\b|\bdoughnuts?\b|\bcoconut\b|\bcream of tartar\b|\bkidney beans?\b|\bbutter ?beans?\b|\bnut-?free\b|\bpeanut-?free\b|\bdairy-?free\b|\bgluten-?free\b|\begg-?free\b|\bsoy-?free\b/gi;
const PEANUT = /\b(?:peanuts?|groundnuts?|monkey nuts?|arachide|suya (?:spice|mix|seasoning)|yaji|kuli ?kuli|satay)\b/i;
const TREE_NUT = /\b(?:almonds?|cashews?|walnuts?|pecans?|pistachios?|hazelnuts?|filberts?|macadamias?|brazil nuts?|pine nuts?|pinon|chestnuts?|marzipan|praline|gianduja|nutella|mixed nuts?|tree nuts?|nut butter|nut milk|nut flour|frangipane|orgeat)\b/i;
const EGG = /\b(?:eggs?|egg yolks?|egg whites?|mayo|mayonnaise|meringue|aioli|hollandaise|albumen|custard)\b/i;
const FISH = /\b(?:fish|[a-z]+fish|bangus|salmon|tuna|cod|haddock|anchov(?:y|ies)|sardines?|mackerel|tilapia|catfish|trout|herring|bonito|bonga|stockfish|dashi|fish sauce|worcestershire|snapper|sea bass|halibut|pollock|mahi|swordfish|capelin|smoked fish|dried fish)\b/i;
const SHELLFISH = /\b(?:snails?|escargots?|periwinkles?|whelks?|shrimps?|prawns?|crabs?|lobsters?|crayfish|crawfish|langoustines?|mussels?|clams?|oysters?(?!\s+mushroom)|scallops?|squid|calamari|octopus|cockles?|whelks?|abalone|belacan|ngapi|shrimp paste|oyster sauce|seafood)\b/i;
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

const DIET_ALIASES = { glutenfree: 'gluten-free', keto: 'low-carb', 'keto-low-carb': 'low-carb', 'low-carb-keto': 'low-carb', lowcarb: 'low-carb', highprotein: 'high-protein', 'protein-rich': 'high-protein', pescetarian: 'pescatarian' };

export function canonicalDiet(value) {
  const folded = String(value || '').trim().toLowerCase().replace(/[\s_]+/g, '-');
  return DIET_ALIASES[folded] || folded;
}

export function dietTitle(value) {
  const key = canonicalDiet(value);
  if (!key) return '';
  const named = DIET_CHOICES.find((choice) => choice.key === key) || AVOID_CHOICES.find((choice) => choice.key === key);
  if (named) return named.label;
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


// Wheat in one ingredient line. Only the explicitly qualified food is cleared, not the whole mixed line.
// With `uncertain`, packaged foods whose grain is unknown (soy sauce, miso, oats, stock cubes) count as wheat,
// because a missing wheat word is not proof. Soy sauce and its relatives are brewed with wheat, so they count either way.
const WHEAT_SAUCES = /\b(soy sauce|kecap manis|gochujang|doubanjiang|teriyaki|hoisin)\b/i;
function mentionsWheat(line, uncertain) {
  let text = String(line);
  text = text.replace(/\b(?:certified\s+)?gluten[ -]free\s+(?:soy sauce|kecap manis|gochujang|doubanjiang|miso|oats?|stock cubes?|seasoning cubes?|bouillon|burger buns?|buns?|rice noodles?|noodles?|bread(?:crumbs?)?|flour|pasta|spaghetti|tagliatelle|fettuccine|penne|macaroni|lasagn[ae]|gnocchi|tortillas?)\b/gi, '');
  text = text.replace(/\b(?:rice|corn|maize|chickpea|gram|almond|cassava|coconut|plantain|teff) flour\b|\brice noodles?\b/gi, '');
  // "Chicken stock labeled gluten-free" names the label, not wheat.
  text = text.replace(/\b(?:labell?ed|marked|certified|verified|made)\s+(?:as\s+)?gluten[- ]free\b/gi, '');
  // A comparison is not an ingredient: "gluten-free bread takes up liquid faster than wheat bread".
  text = text.replace(/\b(?:than|unlike)\s+(?:regular\s+|ordinary\s+|normal\s+|usual\s+)?(?:wheat\s+)?(?:bread|flour|pasta|noodles?|crumbs?)\b/gi, '');
  if (WHEAT.test(text)) return true;
  return uncertain ? GLUTEN_UNCERTAIN.test(text) : WHEAT_SAUCES.test(text);
}

// Defined thresholds. They are stated on the filter screen, so a cook knows what a match means.
export const HIGH_PROTEIN_GRAMS = 25;
export const LOW_CARB_GRAMS = 20;
// Starchy and sugary staples. A recipe that lists one is not low-carb, whether or not it is weighed.
const STARCHY = /\b(rice|flour|bread|breadcrumbs?|buns?|pasta|spaghetti|noodles?|macaroni|couscous|semolina|bulgur|barley|rye|oats?|oatmeal|cornmeal|maize meal|polenta|grits|corn|maize|potato(?:es)?|yams?|cassava|garri|gari|fufu|plantains?|bananas?|sugar|honey|syrup|molasses|jam|dates?|tortillas?|wraps?|dumplings?|pastry|dough|crackers?|cereal|tapioca|lentils?|chickpeas?|beans?|peas|bulgur|quinoa|millet|sorghum|fonio|injera|ugali|pap|semovita|amala|eba|juice|raisins?|dried fruit|mango|pineapple|apples?|grapes?|peach(?:es)?|cherr(?:y|ies)|cranberr(?:y|ies)|marshmallows?|pumpkin pie|candied|cornbread|brioche|matzo|matzah|hominy|linguine|tagliatelle|fettuccine|penne|rigatoni|lasagn[ae]|orzo|ravioli|gnocchi|vermicelli|udon|soba|ramen|pita|naan|roti|chapati|bagels?|biscuits?|cookies?|cakes?|brownies?|croissants?|baguettes?|ciabatta|panko|starch|condensed milk|wrappers?|stuffing|agave|maple|candy|waffles?|pancakes?|sticky)\b/i;
const NOT_STARCHY = /\b(green beans?|string beans?|snap peas?|snow peas?|bean sprouts?|cauliflower rice|rice vinegar|rice wine vinegar|rice wine)\b/gi;
const SWEETENER = /\b(sugar|honey|syrup|molasses|jam)\b/i;

// A recorded nutrition panel (`recipe.nutrition.perServing`, entered by the cook or imported with its source) decides first.
// Without one, the protein a recipe is certain to hold is counted from foods listed by weight (see proteinFloor).
const recordedPerServing = (recipe, key) => { const value = Number(recipe?.nutrition?.perServing?.[key]); return Number.isFinite(value) && value >= 0 && recipe?.nutrition?.perServing?.[key] !== null && recipe?.nutrition?.perServing?.[key] !== '' ? value : null; };

function fitsHighProtein(recipe) {
  const recorded = recordedPerServing(recipe, 'protein');
  if (recorded !== null) return recorded >= HIGH_PROTEIN_GRAMS;
  const listed = (nutritionFloor(recipe)?.protein || 0) + (proteinFloor(recipe)?.protein || 0);
  return listed >= HIGH_PROTEIN_GRAMS;
}

function fitsLowCarb(recipe, food) {
  if (!food.length) return false;
  const recorded = recordedPerServing(recipe, 'carbs');
  if (recorded !== null) return recorded <= LOW_CARB_GRAMS;
  for (const row of recipe?.ingredients || []) {
    if (row?.optional) continue;
    const text = `${row?.name || ''} ${row?.note || ''}`.replace(NOT_STARCHY, ' ');
    if (!STARCHY.test(text)) continue;
    // A teaspoon or two of sugar in a savory dish is seasoning. Anything else starchy or sweet rules the recipe out.
    const unit = String(row?.unit || '').toLowerCase();
    const amount = Number(row?.amount);
    const seasoning = SWEETENER.test(text) && !/\b(rice|flour|bread|pasta|potato|yam|cassava|plantain|banana)\b/i.test(text) && ['tsp', 'teaspoon', 'teaspoons', 'pinch', 'dash'].includes(unit) && amount > 0 && amount <= 2;
    if (!seasoning) return false;
  }
  const floor = nutritionFloor(recipe);
  return !(floor && floor.carbs > LOW_CARB_GRAMS);
}

const PORK = /\b(pork|bacon|ham|prosciutto|pancetta|lard|salami|pepperoni|chorizo|guanciale|mortadella)\b|\bsausages?\b(?!.*\b(?:beef|chicken|turkey|lamb|halal|kosher|vegan|vegetarian)\b)/i;
const ALCOHOL = /\b(wine|beer|ale|lager|stout|rum|brandy|cognac|whisk(?:e)?y|bourbon|vodka|gin|sake|mirin|sherry|vermouth|marsala|liqueur|amaretto|kirsch|champagne|prosecco|tequila|schnapps|bitters|port wine)\b(?!\s+(?:vinegar|vinaigrette))|\b(?<!apple )cider\b(?!\s+vinegar)/i;
const GELATIN = /\b(gelatin|gelatine|aspic)\b/i;
// Fish without both fins and scales is not kosher.
const UNSCALED_FISH = /\b(catfish|eel|shark|monkfish|sturgeon|skate|stingray|swordfish|lamprey|anglerfish)\b/i;

const labelled = (recipe, key) => (recipe?.diet || []).some((name) => canonicalDiet(name) === key) || recipe?.[key] === true;

// Ingredients that rule a recipe out, and meat only when the cook states that the meat itself is halal.
// Names cannot show how an animal was slaughtered or how a product was made, so this is a screen, not a certificate.
function fitsHalal(recipe, food, blob) {
  const text = food.join('\n').replace(NOT_THE_ALLERGEN, ' ');
  if (PORK.test(text) || ALCOHOL.test(text) || GELATIN.test(blob) || /\bblood\b/i.test(text)) return false;
  if (LAND_MEAT.test(text) && !labelled(recipe, 'halal')) return false;
  return true;
}

function fitsKosher(recipe, food, blob) {
  const text = food.join('\n').replace(NOT_THE_ALLERGEN, ' ');
  if (PORK.test(text) || SHELLFISH.test(text) || UNSCALED_FISH.test(text) || GELATIN.test(blob) || /\bblood\b/i.test(text)) return false;
  const meat = LAND_MEAT.test(text);
  if (meat && DAIRY.test(text)) return false;
  if (meat && !labelled(recipe, 'kosher')) return false;
  return true;
}

export function fitsDiet(recipe, diet) {
  const asked = canonicalDiet(diet);
  if (!asked) return true;
  const food = ingredientLines(recipe);
  const method = methodLines(recipe);
  if (!food.length) return false;
  const blob = [...food, ...method].join('\n');
  const badStock = (line) => /\bstock\b|\bbroth\b/i.test(line) && (MEAT.test(line) || !/\bvegetable\b|\bveggie\b|\bveg\b/i.test(line));
  const hasWheat = (line) => mentionsWheat(line, true);
  if (asked === 'vegetarian' || asked === 'vegan') {
    if (MEAT.test(blob)) return false;
    if (food.some(line => /\b(curry paste|worcestershire)\b/i.test(line) && !/\b(?:vegan|vegetarian)\b/i.test(line))) return false;
    if (food.some(badStock)) return false;
    if (!food.some((line) => /\bstock\b|\bbroth\b/i.test(line)) && method.some(badStock)) return false;
  }
  if (asked === 'vegan' && (DAIRY.test(blob) || /\beggs?\b/i.test(blob) || /\bhoney\b/i.test(blob))) return false;
  if (asked === 'gluten-free' && [...food, resolvedMethodText(recipe)].some(hasWheat)) return false;
  if (asked === 'high-protein') return fitsHighProtein(recipe);
  if (asked === 'low-carb') return fitsLowCarb(recipe, food);
  if (asked === 'halal') return fitsHalal(recipe, food, blob);
  if (asked === 'kosher') return fitsKosher(recipe, food, blob);
  if (EXCLUSION_DIETS[asked]) {
    return !EXCLUSION_DIETS[asked].some(pattern => allergenHit([...food, ...method], pattern));
  }
  if (!['vegetarian', 'vegan', 'gluten-free'].includes(asked)) {
    return (recipe?.diet || []).some((name) => String(name).toLowerCase() === asked);
  }
  return true;
}

// A diet label is shown only when the written ingredients and method agree with it.
// Labels the checks cannot judge ("Halal", "Keto") are left as written.
const JUDGED_LABELS = new Set(['vegan', 'vegetarian', 'gluten-free', 'low-carb', 'high-protein', 'halal', 'kosher', ...Object.keys(EXCLUSION_DIETS)]);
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

// ---- Filters the cook chooses ------------------------------------------------------------------------------------
// Dietary preferences combine: a recipe has to meet every one that is chosen. Ingredients to avoid combine the same
// way. They follow the written ingredient names. A name check cannot tell cross-contact in a kitchen or a factory.
export const DIET_CHOICES = [
  { key: 'vegetarian', label: 'Vegetarian', note: 'No meat, fish or shellfish, and no unlabeled stock.' },
  { key: 'vegan', label: 'Vegan', note: 'No animal products, including dairy, eggs and honey.' },
  { key: 'pescatarian', label: 'Pescatarian', note: 'Fish and shellfish are fine. No land meat or poultry.' },
  { key: 'gluten-free', label: 'Gluten-free', note: 'No wheat, barley, rye, or packaged foods whose grain is unknown.' },
  { key: 'dairy-free', label: 'Dairy-free', note: 'No milk, cream, butter, cheese or yogurt.' },
  { key: 'low-carb', label: 'Keto / low-carb', note: `Calculated from the written recipe: no starchy or sugary staple (rice, flour, bread, potato, beans, sugar, fruit juice and similar). If a nutrition panel is recorded, carbohydrate must be ${LOW_CARB_GRAMS} g or less per serving. Cuisine does not invent a carb count from missing amounts.` },
  { key: 'high-protein', label: 'High-protein', note: `Calculated as at least ${HIGH_PROTEIN_GRAMS} g protein per serving. Counted from meat, fish, dry beans, lentils, tofu or tempeh listed by weight (lowest typical protein), or from a recorded nutrition panel. Unweighed foods do not count.` },
  { key: 'halal', label: 'Halal', note: 'Cuisine checks ingredient and method names for pork, alcohol, gelatin, and blood. Land meat is kept only when the recipe itself is labelled halal. Uncertain slaughter, gelatin source, or shared equipment cannot be verified from a recipe card — this is a name screen, not a certificate.' },
  { key: 'kosher', label: 'Kosher', note: 'Cuisine checks names for pork, shellfish, unscaled fish, gelatin, blood, and meat cooked with dairy. Land meat is kept only when the recipe is labelled kosher. Uncertain preparation or shared kitchens cannot be verified — this is a name screen, not a hechsher.' },
];

export const AVOID_CHOICES = [
  { key: 'peanuts', label: 'Peanuts' },
  { key: 'tree-nuts', label: 'Tree nuts' },
  { key: 'milk', label: 'Milk / dairy' },
  { key: 'eggs', label: 'Eggs' },
  { key: 'soy', label: 'Soy' },
  { key: 'wheat', label: 'Wheat' },
  { key: 'fish', label: 'Fish' },
  { key: 'shellfish', label: 'Shellfish' },
  { key: 'sesame', label: 'Sesame' },
];

export const AVOID_NOTICE = 'Ingredient exclusions follow the written ingredient names. They cannot guarantee freedom from cross-contact, so check labels and talk to your doctor if you have an allergy.';
export const NUTRITION_NOTICE = `Cuisine does not guess nutrition. High-protein counts only foods listed by weight, and low-carb screens the written ingredients, so some qualifying recipes will not appear until their amounts or nutrition panel are recorded.`;

const AVOID_RULES = {
  peanuts: { patterns: [PEANUT] },
  'tree-nuts': { patterns: [TREE_NUT] },
  milk: { patterns: [DAIRY] },
  eggs: { patterns: [EGG] },
  soy: { patterns: [SOY], keepSoy: true },
  wheat: { wheat: true },
  fish: { patterns: [FISH] },
  shellfish: { patterns: [SHELLFISH] },
  sesame: { patterns: [SESAME] },
};

export function canonicalAvoid(value) {
  const folded = String(value || '').trim().toLowerCase().replace(/[\s_/]+/g, '-').replace(/-free$/, '');
  const alias = { peanut: 'peanuts', nuts: 'tree-nuts', nut: 'tree-nuts', 'tree-nut': 'tree-nuts', dairy: 'milk', 'milk-dairy': 'milk', 'milk--dairy': 'milk', egg: 'eggs', lactose: 'milk', gluten: 'wheat' }[folded];
  return alias || folded;
}

// Never clear a plant-milk phrase for an allergy to the plant itself. Screen each
// carrier independently; the dairy exceptions cannot erase peanut/soy/tree-nut evidence.
function allergenHit(lines, pattern) {
  const text = lines.join('\n');
  const masked = pattern === DAIRY
    ? text.replace(NOT_THE_ALLERGEN, ' ')
    : text.replace(/\b(?:nutmeg|butternut|egg ?plants?|water chestnuts?)\b/gi, ' ')
      .replace(/\b(?:nut|peanut|dairy|gluten|egg|soy)[- ]free\b/gi, ' ');
  return pattern.test(masked);
}

export function fitsAvoid(recipe, avoid) {
  const key = canonicalAvoid(avoid);
  const rule = AVOID_RULES[key];
  if (!key) return true;
  if (!rule) return false;
  const food = ingredientLines(recipe);
  if (!food.length) return false;
  if (rule.wheat) return ![...food, ...methodLines(recipe)].some((line) => mentionsWheat(line, true));
  return !rule.patterns.some(pattern => allergenHit([...food, ...methodLines(recipe)], pattern));
}

// A list from a comma string or an array, de-duplicated and in order.
export function listOf(value, canon = (item) => item) {
  const items = Array.isArray(value) ? value : String(value || '').split(',');
  return [...new Set(items.map((item) => canon(String(item).trim())).filter(Boolean))];
}

// Every filter in one object, from search options or URL parameters.
export function recipeFilters(options = {}) {
  const diets = listOf([...listOf(options.diets), ...listOf(options.diet)], canonicalDiet);
  const avoid = listOf(options.avoid, canonicalAvoid);
  const creator = ['community', 'chef'].includes(String(options.creator || '').trim()) ? String(options.creator).trim() : '';
  const ai = String(options.ai || '').trim() === 'exclude' ? 'exclude' : '';
  const tested = ['1', 'true', 'yes'].includes(String(options.tested || '').trim().toLowerCase()) ? '1' : '';
  return { diets, avoid, creator, ai, tested };
}

export function filtersActive(filters) {
  return Boolean(filters.diets.length || filters.avoid.length || filters.creator || filters.ai || filters.tested);
}

// The one check every search path uses. A recipe has to meet each chosen preference, each exclusion, the creator,
// the AI choice, and the kitchen-test choice. A choice that cannot be judged keeps the recipe out.
export function fitsFilters(recipe, filters) {
  if (!filters) return true;
  if (!filters.diets.every((diet) => fitsDiet(recipe, diet))) return false;
  if (!filters.avoid.every((item) => fitsAvoid(recipe, item))) return false;
  if (filters.creator === 'community' && recipe?.source !== 'community') return false;
  if (filters.creator === 'chef' && !matchesRecipeSource(recipe, 'chef')) return false;
  if (filters.ai === 'exclude' && recipeProvenance(recipe).aiAssisted) return false;
  if (filters.tested === '1' && !documentedKitchenTest(recipe?.kitchenTest, recipe?.revision)) return false;
  return true;
}
