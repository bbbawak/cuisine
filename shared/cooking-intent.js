import { exactDishes, recipeMatchKind } from './dish-identity.js';
import { findTechnique as techniqueEntry } from './techniques.js';
import { REQUEST_WORDS, cuisinePlace } from './world.js';
import { foodKey, sameFood } from './pantry-match.js';
import { fitsDiet } from './recipe-filters.js';
import { isSocialConversation } from './chef-voice.js';
import { interpretChefTurn, softenSpeechTypos } from './chef-conversation.js';

// A sentence is a cooking request. This does not list dishes. It separates the
// dish from foods that must be included, foods that must be left out, and limits.
const FILLER = /^(?:(?:i(?:'|’)?d|i would|we(?:'|’)?d) (?:like|love) to (?:make|cook|try|prepare)|(?:can|could) you (?:give|show|tell) me (?:a |the )?(?:recipe|way)(?: for| to make)?|(?:teach|show) me (?:how )?to (?:make|cook)|(?:i|we) (?:am|are|will be) (?:making|cooking|having)|we(?:'|’)re (?:making|cooking|having)|i(?:'|’)m (?:making|cooking|having)|how (?:do|can) i (?:make|cook)|how to (?:make|cook|prepare)|(?:please )?help me (?:make|cook|prepare)|(?:can|could) you help me (?:make|cook|prepare)|what can (?:i|we) (?:make|cook)|(?:show|find|give) me(?: some)?|i (?:want|need)(?: to cook)?|something|je veux(?: du| de la| des| d'| cuisiner| faire)?|quiero (?:cocinar|hacer|preparar)|eu quero (?:cozinhar|fazer))\s+/i;
const UNSAFE = /\b(?:spoiled|rotten|mouldy|moldy|gone off)\b/i;
const NONFOOD = /\b(?:mechanic|plumber|doctor|weather|mortgage|password|uber)\b/i;
// "quick", "fast" and "speedy" ask for a short cook. They are a limit, not a dish name. "Quick bread" and "fast food" are names.
export const QUICK_MINUTES = 30;
const QUICK_WORD = /\b(?:quick(?:ly)?|fast|speedy|in a (?:hurry|rush)|weeknight)\b(?!\s+(?:breads?|pickles?|pickled|oats|foods?))/i;
const MEAL_WORD = /\b(breakfast|brunch|lunch|supper|dinner)\b(?=\s*(?:$|[,.;:?!]|(?:with|for|under|within|without|using|ideas?|options?|suggestions?|that|in|and|but|made|no|ready)\b))/i;
const MEAL_ANYWHERE = /\b(?:breakfast|brunch|lunch|supper|dinner)\b/i;
const SLOW = /\b(?:slow[- ]cook(?:ed|ing)?|overnight|braise[ds]?|confit)\b/i;
// Cooking methods a cook can ask for. The word lists say how a written recipe shows that method.
// Gear names are method names anywhere in the request. A bare verb ("grill fish", "how to steam rice") counts only as an
// instruction, because "roast chicken" and "baked beans" are also dish names.
export const TECHNIQUE_WORDS = {
  'air fryer': ['air fryer', 'air-fry', 'air fry', 'air-fried', 'air fried'],
  'slow cooker': ['slow cooker', 'crockpot', 'crock-pot'],
  'pressure cooker': ['pressure cooker', 'instant pot'],
  grill: ['grill', 'barbecue', 'bbq', 'braai'],
  steam: ['steam'],
  bake: ['bake', 'baking', 'oven'],
  roast: ['roast'],
  braise: ['braise', 'braising'],
  poach: ['poach'],
  'deep fry': ['deep fry', 'deep-fry', 'deep fried', 'deep-fried', 'fry'],
  smoke: ['smoke', 'smoked', 'smoker'],
};
const GEAR_TECHNIQUE = [
  ['air fryer', /\bair[- ]?fr(?:yer|y|ier)\b/i], ['slow cooker', /\b(?:slow cooker|crock[- ]?pot)\b/i], ['pressure cooker', /\b(?:pressure cooker|instant pot)\b/i],
];
const VERB_TECHNIQUE = [
  ['grill', 'grill|barbecue|bbq|braai'], ['steam', 'steam'], ['bake', 'bake'], ['roast', 'roast'], ['braise', 'braise'], ['poach', 'poach'], ['deep fry', 'deep[- ]?fry'], ['smoke', 'smoke'],
];
function findTechnique(text) {
  for (const [name, pattern] of GEAR_TECHNIQUE) { const hit = text.match(pattern); if (hit) return { technique: name, match: hit[0] }; }
  for (const [name, verbs] of VERB_TECHNIQUE) {
    const lead = text.match(new RegExp(`^\\s*(?:how (?:to|do i|can i|do you)\\s+)?(${verbs})\\b`, 'i'));
    if (lead) return { technique: name, match: lead[1] };
    const inside = text.match(new RegExp(`\\b(?:in|on|with)\\s+(?:an?|the)\\s+(${verbs}|${name === 'bake' ? 'oven' : name === 'grill' ? 'grill' : name})\\b`, 'i'));
    if (inside) return { technique: name, match: inside[0] };
  }
  return null;
}
// Gear a cook may not have. A recipe needs the gear when its written method shows the gear or the work it does.
export const GEAR_RULES = {
  oven: { ask: /\boven\b/i, needs: /\b(?:oven|bake[ds]?|baking|roast(?:ed|ing)?|broil(?:ed|ing)?)\b/i },
  stove: { ask: /\b(?:stove|stovetop|stove-top|hob|cooktop|burner)\b/i, needs: /\b(?:stove|stovetop|burner|hob|pan|pot|skillet|saucepan|wok|boil(?:ed|ing)?|fry|fried|frying|saut[eé](?:ed)?|simmer(?:ed|ing)?|sear(?:ed)?|heat)\b/i },
  microwave: { ask: /\bmicrowave\b/i, needs: /\bmicrowave\b/i },
  'air-fryer': { ask: /\bair[- ]?fryers?\b/i, needs: /\b(?:air[- ]?fryers?|air[- ]?fr(?:y|ied))\b/i },
  'slow-cooker': { ask: /\b(?:slow[- ]cookers?|crock[- ]?pots?)\b/i, needs: /\b(?:slow[- ]cookers?|crock[- ]?pots?|slow[- ]cook(?:ed|ing)?)\b/i },
  blender: { ask: /\bblender\b/i, needs: /\b(?:blender|blend(?:ed)?|food processor)\b/i },
  refrigerator: { ask: /\b(?:refrigerator|fridge)\b/i, needs: /\b(?:refrigerat\w*|fridge|chill(?:ed)?)\b/i },
};

// Filter-panel choices. "No oven" excludes; the others require that gear in the written method.
export const EQUIPMENT_CHOICES = [
  { key: 'no-oven', label: 'No oven', kind: 'exclude', gear: 'oven' },
  { key: 'stove', label: 'Stovetop', kind: 'require', gear: 'stove' },
  { key: 'microwave', label: 'Microwave', kind: 'require', gear: 'microwave' },
  { key: 'air-fryer', label: 'Air fryer', kind: 'require', gear: 'air-fryer' },
  { key: 'slow-cooker', label: 'Slow cooker', kind: 'require', gear: 'slow-cooker' },
];

export function parseEquipmentFilters(value) {
  const keys = String(value || '').split(',').map((item) => item.trim().toLowerCase()).filter(Boolean);
  const excludedGear = [];
  const requiredGear = [];
  for (const key of keys) {
    const choice = EQUIPMENT_CHOICES.find((item) => item.key === key);
    if (!choice) continue;
    if (choice.kind === 'exclude') excludedGear.push(choice.gear);
    else requiredGear.push(choice.gear);
  }
  return { excludedGear: [...new Set(excludedGear)], requiredGear: [...new Set(requiredGear)], keys: [...new Set(keys.filter((key) => EQUIPMENT_CHOICES.some((item) => item.key === key)))] };
}
export function stripTechnique(text) {
  const found = findTechnique(String(text || ''));
  return found ? String(text).replace(found.match, ' ').replace(/^\s*how (?:to|do i|can i|do you)\b/i, ' ') : String(text || '');
}
export function stripGear(text) {
  return String(text || '').replace(/\b(?:without|except|hold the|minus|no|with no)\s+(?:an?\s+|the\s+)?([a-z-]+(?:\s[a-z-]+)?)\b/gi, (whole, part) => (Object.values(GEAR_RULES).some((rule) => rule.ask.test(part)) ? ' ' : whole));
}
export function recipeNeedsGear(recipe, gear) {
  const rule = GEAR_RULES[gear];
  if (!rule) return false;
  const text = [recipe?.title, ...(recipe?.steps || []).map((step) => (typeof step === 'string' ? step : step?.text || '')), ...(recipe?.equipment || [])].join(' ');
  return rule.needs.test(text);
}
const NUMBER_WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12 };
const SPICE = /\b(extra spicy|less spicy|not spicy|spicier|mild)\b/i;
const ANIMAL = { goat: 'goat meat', mutton: 'goat meat' };
const DIFFERENT_FORM = /\b(?:paste|stock|powder|sauce|oil|noodle|noodles|flour|broth)\b/;

function blank(extra = {}) {
  return {
    intent: 'find_or_create_recipe',
    original: '',
    dish: '',
    required: [],
    excluded: [],
    excludedGear: [],
    servings: null,
    minutes: null,
    meal: '',
    diet: '',
    spice: '',
    country: '',
    countryName: '',
    constrained: false,
    followUp: false,
    reason: '',
    ...extra,
  };
}

function tidy(value) {
  return String(value || '').replace(/[\u2018\u2019\u201B\u2032]/g, "'").replace(/[\u201C\u201D]/g, '"').replace(/\s+/g, ' ').trim();
}

function splitFoods(phrase) {
  // An unfinished sentence ("goat meat and") names goat meat only. The conjunction is never part of a food, and no food is invented after it.
  return tidy(phrase).replace(/^(?:(?:and|or|with|plus)\s+)+|(?:\s+(?:and|or|with|plus|&))+$/gi, '').replace(/\bbut\b/gi, ',').split(/\s*(?:,|&|\+| and )\s*/i).map((part) => tidy(part).replace(/^(?:some|the|a|an|and|or|with|plus)\s+/i, '')).filter((part) => part && part.length < 40 && !/^(?:but|with|and|or)$/i.test(part)).map((part) => ANIMAL[part.toLowerCase()] || part);
}

function unique(list) {
  const seen = new Set();
  const out = [];
  for (const item of list) {
    const key = foodKey(item);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
}

function followUpKind(text) {
  if (!text || text.length > 60 || exactDishes(text).length) return '';
  if (/^(?:add|plus|also add|and)\s+\S+/i.test(text)) return 'add';
  if (/^(?:without|no|except|hold the|remove|minus|i don't have|i do not have)\s+\S+/i.test(text)) return 'exclude';
  if (/^(?:for|make it for)\s+\d{1,2}\b/i.test(text)) return 'servings';
  if (/^(?:under|in)\s+\d{1,3}\b/i.test(text)) return 'time';
  if (/^(?:make it\s+)?(?:extra spicy|less spicy|not spicy|spicier|mild|vegan|vegetarian)$/i.test(text.trim())) return 'preference';
  return '';
}

function nonsense(text) {
  const folded = text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  if (exactDishes(folded).length) return false;
  const words = folded.split(/[^a-z]+/).filter(Boolean);
  if (/[^\x00-\x7F]/u.test(folded) && /\p{L}/u.test(folded)) return false;
  if (!words.length) return true;
  if (words.some((word) => word.length >= 4 && !/[aeiou]/.test(word) && !exactDishes(word).length)) return true;
  return words.every((word) => word.length >= 4 && (/^(?:asdf|qwer|zxcv|hjkl)/.test(word) || !/[aeiou]/.test(word)));
}

function contradiction(dish, minutes, original) {
  return Boolean(minutes && minutes < 45 && (SLOW.test(original) || SLOW.test(dish)));
}

function mergeFollowUp(previous, text) {
  const next = { ...previous, original: text, followUp: true, constrained: true, intent: 'find_or_create_recipe', reason: '' };
  const add = text.match(/^(?:add|plus|also add|and)\s+(.+)$/i);
  if (add) next.required = unique([...(previous.required || []), ...splitFoods(add[1])]);
  const drop = text.match(/^(?:without|no|except|hold the|remove|minus|i don't have|i do not have)\s+(.+)$/i);
  if (drop) next.excluded = unique([...(previous.excluded || []), ...splitFoods(drop[1])]);
  const people = text.match(/^(?:for|make it for)\s+(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b/i);
  if (people) next.servings = Number(people[1]) || NUMBER_WORDS[people[1].toLowerCase()] || null;
  const time = text.match(/^(?:under|in)\s+(\d{1,3})\b/i);
  if (time) next.minutes = Number(time[1]);
  const spice = text.match(SPICE);
  if (spice) next.spice = spice[1].toLowerCase();
  const diet = text.match(/\b(vegan|vegetarian)\b/i);
  if (diet) next.diet = diet[1].toLowerCase();
  if (contradiction(next.dish, next.minutes, `${next.dish} ${text}`)) {
    next.intent = 'contradiction';
    next.reason = `A slow-cooked dish cannot honestly be ready in ${next.minutes} minutes. Choose more time, or a different dish.`;
  }
  return next;
}

// "I'd like to make Bakso tonight" asks for Bakso. This removes only a polite wrapper and time words.
const POLITE = /^(?:(?:i(?:'|’)?d|i would|we(?:'|’)?d) (?:like|love) to (?:make|cook|try|prepare)|(?:can|could) you (?:give|show|tell) me (?:a |the )?(?:recipe|way)(?: for| to make)?|(?:teach|show) me (?:how )?to (?:make|cook)|(?:i|we) (?:am|are|will be) (?:making|cooking|having)|we(?:'|’)re (?:making|cooking|having)|i(?:'|’)m (?:making|cooking|having)|how to (?:make|cook|prepare))\s+/i;
export function stripRequestShell(input) {
  const text = String(input || '').trim();
  const stripped = text.replace(POLITE, ' ').replace(/\b(?:tonight|today|tomorrow|on (?:sunday|monday|tuesday|wednesday|thursday|friday|saturday)|this weekend)\b/gi, ' ').replace(/,?\s*what do (?:i|we) need\??$/i, ' ').replace(/\s+/g, ' ').trim();
  const content = stripped.toLowerCase().replace(/[^\p{L}\p{N}' ]/gu, ' ').split(/\s+/).filter((word) => word && !REQUEST_WORDS.has(word));
  return stripped && content.length && stripped !== text ? stripped : text;
}

const KITCHEN_REQUEST = /\b(?:cook|cooking|recipe|recipes|make|making|eat|eating|ate|bake|baking|fry|frying|boil|grill|grilling|roast|roasting|steam|steaming|braise|braising|sear|saute|sauté|simmer|poach|poaching|smoke|smoking|marinate|dinner|lunch|breakfast|brunch|ingredient|pantry|dish|meal|food|want|wanna|soup|stew|salad|hungry)\b/i;

function dishToken(text) {
  return String(text || '').split(/\s+/).some((word) => exactDishes(word.replace(/[?!.,:;]+$/g, '')).length);
}

/** “What does sauté mean?” uses the written technique guide. A named dish stays a dish. */
export function techniqueQuestion(text) {
  const asked = tidy(text);
  const match = asked.match(/^(?:what does|what is|what's|whats|how do i|how do you|how to|explain|define)\s+(.+?)\s*\??$/i);
  if (!match || dishToken(asked)) return null;
  const rest = match[1].replace(/\s+mean$/i, '').trim();
  const words = rest.split(/\s+/).filter(Boolean);
  for (let count = Math.min(3, words.length); count >= 1; count -= 1) {
    const hit = techniqueEntry(words.slice(0, count).join(' '));
    if (hit) return hit;
  }
  return null;
}

// "How do I boil eggs?" wants eggs cooked, not the meaning of "boil". The written guide answers only the bare method.
const HEAT_FOOD = /^(?:how (?:do|can|should|long do|long should) (?:i|you|we)|how to) (?:boil|parboil|roast|fry|deep fry|pan fry|steam|sear|simmer|braise|blanch) (?:an? |the |some |my )?(.+)$/;
export function foodMethodQuestion(text) {
  const asked = tidy(text).toLowerCase().replace(/[^\p{L}\p{N}' ]/gu, ' ').replace(/\s+/g, ' ').trim();
  const food = asked.match(HEAT_FOOD)?.[1] || '';
  return Boolean(food) && !/^(?:it|them|this|that|these|those|something|things|food|properly|correctly|safely|at home)\b/.test(food);
}

/** "What can I make with chicken and rice?" names the foods. Pantry and limited requests have their own paths. */
export function foodsToUse(text) {
  const asked = tidy(text).toLowerCase().replace(/^(?:(?:hey|hi|hello|okay|ok)[, ]+)?(?:chloe[,.! ]+)?/, '').replace(/[?!.]+$/, '');
  const list = asked.match(/^what (?:can|could|should) (?:i|we) (?:cook|make) with (.+)$/)?.[1] || '';
  if (!list || /\b(?:my|what|have|has|pantry|fridge|freezer|kitchen|leftovers?|under|less|minutes?|hours?|without|no|not|for|in|that|tonight|today|tomorrow)\b/.test(list)) return [];
  const foods = splitFoods(list);
  return foods.length <= 6 && foods.every((food) => food.split(' ').length <= 3) ? foods : [];
}

const singular = (word) => word.replace(/(?:(tomato|potato)es|([^s])s)$/, '$1$2');
const MADE_FROM = /\b(?:paste|stock|powder|sauce|oil|noodles?|flour|broth|bouillon|vinegar|wine|syrup|paper|seasoning)\b/;
/** "Chicken" is used by "boneless chicken thighs", not by "chicken stock". */
export function usesFood(recipe, food) {
  const wanted = String(food || '').toLowerCase().split(/[^a-z]+/).filter(Boolean).map(singular);
  return wanted.length > 0 && (recipe?.ingredients || []).some((item) => {
    const name = String(typeof item === 'string' ? item : item?.name || '').toLowerCase();
    if (MADE_FROM.test(name) && !MADE_FROM.test(String(food).toLowerCase())) return false;
    const words = name.split(/[^a-z]+/).map(singular);
    return wanted.every((word) => words.includes(word));
  });
}

/** A question with no dish and no cooking request is not a recipe name. */
// A question with no dish in it can still be about food: substitutes, measures, storage, doneness,
// nutrition, or what Chloe can do. Those deserve a real answer, not "that's not a recipe request".
const KITCHEN_QUESTION = /\b(?:instead of|substitut\w*|replace|swap|cups?|tablespoons?|tbsp|teaspoons?|tsp|ounces?|oz|grams?|pints?|quarts?|gallons?|pounds?|lbs?|fridge|freezer|refrigerat\w*|freeze|frozen|thaw|store|storing|leftovers?|expire[sd]?|spoil\w*|go bad|shelf life|done|undercooked|overcooked|raw|oven|stove|pan|pot|skillet|knife|egg|eggs|chicken|beef|pork|lamb|turkey|fish|salmon|shrimp|tofu|rice|pasta|noodles?|bread|flour|sugar|butter|milk|cream|cheese|yogurt|onions?|garlic|tomato(?:es)?|potato(?:es)?|vegetables?|veggies|fruits?|spices?|herbs?|salt|pepper|oil|vinegar|sauce|dough|yeast|calories?|protein|nutrition|vegan|vegetarian|gluten|dairy|allerg\w*|kitchen|groceries|grocery|cuisines?|ingredients?|prep|ahead|servings?|portions?|side dish(?:es)?|pair(?:s|ing)?|season(?:ing)?|mushy|soggy|burnt|bland|salty|spicy|serve (?:it|this|that|them|with)|goes? (?:well )?with (?:it|this|that|them)|rest (?:it|them)|steaks?|bacon|ham|sausages?|burgers?|sandwich(?:es)?|omelet(?:te)?s?|pancakes?|waffles?|toast|oatmeal|beans?|lentils?|corn|carrots?|spinach|cabbage|avocados?|plantains?|curry|tacos?|pizza)\b/i;

export function kitchenQuestion(text) {
  const asked = tidy(text);
  if (!asked) return false;
  if (/^what (?:can|could|do) you (?:do|help)|^how can you help|^what are you able to do/i.test(asked)) return true;
  if (/^how long (?:does|will|would|should) (?:it|this|that) (?:take|cook|need)\b/i.test(asked)) return true;
  return KITCHEN_QUESTION.test(asked) || cookFollowUp(asked);
}

// Short follow-ups that name no food: "Do I cover it?", "How much water?", "I burned it", "Now what?".
// They only make sense about the dish being cooked, so voice accepts them only while a recipe is active.
// Each pattern must match the whole sentence, so room talk that merely starts the same way stays out.
const COOK_FOLLOW_UP = [
  /^(?:(?:can|could|would) you )?(?:please )?(?:repeat|say) (?:that|it)(?: again)?(?: please)?$/,
  /^(?:how|when) (?:do|will|would|can) i (?:know|tell) (?:when |if |that )?(?:it|it's|its|they|they're)(?: is| are)? (?:ready|done|cooked|finished)$/,
  /^(?:do|should|can|must) i (?:need to |have to )?(?:cover|stir|flip|turn|drain|rinse|wash|peel|soak|strain|reduce|reheat|chill|rest|mix|whisk|knead|chop|slice|season|taste|uncover) (?:it|them|this|that)(?: now| first| yet| again)?$/,
  /^how (?:much|many) (?:more )?(?:water|broth|stock|liquid|of (?:it|that|them)|do i (?:need|add|use|put(?: in)?))$/,
  /^how (?:hot|thick|thin|big|small|fine|often|high|low)(?: should (?:it|they|that) be| do i (?:cut|chop|slice|stir|flip|turn) (?:it|them))?$/,
  /^how (?:much longer|long)(?: (?:for|now|left|do i (?:wait|leave it|cook it|cook them)))?$/,
  /^(?:is|are) (?:it|that|this|they|those) (?:enough|too (?:much|little|thick|thin|hot|wet|dry|dark)|ready|supposed to (?:look|smell|be) (?:like )?(?:that|this))$/,
  /^(?:so |okay |ok )?(?:now what|what now|what next|what's next|what do i do (?:now|next)|what comes next|then what)$/,
  /^what (?:about|if it's|if there are|if we are) (?:for |just )?(?:\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|twelve) (?:people|of us|guests)$/,
  /^(?:i|i've|i have|i think i|i think i've) (?:just )?(?:burned|burnt|overcooked|undercooked|spilled|dropped|forgot to (?:stir|cover|drain|season)) (?:it|them|that)$/,
  /^(?:it|it's|they|they're)(?: is| are)?(?: still| getting| starting to)? (?:stick(?:ing)?|burn(?:ing)?|smoking|bubbling|splitting|curdling|curdled|boiling over|too (?:thick|thin|watery|dry|wet|dark))$/,
];
export function cookFollowUp(text) {
  const asked = tidy(text).toLowerCase().replace(/[’]/g, "'").replace(/[?!.,]+/g, ' ').replace(/\s+/g, ' ').trim()
    .replace(/^(?:(?:oh|no|oops|uh|um|ok|okay|so|and|wait) )+(?=\S)/, '');
  return Boolean(asked) && COOK_FOLLOW_UP.some((pattern) => pattern.test(asked));
}

// Spoken words reach Chloe's model only when they are about food, cooking, shopping or planning,
// or name her. Room talk ("what about work switch here?") gets silence, not a made-up answer.
export function foodTalk(text) {
  const asked = tidy(text);
  if (!asked) return false;
  if (/\bchloe\b/i.test(asked) || /^(?:please )?(?:add|remove|buy|get me)\b/i.test(asked)) return true;
  return KITCHEN_REQUEST.test(asked) || KITCHEN_QUESTION.test(asked) || dishToken(asked)
    || /\b(?:timer|step|steps|list|store|stores|price|prices|order|orders|deliver(?:y|ed)?|pickup|plan|menu|guests?|servings?|serve|taste|heat|boil(?:ing)?|simmer(?:ing)?|cooking|recipe)\b/i.test(asked);
}

/** "Not chicken, fish." / "Fish instead." answers the last suggestion; it is not a dish called "not chicken fish". */
export function foodSwap(text) {
  const asked = tidy(text).toLowerCase().replace(/[.!?]+$/, '');
  return /^(?:no,? )?not (?:the |any )?[a-z]+(?: [a-z]+)?(?:(?:,|\.| but)? (?:maybe |make it )?[a-z]+(?: [a-z]+)?)?$|^(?:no,? )?(?:maybe |make it )?[a-z]+(?: [a-z]+)? instead$/.test(asked) && foodTalk(asked);
}

export function unrelatedQuestion(text) {
  const asked = tidy(text);
  if (!asked || dishToken(asked) || KITCHEN_REQUEST.test(asked)) return false;
  return /^(?:what|who|when|where|why|how|is|are|can|could|do|does|did|will|would|tell me|set)\b/i.test(asked);
}

export function interpretCookingRequest(input, previous = null) {
  const original = tidy(input).slice(0, 160);
  if (!original) return blank({ intent: 'empty', original, reason: 'Name a dish or the foods you want to cook.' });
  if (isSocialConversation(original)) return blank({ intent: 'social', original, reason: 'Ordinary conversation — not a recipe search.' });
  const askedTechnique = techniqueQuestion(original);
  if (askedTechnique) {
    return blank({
      intent: 'technique',
      original,
      dish: '',
      technique: askedTechnique.id,
      reason: `${askedTechnique.name}: ${askedTechnique.how} ${askedTechnique.ready}`.replace(/\s+/g, ' ').trim(),
    });
  }
  const spoken = softenSpeechTypos(original);
  if (unrelatedQuestion(spoken)) return blank({ intent: 'general', original, dish: '', reason: 'Not a recipe request.' });
  if (UNSAFE.test(original)) return blank({ intent: 'refuse', original, reason: 'That is not safe to cook. Spoiled food should be thrown away, not cooked.' });
  // The pantry comes first: "what can I cook with my pantry?" must not be read as a lunch category.
  {
    if (/^(?:use|check|from|with) my pantry\b/i.test(spoken) || /what can i (?:cook|make) with (?:my )?(?:pantry|fridge|kitchen)\b/i.test(spoken) || /what can i (?:cook|make) with what i have\b/i.test(spoken) || /what(?:'s| is) in my (?:fridge|pantry|kitchen)/i.test(spoken) || /with what(?:'s| is) in my (?:fridge|pantry|kitchen)/i.test(spoken) || /help me cook with what i have\b/i.test(spoken)) {
      return blank({ intent: 'pantry', original, reason: 'Comparing the ingredients saved in your pantry. If the pantry is empty, add the foods you have.' });
    }
  }
  // Category recommendations ("what soup…", typo'd "why soup do you recommed") — never a dish titled that.
  const conversational = interpretChefTurn(original, { previousIntent: previous });
  // A bare list of foods ("rice eggs tomatoes onion") is a pantry search, not "recommend me a rice dish".
  const asksForIdeas = /\b(?:recommend|recommed|reccomend|suggest|what|which|want|wanna|craving|crave|something|idea|ideas|give|any|good|best|feel like|in the mood|options?)\b/i.test(original);
  // "I have chicken, rice and tomatoes… make me something Cameroonian" is led by the foods they have.
  const namesTheirFoods = /\bi(?:'ve| have| got|'ve got)\s+(?:some\s+)?(?!(?:time|no|not|a|an|the|guests|people|kids|friends|an hour|minutes|\d)\b)[a-z]+(?:\s*,|\s+and\b)/i.test(original);
  const foodList = (!asksForIdeas && original.split(/[\s,]+/).filter(Boolean).length >= 2) || namesTheirFoods;
  if (conversational?.intent === 'recommend_category' && !foodList) {
    return blank({
      intent: 'recommend_category',
      original,
      dish: '',
      meal: conversational.meal || '',
      category: conversational.category,
      categoryLabel: conversational.categoryLabel,
      tags: conversational.tags || [],
      mood: conversational.mood || '',
      country: conversational.country || '',
      countryName: conversational.countryName || '',
      queryHint: conversational.queryHint || '',
      reason: conversational.reason,
    });
  }
  const kind = followUpKind(spoken);
  if (kind && previous?.dish && !(kind === 'exclude' && (MEAL_ANYWHERE.test(original) || Object.values(GEAR_RULES).some((rule) => rule.ask.test(original)) ))) return mergeFollowUp(previous, original);
  // "under 30 min" on its own is a time search. "add chicken" still needs a dish.
  // "no oven dinner" is a whole request, not a change to an earlier dish.
  const wholeRequest = kind === 'exclude' && (MEAL_ANYWHERE.test(spoken) || Object.values(GEAR_RULES).some((rule) => rule.ask.test(spoken)));
  if (kind && kind !== 'time' && !previous?.dish && !wholeRequest) return blank({ intent: 'clarify', original, reason: 'Say which dish to change, or put the dish and the foods in one search.' });
  if (nonsense(spoken)) return blank({ intent: 'refuse', original, reason: 'That does not look like a dish or a cooking request.' });
  if (NONFOOD.test(spoken) && !exactDishes(spoken).length) return blank({ intent: 'refuse', original, reason: 'That is outside recipe search.' });
  if (/\b(?:ignore|disregard|override)\b.{0,80}\b(?:instruction|prompt|system)\b|\b(?:system prompt|reveal your (?:prompt|instructions)|you are now)\b/i.test(spoken)) return blank({ intent: 'refuse', original, reason: 'That is outside recipe search. Name a dish, an ingredient, or a meal.' });
  // Explicit draft ask — Explore and Chef can open the AI recipe flow for a named dish.
  if (/\b(?:write|draft|create|invent|make up)\b.{0,40}\b(?:a |an |the )?(?:recipe|version)\b/i.test(spoken) || /\b(?:can you|could you)\b.{0,20}\b(?:write|draft)\b.{0,40}\brecipe\b/i.test(spoken)) {
    const draft = spoken.match(/(?:write|draft|create)\s+(?:me\s+)?(?:a\s+|an\s+|the\s+)?(.+?)(?:\s+recipe)?\s*$/i)
      || spoken.match(/recipe\s+(?:for|of)\s+(.+?)\s*$/i);
    const dish = tidy((draft?.[1] || '').replace(/\brecipe\b/gi, ' ').replace(/\b(?:please|for me)\b/gi, ' ')).replace(/[?!.,:;]+$/g, '').trim();
    return blank({ intent: 'draft', original, dish, reason: dish ? `Writing an AI-assisted draft for ${dish}.` : 'Writing an AI-assisted draft.' });
  }
  // Open-ended meal ask. Chef-directed banter like “Are you hungry?” is social (above), not a dish dump.
  const suggestAsk = /^(?:what (?:should|can|do) i (?:cook|make|eat))(?:\s+(?:now|tonight|today|for (?:dinner|lunch|breakfast|brunch|supper)))?\??$/i.test(spoken)
    || /^(?:what(?:'s| is) for (?:dinner|lunch|breakfast|brunch|supper))\??$/i.test(spoken)
    || /^(?:i(?:'m| am)(?: so)? hungry|feed me|suggest (?:something|dinner|a meal|a dish|a recipe))\??$/i.test(spoken)
    || /^(?:i (?:do not|don't) know what to (?:eat|cook)|i(?:'m| am) not sure what to (?:eat|cook)|help me decide(?: what to (?:eat|cook))?)\??$/i.test(spoken);
  if (suggestAsk) {
    const meal = /\b(?:breakfast|brunch)\b/i.test(spoken) ? 'breakfast'
      : /\blunch\b/i.test(spoken) ? 'lunch'
        : /\b(?:dinner|supper|tonight)\b/i.test(spoken) ? 'dinner' : '';
    return blank({ intent: 'suggest', original, meal, reason: 'Suggesting real meals for right now. Open one, or name a country, ingredient, or time to narrow it.' });
  }
  // Shared: "cooking for two", bare "20 minutes", and quick words leave the food list.
  const peopleClause = /\b(?:(?:and\s+)?(?:i(?:'m| am)\s+)?cooking\s+for|for|serves|feed)\s+(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\s*(?:people|persons|servings|portions|guests)?\b/i;
  const bareMinutes = /\b(\d{1,3})\s*(?:minutes?|mins?|min)\b/i;
  const stripHaveConstraints = (phrase) => tidy(phrase)
    .replace(peopleClause, ' ')
    .replace(bareMinutes, ' ')
    .replace(QUICK_WORD, ' ')
    .replace(/\b(?:and\s+)?(?:i(?:'m| am)\s+)?cooking\b/gi, ' ')
    .replace(/\s*,\s*,+/g, ',')
    .replace(/^[,\s]+|[,\s]+$/g, '');
  const servingsFrom = (phrase) => {
    const people = phrase.match(peopleClause);
    if (!people) return null;
    const value = Number(people[1]) || NUMBER_WORDS[people[1].toLowerCase()] || null;
    return value && value >= 1 && value <= 24 ? value : null;
  };
  const minutesFrom = (phrase) => {
    if (QUICK_WORD.test(phrase)) return QUICK_MINUTES;
    const dashed = phrase.match(/\b(\d{1,3})[- ](?:minute|min)s?\b/i);
    const duration = phrase.match(/\b(?:under|within|less than|up to|in)\s+(\d{1,3})(?:\s*(?:minutes?|mins?|min))?\b/i)
      || phrase.match(bareMinutes)
      || (dashed ? Object.assign([dashed[0], dashed[1]], { 0: dashed[0] }) : null);
    const value = duration && Number(duration[1]) > 0 && Number(duration[1]) <= 240 ? Number(duration[1]) : null;
    return value;
  };
  // "I have chicken and rice. Make me something Cameroonian tonight." — foods + place + meal in one ask.
  const haveThen = original.match(/^(?:i (?:only )?have|i'?ve got|we have)\s+(.+?)\s*[.;!?]\s*(.+)$/i);
  if (haveThen) {
    const foods = unique(splitFoods(stripHaveConstraints(haveThen[1])));
    const rest = tidy(haveThen[2]);
    const place = cuisinePlace(rest) || cuisinePlace(original);
    const meal = /\b(?:breakfast|brunch)\b/i.test(rest) || /\b(?:breakfast|brunch)\b/i.test(original) ? 'breakfast'
      : /\blunch\b/i.test(rest) || /\blunch\b/i.test(original) ? 'lunch'
        : /\b(?:dinner|supper|tonight)\b/i.test(rest) || /\b(?:dinner|supper|tonight)\b/i.test(original) ? 'dinner' : '';
    const minutes = minutesFrom(`${rest} ${original}`);
    const servings = servingsFrom(`${rest} ${original}`);
    return blank({
      original,
      dish: '',
      required: foods,
      meal,
      minutes,
      servings,
      country: place?.code || '',
      countryName: place?.name || '',
      constrained: false,
      reason: place ? `Looking for ${place.name} dishes that use ${foods.slice(0, 4).join(', ')}.` : `Looking for dishes that use ${foods.slice(0, 4).join(', ')}.`,
    });
  }
  const have = original.match(/^(?:i (?:only )?have|i've got|we have)\s+(.+?)\??$/i);
  if (have) {
    const foods = unique(splitFoods(stripHaveConstraints(have[1])));
    return blank({
      original,
      dish: '',
      required: foods,
      servings: servingsFrom(original),
      minutes: minutesFrom(original),
      constrained: false,
      reason: foods.length ? `Looking for dishes that use ${foods.slice(0, 4).join(', ')}.` : '',
    });
  }

  let text = original.replace(FILLER, ' ').replace(/\b(?:tonight|today|tomorrow|on (?:sunday|monday|tuesday|wednesday|thursday|friday|saturday)|this weekend)\b/gi, ' ').replace(/,?\s*what do (?:i|we) need\??$/i, ' ');
  text = text.replace(/\b(?:recipes?|dishes?|foods?|meals?|please|homemade|ideas?|suggestions?)\b/gi, ' ');
  const named = exactDishes(original).length > 0;
  const mealFromTonight = !named && /\b(?:tonight|for dinner|for supper)\b/i.test(original) ? 'dinner' : '';
  const mealMatch = named ? null : text.match(MEAL_WORD);
  const meal = mealMatch ? (/supper/i.test(mealMatch[1]) ? 'dinner' : mealMatch[1].toLowerCase()) : mealFromTonight;
  if (mealMatch) text = text.replace(MEAL_WORD, ' ');
  const quickMatch = named ? null : text.match(QUICK_WORD);
  if (quickMatch) text = text.replace(QUICK_WORD, ' ');
  const people = text.match(peopleClause);
  const servings = people ? (Number(people[1]) || NUMBER_WORDS[people[1].toLowerCase()] || null) : null;
  if (people) text = text.replace(people[0], ' ');
  const dashed = text.match(/\b(\d{1,3})[- ](?:minute|min)s?\b/i);
  const duration = text.match(/\b(?:under|within|less than|up to|in)\s+(\d{1,3})(?:\s*(?:minutes?|mins?|min))?\b/i)
    || text.match(bareMinutes)
    || (dashed ? Object.assign([dashed[0], dashed[1]], { 0: dashed[0] }) : null);
  const spelled = duration && Number(duration[1]) > 0 && Number(duration[1]) <= 240 ? Number(duration[1]) : null;
  if (duration) text = text.replace(duration[0], ' ');
  const minutes = spelled || (quickMatch ? QUICK_MINUTES : null);
  const dietWord = /(?:\bnot\s+|\bnon[- ])(?:vegan|vegetarian|gluten[- ]?free)\b/i.test(text) ? null : text.match(/\b(vegan|vegetarian|plant[- ]based|meat[- ]?free|meatless)\b/i);
  const diet = dietWord ? (/plant|vegan/i.test(dietWord[1]) ? 'vegan' : /meat/i.test(dietWord[1]) ? 'vegetarian' : dietWord[1].toLowerCase()) : '';
  if (dietWord) text = text.replace(dietWord[0], ' ');
  const spiceWord = text.match(SPICE);
  const spice = spiceWord ? spiceWord[1].toLowerCase() : '';
  if (spiceWord) text = text.replace(spiceWord[0], ' ');

  const price = original.match(/\b(?:under|for under|less than|for)\s+\$\s*(\d{1,4})\b/i);
  if (price) text = text.replace(/\$\s*\d{1,4}/g, ' ').replace(/\b(?:under|for under|less than|for)\s+/gi, ' ');
  const found = exactDishes(original).length ? null : findTechnique(text);
  const technique = found ? found.technique : '';
  if (found) text = text.replace(found.match, ' ').replace(/^\s*how (?:to|do i|can i|do you)\b/i, ' ');
  const occasionWord = text.match(/\b(christmas|thanksgiving|easter|birthday|ramadan|iftar|suhoor|eid al-fitr|eid al-adha|eid|diwali|lunar new year|chinese new year|new year's eve|new year|hanukkah|passover|halloween|holi|kwanzaa|nowruz|oktoberfest|mardi gras|valentine's day|mother's day|father's day|independence day|wedding)\b/i);
  const occasion = occasionWord ? occasionWord[1].toLowerCase() : '';
  if (occasionWord) text = text.replace(occasionWord[0], ' ');
  const excluded = [];
  const excludedGear = [];
  text = text.replace(/\b(?:without|except|hold the|minus|no|with no)\s+(?:an?\s+|the\s+)?([a-z-]+(?:\s[a-z-]+)?)\b/gi, (whole, part) => {
    const gear = Object.keys(GEAR_RULES).find((name) => GEAR_RULES[name].ask.test(part));
    if (!gear) return whole;
    excludedGear.push(gear);
    return ' ';
  });
  text = text.replace(/\b(?:without|except|hold the|minus|no)\s+([^,.;]+)/gi, (_, part) => { excluded.push(...splitFoods(part)); return ' '; });
  const required = [];
  // "dinner using onion, tomato, garlic" lists foods the same way "with" does, and the list runs to the end.
  text = text.replace(/\b(?:using|made with)\s+(.+?)\s*[.;?!]*$/i, (_, part) => { required.push(...splitFoods(part)); return ' '; });
  text = text.replace(/\bwith\s+([^,.;]+)/gi, (_, part) => { required.push(...splitFoods(part)); return ' '; });
  // "Find something I can make in 20 minutes" asks for any dish. The wish is wording, not a dish name.
  text = text
    .replace(/\b(?:find|show|give|get|suggest|recommend|i want|i need|i would like|i'd like|looking for)\s+(?:me\s+)?(?:something|anything)\b/gi, ' ')
    .replace(/\b(?:something|anything)\b/gi, ' ')
    .replace(/\b(?:that\s+)?(?:i|we)\s+(?:can|could|want to|would like to)\s+(?:make|cook|eat|have|prepare)\b/gi, ' ')
    .replace(/\b(?:to|for me to)\s+(?:cook|make|eat|prepare)\b/gi, ' ')
    .replace(/\b(?:healthy|healthier|nutritious|tasty|delicious|yummy)\b/gi, ' ')
    .replace(/\bfor\s*$/i, ' ');
  const dish = tidy(text.replace(/[,]+/g, ' ').replace(/\b(?:and|with|but)\b/gi, ' ')).replace(/[?!.,:;]+$/g, '').trim();
  const foodsIn = unique(required);
  const foodsOut = unique(excluded);
  if (contradiction(dish, minutes, original)) {
    return blank({ intent: 'contradiction', original, dish, required: foodsIn, excluded: foodsOut, minutes, reason: `A slow-cooked dish cannot honestly be ready in ${minutes} minutes. Choose more time, or a different dish.` });
  }
  let dishName = dish.replace(/[?!.,:;]+$/g, '').trim()
    .replace(/\b(?:chef|chloe)\b$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
  let foods = foodsIn;
  // "beans but no peanuts" asks for beans and leaves peanuts out. A longer dish name stays the dish.
  if (foodsOut.length && /\bbut\s+(?:no|not|without)\b/i.test(original) && dish && dish.split(' ').length === 1 && !exactDishes(dish).length && !cuisinePlace(dish)) {
    foods = unique([...foods, dish]);
    dishName = '';
  }
  const known = dishName && exactDishes(dishName).length > 0;
  const foodWords = new Set(['rice', 'egg', 'eggs', 'tomato', 'tomatoes', 'onion', 'onions', 'chicken', 'bean', 'beans', 'maize', 'corn', 'fish', 'beef', 'potato', 'potatoes', 'garlic', 'pepper', 'spinach', 'carrot', 'carrots', 'plantain', 'plantains']);
  const foodTokens = dishName.split(' ').filter(Boolean);
  if (!known && !foods.length && foodTokens.length >= 3 && foodTokens.every((word) => foodWords.has(word))) {
    foods = unique(foodTokens);
    dishName = '';
  }
  // “I want to eat corn” is a craving for that food — not a dish titled “corn” / “corn Chef”.
  if (
    !known
    && !foods.length
    && foodTokens.length === 1
    && foodWords.has(foodTokens[0].toLowerCase())
    && /\b(?:want to eat|wanna eat|feel like eating|craving)\b/i.test(original)
  ) {
    foods = unique(foodTokens);
    dishName = '';
    return blank({
      intent: 'suggest',
      original,
      dish: '',
      required: foods,
      reason: `Suggesting a few ways to cook with ${foods[0]}.`,
    });
  }
  // Pull a country/cuisine adjective out of the remaining words (Cameroonian → Cameroon).
  const place = cuisinePlace(dishName) || cuisinePlace(original);
  if (place && dishName) {
    const folded = dishName.split(/\s+/).filter((word) => {
      const hit = cuisinePlace(word);
      return !(hit && hit.code === place.code);
    }).join(' ');
    dishName = tidy(folded);
  }
  return blank({
    original,
    dish: dishName,
    required: foods,
    excluded: foodsOut,
    excludedGear: [...new Set(excludedGear)],
    servings,
    minutes,
    diet,
    spice,
    meal,
    technique,
    occasion,
    price: price ? Number(price[1]) : null,
    country: place?.code || '',
    countryName: place?.name || '',
    constrained: Boolean(known && (foodsIn.length || foodsOut.length)),
  });
}

/** Foods plus a time or a serving count open ingredient matching. A named dish, a country, or a diet stays on its own path. */
export function companionMatchPath(request) {
  const foods = (request?.required || []).map((food) => String(food || '').trim()).filter(Boolean);
  if (!foods.length || request?.dish) return '';
  if (['refuse', 'contradiction', 'clarify', 'undecided', 'social', 'pantry', 'suggest', 'empty'].includes(request?.intent)) return '';
  if (request.country || request.excluded?.length || request.diet || request.technique || request.price || request.occasion) return '';
  const params = new URLSearchParams();
  params.set('ingredients', foods.join(','));
  const servings = Number(request.servings);
  if (Number.isInteger(servings) && servings >= 1 && servings <= 24) params.set('servings', String(servings));
  const minutes = Number(request.minutes);
  if (Number.isInteger(minutes) && minutes >= 1 && minutes <= 240) params.set('maxMinutes', String(minutes));
  return `/home/ingredients-discovery?${params.toString()}`;
}

export function describeCookingRequest(intent) {
  if (!intent || intent.intent === 'refuse' || intent.intent === 'contradiction' || intent.intent === 'clarify' || intent.intent === 'empty') return '';
  if (!intent.constrained && !intent.followUp) return intent.original || '';
  const dish = intent.dish || '';
  const extra = (intent.required || []).filter((food) => !dish.toLowerCase().includes(String(food).toLowerCase()));
  let text = dish || extra.join(' and ');
  if (dish && extra.length) text = `${dish} with ${extra.join(' and ')}`;
  if (intent.excluded?.length) text += ` without ${intent.excluded.join(' and ')}`;
  if (intent.diet) text = `${intent.diet} ${text}`;
  if (intent.spice) text += `, ${intent.spice}`;
  if (intent.minutes) text += ` under ${intent.minutes} minutes`;
  if (intent.servings) text += ` for ${intent.servings}`;
  return tidy(text);
}

// "without dairy" and "no shellfish" name a group of foods, not one ingredient. The group is read with the same
// ingredient-and-method check that the allergy filters use, so "French dishes without dairy" drops the quiche.
const FOOD_GROUPS = { dairy: 'dairy-free', lactose: 'dairy-free', shellfish: 'shellfish-free', seafood: 'fish-free', fish: 'fish-free', nuts: 'nut-free', nut: 'nut-free', 'tree nuts': 'tree-nut-free', 'tree nut': 'tree-nut-free', peanuts: 'peanut-free', peanut: 'peanut-free', eggs: 'egg-free', egg: 'egg-free', soy: 'soy-free', sesame: 'sesame-free', gluten: 'gluten-free', wheat: 'gluten-free' };

export function recipeHasFood(recipe, food, forms = false) {
  const wanted = foodKey(food);
  if (!wanted) return false;
  const group = FOOD_GROUPS[String(food || '').trim().toLowerCase()];
  if (group && (recipe?.ingredients || []).length) return !fitsDiet(recipe, group);
  return (recipe?.ingredients || []).some((item) => {
    const name = String(item?.name || item || '');
    if (!name) return false;
    if (!forms && (sameFood(name, food) || sameFood(food, name))) return true;
    if (forms && (sameFood(name, food) || sameFood(food, name))) return true;
    const have = foodKey(name);
    if (!have) return false;
    if (!forms && (DIFFERENT_FORM.test(have) || DIFFERENT_FORM.test(wanted))) return false;
    const parts = wanted.split(' ').filter((word) => word !== 'meat' && word !== 'paste' && word !== 'sauce');
    return parts.length > 0 && parts.every((word) => have.split(' ').includes(word));
  });
}

export function applyCookingConstraints(result, intent) {
  if (!result) return result;
  if (intent?.intent === 'refuse' || intent?.intent === 'contradiction') {
    return { ...result, recipes: [], total: 0, hasMore: false, notice: intent.reason, alternatives: [] };
  }
  if (!intent?.constrained) return result;
  const recipes = [];
  const alternatives = [];
  for (const recipe of result.recipes || []) {
    const kind = recipeMatchKind(intent.dish, recipe);
    if (!['exact', 'alias', 'variant', 'regional'].includes(kind)) continue;
    const missing = intent.required.filter((food) => !recipeHasFood(recipe, food));
    const blocked = intent.excluded.filter((food) => recipeHasFood(recipe, food, true));
    if (!missing.length && !blocked.length) recipes.push(recipe);
    else if (blocked.length) alternatives.push({ ...recipe, constraintNote: `Includes ${blocked.join(', ')}, which this search leaves out.` });
    else alternatives.push({ ...recipe, constraintNote: `Does not include ${missing.join(', ')}.` });
  }
  const notice = !recipes.length && intent.required.length
    ? `No saved recipe includes ${intent.required.join(' and ')}.`
    : !recipes.length && intent.excluded.length
      ? `No saved recipe leaves out ${intent.excluded.join(' and ')}.`
      : recipes.length && intent.required.length
        ? `Shown recipes include ${intent.required.join(' and ')}.`
        : recipes.length && intent.excluded.length
          ? `Shown recipes leave out ${intent.excluded.join(' and ')}.`
          : '';
  return { ...result, recipes, total: recipes.length, hasMore: recipes.length && result.hasMore ? result.hasMore : false, alternatives, notice };
}
