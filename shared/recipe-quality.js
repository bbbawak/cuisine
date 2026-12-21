// Deterministic checks for a recipe record. They do not decide that a dish is traditional,
// and they do not rewrite ingredients or steps.

const STOP = new Set(['fresh', 'dried', 'smoked', 'ground', 'chopped', 'sliced', 'large', 'medium', 'small', 'whole', 'red', 'green', 'white', 'black', 'leaves', 'leaf', 'powder', 'sauce', 'paste', 'seeds', 'seed', 'pieces', 'piece', 'cloves', 'clove']);
const STAPLES = new Set(['salt', 'water', 'oil', 'pepper']);
const LEXICON = ['chicken', 'beef', 'pork', 'lamb', 'goat', 'fish', 'shrimp', 'prawn', 'crayfish', 'onion', 'garlic', 'tomato', 'rice', 'bean', 'egg', 'milk', 'cheese', 'butter', 'palm', 'egusi', 'stock', 'plantain', 'peanut', 'ginger', 'carrot', 'potato', 'yam', 'spinach', 'bitterleaf', 'waterleaf', 'eru', 'flour', 'sugar', 'honey', 'yogurt', 'cream', 'coconut', 'lime', 'lemon', 'vinegar', 'soy', 'tofu', 'noodle', 'pasta', 'bread', 'corn', 'millet', 'cassava', 'snail', 'tilapia', 'catfish', 'salmon', 'tuna', 'sausage', 'bacon', 'turkey', 'duck', 'stockfish', 'aubergine', 'eggplant', 'mushroom', 'cabbage'];
const MEAT = /\b(chicken|beef|pork|lamb|goat|fish|shrimp|prawn|crayfish|stockfish|anchovy|bacon|ham|sausage|turkey|duck|meat|tilapia|catfish|salmon|tuna)\b/i;
const GLUTEN = /\b(wheat|flour|bread ?crumbs?|breadcrumbs?|bread|pasta|spaghetti|macaroni|couscous|barley|rye|seitan|soy sauce|noodles?)\b/i;
const DAIRY = /\b(cheese|yogurt|cream|ghee)\b|\b(?<!coconut )milk\b|\b(?<!peanut )(?<!cocoa )(?<!shea )butter\b/i;
const FILLER = /^(prep the ingredients|cook until done|serve and enjoy|mix everything( together)?|serve it hot)\.?$/i;
const BASIC_LABEL = /\b(simplified|basic variation|minimalist|two-ingredient|minimal plate|shorter version)\b/i;
const TACO_DISH = /\b(tacos?|quesadillas?|burritos?|enchiladas?|fajitas?|wraps?)\b/i;
const BRAISE_DISH = /\b(curry|stews?|tagines?|gumbos?|chilis?)\b/i;
const SOUP_DISH = /\bsoups?\b|\bbroth\b/i;
const CLAIM = /\b(authentic|traditional|the original|ancient|the real)\b/i;
const QUALIFIED = /\b(one way|one home|not every|not a single|not the only|home-cook|home cook|variation|some pots|some kitchens)\b/i;

const ALLERGENS = [
  ['fish', /\b(fish|tilapia|catfish|salmon|tuna|stockfish|anchov(?:y|ies)|sardines?|mackerel|cod|bonito)\b/i],
  ['shellfish', /\b(crayfish|shrimps?|prawns?|lobsters?|crabs?|snails?|periwinkles?|mussels?|clams?|oysters?)\b/i],
  ['peanut', /\b(peanuts?|groundnuts?)\b/i],
  ['milk', /\b(cheese|cheddar|feta|paneer|mozzarella|parmesan|halloumi|ricotta|labneh|kefir|yogh?urt|cream|ghee)\b|\b(?<!coconut )(?<!almond )(?<!oat )(?<!soy )milk\b|\b(?<!peanut )(?<!cocoa )(?<!shea )(?<!nut )butter\b/i],
  ['egg', /\beggs?\b/i],
  ['wheat', /\b(wheat|bread|\w+bread|pasta|spaghetti|couscous|semolina|bulgur|(?<!rice )noodles?|(?<!teff )(?<!rice )(?<!corn )(?<!maize )(?<!chickpea )(?<!gram )(?<!cassava )(?<!almond )(?<!coconut )(?<!plantain )flour)\b/i],
  ['soy', /\b(soy|soya|tofu|edamame|miso)\b/i],
  ['sesame', /\b(sesame|tahini)\b/i],
  ['tree nuts', /\b(almonds?|cashews?|walnuts?|pistachios?|hazelnuts?|pecans?|macadamias?)\b/i],
];
// Foods that often, but not always, contain an allergen. They are named as "check the label", never stated as fact.
const MAY_CONTAIN = [
  ['wheat', /\b(soy sauce|tortillas?|seasoning cubes?|stock cubes?|bouillon)\b/i],
  ['fish or shellfish', /\b(curry paste|fish sauce|shrimp paste|oyster sauce|worcestershire)\b/i],
];

