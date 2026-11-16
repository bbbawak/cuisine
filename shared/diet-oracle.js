// An independent reading of a recipe's ingredient names, used only to CHECK the diet filters, never to apply them.
// It is written separately from shared/recipe-filters.js on purpose: when the two disagree, one of them is wrong, and a test or the
// quality report says which recipe. It sees names only. It cannot see cross-contact, a hidden stock or how food was sourced.
const FLESH = /\b(?:beef|steak|brisket|pork|bacon|ham|sausage|chorizo|lamb|mutton|goat|veal|venison|rabbit|chicken|turkey|duck|goose|oxtail|tripe|liver|prosciutto|pancetta|guanciale|salami|pepperoni|anchov(?:y|ies)|tuna|salmon|cod|tilapia|snapper|catfish|haddock|trout|shrimp|prawns?|crab|lobster|clams?|mussels?|oysters?|squid|calamari|octopus|scallops?|fish|saltfish|crayfish|lard|gelatin(?:e)?|suet)\b/i;
const NOT_FLESH = /\b(?:coconut|peanut|almond|cashew|oat|soy|rice) (?:milk|butter)\b|\bbutternut\b|\beggplant\b|\boyster mushrooms?\b|\bkidney beans?\b|\bvegetarian (?:oyster|fish)\b/i;
const ANIMAL = /\b(?:egg|eggs|milk|butter|cream|cheese|yogurt|yoghurt|honey|ghee|buttermilk|parmesan|pecorino|mozzarella|feta|paneer|ricotta|mascarpone)\b/i;
const NOT_ANIMAL = /\b(?:coconut|peanut|almond|cashew|oat|soy|rice|cocoa|shea) (?:milk|butter|cream|cheese|yogurt)\b|\bbutternut\b|\beggplant\b|\bcream of tartar\b/i;

export const ingredientNames = (recipe) => (recipe.ingredients || []).map((item) => String(item.name));
export const fleshIn = (recipe) => ingredientNames(recipe).filter((name) => FLESH.test(name) && !NOT_FLESH.test(name));
export const animalIn = (recipe) => ingredientNames(recipe).filter((name) => (ANIMAL.test(name) || FLESH.test(name)) && !NOT_ANIMAL.test(name) && !NOT_FLESH.test(name));
export const NOT_FLESH_PATTERN = NOT_FLESH;

// Allergen readings. Same rule as above: an independent list, used to check the filters, never to apply them.
// A name that says "gluten-free", or a flour from a grain without gluten, is cleared first.
const CLEARED = /\b(?:gluten|dairy|nut|peanut|egg|soy)[- ]?free\s+(?:\w+\s+)?\w+|\b(?:gluten|dairy|nut|peanut|egg|soy)[- ]?free\b|\b(?:rice|corn|maize|chickpea|gram|besan|almond|cassava|coconut|plantain|teff|tapioca|potato|buckwheat|sorghum|millet|arrowroot) flour\b|\brice (?:noodles?|paper|vermicelli)\b|\bcorn (?:tortillas?|starch|meal)\b|\bglass noodles?\b|\bcellophane noodles?\b|\bbean thread\b/gi;
const GLUTEN = /\b(?:wheat|flour|bread|breadcrumbs?|panko|brioche|sourdough|baguette|ciabatta|focaccia|challah|pita|naan|chapati|roti|paratha|croissants?|crackers?|biscuits?|pastry|phyllo|filo|dough|crust|pasta|spaghetti|linguine|fettuccine|tagliatelle|penne|rigatoni|macaroni|lasagn[ae]|gnocchi|orzo|noodles?|udon|ramen|soba|couscous|semolina|bulgur|freekeh|farro|spelt|kamut|barley|rye|malt|seitan|soy sauce|teriyaki|hoisin|cornbread|stuffing mix|wontons?|dumpling wrappers?|spring roll wrappers?|egg roll wrappers?|tortillas?|beer)\b/i;
const MILK = /\b(?:milk|butter|cream|cheese|cheddar|parmesan|pecorino|mozzarella|feta|paneer|ricotta|mascarpone|yogh?urt|ghee|buttermilk|whey|custard|halloumi|gruyere|gouda|brie|provolone|cotija|queso|labneh|kefir)\b/i;
const NOT_MILK = /\bbutter beans?\b|\b(?:coconut|peanut|almond|cashew|oat|soy|rice|cocoa|shea|cacao) (?:milk|butter|cream|cheese|yogh?urt)\b|\bbutternut\b|\bcream of tartar\b|\bnutmeg\b/i;
const NUTS = /\b(?:peanuts?|almonds?|walnuts?|pecans?|cashews?|pistachios?|hazelnuts?|macadamias?|brazil nuts?|pine nuts?|chestnuts?|praline|marzipan|nut butter|groundnuts?)\b/i;
const NOT_NUTS = /\bwater chestnuts?\b|\bnutmeg\b|\bcoconut\b|\bbutternut\b|\bcocoa butter\b/i;
const EGGS = /\b(?:eggs?|egg whites?|egg yolks?|mayonnaise|mayo|meringue|aioli|custard)\b/i;
const NOT_EGGS = /\beggplants?\b|\begg[- ]free\b|\bvegan mayo(?:nnaise)?\b/i;
const SHELLFISH = /\b(?:shrimps?|prawns?|crab|lobster|crayfish|crawfish|clams?|mussels?|oysters?|scallops?|squid|calamari|octopus|snails?)\b/i;

const hits = (recipe, pattern, clear = null) => ingredientNames(recipe).filter((name) => {
  const text = name.replace(CLEARED, ' ');
  return pattern.test(text) && !(clear && clear.test(text));
});
export const glutenIn = (recipe) => hits(recipe, GLUTEN);
export const milkIn = (recipe) => hits(recipe, MILK, NOT_MILK);
export const nutsIn = (recipe) => hits(recipe, NUTS, NOT_NUTS);
export const eggsIn = (recipe) => hits(recipe, EGGS, NOT_EGGS);
export const shellfishIn = (recipe) => hits(recipe, SHELLFISH);
export const ALLERGEN_ORACLES = { 'gluten-free': glutenIn, 'dairy-free': milkIn, 'nut-free': nutsIn, 'egg-free': eggsIn, 'shellfish-free': shellfishIn };
