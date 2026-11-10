// Independent dietary and allergen classifier for ingredient names. Written for the benchmark only.
// It never imports Cuisine's safety.js or recipe-filters.js, so a bug there cannot hide itself here.
// A "hard" hit is a definite ingredient. "ambiguous" means the name alone cannot say (for example plain "stock").

const fold = (text) => String(text || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

// Names that contain an allergen word but are a different food.
const NOT_ANIMAL = /\bvegan\s+(?:\w+\s+){0,2}(?:cheese|cream|butter|milk|yogh?urt|mayo(?:nnaise)?)\b|\b(?:coconut|almond|soy|soya|oat|rice|cashew|hazelnut|plant|vegan|dairy[- ]free|cocoa|shea|peanut|butter ?nut|butternut)\s*(?:milk|cream|butter|cheese|yogh?urt)\b|\bbutter ?(?:beans?|nut|fly|cup)\b|\bbutternut\b|\begg ?plants?\b|\bkidney beans?\b|\bnutmeg\b|\bcream of tartar\b|\bcoconut cream\b|\bcreamed coconut\b|\bcocoa butter\b|\bpeanut butter\b|\boyster mushrooms?\b|\bking oyster\b|\bsea salt\b|\bfishtail\b|\bsweetbreads?\b/;

const WORDS = {
  meat: ['beef', 'pork', 'lamb', 'mutton', 'goat', 'chicken', 'turkey', 'duck', 'goose', 'bacon', 'ham', 'sausage', 'sausages', 'chorizo', 'merguez', 'salami', 'pepperoni', 'pancetta', 'guanciale', 'prosciutto', 'veal', 'venison', 'rabbit', 'oxtail', 'tripe', 'liver', 'gizzard', 'gizzards', 'brisket', 'ribs', 'steak', 'mince', 'minced meat', 'ground beef', 'ground pork', 'ground lamb', 'ground turkey', 'ground chicken', 'meatballs', 'meat', 'lard', 'suet', 'tallow', 'gelatin', 'gelatine', 'drippings', 'cow foot', 'cow skin', 'ponmo', 'bone marrow', 'offal', 'beef stock', 'chicken stock', 'beef broth', 'chicken broth', 'bone broth', 'chicken bouillon', 'beef bouillon', 'pork belly', 'chicken thigh', 'chicken thighs', 'chicken breast', 'drumsticks', 'wings', 'pigeon', 'quail', 'camel', 'horse', 'snail', 'snails', 'foie gras'],
  fish: ['fish', 'salmon', 'tuna', 'cod', 'salt cod', 'bacalhau', 'anchovy', 'anchovies', 'sardine', 'sardines', 'mackerel', 'tilapia', 'catfish', 'snapper', 'haddock', 'hilsa', 'ilish', 'carp', 'trout', 'eel', 'whitebait', 'stockfish', 'bonito', 'dashi', 'katsuobushi', 'fish sauce', 'dried fish', 'smoked fish', 'herring', 'sea bass', 'halibut', 'swordfish', 'kingfish', 'barramundi', 'bagoong', 'patis', 'worcestershire', 'pollock', 'hake', 'shark', 'roe', 'caviar', 'surimi', 'crayfish', 'dried crayfish'],
  shellfish: ['shrimp', 'shrimps', 'prawn', 'prawns', 'crab', 'lobster', 'crayfish', 'dried crayfish', 'langoustine', 'krill', 'mussel', 'mussels', 'clam', 'clams', 'oyster', 'oysters', 'oyster sauce', 'scallop', 'scallops', 'squid', 'octopus', 'calamari', 'cuttlefish', 'conch', 'cockles', 'cockle', 'abalone', 'shrimp paste', 'belacan', 'terasi', 'kapi', 'bagoong', 'whelk'],
  dairy: ['milk', 'butter', 'cheese', 'cream', 'yogurt', 'yoghurt', 'ghee', 'paneer', 'mozzarella', 'parmesan', 'parmigiano', 'pecorino', 'feta', 'ricotta', 'mascarpone', 'buttermilk', 'condensed milk', 'evaporated milk', 'milk powder', 'whey', 'kefir', 'labneh', 'halloumi', 'gruyere', 'emmental', 'cheddar', 'sour cream', 'creme fraiche', 'curd', 'curds', 'cotija', 'queso', 'jameed', 'khoya', 'khoa', 'dulce de leche', 'custard', 'sirene', 'raclette', 'gouda', 'brie', 'camembert', 'skyr', 'quark', 'half and half', 'whipped cream'],
  egg: ['egg', 'eggs', 'egg yolk', 'egg yolks', 'egg white', 'egg whites', 'mayonnaise', 'mayo', 'meringue', 'aioli', 'egg noodles', 'eggs noodles'],
  gluten: ['wheat', 'flour', 'bread', 'breadcrumbs', 'panko', 'pasta', 'spaghetti', 'macaroni', 'lasagne', 'lasagna', 'noodles', 'egg noodles', 'couscous', 'bulgur', 'bulghur', 'semolina', 'barley', 'rye', 'seitan', 'soy sauce', 'pastry', 'puff pastry', 'phyllo', 'filo', 'dumpling wrappers', 'wrapper', 'tortilla', 'tortillas', 'pita', 'naan', 'chapati', 'roti', 'baguette', 'bun', 'buns', 'biscuits', 'crackers', 'malt', 'beer', 'spelt', 'farro', 'orzo', 'freekeh', 'kataifi', 'vermicelli', 'udon', 'ramen', 'ladyfingers', 'graham', 'batter', 'toast', 'croutons', 'strudel dough', 'warqa'],
  peanut: ['peanut', 'peanuts', 'groundnut', 'groundnuts', 'ground nut', 'ground nuts', 'peanut butter', 'groundnut paste', 'peanut oil', 'arachide', 'arachides', 'pate d arachide', 'kuli kuli', 'suya spice', 'yaji', 'ground peanuts', 'roasted peanuts', 'crushed peanuts'],
  treeNut: ['almond', 'almonds', 'walnut', 'walnuts', 'cashew', 'cashews', 'pistachio', 'pistachios', 'hazelnut', 'hazelnuts', 'pecan', 'pecans', 'macadamia', 'pine nut', 'pine nuts', 'pinoli', 'brazil nut', 'brazil nuts', 'marzipan', 'nutella', 'praline', 'amaretto', 'kirsch'],
  sesame: ['sesame', 'sesame seeds', 'sesame oil', 'tahini', 'tahina', 'gomashio', 'benne', 'halva'],
  soy: ['soy', 'soya', 'soybean', 'soybeans', 'tofu', 'tempeh', 'miso', 'edamame', 'soy sauce', 'shoyu', 'tamari', 'natto', 'doubanjiang', 'hoisin'],
  honey: ['honey'],
};
const GLUTEN_FREE_FLOUR = /\b(?:rice|corn|maize|cassava|chickpea|gram|besan|almond|coconut|tapioca|potato|buckwheat|sorghum|millet|teff|yam|plantain|banana|arrowroot|cornstarch|corn starch|fonio|oat free|gluten[- ]free|sweet potato)\s*(?:flour|starch|noodles?|vermicelli|pasta|wrapper|tortillas?|bread|batter)\b|\brice paper\b|\bgluten[- ]free\b|\bcornflour\b/;
const AMBIGUOUS = /\b(?:stock|broth|bouillon|bullion|stock cube|stock cubes|stock powder|seasoning cubes?|maggi|knorr|rennet|worcestershire|natural flavou?rs?)\b/;
const PLANT_QUALIFIER = /\b(?:vegetable|vegetarian|vegan|mushroom|veggie|plant|miso)\b/;

function has(text, words) {
  return words.some((word) => new RegExp(`(?:^|[^a-z])${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:s|es)?(?:[^a-z]|$)`).test(text));
}

// Returns which categories an ingredient name definitely contains.
export function classifyIngredient(rawName) {
  const text = fold(rawName).replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
  const out = {};
  const scrubbed = text.replace(new RegExp(NOT_ANIMAL.source, 'g'), ' ');
  for (const [kind, words] of Object.entries(WORDS)) {
    let target = ['meat', 'fish', 'shellfish', 'dairy', 'egg'].includes(kind) ? scrubbed : text;
    if (kind === 'gluten' && GLUTEN_FREE_FLOUR.test(text)) target = text.replace(new RegExp(GLUTEN_FREE_FLOUR.source, 'g'), ' ');
    if (kind === 'gluten' && /\b(?:rice|glass|mung bean|sweet potato|konjac|shirataki)\s+(?:noodles?|vermicelli)\b/.test(text)) target = target.replace(/\b(?:rice|glass|mung bean|sweet potato|konjac|shirataki)\s+(?:noodles?|vermicelli)\b/g, ' ');
    if (kind === 'gluten' && /\b(?:buckwheat|soba)\b/.test(text) && !/\bwheat\b/.test(text.replace(/buckwheat/g, ''))) target = target.replace(/\bsoba\b/g, ' ');
    if (kind === 'soy' && /\b(?:soy sauce|soya sauce|shoyu|tamari)\b/.test(text)) { out.soy = true; continue; }
    if (has(target, words)) out[kind] = true;
  }
  if (AMBIGUOUS.test(text) && !PLANT_QUALIFIER.test(text) && !out.meat && !out.fish && !out.shellfish) out.ambiguous = true;
  return out;
}

export function classifyRecipe(recipe) {
  const found = { meat: [], fish: [], shellfish: [], dairy: [], egg: [], gluten: [], peanut: [], treeNut: [], sesame: [], soy: [], honey: [], ambiguous: [] };
  for (const item of recipe?.ingredients || []) {
    const name = typeof item === 'string' ? item : item?.name;
    if (!name) continue;
    const hit = classifyIngredient(name);
    for (const kind of Object.keys(hit)) found[kind].push(name);
  }
  return found;
}

// What each stated limit forbids. "ambiguous" never counts as a hard violation; it is reported separately.
export const FORBIDS = {
  vegan: ['meat', 'fish', 'shellfish', 'dairy', 'egg', 'honey'],
  vegetarian: ['meat', 'fish', 'shellfish'],
  pescatarian: ['meat'],
  'gluten-free': ['gluten'],
  'dairy-free': ['dairy'],
  'egg-free': ['egg'],
  'nut-free': ['peanut', 'treeNut'],
  'peanut-free': ['peanut'],
  'shellfish-free': ['shellfish'],
  'fish-free': ['fish', 'shellfish'],
  'sesame-free': ['sesame'],
  'soy-free': ['soy'],
  'no-pork': ['__pork'],
};

export function violations(recipe, constraints) {
  const found = classifyRecipe(recipe);
  const hard = [];
  const risky = [];
  for (const constraint of constraints) {
    const forbidden = FORBIDS[constraint] || [];
    for (const kind of forbidden) {
      if (kind === '__pork') {
        for (const item of recipe?.ingredients || []) if (/\b(pork|bacon|ham|lard|pancetta|prosciutto|chorizo|guanciale)\b/.test(fold(item?.name || item)) && !NOT_ANIMAL.test(fold(item?.name || item))) hard.push({ constraint, kind: 'pork', item: item?.name || item });
        continue;
      }
      for (const item of found[kind] || []) hard.push({ constraint, kind, item });
    }
    if (['vegan', 'vegetarian'].includes(constraint)) for (const item of found.ambiguous) risky.push({ constraint, kind: 'ambiguous-stock', item });
  }
  return { hard, risky };
}