function fold(value) {
  return String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function mentions(text, word) {
  const stem = word.endsWith('y') ? `(?:${word}|${word.slice(0, -1)}ies)` : word.endsWith('f') ? `(?:${word}|${word.slice(0, -1)}ves)` : word;
  const re = new RegExp(`\\b${stem}(?:es|s)?\\b`, 'ig');
  let match;
  while ((match = re.exec(text))) {
    if (word === 'palm' && /^palms$/i.test(match[0])) continue;
    const before = text.slice(Math.max(0, match.index - 48), match.index).split(/[.\n]/).pop();
    const after = text.slice(match.index, match.index + word.length + 48);
    if (/\b(no|not|without|don't|do not|does not|never)\b/i.test(before)) continue;
    if (/^\w+(?:\s+\w+){0,3}\s+is not\b|\bnot a substitute\b|\bis a different\b/i.test(after)) continue;
    return true;
  }
  return false;
}

function cookingMentions(text, word) {
  return String(text || '').split(/[.\n]/).some((sentence) => {
    if (!mentions(sentence, word)) return false;
    const comparison = new RegExp(`\\b(like|as|beside|next to|inside|outside|under|over|than|instead of|not in|color of|colour of)\\s+(?:a |an |the )?(?:\\w+ )?${word}`, 'i');
    if (comparison.test(sentence) && !new RegExp(`\\b(add|stir|pour|toss|mix|fold)\\b[^.]{0,40}\\b${word}`, 'i').test(sentence)) return false;
    const warning = /\b(label|optional|not required|not a required|read the)\b/i.test(sentence);
    const adds = new RegExp(`\\b(add|stir|pour|toss|lay|brush|top)\\b[^\\n.]{0,40}\\b${word}\\b|\\b${word}\\b[^\\n.]{0,40}\\b(add|stir|pour|toss)\\b`, 'i').test(sentence);
    if (warning && !adds) return false;
    const accompaniment = /\b(serve|served|serving|accompany|accompaniment|alongside|goes with)\b/i.test(sentence);
    const cooks = /\b(add|stir|cook|boil|simmer|fry|heat|pour|mix|fold|steam|bake|roast|saut[eé])\b/i.test(sentence);
    return !(accompaniment && !cooks);
  });
}

function sameFoodInMethod(name, stepText) {
  if (/\b(cheddar|gruy[eè]re|mozzarella|parmesan|parmigiano|pecorino|feta|paneer|halloumi|ricotta)\b/i.test(name) && mentions(stepText, 'cheese')) return true;
  if (/\b(salmon|tuna|tilapia|catfish|cod|haddock|mackerel|trout)\b/i.test(name) && mentions(stepText, 'fish')) return true;
  if (/\b(linguine|spaghetti|penne|fettuccine|tagliatelle|macaroni)\b/i.test(name) && (mentions(stepText, 'pasta') || mentions(stepText, 'noodle'))) return true;
  return false;
}

function coveredByIngredient(listedBlob, stepText, word) {
  const blob = String(listedBlob || '');
  if (word === 'fish' && /\b(salmon|tuna|tilapia|catfish|cod|haddock|mackerel|trout)\b/i.test(blob)) return true;
  if ((word === 'noodle' || word === 'pasta') && /\b(linguine|spaghetti|penne|fettuccine|tagliatelle|macaroni|ziti|rigatoni|orzo|pasta|rice noodles?)\b/i.test(blob)) return true;
  if (word === 'sausage' && /\b(bratwurst|chorizo|kielbasa|andouille|sausages?)\b/i.test(blob)) return true;
  if (word === 'cheese' && /\b(mozzarella|cheddar|parmesan|parmigiano|pecorino|gruy[eè]re|feta|paneer|halloumi|ricotta|imeruli|imeretian)\b/i.test(blob)) return true;
  if (word === 'shrimp' && /\b(shrimps?|prawns?)\b/i.test(blob)) return true;
  if (word === 'peanut' && /\b(peanuts?|groundnuts?)\b/i.test(blob)) return true;
  if (word === 'bread' && (/\b(bread|buns?|rolls?|pita|naan|flatbread|tortillas?|baguette)\b/i.test(blob) || (/\bflour\b/i.test(blob) && /\b(dough|knead)\b/i.test(stepText)))) return true;
  return false;
}

// A method often names a group instead of each food: "stir in the herbs", "scatter the nuts".
const GROUPS = [
  [/\b(parsley|cilantro|coriander|dill|mint|basil|chives|tarragon|oregano|thyme|sage|rosemary|scent leaf|scallions?)\b/i, /\b(herbs|leaves|greens)\b/i],
  [/\b(walnuts?|pistachios?|pecans?|almonds?|hazelnuts?|cashews?|peanuts?)\b/i, /\bnuts\b/i],
  [/\b(carrots?|parsnips?|potato(?:es)?|turnips?|beets?|onions?|celery|peppers?|zucchini|squash)\b/i, /\b(vegetables|veg)\b/i],
  [/\b(seeds?)\b/i, /\bseeds\b/i],
  [/\b(cheddar|monterey jack|gruy[eè]re|mozzarella|parmesan|ricotta|feta)\b/i, /\bcheeses?\b/i],
  [/\b(bread|loaf|baguette)\b/i, /\b(loaf|bread)\b/i],
  [/\bdrippings\b/i, /\b(fat|drippings)\b/i],
  [/\b(asparagus)\b/i, /\bspears\b/i],
  [/\b(potato(?:es)?|sweet potato(?:es)?)\b/i, /\b(wedges|mash|cubes)\b/i],
  [/\b(cauliflower|broccoli)\b/i, /\bflorets\b/i],
];

function usedInSteps(name, stepText) {
  // Accents removed, punctuation kept: sentence boundaries matter to the negation check in mentions().
  stepText = String(stepText || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (GROUPS.some(([food, group]) => food.test(fold(name)) && group.test(stepText))) return true;
  // Water is used whenever something is boiled, simmered or steamed; salt "for the water" makes salted water.
  if (/^water\b/i.test(fold(name)) && /\b(boil\w*|simmer\w*|steam\w*|parboil\w*|soak\w*)\b/i.test(stepText)) return true;
  if (/^salt\b/i.test(fold(name)) && /\bsalted\b/i.test(stepText)) return true;
  const words = tokens(name);
  if (words.some((word) => mentions(stepText, word) || (word.endsWith('s') && mentions(stepText, word.slice(0, -1))))) return true;
  if (sameFoodInMethod(name, stepText)) return true;
  return fold(name).split(' ').filter((word) => STAPLES.has(word)).some((word) => mentions(stepText, word));
}

function stepMinutes(step) {
  const text = String(step || '').toLowerCase().replace(/\bhalf an hour\b/g, '30 minutes');
  const pattern = /(\d+(?:\.\d+)?)(?:\s*(?:to|-)\s*(\d+(?:\.\d+)?))?\s*(hours?|minutes?)\b/g;
  let best = 0;
  let match;
  while ((match = pattern.exec(text))) {
    const unit = match[3].startsWith('hour') ? 60 : 1;
    const high = match[2] ? Number(match[2]) : Number(match[1]);
    best = Math.max(best, high * unit);
  }
  return Math.round(best);
}

function plateKind(title) {
  const name = String(title || '');
  if (TACO_DISH.test(name)) return 'taco';
  if (BRAISE_DISH.test(name)) return 'braise';
  if (SOUP_DISH.test(name)) return 'soup';
  return '';
}

function isStaple(name) {
  return /^(olive oil|vegetable oil|palm oil|sesame oil|cooking oil|oil|salt|sea salt|kosher salt|water|black pepper)$/.test(name);
}

// A composed plate needs more than its namesake food. A traditional dish that is simple on purpose,
// such as garlic-and-oil pasta, is not in these forms and stays a developed recipe.
export function mealExperience(recipe = {}) {
  const steps = Array.isArray(recipe.steps) ? recipe.steps.filter((step) => String(step || '').trim()) : [];
  const titledBasic = recipe.adaptation === true || recipe.simplified === true || recipe.mealExperience === 'basic' || BASIC_LABEL.test(`${recipe.title || ''} ${recipe.variation || ''}`);
  const copySaysBasic = BASIC_LABEL.test(`${recipe.description || ''}`);
  if (steps.length < 2) return { experience: 'developed', labeled: titledBasic || copySaysBasic, label: '', reason: '' };
  if (titledBasic) {
    return { experience: 'basic', labeled: true, label: 'Basic variation', reason: 'The recipe is already marked as a shorter or basic version.' };
  }
  const kind = plateKind(recipe.title);
  if (!kind) return { experience: 'developed', labeled: copySaysBasic, label: '', reason: '' };
  const names = (recipe.ingredients || []).filter((item) => item?.name && !item.optional).map((item) => fold(item.name)).filter((name) => !isStaple(name));
  const body = kind === 'taco' ? names.filter((name) => !/\b(tortillas?|wraps?)\b/.test(name)) : names;
  const aromatic = body.some((name) => /\b(onions?|garlic|ginger|shallots?|scallions?|spring onions?|leeks?|green onions?)\b/.test(name));
  const spice = body.some((name) => /\b(cumin|chili powder|chilli powder|paprika|turmeric|curry|masala|cayenne|coriander|oregano|thyme|garam|berbere|seasoning|chili|chilli)\b/.test(name) || /\bpaste\b/.test(name));
  const fresh = body.some((name) => /\b(cilantro|coriander leaves|parsley|basil|mint|salsa|cabbage|lettuce|avocado|tomato|tomatoes|herb)\b/.test(name));
  const acid = body.some((name) => /\b(limes?|lemons?|vinegar|tamarind)\b/.test(name));
  const sauce = body.some((name) => /\b(sauce|paste|stock|broth|coconut milk|yogurt)\b/.test(name));
  const filling = body.some((name) => !/\b(onions?|garlic|ginger|shallots?|limes?|lemons?|cilantro|parsley|cumin|chili|chilli|salt)\b/.test(name));
  let thin = false;
  let reason = '';
  if (kind === 'taco') {
    thin = !filling || !aromatic || !(spice || sauce) || !(fresh && (acid || spice));
    reason = 'This taco, quesadilla, or wrap is a wrapper and a filling. It does not have a seasoned base and a fresh finish, so it is a basic variation rather than a complete plate.';
  } else if (kind === 'braise') {
    thin = body.length < 3 || !(spice || sauce);
    reason = 'This curry or stew does not have a sauce or spice beyond the named main ingredient, so it is a basic variation.';
  } else {
    thin = body.length < 3 || !(aromatic || spice || sauce);
    reason = 'This soup is the named food without an aromatic, spice, or sauce, so it is a basic variation.';
  }
  if (!thin) return { experience: 'developed', labeled: copySaysBasic, label: '', reason: '' };
  return { experience: 'basic', labeled: copySaysBasic, label: 'Basic variation', reason };
}

export function canFeature(recipe) {
  return mealExperience(recipe).experience === 'developed' && assessRecipe(recipe).status !== 'blocked';
}

export function canPlanAsDinner(recipe, preferences = '') {
  const plate = mealExperience(recipe);
  if (plate.experience !== 'basic') return true;
  const asked = fold(preferences);
  const title = fold(recipe.title);
  if (!asked || !title) return false;
  return title.split(' ').filter((word) => word.length > 3).some((word) => asked.includes(word));
}

function tokens(name) {
  return fold(name).split(' ').filter((word) => word.length >= 4 && !STOP.has(word) && !STAPLES.has(word));
}

function ingredientText(recipe) {
  return (recipe.ingredients || []).map((item) => fold(item.name)).join(' ');
}

export function resolvedMethodText(recipe) {
  const method=(recipe.steps||[]).join(' ');
  const noodles=(recipe.ingredients||[]).filter(item=>/\bnoodles?\b/i.test(item.name));
  const allRice=noodles.length>0&&noodles.every(item=>/\brice\b/i.test(item.name)&&!/\bwheat\b/i.test(item.name));
  if(!allRice||/\bwheat\b|\begg noodles?\b|\budon\b|\bramen\b/i.test(method))return method;
  return method.replace(/(?<!rice )\bnoodles?\b/gi,'rice noodles');
}

export function allergenNames(recipe) {
  const blob = `${ingredientText(recipe)} ${resolvedMethodText(recipe)}`;
  return ALLERGENS.filter(([, pattern]) => pattern.test(blob)).map(([name]) => name);
}

// Names the ingredient behind each allergen ("milk (heavy cream)"), read from the structured
// ingredient list rather than guessed from the title.
export function allergenNotes(recipe) {
  const steps = resolvedMethodText(recipe);
  const rows = ALLERGENS.map(([name, pattern]) => {
    const items = (recipe.ingredients || []).map((item) => String(item?.name || '').trim()).filter((item) => item && pattern.test(fold(item)));
    if (items.length) return `${name} (${[...new Set(items)].join(', ')})`;
    return pattern.test(steps) ? `${name} (named in the steps)` : '';
  }).filter(Boolean);
  const maybe = MAY_CONTAIN.map(([name, pattern]) => {
    const items = (recipe.ingredients || []).map((item) => String(item?.name || '').trim()).filter((item) => item && pattern.test(fold(item)));
    return items.length && !rows.some((row) => row.startsWith(`${name} `)) ? `${name} (${[...new Set(items)].join(', ')})` : '';
  }).filter(Boolean);
  if (!rows.length && !maybe.length) return '';
  return [rows.length ? `Contains ${rows.join('; ')}.` : '', maybe.length ? `May contain ${maybe.join('; ')}: check the label.` : '', 'Read from the ingredient list; check the labels of packaged foods such as stock, sauces and spice mixes.'].filter(Boolean).join(' ');
}

function foodsOf(recipe) {
  return `${ingredientText(recipe)} ${(recipe?.steps || []).join(' ')}`;
}

const GROUND_MEAT = /\b(ground|minced)\s+(beef|pork|lamb|veal|meat)\b|\b(beef|pork|lamb)\s+mince\b/i;
const GROUND_TEMP = /\b(71\s*°?\s*c|160\s*°?\s*f)\b/i;
export const GROUND_MEAT_SAFETY = 'Cook ground beef, pork, veal, or lamb to 71°C / 160°F in the center. Color alone is not doneness.';
const RAW_FISH_DISH = /\b(sushi|sashimi|nigiri|poke|ceviche|crudo|tartare)\b/i;
const RAW_FISH_FOOD = /\b(salmon|tuna|fish|yellowtail|mackerel|hamachi|snapper)\b/i;
export const RAW_FISH_SAFETY = 'Raw fish safety: buy it from a supplier who can confirm it is suitable for raw consumption, including parasite-control practices or an applicable exemption. Sushi-grade is not a US regulatory certification. Freezing does not remove every pathogen, and keeping fish cold does not make unsafe fish safe. Pregnant people, young children, older adults, and people with a weakened immune system should not eat raw fish.';
export const RICE_METHOD = 'Rice: the amount is for dry rice. Rinse until the water runs substantially clearer. Cool the seasoned rice until it can be handled. Do not refrigerate it until it hardens.';
const HEAT = /\b(boil|simmer|fry|grill|bake|roast|saut[eé])\b/i;
const REST = /\b(steam|cool|rest)\b/i;

function clauses(step) {
  return String(step || '').split(/\bthen\b|(?<=[.!?])\s+/i).map((part) => part.trim()).filter(Boolean);
}

function durationMinutes(text) {
  const pattern = /(\d+(?:\.\d+)?)(?:\s*(?:to|-)\s*(\d+(?:\.\d+)?))?\s*(hours?|minutes?)\b/gi;
  let sum = 0;
  let match;
  while ((match = pattern.exec(text))) sum += (match[3].toLowerCase().startsWith('hour') ? 60 : 1) * (match[2] ? Number(match[2]) : Number(match[1]));
  return Math.round(sum);
}

function waterMl(amount, unit) {
  const value = Number(amount);
  if (!Number.isFinite(value) || value <= 0) return null;
  const name = String(unit || '').toLowerCase();
  if (name === 'ml') return value;
  if (name === 'l' || name === 'liter' || name === 'liters' || name === 'litre' || name === 'litres') return value * 1000;
  return null;
}

function cookingWaterMl(steps) {
  let cooking = null;
  for (const step of steps) {
    for (const clause of clauses(step)) {
      if (!/\b(boil|simmer|saucepan|pot)\b/i.test(clause)) continue;
      const found = clause.match(/(\d+(?:\.\d+)?)\s*(ml|l)\b/i);
      if (!found) continue;
      const ml = /^l$/i.test(found[2]) ? Number(found[1]) * 1000 : Number(found[1]);
      if (ml > 0 && ml <= 1000) cooking = ml;
    }
  }
  return cooking;
}

function phaseMinutes(steps, pattern) {
  return steps.reduce((sum, step) => {
    if (/^\s*(while|meanwhile|as )\b/i.test(step)) return sum;
    return sum + clauses(step).reduce((part, clause) => part + (pattern.test(clause) ? durationMinutes(clause) : 0), 0);
  }, 0);
}

export function servesRawFish(recipe) {
  const steps = (recipe?.steps || []).join(' ');
  const blob = `${recipe?.title || ''} ${steps}`;
  if (!RAW_FISH_DISH.test(blob) || !RAW_FISH_FOOD.test(`${ingredientText(recipe)} ${steps}`)) return false;
  return !/\b(cook|sear|bake|fry) the (salmon|tuna|fish)\b/i.test(steps);
}

function rawFishNoteIncomplete(recipe) {
  const text = `${(recipe?.safetyNotes || []).join(' ')} ${recipe?.description || ''}`;
  return !/supplier/i.test(text) || !/not a us regulatory certification/i.test(text) || !/freezing does not/i.test(text) || !/does not make unsafe fish safe/i.test(text) || !/pregnant/i.test(text);
}

function salmonNigiri(recipe) {
  const steps = (recipe?.steps || []).join(' ');
  const foods = `${ingredientText(recipe)} ${steps}`;
  const title = fold(recipe?.title);
  return /\bsalmon\b/i.test(foods) && /\brice\b/i.test(foods) && (title === 'sushi' || /\bnigiri\b/i.test(`${recipe?.title || ''} ${steps}`) || /\bhand[- ]shap/i.test(steps));
}

export function applySafeCorrections(recipe) {
  const diet = Array.isArray(recipe?.diet) ? recipe.diet.map((item) => String(item)) : [];
  const foods = foodsOf(recipe);
  const drop = new Set();
  if (diet.some((item) => item.toLowerCase() === 'vegan') && (MEAT.test(foods) || DAIRY.test(foods) || /\beggs?\b|\bhoney\b/i.test(foods))) drop.add('vegan');
  if (diet.some((item) => item.toLowerCase() === 'vegetarian') && MEAT.test(foods)) drop.add('vegetarian');
  let next = recipe;
  const changes = [];
  if (drop.size) {
    next = { ...next, diet: diet.filter((item) => !drop.has(item.toLowerCase())) };
    changes.push(...[...drop].map((label) => ({ code: 'diet-label', message: `Removed the ${label} label because the ingredients contradict it. The method was not rewritten.` })));
  }
  if (salmonNigiri(next) && fold(next.title) === 'sushi') {
    next = { ...next, title: 'Salmon Nigiri Sushi' };
    changes.push({ code: 'dish-name', message: 'Named the recipe Salmon Nigiri Sushi because the method is salmon on vinegared rice. The steps were not rewritten.' });
  }
  if (salmonNigiri(next) && !/sake nigiri/i.test(next.description || '')) {
    next = { ...next, description: `Japanese name: sake nigiri. ${next.description || ''}`.replace(/\s+/g, ' ').trim() };
    changes.push({ code: 'japanese-name', message: 'Added the Japanese name sake nigiri. The steps were not rewritten.' });
  }
  if (salmonNigiri(next) && !/^medium$/i.test(String(next.difficulty || ''))) {
    next = { ...next, difficulty: 'Medium' };
    changes.push({ code: 'nigiri-difficulty', message: 'Set the difficulty to Medium. Shaping nigiri and slicing raw fish take practice. The steps were not rewritten.' });
  }
  if (salmonNigiri(next) && !/take practice/i.test(next.description || '')) {
    next = { ...next, description: `${next.description || ''} Shaping nigiri and slicing raw fish take practice.`.replace(/\s+/g, ' ').trim() };
  }
  const groundBlob = `${next?.title || ''} ${ingredientText(next)} ${(next?.steps || []).join(' ')} ${(next?.safetyNotes || []).join(' ')}`;
  if (GROUND_MEAT.test(groundBlob) && !GROUND_TEMP.test(groundBlob)) {
    next = { ...next, safetyNotes: [...new Set([...(next.safetyNotes || []), GROUND_MEAT_SAFETY])] };
    changes.push({ code: 'ground-meat-temperature', message: 'Added the 71°C / 160°F ground-meat temperature because the method did not state one. The steps were not rewritten.' });
  }
  if (servesRawFish(next) && rawFishNoteIncomplete(next)) {
    next = { ...next, safetyNotes: [...new Set([...(next.safetyNotes || []), RAW_FISH_SAFETY])] };
    changes.push({ code: 'raw-fish-safety', message: 'Added the raw-fish safety note. Sushi-grade is not a certification, and cold storage does not make unsafe fish safe. The steps were not rewritten.' });
  }
  const riceDish = salmonNigiri(next) || /\b(sushi|nigiri|maki|temaki|uramaki|chirashi|gunkan|inari|oshizushi|oshi-zushi)\b/i.test(`${next.title || ''} ${(next.steps || []).join(' ')}`);
  const written = `${(next.steps || []).join(' ')} ${(next.safetyNotes || []).join(' ')}`;
  if (riceDish && /\brice\b/i.test(ingredientText(next)) && (!/substantially clearer/i.test(written) || !/do not refrigerate/i.test(written))) {
    next = { ...next, safetyNotes: [...new Set([...(next.safetyNotes || []), RICE_METHOD])] };
    changes.push({ code: 'rice-method', message: 'Added the dry-rice, rinse-until-clearer, and no-refrigerator cooling note. The steps were not rewritten.' });
  }
  const steps = (next.steps || []).map((step) => String(step || ''));
  const cooking = riceDish ? cookingWaterMl(steps) : null;
  if (cooking) {
    let waterChanged = false;
    const ingredients = (next.ingredients || []).map((item) => {
      if (!/^(cold |warm |hot |filtered )?water$/i.test(String(item?.name || '').trim())) return item;
      const listed = waterMl(item.amount, item.unit);
      const previous = String(item.note || '');
      const countsRinse = /rins/i.test(previous) && /divid|between|includ/i.test(previous);
      if (!listed || (listed <= cooking * 2 && !countsRinse)) return item;
      waterChanged = true;
      const note = countsRinse || listed > cooking * 2 ? 'This is the water in the pot. Rinse water is extra and is drained.' : [previous, 'This is the water in the pot. Rinse water is extra and is drained.'].filter(Boolean).join(' ');
      return { ...item, amount: String(cooking), unit: 'ml', note };
    });
    if (waterChanged) {
      next = { ...next, ingredients };
      changes.push({ code: 'water-amount', message: `The listed water included rinsing water. The pot uses ${cooking} ml.` });
    }
  }
  const heat = phaseMinutes(steps, HEAT);
  const rest = phaseMinutes(steps, REST);
  if (riceDish && next.cookMinutes != null && heat > Number(next.cookMinutes) + 1) {
    next = { ...next, cookMinutes: heat };
    changes.push({ code: 'time-mismatch', message: `Set cook time to ${heat} minutes from the boiling and simmering steps. Steaming and cooling stay in resting time.` });
  }
  if (riceDish && next.waitMinutes != null && rest > Number(next.waitMinutes) + 1) {
    next = { ...next, waitMinutes: rest };
    changes.push({ code: 'time-mismatch', message: `Set resting time to ${rest} minutes so covered steaming and cooling are included.` });
  }
  if (changes.some((change) => change.code === 'time-mismatch')) {
    next = { ...next, minutes: (Number(next.prepMinutes) || 0) + (Number(next.cookMinutes) || 0) + (Number(next.waitMinutes) || 0) };
  }
  return { recipe: next, changes };
}

export function assessRecipe(recipe, context = {}) {
  const findings = [];
  const add = (severity, code, message) => findings.push({ severity, code, message });
  const ingredients = Array.isArray(recipe?.ingredients) ? recipe.ingredients : [];
  const steps = (Array.isArray(recipe?.steps) ? recipe.steps : []).map((step) => String(step || '').trim()).filter(Boolean);
  const stepText = steps.join('\n');
  const listed = ingredientText(recipe);
  const blob = `${recipe?.title || ''} ${recipe?.description || ''} ${stepText} ${recipe?.originNote || ''}`;

  if (!String(recipe?.title || '').trim() || !ingredients.length || !steps.length) {
    add('critical', 'incomplete', 'The recipe needs a title, ingredients, and steps before it can be cooked from.');
  }
  if (steps.length && steps.every((step) => FILLER.test(step) || step.length < 2)) {
    add('critical', 'filler-steps', 'The steps do not say what to do or how to tell the food is ready.');
  } else if (steps.some((step) => FILLER.test(step))) {
    add('major', 'filler-step', 'A step is only a filler line, such as "Cook until done".');
  }

  for (const item of ingredients) {
    if (item.optional) continue;
    const amount = String(item.amount ?? '').trim();
    const proseAmount = /^(a|an|one|two|three|four|five|six|seven|eight|nine|ten|\d+)\b/i.test(String(item.name || ''));
    if ((!amount || (/^-?\d+(?:\.\d+)?$/.test(amount) && Number(amount) <= 0)) && !proseAmount) {
      add('major', 'amount-missing', `${item.name || 'An ingredient'} has no usable amount.`);
    }
    const words = tokens(item.name);
    if ((words.length || fold(item.name).split(' ').some((word) => STAPLES.has(word))) && !usedInSteps(item.name, stepText)) {
      add('major', 'ingredient-unused', `${item.name} is listed and is not mentioned in the method.`);
    }
  }
  const implied = { pasta: ['spaghetti', 'noodle', 'macaroni', 'penne', 'linguine', 'fettuccine'] };
  const listedBlob = ingredients.map((item) => item.name).join(' ');
  for (const food of LEXICON) {
    if (STAPLES.has(food) || !cookingMentions(stepText, food)) continue;
    if (listed.includes(food)) continue;
    if ((implied[food] || []).some((name) => listed.includes(name))) continue;
    if (coveredByIngredient(listedBlob, stepText, food)) continue;
    add('major', 'step-ingredient', `The method mentions ${food}, which is not in the ingredient list.`);
  }

  const named = steps.reduce((sum, step) => sum + stepMinutes(step), 0);
  const total = recipe?.prepMinutes != null && recipe?.cookMinutes != null
    ? (Number(recipe.prepMinutes) || 0) + (Number(recipe.cookMinutes) || 0) + (Number(recipe.waitMinutes) || 0)
    : Number(recipe?.minutes) || 0;
  if (named && total && named > total + 1) {
    add('major', 'time-mismatch', `The steps name about ${named} minutes, and the written total is ${total}.`);
  } else if (named && !total) {
    add('review', 'time-missing', 'The steps name a duration, and the recipe has no total time.');
  }
  const heatMinutes = phaseMinutes(steps, HEAT);
  const restMinutes = phaseMinutes(steps, REST);
  const guidance = `${stepText} ${(recipe?.safetyNotes || []).join(' ')}`;
  const splitDish = /\b(sushi|nigiri|sashimi)\b/i.test(`${recipe?.title || ''} ${stepText}`);
  if (splitDish && recipe?.cookMinutes != null && heatMinutes > Number(recipe.cookMinutes) + 1) {
    add('major', 'time-mismatch', `The heat steps name about ${heatMinutes} minutes, and cook time is ${recipe.cookMinutes}. Covered steaming and cooling are resting time, not cooking time.`);
  }
  if (splitDish && recipe?.waitMinutes != null && restMinutes > Number(recipe.waitMinutes) + 1) {
    add('major', 'time-mismatch', `The resting steps name about ${restMinutes} minutes, and wait time is ${recipe.waitMinutes}.`);
  }
  if (/\brice\b/i.test(listed) && steps.some((step) => clauses(step).some((clause) => /\brins/i.test(clause) && /\brice\b/i.test(clause) && /\d+\s*minutes?\b/i.test(clause))) && !/\b(clear|clearer|runs clear)\b/i.test(guidance)) {
    add('major', 'rice-rinse', 'Rinsing rice needs a result, such as water that runs substantially clearer, not only a fixed number of minutes.');
  }
  if (splitDish && /\brice\b/i.test(listed) && /\b(refrigerat\w*|fridge)\b/i.test(stepText) && /\brice\b/i.test(stepText) && !/do not refrigerate/i.test(guidance)) {
    add('major', 'rice-cool', 'Seasoned rice for sushi should cool until it can be handled. Refrigerating it makes it hard.');
  }
  if (servesRawFish(recipe) && rawFishNoteIncomplete(recipe)) {
    add('major', 'raw-fish-safety', 'Raw fish needs a supplier warning, a note that sushi-grade is not a certification, and a warning for pregnant people, children, older adults, and immunocompromised people.');
  }

  const temps = [...blob.matchAll(/(\d{2,3})\s*°?\s*([cf])\b/gi)];
  if (temps.some((match) => (match[2].toLowerCase() === 'f' ? Number(match[1]) > 500 : Number(match[1]) > 260))) {
    add('major', 'temperature', 'A temperature is outside a normal home oven or pan range.');
  }
  if (/\b(chicken|pork|turkey|ground beef|minced beef|ground lamb|minced lamb|ground veal|ground meat)\b/i.test(blob) && /\b(serve|served|serving)\b[^.]{0,40}\b(rare|raw)\b/i.test(blob)) {
    add('critical', 'food-safety', 'The method tells you to serve chicken, pork, turkey, or ground meat rare or raw.');
  }
  const driedKidney = ingredients.some((item) => /kidney beans?/i.test(item.name) && !/canned|tinned|cooked|\bcans?\b|\btins?\b|drained/i.test(`${item.name} ${item.unit || ''} ${item.note || ''}`));
  if (driedKidney && !/\bboil/i.test(stepText)) {
    add('major', 'kidney-bean-safety', 'Dried red kidney beans need a hard boil. Soaking or warming them does not make them safe.');
  }

  const diets = (recipe?.diet || []).map((item) => String(item).toLowerCase());
  const foods = `${listed} ${stepText}`;
  if (diets.includes('vegan') && (MEAT.test(foods) || DAIRY.test(foods) || /\beggs?\b|\bhoney\b/i.test(foods))) {
    add('critical', 'diet', 'The vegan label does not match the ingredients.');
  } else if (diets.includes('vegetarian') && MEAT.test(foods)) {
    add('critical', 'diet', 'The vegetarian label does not match the ingredients.');
  }
  // A name is a diet claim too. "Vegan Eru Delight" with ground crayfish stays a vegan claim after the label is dropped.
  const titleText = String(recipe?.title || '');
  const claimed = (word) => new RegExp(`\\b${word}\\b`, 'i').test(titleText);
  const listedFoods = ingredients.map((item) => String(item?.name || '')).join(' ; ');
  if (claimed('vegan') && (MEAT.test(listedFoods) || DAIRY.test(listedFoods) || /\beggs?\b|\bhoney\b|\bgelatin\b/i.test(listedFoods))) {
    add('critical', 'diet-title', 'The title says vegan but an ingredient is not vegan.');
  } else if (claimed('vegetarian') && MEAT.test(listedFoods)) {
    add('critical', 'diet-title', 'The title says vegetarian but an ingredient is meat or fish.');
  }
  if (/\bgluten[- ]free\b/i.test(titleText) && GLUTEN.test(listedFoods.replace(/\b(gluten[- ]free|rice|corn|almond|coconut|chickpea|buckwheat|tapioca|potato)\s+(flour|pasta|noodles?|bread|breadcrumbs?)\b/gi, ''))) {
    add('critical', 'diet-title', 'The title says gluten-free but an ingredient contains gluten.');
  }
  if (/\bnut[- ]free\b/i.test(titleText) && /\b(peanuts?|almonds?|cashews?|walnuts?|pecans?|hazelnuts?|pistachios?|groundnuts?|peanut butter)\b/i.test(listedFoods)) {
    add('critical', 'diet-title', 'The title says nut-free but an ingredient is a nut or peanut.');
  }

  const deniesClaim = (sentence) => /\b(not a claim|not the only|not every|one way|one home|variation|some kitchens|some pots|home cook)\b/i.test(sentence) || /\bnot\b[^.]{0,40}\b(authentic|traditional|original)\b/i.test(sentence);
  const claimsTradition = String(blob).split(/[.\n]/).some((sentence) => CLAIM.test(sentence) && !QUALIFIED.test(sentence) && !deniesClaim(sentence));
  if (claimsTradition) {
    add('review', 'authenticity', 'The recipe uses authenticity language without naming which version it is or where that claim comes from.');
  }
  const heatVerb = /\b(heat\w*|oven|boil\w*|simmer\w*|fr(?:y|ies|ied)|grill\w*|steam\w*|bak(?:e|es|ed|ing)|roast\w*|saut[eé]\w*|melt\w*|medium|low|high)\b/i.test(stepText);
  const cooks = Number(recipe?.cookMinutes) > 0 || (named > 0 && heatVerb);
  if (cooks && steps.length && !heatVerb) {
    add('review', 'heat-missing', 'The method does not name a heat level or cooking method.');
  }
  if (cooks && steps.length && !/\b(until|tender|golden|thick|set|flaky|flakes|soft|wilt|glossy|brown|fragrant|ready|coated|shrink|bend|reaches|reads|melt|bubbl|firm|puffy|opaque|done when|crisp|smooth|dissolved|chilled|cold)\b|°[CF]/i.test(stepText)) {
    add('review', 'doneness-missing', 'The method does not say how to tell the food is ready.');
  }
  if (context.duplicate) add('review', 'duplicate', 'Another recipe uses this same title.');
  if (context.sharedImage) add('review', 'image-shared', 'This photograph is also attached to a different recipe.');
  if (context.aliasClash) add('review', 'alias', `${context.aliasClash} is also the name of a different dish, so it is not shown as a simple synonym.`);
  const plate = mealExperience(recipe);
  if (plate.experience === 'basic' && !plate.labeled) add('review', 'thin-meal', plate.reason);

  const image = String(recipe?.image || '');
  const credit = String(recipe?.imageCredit || recipe?.credit || '');
  if (!image) add('minor', 'image-missing', 'No photograph is on file.');
  else if (recipe?.imageSource === 'generated') add('minor', 'image-generated', 'The picture is generated and must stay labeled as not a photograph.');
  else if (!credit) add('major', 'image-credit', 'The photograph has no credit or license.');

  const rank = { critical: 3, major: 2, review: 1, minor: 0 };
  const worst = findings.reduce((best, finding) => Math.max(best, rank[finding.severity] || 0), 0);
  const status = worst >= 3 ? 'blocked' : worst >= 1 ? 'review' : 'pass';
  return { status, findings, experience: plate.experience, label: plate.label, checkedAt: 'recipe-quality', source: 'deterministic' };
}

export function auditRecipes(recipes, dishes = []) {
  const titles = new Map();
  const images = new Map();
  for (const recipe of recipes) {
    const title = fold(recipe.title);
    if (title) titles.set(title, (titles.get(title) || 0) + 1);
    if (recipe.image) images.set(recipe.image, (images.get(recipe.image) || 0) + 1);
  }
  const byName = new Map(dishes.map((dish) => [fold(dish.name), dish.name]));
  const clashes = [];
  for (const dish of dishes) {
    for (const alias of dish.aliases || []) {
      const other = byName.get(fold(alias));
      if (other && fold(other) !== fold(dish.name)) clashes.push({ dish: dish.name, alias, other });
    }
  }
  const reports = recipes.map((recipe) => {
    const clash = clashes.find((item) => fold(item.dish) === fold(recipe.title));
    const corrected = applySafeCorrections(recipe);
    const quality = assessRecipe(corrected.recipe, {
      duplicate: (titles.get(fold(recipe.title)) || 0) > 1,
      sharedImage: Boolean(recipe.image && images.get(recipe.image) > 1),
      aliasClash: clash ? clash.alias : '',
    });
    if (corrected.changes.length) quality.corrections = corrected.changes;
    return { id: recipe.id, title: recipe.title, cuisine: recipe.cuisine || '', quality };
  });
  const tally = { critical: 0, major: 0, minor: 0, review: 0 };
  for (const row of reports) for (const finding of row.quality.findings) tally[finding.severity] += 1;
  return {
    audited: reports.length,
    pass: reports.filter((row) => row.quality.status === 'pass').length,
    review: reports.filter((row) => row.quality.status === 'review').length,
    blocked: reports.filter((row) => row.quality.status === 'blocked').length,
    missingImages: reports.filter((row) => row.quality.findings.some((finding) => finding.code === 'image-missing')).length,
    generatedImages: reports.filter((row) => row.quality.findings.some((finding) => finding.code === 'image-generated')).length,
    uncreditedImages: reports.filter((row) => row.quality.findings.some((finding) => finding.code === 'image-credit')).length,
    findings: tally,
    aliasClashes: clashes,
    corrected: reports.filter((row) => row.quality.corrections?.length).length,
    items: reports,
  };
}
