import { normalizeSearch } from './search-suggestions.js';
import { classifications } from './catalog-model.js';
import { REQUEST_WORDS, countryByCode, cuisinePlace, discover, dishKnowledge, dishRecords, knownDishNames, matchCountry, relatedDishes } from './world.js';
import { interpretPlaceQuery, interpretRegionQuery, bareFoodWord, placeWordIsFood } from './food-discovery.js';
import { countryOf, spreadCuisines } from './cuisine.js';
import { matchesRecipeSource } from './recipe-provenance.js';
import { canonicalAvoid, canonicalDiet, filtersActive, fitsDiet, fitsFilters, fitsTime, listOf, recipeFilters } from './recipe-filters.js';
import { exactDishes, guardSearchResult } from './dish-identity.js';
import { TECHNIQUE_WORDS, stripRequestShell, applyCookingConstraints, interpretCookingRequest, parseEquipmentFilters, recipeHasFood, recipeNeedsGear, stripGear, stripTechnique } from './cooking-intent.js';
import { buildSearchPlan } from './search-plan.js';
import { thanksgivingInspiration } from './holiday-inspiration.js';
import { stemWord } from './word-stem.js';

const DRAFT_SKIP = new Set(['thanksgiving', 'christmas', 'easter', 'holiday', 'holidays', 'dishes', 'recipes', 'menu', 'menus', 'food', 'foods']);

// A saved draft stays findable. "thanksgiving persimmon salad" still matches the salad that was written earlier.
const PLAIN_METHODS = new Set(['roast', 'roasted', 'grilled', 'baked', 'fried', 'boiled', 'steamed', 'smoked', 'braised', 'stewed', 'poached', 'seared', 'whole']);

export function titlesMatchingDishWords(query, recipes = []) {
  const keepWords = String(query || '').toLowerCase().split(/[^a-z0-9]+/).filter((word) => word.length > 3 && !DRAFT_SKIP.has(word));
  return recipes.filter((recipe) => keepWords.length && keepWords.every((word) => String(recipe?.title || '').toLowerCase().includes(word)));
}

// Every search folds the same few thousand names and ingredients. Short texts are remembered; the oldest go first.
const remembered = (work, most = 20000) => {
  const seen = new Map();
  return (value) => {
    const text = String(value || '');
    if (text.length > 160) return work(text);
    let result = seen.get(text);
    if (result === undefined) {
      result = work(text);
      if (seen.size >= most) seen.delete(seen.keys().next().value);
      seen.set(text, result);
    }
    return result;
  };
};
export const foldSearch = remembered((value) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim());

const stem = stemWord;
const words = remembered((value) => Object.freeze(foldSearch(value).split(' ').filter(Boolean).map(stem)));
// The searchable text of one recipe object. A changed recipe is a new object, so it is read again.
const recipeText = new WeakMap();
const readOf = (recipe) => {
  let read = recipeText.get(recipe);
  if (!read) recipeText.set(recipe, read = {});
  return read;
};
// Alternate names for the same food. They widen a match; they do not invent a recipe.
const SAME_FOOD = [['eggplant', 'aubergine'], ['cilantro', 'coriander'], ['zucchini', 'courgette'], ['shrimp', 'prawn'], ['chickpea', 'garbanzo'], ['okra', 'okro']];
const sameFood = (token) => SAME_FOOD.find((group) => group.includes(token)) || [token];
export const sameFoodGroup = (token) => [...sameFood(String(token || '').toLowerCase())];
// A chutney, a pie, or a gravy is not the dinner. Savory pies stay meals.
// Spoken occasion words mapped to the collection names recipes are tagged with.
const OCCASION_TAGS = {
  birthday: ['birthday', 'birthdays'], wedding: ['wedding', 'weddings'],
  'chinese new year': ['lunar new year'], 'lunar new year': ['lunar new year'],
  "new year's eve": ["new year's"], 'new year': ["new year's"],
  'eid al-fitr': ['eid'], 'eid al-adha': ['eid'], 'independence day': ['fourth of july'],
};
function occasionLabel(word) {
  const name = (OCCASION_TAGS[String(word).toLowerCase()] || [String(word)])[0];
  return name.replace(/(^|\s)\S/g, (letter) => letter.toUpperCase());
}
export function recipesForOccasion(recipes, word) {
  const want = String(word || '').toLowerCase();
  const names = OCCASION_TAGS[want] || [want];
  return recipes.filter((recipe) => (recipe.tags || []).some((tag) => {
    const text = String(tag).toLowerCase();
    return text.startsWith('occasion:') && names.includes(text.slice('occasion:'.length).trim());
  }));
}

export function isSideOrSweet(title) {
  const name = String(title || '');
  if (/\b(?:macaroni|pot|shepherd(?:'s)?|cottage)\s+pie\b/i.test(name)) return false;
  if (/\b(?:butter chicken|peanut butter|spring\s+rolls?)\b/i.test(name)) return false;
  if (/\b(?:honey|maple|compound|herb)\s+butter\b/i.test(name)) return true;
  return /\b(?:chutney|relish|gravy|sauce|jam|jelly|compote|frosting|glaze|syrup|baklava|ladoos?|laddus?|beignets?|brownies?|fudge|brittle|cookies?|scones?|muffins?|doughnuts?|donuts?|macarons?|meringue|gelato|sorbet|cheesecake|tiramisu|truffles?|candy|puddings?|cakes?|pies?|tarts?|custards?|applesauce|salsa|crisps?|cobblers?|crumbles?|buns?|rolls?|biscuits?|breads?|cornbread|focaccia|ciders?|lattes?|teas?|lemonades?|punch|eggnog|shortcakes?|kheer|khurma|jamuns?|sufganiyot|charoset|coquito|bagna\s+cauda|fondues?|dips?|bars?|carpaccios?|fries|fritters?)\b/i.test(name);
}

// Dinner/lunch/breakfast browse means a plate for that meal — not fritters, salads, dips, or sweets
// that were also tagged lunch/dinner in bulk country fills.
const MEAL_SIDE_TAGS = new Set(['appetizer', 'salad', 'dip', 'snack', 'side', 'dessert', 'drink', 'fry']);
const MEAL_SIDE_COURSES = new Set(['side', 'appetizer', 'dessert', 'drink', 'snack', 'condiment']);

export function isMealSide(recipe, meal = '') {
  if (!recipe) return false;
  // A salad is a whole lunch for many people (chickpea salad, Greek salad), so it is not a side at lunch.
  const tagsAll = (recipe.tags || []).map((tag) => String(tag).toLowerCase());
  if (meal === 'lunch' && !isSideOrSweet(recipe.title) && (tagsAll.includes('salad') || /\bsalad\b/i.test(recipe.title || '')) && !['dessert', 'drink', 'condiment'].includes(String(recipe.course || '').toLowerCase())) return false;
  if (meal === 'breakfast' && /^bf-/.test(String(recipe.id || '')) && String(recipe.course || '').toLowerCase() === 'main') return false;
  if (isSideOrSweet(recipe.title)) return true;
  const course = String(recipe.course || '').toLowerCase();
  if (MEAL_SIDE_COURSES.has(course)) return true;
  if (course === 'main') return false;
  const tags = (recipe.tags || []).map((tag) => String(tag).toLowerCase());
  return tags.some((tag) => MEAL_SIDE_TAGS.has(tag) || /\bside(?:\s+dish)?\b/.test(tag));
}
const tokenHits = (token, text) => text.some((word) => word === token || (token.length >= 3 && word.startsWith(token) && word.length > token.length && !cuisinePlace(word))) || sameFood(token).some((name) => name !== token && text.includes(name));
const STYLE_WORDS = new Set(['miso', 'shoyu', 'shio', 'tonkotsu']);
function styleWordsFit(tokens, recipe) {
  const styleText = new Set(foldSearch([recipe?.title, ...(recipe?.aliases || []), ...(recipe?.tags || [])].join(' ')).split(' ').filter(Boolean));
  return tokens.filter((token) => STYLE_WORDS.has(token)).every((word) => styleText.has(word));
}

export function searchEditDistance(a, b) {
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  let older;
  for (let i = 0; i < a.length; i += 1) {
    const next = [i + 1];
    for (let j = 0; j < b.length; j += 1) {
      let cost = Math.min(next[j] + 1, previous[j + 1] + 1, previous[j] + (a[i] === b[j] ? 0 : 1));
      if (i > 0 && j > 0 && a[i] === b[j - 1] && a[i - 1] === b[j]) cost = Math.min(cost, older[j - 1] + 1);
      next.push(cost);
    }
    older = previous;
    previous = next;
  }
  return previous[b.length];
}

// One changed letter is a misspelling. Two changes count only when the words still start the same way,
// so "mofongo" is not treated as "mbongo".
function spellingMatch(asked, known) {
  if (!asked || !known || asked === known || asked.length < 4) return false;
  const limit = asked.length >= 7 ? 2 : 1;
  const gap = searchEditDistance(asked, known);
  if (gap < 1 || gap > limit) return false;
  if (gap === 1) return true;
  let shared = 0;
  while (shared < asked.length && shared < known.length && asked[shared] === known[shared]) shared += 1;
  return shared >= 2;
}

// A misspelling of the whole name: "jellof" for Jollof, "egussi" for Egusi. Sharing one word
// ("chicken korma" and "Chicken Tagine") is not a misspelling.
// Prefer human community recipes over AI drafts of the same regional dish.
export function preferHumanRecipeMatches(recipes) {
  const byDish = new Map();
  recipes.forEach((recipe, index) => {
    const title = foldSearch(recipe.title);
    const region = foldSearch(recipe.cuisine || recipe.country);
    if (!title || !region) return;
    const key = title + ':' + region;
    if (!byDish.has(key)) byDish.set(key, []);
    byDish.get(key).push(index);
  });
  const ordered = [...recipes];
  for (const positions of byDish.values()) {
    const sameDish = positions.map((index) => recipes[index]);
    if (!sameDish.some((recipe) => recipe.source === 'community' && !aiRecipe(recipe)) || !sameDish.some(aiRecipe)) continue;
    const humanFirst = sameDish.filter((recipe) => !aiRecipe(recipe)).concat(sameDish.filter(aiRecipe));
    positions.forEach((position, index) => { ordered[position] = humanFirst[index]; });
  }
  return ordered;
}

function aiRecipe(recipe) {
  return recipe.source === 'generated' || recipe.aiAssisted === true;
}

export function nearSpelling(asked, name) {
  const a = foldSearch(asked), b = foldSearch(name);
  if (a.length < 4 || !b || a === b) return false;
  // Kilichi is not a misspelling of kimchi, and soya is not suya.
  if (exactDishes(asked).length) return false;
  if (spellingMatch(a, b)) return true;
  // "jellof" is one letter from the word "jollof" in "Jollof rice". An exact word is a different search.
  return b.split(' ').some((word) => word.length >= 5 && word !== a && spellingMatch(a, word));
}

const REGION_WORDS = { african: 'Africa', european: 'Europe', asian: 'Asia' };

// Corrects each misspelled word against the names the catalog uses: "jellof roce" becomes "jollof rice",
// "eupropen" becomes "europe". A word already in the catalog is never changed. Returns '' when nothing changed.
function searchVocabulary(recipes) {
  const vocabulary = new Set(Object.keys(REGION_WORDS));
  for (const recipe of recipes) {
    if (recipe.source === 'generated' || recipe.aiAssisted) continue;
    const labels = Object.values(classifications(recipe)).flat();
    for (const text of [recipe.title, recipe.cuisine, ...labels, ...(dishKnowledge(recipe.id)?.names || []), ...(recipe.aliases || []), ...(recipe.ingredients || []).map((item) => item.name)]) {
      for (const word of foldSearch(text).split(' ')) if (word.length >= 3) vocabulary.add(word);
    }
  }
  for (const name of knownDishNames()) {
    for (const word of foldSearch(name).split(' ')) if (word.length >= 4) vocabulary.add(word);
  }
  return vocabulary;
}

export function correctQuery(query, recipes = []) {
  const typed = foldSearch(query).split(' ').filter(Boolean);
  if (!typed.length || /\b(?:not|without)\b|\bnon[- ]/i.test(String(query || ''))) return '';
  if (exactDishes(query).length) return '';
  const vocabulary = searchVocabulary(recipes);
  const words = [...vocabulary];
  let changed = false;
  const fixed = typed.map((word) => {
    if (word.length < 4 || REQUEST_WORDS.has(word) || exactDishes(word).length || vocabulary.has(word) || vocabulary.has(stem(word)) || words.some((known) => known.startsWith(word))) return word;
    const limit = word.length >= 7 ? 2 : 1;
    let best = '', bestDistance = Infinity;
    for (const known of words) {
      if (Math.abs(known.length - word.length) > limit || !spellingMatch(word, known)) continue;
      const d = searchEditDistance(word, known);
      if (d < bestDistance || (d === bestDistance && known < best)) { best = known; bestDistance = d; }
    }
    if (!best) return word;
    changed = true;
    return best;
  });
  return changed ? fixed.join(' ') : '';
}

// Edit distance where swapping two neighbouring letters counts once ("bakalva"), stopping early past `limit`.
function typoDistance(a, b, limit) {
  if (Math.abs(a.length - b.length) > limit) return limit + 1;
  const rows = [];
  for (let i = 0; i <= a.length; i += 1) { rows.push(new Array(b.length + 1).fill(0)); rows[i][0] = i; }
  for (let j = 0; j <= b.length; j += 1) rows[0][j] = j;
  for (let i = 1; i <= a.length; i += 1) for (let j = 1; j <= b.length; j += 1) {
    const cost = a[i - 1] === b[j - 1] ? 0 : 1;
    rows[i][j] = Math.min(rows[i - 1][j] + 1, rows[i][j - 1] + 1, rows[i - 1][j - 1] + cost);
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) rows[i][j] = Math.min(rows[i][j], rows[i - 2][j - 2] + 1);
  }
  return rows[a.length][b.length];
}

// A misspelled dish name, matched against whole recipe names. Every word typed must be a word of one name, spelled right or within a
// small, length-based number of typos, so "frech onion soup" is French Onion Soup and "tacos" alone never explains "cripy fish tacos".
// Returns the one clearly best recipe, or an empty list when two different dishes are equally close. It never guesses between dishes.
export function fuzzyNamedRecipes(query, recipes = []) {
  return fuzzyNamedMatch(query, recipes).recipes;
}

// The same match, with the spelling it corrected to ("shakshouka" becomes "shakshuka"), so the dish-identity gate sees what was meant.
export function fuzzyNamedMatch(query, recipes = []) {
  const none = { recipes: [], corrected: '' };
  const FILL = new Set(['with', 'and', 'the', 'for', 'from', 'recipe', 'recipes']);
  const typed = foldSearch(query).split(' ').filter((word) => word.length >= 3 && !FILL.has(word));
  if (!typed.length || /\b(?:not|without)\b|\bnon[- ]/i.test(String(query || ''))) return none;
  const scored = [];
  for (const recipe of recipes) {
    let best = null;
    for (const name of [recipe.title, ...(recipe.aliases || [])]) {
      const nameWords = foldSearch(String(name).replace(/\([^)]*\)/g, ' ')).split(' ').filter(Boolean);
      let typos = 0;
      const fixedWords = [];
      const fits = typed.every((word) => {
        // Short words are never bent: "koko" is a different dish from "koki".
        const allowed = word.length >= 8 ? 2 : word.length >= 5 ? 1 : 0;
        let nearest = Infinity;
        let nearestWord = word;
        for (const known of nameWords) {
          const distance = known === word || stem(known) === stem(word) ? 0 : typoDistance(word, known, allowed);
          if (distance < nearest) { nearest = distance; nearestWord = known; }
        }
        typos += nearest;
        fixedWords.push(nearest === 0 ? word : nearestWord);
        return nearest <= allowed;
      });
      if (!fits || typos === 0) continue;
      const score = typos * 10 + Math.max(0, nameWords.length - typed.length);
      if (!best || score < best.score) best = { recipe, score, corrected: fixedWords.join(' ') };
    }
    if (best) scored.push(best);
  }
  scored.sort((a, b) => a.score - b.score);
  if (!scored.length) return none;
  const top = scored.filter((item) => item.score === scored[0].score);
  const dishes = new Set(top.map((item) => foldSearch(item.recipe.title)));
  return dishes.size === 1 ? { recipes: top.map((item) => item.recipe), corrected: top[0].corrected } : none;
}

// Says what the cook is actually looking at. A near spelling is that dish.
// A recipe is an ingredient mention only when the typed words are in the ingredients or description and not in the name.
// `total` is the count across every page. The list on screen is only one page of it, so a count never comes from the list alone.
export function searchResultLine(query, recipes = [], total = 0) {
  const asked = String(query || '').trim();
  const folded = foldSearch(asked);
  const list = (recipes || []).filter((recipe) => recipe?.title);
  const count = Math.max(list.length, Number(total) || 0);
  if (!folded || !list.length) return '';
  const named = [];
  const spelled = [];
  const mentioned = [];
  for (const recipe of list) {
    const names = [recipe.title, ...(recipe.aliases || [])].map((name) => foldSearch(name)).filter(Boolean);
    const text = foldSearch([recipe.description, ...(recipe.ingredients || []).map((item) => item?.name || item)].join(' '));
    if (names.some((name) => name === folded || name.includes(folded))) named.push(recipe);
    else if (names.some((name) => nearSpelling(asked, name))) spelled.push(recipe);
    else if (folded.split(' ').filter((word) => word.length > 2).every((word) => text.includes(word))) mentioned.push(recipe);
  }
  if (spelled.length && spelled.length === list.length) {
    return spelled.length === 1 ? `Showing ${spelled[0].title} for “${asked}”.` : `Showing ${spelled.length} recipes for “${asked}”.`;
  }
  if (named.length === list.length) return `${count} ${count === 1 ? 'recipe matches' : 'recipes match'} “${asked}”.`;
  if (mentioned.length === list.length) {
    return `${count} ${count === 1 ? 'recipe mentions' : 'recipes mention'} “${asked}” in the ingredients or description.`;
  }
  if (named.length && mentioned.length && named.length + mentioned.length === list.length) {
    return `${named.length} ${named.length === 1 ? 'recipe is' : 'recipes are'} named “${asked}”. ${mentioned.length} more ${mentioned.length === 1 ? 'mentions that word' : 'mention that word'} in the ingredients or description.`;
  }
  const lead = spelled[0]?.title || named[0]?.title;
  return lead ? `Showing ${lead} for “${asked}”.` : `${count} ${count === 1 ? 'recipe matches' : 'recipes match'} “${asked}”.`;
}

// Diet words the search understands. Allergen limits ("nut free", "dairy-free") are checked against the written ingredients.
const DIET_WORD = /\b(?:vegan|vegetarian|plant[- ]based|meat[- ]?free|meatless|(?:coeliac|celiac)(?:[- ](?:friendly|safe))?|pescatarian|gluten[- ]?free|(?:peanut|tree[- ]?nut|nut|dairy|lactose|egg|shellfish|fish|soy|sesame)[- ]?free)\b/gi;

function dietAlias(word) {
  const w = String(word).toLowerCase();
  if (/^plant[- ]based$/.test(w)) return 'vegan';
  if (/^meat[- ]?free$|^meatless$/.test(w)) return 'vegetarian';
  if (/^(?:coeliac|celiac)/.test(w)) return 'gluten-free';
  return w.replace(/glutenfree/i, 'gluten-free').replace(/tree[- ]?nut/i, 'tree-nut').replace(/([a-z])free$/i, '$1-free');
}

// Deterministic support for common cooking requests, not an unrestricted language model.
// Explicit filters win; ingredient specificity and negative terms are never discarded.
export function parseSearchIntent(options = {}) {
  const parsed = { ...options };
  let q = String(options.q || '').trim().slice(0, 120);
  // "meals" and "all meals" browse every recipe that has a recorded meal. They are not a search for the word "all".
  if (/^(?:(?:all|every|any)\s+)?meals?$/i.test(q)) {
    parsed.q = '';
    parsed.mealBrowse = 'all';
    parsed.unsupportedConstraints = [];
    return parsed;
  }
  parsed.unsupportedConstraints = /\b(?:not\s+|non[- ])(?:vegan|vegetarian|pescatarian|gluten[- ]?free|(?:peanut|tree[- ]?nut|nut|dairy|lactose|egg|shellfish|fish|soy|sesame)[- ]?free)\b/i.test(q) ? ['diet-negation'] : [];
  const mentioned = [...q.matchAll(DIET_WORD)].filter(match => !/(?:non[- ]|not\s+)$/i.test(q.slice(0,match.index))).map(match => canonicalDiet(dietAlias(match[0])));
  // `diet` can carry several preferences ("vegetarian,gluten-free"). Each one has to be met, so they all go to `diets`.
  const chosenDiets = listOf(options.diet, canonicalDiet);
  parsed.diets = listOf([...(Array.isArray(options.diets) ? options.diets : listOf(options.diets)), ...chosenDiets, ...mentioned], canonicalDiet);
  parsed.diet = chosenDiets[0] || mentioned[0] || '';
  parsed.avoid = listOf(options.avoid, canonicalAvoid);
  if(mentioned.length)q=q.replace(DIET_WORD,(word,index,source)=>/(?:non[- ]|not\s+)$/i.test(source.slice(0,index))?word:' ');
  q = q.replace(/(\d)\s*(?:muns?|minuts|mintues|minuites|mnutes)\b/gi, '$1 mins');
  const duration = q.match(/\b(?:under|within|less than|up to)\s+(\d{1,3})(?:\s*(?:minutes?|mins?|min))?\b|\bin\s+(\d{1,3})\s*(?:minutes?|mins?|min)\b/i);
  const amount = Number(duration?.[1] || duration?.[2]);
  if (duration && amount > 0 && amount <= 240) { if (!(Number(parsed.time) > 0)) parsed.time = amount; q = q.replace(duration[0], ' '); }
  // "30-minute dinner" and "quick dinner" are time limits. "Quick bread" and "fast food" are names, so they stay.
  const dashed = q.match(/\b(\d{1,3})[- ]?(?:minute|min)s?\b(?!\s*(?:or less|max))/i);
  if (dashed && !(Number(parsed.time) > 0) && Number(dashed[1]) > 0 && Number(dashed[1]) <= 240) { parsed.time = Number(dashed[1]); q = q.replace(dashed[0], ' '); }
  const quick = q.match(/\b(?:quick(?:ly)?|fast|speedy|in a (?:hurry|rush)|weeknight)\b(?!\s+(?:breads?|pickles?|pickled|oats|foods?))/i);
  if (quick && !(Number(parsed.time) > 0)) { parsed.time = 30; q = q.replace(quick[0], ' '); }
  // The meal word is a meal only when it stands alone or leads into a limit. "Dinner rolls" is a dish.
  const mealWord = q.match(/\b(breakfast|lunch|dinner|supper)\b(?=\s*(?:$|[,.;:?!]|(?:with|for|under|within|without|using|ideas?|options?|suggestions?|that|in|and|but|made|no|ready|recipes?|dishes?|meals?|foods?)\b))/i);
  if (mealWord && !parsed.meal) parsed.meal = /supper/i.test(mealWord[1]) ? 'dinner' : mealWord[1].toLowerCase();
  if (mealWord) q = q.replace(mealWord[0], ' ');
  // "Find something I can make in 20 minutes" is a request for any dish. The wish is wording, not a food to match.
  q = q.replace(/\b(?:find|show|give|get|suggest|recommend|looking for)\s+(?:me\s+)?(?:something|anything)\b/gi, ' ')
    .replace(/\b(?:that\s+)?(?:i|we)\s+(?:can|could|want to|would like to)\s+(?:make|cook|eat|have|prepare)\b/gi, ' ')
    .replace(/\b(?:to|for me to)\s+(?:cook|make|eat|prepare)\b/gi, ' ')
    .replace(/\b(?:something|anything)\b/gi, ' ')
    .replace(/\s+(?:for|that)\s*$/i, ' ');
  q = q.replace(/^(?:how (?:do|can) i (?:make|cook)|what can (?:i|we) (?:make|cook)(?: with)?|(?:show|find|give) me(?: some)?|i (?:want|need)(?: to cook)?|something)\s+/i, '');
  q = q.replace(/\b(?:recipes?|dishes?|foods?|cuisines?|meals?|cooking|style|homemade|traditional|authentic|classic|typical|please|ideas?|suggestions?)\b/gi, ' ').replace(/\b(?:with|and)\b/gi, ' ');
  // Recipes are labelled with the region ("Africa"), so "African food" searches the region.
  q = q.replace(/\b(african|european|asian)\b/gi, (word) => REGION_WORDS[word.toLowerCase()]).replace(/\s+/g, ' ').trim();
  // Soft preference words alone do not name a dish. "Something healthy in 20 minutes" keeps the time limit
  // and clears "healthy" so Explore does not search for that leftover word.
  const softOnly = new Set(['spicy', 'mild', 'sweet', 'sour', 'salty', 'quick', 'easy', 'best', 'good', 'tasty', 'delicious', 'favorite', 'favourite', 'simple', 'healthy', 'healthier', 'nutritious', 'light', 'hearty', 'filling', 'comforting', 'cozy', 'yummy']);
  const leftover = q.split(/\s+/).filter(Boolean);
  const bounded = Number(parsed.time) > 0 || Boolean(parsed.meal || parsed.diet) || (Array.isArray(parsed.diets) && parsed.diets.length > 0);
  if (leftover.length && leftover.every((token) => softOnly.has(token.toLowerCase())) && bounded) {
    parsed.ignoredSoft = leftover.map((token) => token.toLowerCase());
    q = '';
  }
  parsed.q = q;
  return parsed;
}

// A meal request such as "Find me dinner" is a list of meals. Pies, baklava, gravy, and drinks stay out
// even when a stored record is tagged as dinner.
export function mealsForRequest(recipes, query, meal = '') {
  const intent = parseSearchIntent({ q: query, meal });
  const asked = intent.meal || meal;
  const found = searchCatalog(recipes, { q: query, ...(asked ? { meal: asked } : {}) });
  const list = (found.recipes || []).filter((recipe) => !asked || !isSideOrSweet(recipe.title));
  return { ...found, meal: asked, recipes: list, total: list.length };
}

// A country browse is the country itself ("Thai", "Thailand", country=TH).
// A dish that merely contains that word ("pad thai") stays a text search.
export function browseCountry(query = '', country = '') {
  if (String(country || '').trim()) return countryByCode(country) || matchCountry(country);
  if (!bareFoodWord(query) && matchCountry(query)) return matchCountry(query);
  const words = foldSearch(query).split(' ').filter(Boolean);
  if (words.length !== 1 || bareFoodWord(query)) return null;
  return matchCountry(countryOf(query));
}

// A region is a sample across its countries, one dish per country in turn, so no single country fills the page.
// The notice says it is a sample and how many countries and dishes the region holds.
const REGION_SAMPLE = 60;
export function regionResult(recipes, region, extraDishes = []) {
  const codes = new Set(region.codes);
  const pool = [...dishRecords(), ...extraDishes].filter((dish) => (dish.countryCodes || []).some((code) => codes.has(code)));
  const seen = new Set();
  const unique = pool.filter((dish) => { const key = foldSearch(dish.name); if (seen.has(key)) return false; seen.add(key); return true; });
  const byCountry = new Map();
  for (const dish of unique) {
    const home = (dish.countryCodes || []).find((code) => codes.has(code));
    if (!byCountry.has(home)) byCountry.set(home, []);
    byCountry.get(home).push(dish);
  }
  const lanes = [...byCountry.entries()].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0])).map(([, list]) => list);
  const sample = [];
  for (let round = 0; sample.length < REGION_SAMPLE && lanes.some((lane) => lane[round]); round += 1) {
    for (const lane of lanes) if (lane[round] && sample.length < REGION_SAMPLE) sample.push(lane[round]);
  }
  const fromRegion = (recipes || []).filter((recipe) => { const place = cuisinePlace(recipe.cuisine); return place && codes.has(place.code); });
  const countries = [...byCountry.keys()].length;
  const places = `${countries} ${countries === 1 ? 'country' : 'countries'} in ${region.name}`;
  const notice = !sample.length
    ? `Cuisine has no stored dishes for ${region.name} yet.`
    : sample.length < unique.length
      ? `Showing ${sample.length} of ${unique.length} stored dishes from ${places}, one country at a time. Open a country for its full list. This is not every dish in ${region.name}.`
      : `Showing all ${unique.length} stored dishes from ${places}. This is not every dish in ${region.name}.`;
  return { recipes: fromRegion.slice(0, 24), total: fromRegion.length, country: null, countries: [], dishes: sample, unrecorded: [], suggestions: [], completions: [], related: [], relatedDishes: [], excluded: [], longer: [], ignored: [], focused: '', geographic: { kind: 'region', name: region.name, codes: region.codes, countryCount: countries, dishCount: unique.length }, notice };
}

// Collection shortcuts must honor the same explicit constraints as ordinary results.
// A cuisine/occasion collection never makes missing diet, time, or ingredient metadata acceptable.
function filterCollection(recipes, options) {
  const intent = parseSearchIntent(options);
  const filters = recipeFilters(intent);
  const chosen = options.country ? countryByCode(options.country) || matchCountry(options.country) : null;
  return recipes.filter(recipe => {
    if (!recipe?.id || !recipe.ingredients?.length || !recipe.steps?.length) return false;
    const labels = classifications(recipe);
    if (options.country && (!chosen || !labels.countries.some(name => foldSearch(name) === foldSearch(chosen.name) || String(name).toUpperCase() === chosen.code))) return false;
    if (intent.cuisine && !Object.values(labels).flat().some(name => foldSearch(name) === foldSearch(intent.cuisine))) return false;
    if (!matchesRecipeSource(recipe, intent.source) || !fitsFilters(recipe, filters) || !fitsTime(recipe, intent.time)) return false;
    if (intent.meal && !(recipe.meals || []).includes(intent.meal)) return false;
    if (intent.difficulty && foldSearch(recipe.difficulty) !== foldSearch(intent.difficulty)) return false;
    const required = String(intent.ingredients || '').split(',').map(name => name.trim()).filter(Boolean);
    if (!required.every(name => words(name).length > 0 && (recipe.ingredients || []).some(item => words(name).every(token => words(item.name).includes(token))))) return false;
    if (!(options.requiredFoods || []).every(food => recipeHasFood(recipe, food))) return false;
    if ((options.excludedFoods || []).some(food => recipeHasFood(recipe, food, true))) return false;
    if ((options.excludedGear || []).some(gear => recipeNeedsGear(recipe, gear))) return false;
    return true;
  });
}


// Browsing always searches written catalog records. It never generates content or calls an AI API.
function searchCatalogBody(recipes, options = {}) {
  if (!options.cookingResolved && /\b(?:not\s+|non[- ])(?:vegan|vegetarian|pescatarian|gluten[- ]?free|(?:peanut|tree[- ]?nut|nut|dairy|lactose|egg|shellfish|fish|soy|sesame)[- ]?free)\b/i.test(String(options.q || ''))) {
    return { recipes: [], total: 0, country: null, countries: [], dishes: [], unrecorded: [], suggestions: [], completions: [], related: [], relatedDishes: [], excluded: [], longer: [], ignored: [], focused: '', unsupportedConstraints: ['diet-negation'], notice: 'This search does not support leaving out a diet. Name the diet you want, such as vegan or vegetarian.' };
  }
  if (!options.cookingResolved) {
    const heard = interpretCookingRequest(options.q || '');
    if (heard.intent === 'clarify') {
      return { recipes: [], total: 0, country: null, countries: [], dishes: [], unrecorded: [], suggestions: [], completions: [], related: [], relatedDishes: [], excluded: [], longer: [], ignored: [], focused: '', notice: heard.reason, alternatives: [] };
    }
    if (heard.intent === 'refuse' || heard.intent === 'contradiction') {
      return { recipes: [], total: 0, country: null, countries: [], dishes: [], unrecorded: [], suggestions: [], completions: [], related: [], relatedDishes: [], excluded: [], longer: [], ignored: [], focused: '', notice: heard.reason, alternatives: [] };
    }
    if (heard.intent === 'pantry') {
      return { recipes: [], total: 0, country: null, countries: [], dishes: [], unrecorded: [], suggestions: [], completions: [], related: [], relatedDishes: [], excluded: [], longer: [], ignored: [], focused: '', notice: heard.reason, alternatives: [], pantry: true };
    }
    if (heard.constrained && heard.dish) {
      const found = searchCatalogBody(recipes, { ...options, q: heard.dish, cookingResolved: true, diet: heard.diet || options.diet, time: heard.minutes || options.time });
      const filtered = applyCookingConstraints(found, heard);
      if (!filtered.recipes.length && (heard.diet || heard.minutes)) return { ...filtered, notice: 'No saved recipe meets every part of this search. No constraint was dropped to fill this list.' };
      return filtered;
    }
    if (!options.placeWordResolved && !interpretPlaceQuery(options.q || '')) {
      const asked = foldSearch(options.q);
      const askedWords = asked.split(' ').filter(Boolean);
      const titledQuery = recipes.some((recipe) => [recipe.title, ...(recipe.aliases || [])].some((name) => {
        const folded = foldSearch(name);
        return folded === asked || folded.startsWith(`${asked} `);
      }));
      const namesADish = titledQuery || knownDishNames().some((name) => {
        const folded = foldSearch(name);
        return folded === asked || (askedWords.length > 1 && askedWords.every((part) => folded.split(' ').includes(part)));
      });
      const words = String(options.q || '').split(/\s+/).filter(Boolean);
      const word = !namesADish && words.length > 1 ? words.find((item) => item.length >= 4 && cuisinePlace(item) && !exactDishes(item).length && !placeWordIsFood(item, options.q || '')) : '';
      const place = word ? cuisinePlace(word) : null;
      if (place?.code) return searchCatalogBody(recipes, { ...options, country: place.code, q: words.filter((item) => item !== word).join(' '), placeWordResolved: true });
    }
    if (heard.required?.length && (!heard.dish || /^(spicy|mild|quick|easy)$/i.test(heard.dish))) {
      const found = searchCatalogBody(recipes, { ...options, q: heard.required.join(' '), time: Number(options.time) > 0 ? options.time : heard.minutes || options.time, diet: heard.diet || options.diet, cookingResolved: true, requiredFoods: heard.required, excludedFoods: heard.excluded });
      return heard.dish ? { ...found, ignored: [...new Set([...(found.ignored || []), heard.dish])] } : found;
    }
    if (heard.excluded?.length || heard.excludedGear?.length || heard.technique || heard.price || heard.occasion || heard.required?.length) {
      options = { ...options, time: Number(options.time) > 0 ? options.time : heard.minutes || options.time };
      let q = String(options.q || '');
      if (heard.excluded?.length) q = q.replace(/\b(?:without|except|hold the|minus|no)\s+[^,.;]+/gi, ' ');
      if (heard.required?.length) q = q.replace(/\bwith\s+[^,.;]+/gi, ' ');
      if (heard.excludedGear?.length) q = stripGear(q);
      if (heard.technique) q = stripTechnique(q);
      if (heard.price) q = q.replace(/\$\s*\d{1,4}/g, ' ').replace(/\b(?:under|for under|less than)\s+/gi, ' ');
      if (heard.servings) q = q.replace(/\b(?:for|feed|serve)\s+\d{1,2}\s*(?:people|persons|servings|portions)?\b/gi, ' ');
      q = q.replace(/\b(?:what should i cook|what can i cook|what should i make|what can i make)\b/gi, ' ');
      q = q.replace(/\b(?:for|but)\b/gi, ' ');
      q = q.replace(/[?!.]+/g, ' ');
      if (heard.occasion) q = q.replace(new RegExp(`\\b${heard.occasion}\\b`, 'ig'), ' ');
      // "Thanksgiving dinner", "Easter menu" and "Diwali food ideas" ask for the occasion itself.
      const meaningful = q.split(/\s+/).some((word) => word.length > 2 && !/^(?:for|the|and|with|what|should|cook|people|feed|serve|from|that|this|under|dinner|lunch|breakfast|brunch|meal|meals|menu|menus|food|foods|dish|dishes|recipe|recipes|idea|ideas|table|feast|party|day|eve|holiday|holidays|traditional|classic|classics|spread)$/i.test(word));
      const occasionRecipes = heard.occasion ? recipesForOccasion(recipes, heard.occasion) : [];
      if (heard.occasion && !occasionRecipes.length) return {
        recipes: [], total: 0, country: null, countries: [], dishes: [], unrecorded: [], suggestions: [], completions: [], related: [], relatedDishes: [], excluded: [], longer: [], ignored: [], focused: '',
        notice: `No stored ${occasionLabel(heard.occasion)} recipe meets this search. The occasion was kept; unrelated recipes are not shown.`,
      };
      const noticeForLimits = [heard.price ? `Cuisine does not store prices, so this cannot promise a meal under $${heard.price}.` : '', heard.occasion ? (meaningful ? '' : `Cuisine does not store ${heard.occasion} menus. Name a dish or a country if you want recipes.`) : ''].filter(Boolean).join(' ');
      if ((heard.price || heard.occasion) && !meaningful && !heard.excluded?.length && !heard.required?.length) {
        if (heard.occasion && !heard.price) {
          if (occasionRecipes.length) {
            const mealFirst = filterCollection(occasionRecipes, options).map((recipe, index) => ({ recipe, index, side: isSideOrSweet(recipe.title) || recipe.course === 'side' || recipe.meals?.[0] === 'side' })).sort((a, b) => Number(a.side) - Number(b.side) || a.index - b.index).map((item) => item.recipe);
            return { recipes: mealFirst, total: mealFirst.length, countries: [], country: null, dishes: [], unrecorded: [], suggestions: [], completions: [], related: [], relatedDishes: [], excluded: [], longer: [], ignored: [], focused: '', notice: mealFirst.length ? `Suggested dishes commonly served for ${heard.occasion}. Meals are listed before sauces, gravies, and sides. This is not every food people cook for it, and these recipes are not kitchen-tested.` : `No stored ${occasionLabel(heard.occasion)} recipe meets every constraint in this search.` };
          }
        }
        return { recipes: [], total: 0, countries: [], country: null, dishes: [], unrecorded: [], suggestions: [], completions: [], related: [], relatedDishes: [], excluded: [], longer: [], ignored: [], focused: '', notice: noticeForLimits };
      }
      // With an occasion, the rest of the search runs inside that occasion's recipes, so
      // "Thanksgiving pie" stays Thanksgiving instead of becoming every pie in Cuisine.
      // "Diwali sweets", "Thanksgiving sides": a course word picks that course from the occasion.
      const courseWords = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
      const COURSE = { sweet: 'dessert', sweets: 'dessert', dessert: 'dessert', desserts: 'dessert', side: 'side', sides: 'side', drink: 'drink', drinks: 'drink', snack: 'snack', snacks: 'snack', appetizer: 'snack', appetizers: 'snack', main: 'main', mains: 'main' };
      const courses = courseWords.length && courseWords.every((word) => COURSE[word]) ? new Set(courseWords.map((word) => COURSE[word])) : null;
      if (courses && occasionRecipes.length && !heard.excluded?.length && !heard.required?.length) {
        const picked = filterCollection(occasionRecipes, options).filter((recipe) => courses.has(recipe.course));
        if (picked.length) return { recipes: picked, total: picked.length, countries: [], country: null, dishes: [], unrecorded: [], suggestions: [], completions: [], related: [], relatedDishes: [], excluded: [], longer: [], ignored: [], focused: '', notice: `${occasionLabel(heard.occasion)} ${courseWords.join(' ')} in Cuisine. Suggested dishes, not every family's table, and not kitchen-tested.` };
      }
      const withinOccasion = heard.occasion && occasionRecipes.length
        ? searchCatalogBody(occasionRecipes, { ...options, q, cookingResolved: true, excludedFoods: heard.excluded, excludedGear: heard.excludedGear, requiredFoods: heard.required, technique: heard.technique })
        : null;
      const eligible = heard.required?.length ? recipes.filter(recipe => heard.required.every(food => recipeHasFood(recipe, food))) : recipes;
      const found = withinOccasion || searchCatalogBody(eligible, { ...options, q, cookingResolved: true, excludedFoods: heard.excluded, excludedGear: heard.excludedGear, requiredFoods: heard.required, technique: heard.technique });
      const unmatchedTechnique = heard.technique && !found.recipes.length;
      const gearNames = (heard.excludedGear || []).join(' or ');
      const gearNotice = gearNames ? (found.recipes.length ? `Recipes whose written method needs ${gearNames === 'oven' ? 'an oven (baking, roasting or broiling)' : 'the ' + gearNames} are left out. Cuisine reads this from the written steps.` : `No saved recipe for this search can be made without the ${gearNames}. Nothing was shown that needs it.`) : '';
      const narrowed = (unmatchedTechnique || (gearNames && !found.recipes.length)) ? { ...found, dishes: [], unrecorded: [], related: [], suggestions: [], alternatives: [] } : found;
      const occasionNote = withinOccasion
        ? (withinOccasion.recipes.length ? `${occasionLabel(heard.occasion)} recipes in Cuisine that match the rest of this search. Suggested dishes, not every family's menu.` : `No stored ${occasionLabel(heard.occasion)} recipe meets every constraint in this search.`)
        : heard.occasion && meaningful && !heard.price
        ? (found.recipes.length
          ? `Cuisine does not store ${heard.occasion} menus. These are the recipes that match the rest of this search.`
          : `No stored recipe matches the rest of this search. A labeled AI draft can be written for the dish. It is not a ${heard.occasion} menu, and it is not kitchen-tested.`)
        : '';
      const notice = [noticeForLimits, occasionNote, unmatchedTechnique ? `No saved recipe is written for ${heard.technique}.` : '', gearNotice].filter(Boolean).join(' ');
      return { ...narrowed, notice: [notice, found.notice].filter(Boolean).join(' ') };
    }
  }
  const intent = parseSearchIntent(options);
  if (intent.unsupportedConstraints.length) return { recipes: [], total: 0, country: null, countries: [], dishes: [], unrecorded: [], suggestions: [], completions: [], related: [], relatedDishes: [], excluded: [], longer: [], ignored: [], focused: '', unsupportedConstraints: intent.unsupportedConstraints };
  if (!options.placeResolved && !options.regionResolved && !options.country) {
    const region = interpretRegionQuery(options.q || '');

    if (region) {
      const result = regionResult(filterCollection(recipes, options), region);
      const constrained = filtersActive(recipeFilters(intent)) || Number(intent.time) > 0 || Boolean(intent.meal || intent.cuisine || intent.difficulty || intent.source || intent.ingredients);
      // Bare dish-index records cannot establish ingredient, dietary, or time compliance.
      if (constrained) return { ...result, dishes: [], notice: result.total
        ? `${result.total} stored recipes from ${region.name} meet the selected filters. Dish records without enough recipe detail to check the filters are not included.`
        : `No stored recipe from ${region.name} meets the selected filters. Dish records without enough recipe detail to check the filters are not included.` };
      return result;
    }
  }
  if (!options.placeResolved) {
    const place = interpretPlaceQuery(options.q || '');
    if (place?.clarify) return { recipes: [], total: 0, countries: [], country: null, dishes: [], unrecorded: [], suggestions: [], completions: [], related: [], relatedDishes: [], excluded: [], longer: [], ignored: [], clarifications: place.choices, geographic: place, focused: '' };
    if (place?.country || place?.code) return { ...searchCatalogBody(recipes, { ...options, q: '', country: place.code, placeResolved: true }), geographic: place };
  }
  const { q = '', country = '', cuisine = '', diet = '', diets = [], time = 0, difficulty = '', meal = '', mealBrowse = '', source = '', ingredients = '', sort = 'relevance' } = intent;
  // Ingredients to avoid, the creator, the AI choice and the kitchen-test choice. Diets are checked below with `diet` and `diets`.
  const chosenFilters = recipeFilters({ avoid: intent.avoid, creator: intent.creator, ai: intent.ai, tested: intent.tested });
  const query = String(q || '').trim().slice(0, 120);
  const needle = foldSearch(normalizeSearch(query));
  const found = discover({ q: query, country });
  const demonym = recipes.some((recipe) => foldSearch(recipe.cuisine) === needle) ? matchCountry(countryOf(query)) : null;
  // "turkey" on its own is the bird; "Turkish", "Turkey food" and the country filter still reach the country.
  const foundCountry = !country && bareFoodWord(query) ? null : found.country;
  const chosen = country ? countryByCode(country) || matchCountry(country) : foundCountry || demonym;
  const scope = chosen ? discover({ country: chosen.code }) : null;
  const queryIsPlace = !country && chosen && (foundCountry || demonym);
  const typedTokens = queryIsPlace ? [] : words(normalizeSearch(query));
  // Taste and preference words narrow nothing by themselves. A dish word that is not stored still has to match.
  const modifiers = new Set(['spicy', 'mild', 'sweet', 'sour', 'salty', 'quick', 'easy', 'best', 'good', 'tasty', 'delicious', 'favorite', 'favourite', 'simple', 'healthy', 'healthier', 'nutritious', 'light', 'hearty', 'filling', 'comforting', 'cozy', 'yummy']);
  const fillers = new Set(['that', 'this', 'those', 'these', 'from', 'some', 'really', 'very', 'just']);
  const vessels = new Set(['soup', 'stew', 'broth']);
  const foodTokens = typedTokens.filter((token) => !modifiers.has(token) && !fillers.has(token));
  // "Something healthy in 20 minutes" has a time limit to keep and no food to match. The taste word is reported as not applied.
  const bounded = Number(time) > 0 || Boolean(meal || country || cuisine || diet || ingredients) || (diets || []).length > 0;
  const onlySoft = !foodTokens.length && typedTokens.length > 0 && typedTokens.every((token) => modifiers.has(token) || fillers.has(token)) && bounded;
  const tokens = foodTokens.length ? foodTokens : onlySoft ? [] : typedTokens;
  const ignored = foodTokens.length || onlySoft ? typedTokens.filter((token) => modifiers.has(token)) : [];
  const available = recipes.filter((recipe) => recipe.id && recipe.ingredients?.length >= 1 && recipe.steps?.length);
  const knownIngredientWords = new Set(available.flatMap(recipe => readOf(recipe).foods ||= [...new Set((recipe.ingredients || []).flatMap(item => words(item.name)))]));
  const exactDish = Boolean(needle) && available.some(recipe => [recipe.title, ...(recipe.aliases || [])].some(name => foldSearch(name) === needle));
  const hits = (token, text) => knownIngredientWords.has(token) ? sameFood(token).some(name => text.includes(name)) : tokenHits(token, text);
  const labelsOf = (recipe) => readOf(recipe).labels ||= classifications(recipe);
  const pool = available.filter((recipe) => !country || chosen).filter((recipe) => !chosen || labelsOf(recipe).cuisines.some((name) => countryOf(name) === chosen.name) || labelsOf(recipe).countries.some((name) => foldSearch(name) === foldSearch(chosen.name) || name.toUpperCase() === chosen.code));
  const aliases = new Set(found.dishes.map((dish) => dish.recipeId).filter(Boolean));
  const filtered = pool.filter((recipe) => {
    const labels = labelsOf(recipe);
    if (!matchesRecipeSource(recipe, source)) return false;
    const required = String(ingredients || '').slice(0, 500).split(',').map((name) => name.trim()).filter(Boolean);
    if (!required.every((name) => words(name).length > 0 && (recipe.ingredients || []).some((item) => words(name).every((token) => words(item.name).includes(token))))) return false;
    if (cuisine && !Object.values(labels).flat().some((name) => foldSearch(name) === foldSearch(cuisine))) return false;
    if (!fitsDiet(recipe, diet) || !diets.every(value => fitsDiet(recipe,value))) return false;
    if (!fitsFilters(recipe, chosenFilters)) return false;
    if (!fitsTime(recipe, time)) return false;
    if (difficulty && foldSearch(recipe.difficulty) !== foldSearch(difficulty)) return false;
    if (meal && !(recipe.meals || []).includes(meal)) return false;
    if ((meal === 'breakfast' || meal === 'lunch' || meal === 'dinner') && !isSideOrSweet(needle) && !/\b(?:salads?|appetizers?|sides?|fries|fritters?)\b/i.test(needle) && isMealSide(recipe, meal)) return false;
    if (meal === 'dinner' && !/\bsalads?\b/i.test(needle) && /\bsalads?\b/i.test(recipe.title)) return false;
    if (mealBrowse === 'all' && !(recipe.meals || []).some((name) => name === 'breakfast' || name === 'lunch' || name === 'dinner')) return false;
    return true;
  });
  const titled = needle.split(' ').filter(Boolean).length >= 2 && available.some((recipe) => [recipe.title, ...(recipe.aliases || [])].some((name) => foldSearch(name).startsWith(needle)));
  const askedWords = needle.split(' ').filter((word) => word.length >= 3 && !['with', 'and', 'the', 'for', 'from', 'without'].includes(word));
  let ranked = filtered.map((recipe) => {
    const title = foldSearch(recipe.title);
    const names = [...(dishKnowledge(recipe.id)?.names || []), ...(recipe.aliases || [])];
    const labels = Object.values(labelsOf(recipe)).flat();
    // Equipment describes how to cook; it does not establish the identity of a dish.
    // For example, eggs plus a tart pan do not make Quiche Lorraine an egg tart.
    const read = readOf(recipe);
    const text = read.text ||= words([recipe.title, recipe.id, recipe.description, recipe.author || recipe.ownerName || '', ...labels, recipe.cuisine, countryOf(recipe.cuisine), ...(recipe.tags || []), ...(recipe.diet || []), ...(recipe.meals || []), ...names, normalizeSearch((recipe.ingredients||[]).map(item=>item.name).join(' ')), ...(recipe.ingredients || []).map((item) => item.name)].join(' '));
    const leads = title.startsWith(needle) || names.some((name) => foldSearch(name).startsWith(needle));
    const contentTokens = tokens.filter((token) => !vessels.has(token));
    const described = Boolean(chosen) && tokens.some((token) => vessels.has(token)) && contentTokens.length > 0 && contentTokens.length < tokens.length;
    const prose = read.prose ||= foldSearch([recipe.title, recipe.description, ...names].join(' ').replace(/-/g, '')).split(' ').filter(Boolean);
    const tokenMatch = tokens.every((token) => hits(token, text)) || (described && prose.some((word) => vessels.has(word)) && contentTokens.every((token) => prose.includes(token)));
    // "miso ramen" is not the shoyu bowl. A style word has to be in the title, an alias, or a tag.
    const styleOk = styleWordsFit(tokens, recipe);
    const matches = styleOk && (titled ? leads : (!tokens.length || aliases.has(recipe.id) || tokenMatch)) && (!exactDish || title.includes(needle) || names.some(name => foldSearch(name).includes(needle)));
    const score = title === needle ? 0 : names.some((name) => foldSearch(name) === needle) ? 1 : title.startsWith(needle) ? 2 : tokens.length && tokens.every((token) => words(recipe.title).some((word) => word === token || word.startsWith(token))) ? 3 : aliases.has(recipe.id) ? 4 : 5;
    // Among equally good matches, the title that uses more of the words asked comes first ("pepper with goat meat" opens Peppered Goat Meat before Goat Pepper Soup).
    const titleWords = words(recipe.title);
    const titleHits = askedWords.filter((asked) => titleWords.some((word) => word === asked || word.startsWith(asked))).length;
    // A bare food ("turkey", "chicken") asks for dishes that are that food, then other mains, then sauces, sides and sweets made from it.
    // Roast Turkey is the food itself; Turkey Gravy only starts with the same word.
    const single = tokens.length === 1 && knownIngredientWords.has(tokens[0]) && !exactDish;
    const lastWord = titleWords[titleWords.length - 1] || '';
    const isFood = single && (lastWord === tokens[0] || lastWord === `${tokens[0]}s` || `${lastWord}s` === tokens[0]);
    const sidelined = isSideOrSweet(recipe.title) || recipe.course === 'side' || recipe.meals?.[0] === 'side';
    // "Roast Turkey" is the plain dish: one cooking word and the food. It leads the dishes that are the food in a longer or flavoured form.
    const plain = isFood && titleWords.length === 2 && PLAIN_METHODS.has(titleWords[0]);
    const subject = !single ? 0 : plain ? 0 : isFood ? 1 : sidelined ? 3 : 2;
    return { recipe, matches, score, titleHits, subject };
  }).filter((item) => item.matches).sort((a, b) => (sort === 'fastest' ? (Number(a.recipe.minutes) || Infinity) - (Number(b.recipe.minutes) || Infinity) : sort === 'alphabetical' ? 0 : Math.min(a.score, 2) - Math.min(b.score, 2) || a.subject - b.subject || a.score - b.score || b.titleHits - a.titleHits) || a.recipe.title.localeCompare(b.recipe.title));
  const catalogCuisine = ranked.find((item) => item.recipe.source !== 'generated' && (foldSearch(item.recipe.title) === needle || foldSearch(item.recipe.title).startsWith(`${needle} `) || (needle && needle.startsWith(`${foldSearch(item.recipe.title)} `))))?.recipe.cuisine;
  if (catalogCuisine && !chosen) ranked = ranked.filter((item) => item.recipe.source !== 'generated' || foldSearch(item.recipe.cuisine) === foldSearch(catalogCuisine));
  if (options.technique) {
    const askedTechnique = String(options.technique).toLowerCase();
    const shown = TECHNIQUE_WORDS[askedTechnique] || [askedTechnique];
    ranked = ranked.filter((item) => { const written = `${item.recipe.title} ${(item.recipe.steps || []).map((step) => (typeof step === 'string' ? step : step?.text || '')).join(' ')} ${(item.recipe.equipment || []).join(' ')}`.toLowerCase(); return shown.some((word) => written.includes(word)); });
  }
  const foodsIn = Array.isArray(options.requiredFoods) ? options.requiredFoods : [];
  const foodsOut = Array.isArray(options.excludedFoods) ? options.excludedFoods : [];
  const missingFoods = foodsIn.length ? ranked.filter((item) => foodsIn.some((food) => !recipeHasFood(item.recipe, food))).map((item) => ({ ...item.recipe, constraintNote: `Does not include ${foodsIn.filter((food) => !recipeHasFood(item.recipe, food)).join(', ')}.` })) : [];
  if (foodsIn.length) ranked = ranked.filter((item) => foodsIn.every((food) => recipeHasFood(item.recipe, food)));
  const leftOut = foodsOut.length ? ranked.filter((item) => foodsOut.some((food) => recipeHasFood(item.recipe, food, true))).map((item) => ({ ...item.recipe, constraintNote: `Includes ${foodsOut.filter((food) => recipeHasFood(item.recipe, food, true)).join(', ')}, which this search leaves out.` })) : [];
  if (foodsOut.length) ranked = ranked.filter((item) => foodsOut.every((food) => !recipeHasFood(item.recipe, food, true)));
  const equipment = parseEquipmentFilters(Array.isArray(options.equipment) ? options.equipment.join(',') : options.equipment);
  const gearOut = [...new Set([...(Array.isArray(options.excludedGear) ? options.excludedGear : []), ...(equipment.excludedGear || [])])];
  if (gearOut.length) ranked = ranked.filter((item) => gearOut.every((gear) => !recipeNeedsGear(item.recipe, gear)));
  const gearIn = [...new Set([...(Array.isArray(options.requiredGear) ? options.requiredGear : []), ...(equipment.requiredGear || [])])];
  if (gearIn.length) ranked = ranked.filter((item) => gearIn.every((gear) => recipeNeedsGear(item.recipe, gear)));
  const excludeFoods = String(options.exclude || '').split(',').map((name) => name.trim()).filter(Boolean);
  if (excludeFoods.length) ranked = ranked.filter((item) => excludeFoods.every((food) => !recipeHasFood(item.recipe, food, true)));
  const ingredientGaps = !ranked.length && tokens.length >= 2 && tokens.every((token) => knownIngredientWords.has(token)) ? available.map((recipe) => {
    const text = words((recipe.ingredients || []).map((item) => item.name).join(' '));
    const missing = tokens.filter((token) => !hits(token, text));
    return { recipe, have: tokens.length - missing.length, missing };
  }).filter((item) => item.have > 0 && item.missing.length).sort((a, b) => b.have - a.have || a.recipe.title.localeCompare(b.recipe.title)).slice(0, 8).map((item) => ({ ...item.recipe, constraintNote: `Does not include ${item.missing.join(', ')}.` })) : [];
  const suggestions = [];
  const names = [...new Set(available.flatMap((recipe) => readOf(recipe).names ||= [recipe.title, ...(dishKnowledge(recipe.id)?.names || []), recipe.cuisine, ...(recipe.ingredients || []).map((item) => item.name)].filter(Boolean)))];
  if (!ranked.length && needle.length >= 4 && !chosen) {
    for (const name of names.sort((a, b) => searchEditDistance(needle, foldSearch(a)) - searchEditDistance(needle, foldSearch(b)) || a.localeCompare(b))) {
      const near = nearSpelling(needle, name);
      if (near && !suggestions.some((item) => foldSearch(item) === foldSearch(name))) suggestions.push(name);
      if (suggestions.length === 6) break;
    }
  }
  const seenCompletions = new Set();
  const spoken = foldSearch(String(options.askedQuery || query)).split(' ').filter((word) => word.length >= 3 && !['with', 'and', 'the', 'for', 'from', 'without'].includes(word));
  const completions = needle.length < 2 ? [] : names.filter((name) => {
    const folded = foldSearch(name);
    if (!folded || folded === needle || seenCompletions.has(folded)) return false;
    // A longer phrase is completed as a whole. "pepper with goat meat and" never offers "Bell pepper".
    const hit = spoken.length >= 2 ? spoken.every((word) => words(name).some((item) => item.startsWith(word))) : folded.startsWith(needle) || words(name).some((word) => word.startsWith(needle));
    if (hit) seenCompletions.add(folded);
    return hit;
  }).sort((a, b) => a.localeCompare(b)).slice(0, 6);
  const shown = new Set(ranked.map((item) => item.recipe.id));
  const matchesWords = (recipe) => {
    const namesForRecipe = [...(dishKnowledge(recipe.id)?.names || []), ...(recipe.aliases || [])];
    const labels = Object.values(classifications(recipe)).flat();
    const text = words([recipe.title, recipe.id, recipe.description, recipe.author || recipe.ownerName || '', ...labels, recipe.cuisine, countryOf(recipe.cuisine), ...(recipe.tags || []), ...(recipe.diet || []), ...(recipe.meals || []), ...namesForRecipe, ...(recipe.ingredients || []).map((item) => item.name)].join(' '));
    return styleWordsFit(tokens, recipe) && (aliases.has(recipe.id) || tokens.every((token) => hits(token, text)));
  };
  const extraFilter = Boolean(cuisine || diet || diets.length || Number(time) > 0 || difficulty || meal || source || ingredients || filtersActive(chosenFilters));
  const placeHidden = chosen && extraFilter ? pool.filter((recipe) => (tokens.length ? matchesWords(recipe) : true) && !shown.has(recipe.id)).slice(0, 60) : [];
  const excluded = placeHidden.length ? placeHidden : (!ranked.length && !queryIsPlace && tokens.length ? available.filter((recipe) => matchesWords(recipe) && !shown.has(recipe.id)).slice(0, 60) : []);
  const distinctive = tokens.filter((token) => token.length >= 4);
  const narrowed = Boolean(country || cuisine || diet || diets.length || Number(time) > 0 || difficulty || meal || source || ingredients || filtersActive(chosenFilters));
  const relatedPool = narrowed ? filtered : available;
  const excludedIds = new Set(excluded.map((recipe) => recipe.id));
  const related = !ranked.length && !queryIsPlace ? relatedPool.filter((recipe) => !excludedIds.has(recipe.id)).map((recipe) => ({ recipe, hits: distinctive.filter((token) => tokenHits(token, words(recipe.title))).length })).filter((item) => item.hits > 0).sort((a, b) => b.hits - a.hits || a.recipe.title.localeCompare(b.recipe.title)).slice(0, 24).map((item) => item.recipe) : [];
  const ordered = ranked.map((item) => item.recipe);
  const result = !needle && sort !== 'fastest' && sort !== 'alphabetical' ? spreadCuisines(ordered) : ordered;
  if (!result.length && tokens.length && options.correct !== false) {
    const fuzzyMatch = fuzzyNamedMatch(query, available);
    const named = fuzzyMatch.recipes;
    const fixed = named.length ? fuzzyMatch.corrected : correctQuery(query, available);
    if (named.length) {
      const retry = searchCatalogBody(recipes, { ...options, q: fixed, correct: false });
      // The recipe that was meant leads, even when the corrected sentence is read as a technique plus a food.
      const ids = new Set(named.map((item) => item.id));
      const rest = (retry.recipes || []).filter((recipe) => !ids.has(recipe.id));
      return guardSearchResult(fixed, { ...retry, recipes: [...named, ...rest], total: named.length + rest.length, notice: '', dishes: [], suggestions: [], corrected: fixed, asked: String(options.q || '').trim() });
    }
    if (fixed && !named.length) {
      const retry = searchCatalogBody(recipes, { ...options, q: fixed, correct: false });
      if (retry.total || (retry.dishes || []).length) {
        // A correction counts only when one result's own names explain every content word of the corrected search.
        // "roti canai" fixed to "rosti canai" shows Rösti, which explains "rosti" and leaves "canai" unexplained.
        const content = foldSearch(fixed).split(' ').filter((word) => word && !REQUEST_WORDS.has(word) && !/^\d+$/.test(word));
        const nameWords = (names) => new Set(names.flatMap((name) => foldSearch(name).split(' ')));
        const candidates = [
          ...(retry.dishes || []).map((dish) => nameWords([dish.name, ...(dish.aliases || [])])),
          ...(retry.recipes || []).map((recipe) => nameWords([recipe.title, ...(recipe.aliases || []), ...(dishKnowledge(recipe.id)?.names || [])])),
        ];
        const placeWord = (word) => Object.values(REGION_WORDS).some((region) => foldSearch(region) === word) || Boolean(cuisinePlace(word));
        const known = searchVocabulary(available);
        // Every content word must be explained by one result's names, be a place, or be a plain word the catalog knows
        // ("seafood" in "seafood gumbo"). A word nothing knows ("canai") means the correction guessed.
        const explained = !content.length || content.every(placeWord) || candidates.some((words) => content.every((word) => words.has(word) || words.has(stem(word)) || placeWord(word) || known.has(word) || known.has(stem(word))));
        if (explained) return { ...retry, corrected: fixed, asked: String(options.q || '').trim() };
        const near = (retry.dishes || []).map((dish) => dish.name).slice(0, 3);
        return { ...retry, recipes: [], total: 0, dishes: [], unrecorded: [], relatedDishes: retry.dishes || [], related: retry.recipes || [], notice: `No stored dish is named “${String(options.q || '').trim()}”.${near.length ? ` ${near.join(', ')} is listed only as a near match, not as the dish you asked for.` : ''}`, asked: String(options.q || '').trim() };
      }
    }
  }
  const longer = Number(time) > 0 && options.longer !== false ? searchCatalogBody(recipes, { ...options, time: 0, longer: false, q: String(options.q || '').replace(/\b(?:under|within|less than|up to|in)\s+\d{1,3}\s*(?:minutes?|mins?)\b/gi, ' ') }).recipes.filter((recipe) => Number(recipe.minutes) > Number(time)) : [];
  const recordedMeals = !needle && !chosen && (meal || mealBrowse === 'all')
    ? dishRecords().filter((dish) => meal ? (dish.meals || []).includes(meal) : (dish.meals || []).some((name) => name === 'breakfast' || name === 'lunch' || name === 'dinner'))
    : [];
  const poolDishes = recordedMeals.length ? recordedMeals : (scope && queryIsPlace ? scope.dishes : found.dishes);
  const dietNames = [diet, ...diets].map((name) => canonicalDiet(name)).filter(Boolean);
  const fitsAskedDiet = (dish) => {
    if (!dietNames.length) return true;
    const recipe = available.find((item) => item.id === dish.recipeId);
    return Boolean(recipe) && dietNames.every((name) => fitsDiet(recipe, name));
  };
  const listedDishes = Number(time) > 0 ? [] : poolDishes.filter((dish) => (!meal || (dish.meals || []).includes(meal)) && fitsAskedDiet(dish));
  const unrecorded = Number(time) > 0 || !meal ? [] : poolDishes.filter((dish) => !(dish.meals || []).includes(meal) && fitsAskedDiet(dish));
  const leadDish = listedDishes.length === 1 ? listedDishes[0] : null;
  const kin = leadDish && !result.length ? relatedDishes(leadDish.name) : [];
  return guardSearchResult(String(options.q || query), { recipes: result, total: result.length, countries: found.countries, country: chosen ? { code: chosen.code, name: chosen.name } : null, dishes: listedDishes, unrecorded, suggestions, completions, related, relatedDishes: kin, excluded, longer, ignored, focused: tokens.join(' '), adaptations: [], alternatives: [...leftOut, ...missingFoods, ...ingredientGaps] });
}

function nearestDishes(text) {
  const folded = foldSearch(text);
  if (folded.length < 4) return [];
  const limit = folded.length >= 12 ? 2 : 1;
  let best = limit + 1;
  const found = [];
  for (const dish of dishRecords()) {
    for (const name of [dish.name, ...(dish.aliases || [])]) {
      const candidate = foldSearch(name);
      if (Math.abs(candidate.length - folded.length) > limit) continue;
      if (candidate === folded) return [];
      const gap = searchEditDistance(folded, candidate);
      if (gap < 1 || gap > limit) continue;
      if (gap < best) { best = gap; found.length = 0; found.push(dish); }
      else if (gap === best && !found.some((item) => item.id === dish.id)) found.push(dish);
    }
  }
  return found.slice(0, 3);
}

// An empty result still has to say what happened. A misspelling points at the dish.
// A dish asked from the wrong country is named, and the country is not added to that dish.
function recoverEmptyDishSearch(asked, heard) {
  if (!heard || heard.intent !== 'find_or_create_recipe') return null;
  if (heard.diet || heard.minutes || heard.excluded?.length || heard.excludedGear?.length || heard.required?.length || heard.price || heard.occasion || heard.technique) return null;
  const from = String(asked || '').match(/^(.*?)\s+from\s+(.+)$/i);
  if (from) {
    const place = matchCountry(from[2]) || cuisinePlace(from[2]);
    const lead = foldSearch(from[1]);
    if (place && /^(?:food|foods|dishes|recipes|meals|cuisine|cuisines)$/.test(lead)) return null;
    const exact = place ? dishRecords().filter((dish) => [dish.name, ...(dish.aliases || [])].some((name) => foldSearch(name) === lead)) : [];
    const dishes = exact.length ? exact.slice(0, 3) : place ? nearestDishes(from[1]) : [];
    if (place && dishes.length === 1) {
      const dish = dishes[0];
      const recorded = (dish.countryCodes || []).includes(place.code);
      const where = (dish.countries || []).join(', ');
      return { dishes, notice: recorded ? `${dish.name} is recorded in ${place.name}.${dish.recipeId ? '' : ' No published recipe is stored for it.'}` : `${dish.name} is not recorded in ${place.name}.${where ? ` It is recorded in ${where}.` : ''}` };
    }
    if (place && dishes.length > 1) return { dishes, notice: `Which dish did you mean in ${place.name}?` };
    if (place) return { dishes: [], notice: `No stored dish matches “${from[1].trim()}” in ${place.name}.` };
  }
  const dishes = nearestDishes(asked);
  if (dishes.length === 1) {
    const dish = dishes[0];
    return { dishes, notice: dish.recipeId ? `Showing ${dish.name}.` : `No published recipe is stored for ${dish.name}.` };
  }
  if (dishes.length > 1) return { dishes, notice: 'Which dish did you mean?' };
  return null;
}

// Retrieval stays in the body. The plan is added once for the cook's original words.
// Words that name a kind of food, not a dish. "Curry" is not Jamaican Curry Goat, and "Soup" is not every soup.
const KIND_OF_FOOD = new Set(['soup', 'stew', 'salad', 'curry', 'rice', 'bread', 'cake', 'pie', 'sauce', 'noodles', 'pasta', 'beans', 'chicken', 'beef', 'pork', 'fish', 'shrimp', 'eggs', 'potatoes', 'cookies', 'dessert', 'breakfast', 'dinner', 'lunch', 'snack', 'drink', 'tea', 'punch', 'stuffing', 'gravy', 'dressing', 'casserole']);

// A recipe is a dish when it is the dish the record links to, is named exactly like it, begins with its name, or is named by it as the
// last words of its title: "Chicken and Sausage Gumbo" and "Seafood Paella" are Gumbo and Paella. A dish record with no link to a
// recipe therefore never hides a written recipe, and the cook is not offered a new draft of a dish the catalog already has.
function recipeIsDish(recipe, dish) {
  if (dish.recipeId && dish.recipeId === recipe?.id) return true;
  const title = foldSearch(String(recipe?.title || '').replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim());
  return [dish.name, ...(dish.aliases || [])].some((name) => {
    const folded = foldSearch(name);
    if (!folded) return false;
    if (title === folded || title.startsWith(`${folded} `)) return true;
    return folded.length >= 4 && !KIND_OF_FOOD.has(folded) && title.endsWith(` ${folded}`);
  });
}

export function cityNotice(place) {
  if (place?.kind !== 'city' || !place.countryName) return '';
  return `${place.name} is in ${place.countryName}. These are ${place.countryName} dishes. Cuisine does not keep a separate list for ${place.name}.`;
}

export function searchCatalog(recipes, options = {}) {
  // Every name for the lunar new year finds the same collection; "Chinese" is not read as a country filter here.
  if (/\b(?:chinese|korean|vietnamese) new year\b|\bt[eế]t\b|\bseollal\b|\bspring festival\b/i.test(String(options.q || ''))) {
    return searchCatalog(recipes, { ...options, q: String(options.q).replace(/\b(?:chinese|korean|vietnamese) new year\b|\bt[eế]t\b|\bseollal\b|\bspring festival\b/gi, 'lunar new year') });
  }
  // "I'd like to make Bakso tonight" is a search for Bakso. The wrapper words are never spell-corrected into dishes.
  const shell = options.q ? stripRequestShell(options.q) : '';
  if (shell && shell !== String(options.q).trim()) return searchCatalog(recipes, { ...options, q: shell });
  const bare = !options.country && !options.cuisine && !options.diet && !(options.diets || []).length && !options.meal && !options.difficulty && !options.source && !options.ingredients && !Number(options.time) && !filtersActive(recipeFilters({ avoid: options.avoid, creator: options.creator, ai: options.ai, tested: options.tested }));
  const inspiration = bare ? thanksgivingInspiration(recipes, options.q || '') : null;
  if (inspiration) return inspiration;
  let result = searchCatalogBody(recipes, { ...options, askedQuery: options.askedQuery ?? options.q });
  const asked = String(options.q || '');
  const heard = asked ? interpretCookingRequest(asked) : null;
  // A diet or allergen limit in the words ("nut free pad thai") is a constraint. It is never spell-corrected away or dropped.
  const limited = Boolean(asked) && (parseSearchIntent(options).diets || []).length > 0;
  const spelled = heard && heard.intent === 'find_or_create_recipe' && !limited && !heard.diet && !heard.minutes && !heard.excluded?.length && !heard.excludedGear?.length && !heard.required?.length && !heard.price && !heard.occasion && !heard.technique ? nearestDishes(asked) : [];
  if (spelled.length === 1 && result.recipes?.length && !result.recipes.some((recipe) => recipeIsDish(recipe, spelled[0]))) {
    result = { ...result, recipes: [], total: 0, dishes: spelled, notice: `Showing ${spelled[0].name}.` };
  }
  if (limited && result.total && asked) {
    // A limit can remove the dish that was asked for. Offering other dishes is fine only when the page says so.
    const bare = searchCatalogBody(recipes, { ...options, q: asked.replace(DIET_WORD, ' ').replace(/\s+/g, ' ').trim(), diet: '', diets: [], correct: false, cookingResolved: false });
    const asked_ids = new Set((bare.recipes || []).map((recipe) => recipe.id));
    const kept = (result.recipes || []).some((recipe) => asked_ids.has(recipe.id));
    if (asked_ids.size && !kept && !result.notice) {
      const lead = bare.recipes[0].title;
      result = { ...result, notice: `No saved ${lead} recipe fits this limit as written, so ${lead} is not shown. These are other recipes that fit the limit.` };
    }
  }
  const recovered = !limited && !result.total && !(result.dishes || []).length && !result.notice && !(result.clarifications || []).length ? recoverEmptyDishSearch(asked, heard) : null;
  const base = recovered ? { ...result, dishes: recovered.dishes, notice: recovered.notice } : result;
  const extras = [];
  if (!base.total && !base.notice && (base.alternatives || []).some((item) => item.constraintNote) && !(base.dishes || []).length) extras.push('No saved recipe uses every food in this search. The close matches below say what each one is missing.');
  if (heard && !base.total && !base.notice && heard.intent === 'find_or_create_recipe' && (limited || heard.diet || heard.minutes || heard.excluded?.length || heard.excludedGear?.length || heard.required?.length)) extras.push('No saved recipe meets every part of this search. No constraint was dropped to fill this list.');
  if (!base.total && !(base.dishes || []).length && /\bstreet food\b/i.test(asked)) extras.push('Cuisine does not have a stored street-food list for this place.');
  // A city is placed in its country. The page says so, because Cuisine does not keep city-level lists.
  if (!base.notice && cityNotice(base.geographic)) extras.push(cityNotice(base.geographic));
  let noticed = extras.length ? { ...base, notice: [base.notice, ...extras].filter(Boolean).join(' ') } : base;
  // A recipe whose name is exactly what was typed comes first, whatever else the reading of the sentence found. "Roast Chicken" is the
  // recipe called Roast Chicken, not a technique plus a food, and "Beignets" is not turned into another dish.
  // A misspelled name that the sentence reader refused ("shrmp scampi" is not a cooking request to it) still finds its dish.
  if (bare && asked && !noticed.recipes?.length && !noticed.corrected && options.correct !== false) {
    const fuzzyMatch = fuzzyNamedMatch(asked, recipes);
    const fuzzy = fuzzyMatch.recipes;
    if (fuzzy.length) {
      const fixedName = fuzzyMatch.corrected;
      // The corrected name goes through the same dish-identity gate as a typed one, so a simplified version stays labelled as one.
      noticed = guardSearchResult(fixedName, { ...noticed, recipes: fuzzy, total: fuzzy.length, notice: '', dishes: [], suggestions: [], clarifications: [], corrected: fixedName, asked: asked.trim() });
    }
  }
  const named = bare ? recipesNamed(recipes, asked) : [];
  if (named.length) {
    const first = new Set(named.map((recipe) => recipe.id));
    const rest = (noticed.recipes || []).filter((recipe) => !first.has(recipe.id));
    const contradicting = /^(?:No saved recipe|Showing |No recipe)/i.test(String(noticed.notice || ''));
    noticed = guardSearchResult(asked, { ...noticed, recipes: [...named, ...rest], total: Math.max(Number(noticed.total) || 0, named.length + rest.length), ...(contradicting ? { notice: '', dishes: (noticed.dishes || []).filter((dish) => !named.some((recipe) => recipeIsDish(recipe, dish))), suggestions: [] } : {}) });
    // The dish reader may ask which of several dishes was meant. A recipe called exactly what was typed is still shown.
    if (!noticed.recipes?.length) noticed = { ...noticed, recipes: named, total: named.length };
  }
  const collapsed = collapseSameDish(noticed.recipes || [], recipes);
  if (collapsed.length !== (noticed.recipes || []).length) noticed = { ...noticed, recipes: collapsed, total: Math.max(collapsed.length, (Number(noticed.total) || 0) - ((noticed.recipes || []).length - collapsed.length)) };
  if (options.plan === false) return noticed;
  return { ...noticed, plan: buildSearchPlan(asked, noticed) };
}

// A recipe that declares `duplicateOf` is the same dish as another recipe in the catalog, kept so older links, menus and saved lists still
// open. Lists show the original once. Nothing is merged by guessing: only a declared duplicate whose original is present is collapsed, and
// community, creator and unrelated regional recipes are never touched.
function collapseSameDish(list, all = list) {
  const present = new Set(all.map((recipe) => recipe.id));
  return list.filter((recipe) => !(recipe.duplicateOf && recipe.duplicateOf !== recipe.id && present.has(recipe.duplicateOf)));
}

// Recipes whose title or alternative name is exactly the typed words, ignoring case, accents, a bracketed note and the word "recipe".
function recipesNamed(recipes, asked) {
  const plain = (text) => foldSearch(String(text || '').replace(/\([^)]*\)/g, ' ').replace(/\brecipes?\b/gi, ' ').replace(/\s+/g, ' ').trim());
  const needle = plain(asked);
  if (needle.length < 3) return [];
  return recipes.filter((recipe) => [recipe.title, ...(recipe.aliases || [])].some((name) => plain(name) === needle));
}

// Stored dishes join the country catalog. A meal filter keeps untagged dishes visible as unrecorded.
export function mergeDishCatalog(base, stored = [], options = {}) {
  const meal = String(options.meal || '');
  const time = Number(options.time) || 0;
  const code = String(options.country || '');
  const needle = foldSearch(options.q || '');
  const place = Boolean(code) && (!needle || foldSearch(options.placeName || '') === needle);
  const relevant = stored.filter((dish) => (!code || (dish.countryCodes || []).includes(code)) && (code || needle));
  const storedByName = new Map(relevant.flatMap((dish) => [dish.name, ...(dish.aliases || [])].map((name) => [foldSearch(name), dish])));
  const enrich = (dish) => {
    const extra = storedByName.get(foldSearch(dish.name));
    if (!extra) return dish;
    return { ...dish, image: dish.image || extra.image || '', imageCredit: dish.imageCredit || extra.imageCredit || '', imageSource: dish.imageSource || extra.imageSource || '' };
  };
  const seen = new Set([...(base.dishes || []), ...(base.unrecorded || [])].map((dish) => foldSearch(dish.name)));
  const extra = relevant.filter((dish) => {
    if (seen.has(foldSearch(dish.name))) return false;
    if (place) return true;
    const names = [dish.name, ...(dish.aliases || [])].map((name) => foldSearch(name));
    return names.some((name) => name === needle || name.startsWith(`${needle} `) || name.split(' ').some((word) => word.startsWith(needle)));
  });
  const all = [...(base.dishes || []), ...(base.unrecorded || [])].map(enrich).concat(extra);
  if (time > 0) return { dishes: [], unrecorded: [] };
  if (meal) return { dishes: all.filter((dish) => (dish.meals || []).includes(meal)), unrecorded: all.filter((dish) => !(dish.meals || []).includes(meal)) };
  return { dishes: all, unrecorded: [] };
}

// A new sentence replaces meal, time, diet, and avoid that were inferred from the previous sentence.
// A filter the cook pinned stays until the new sentence names that kind of constraint.
export function replaceInferredFilters(current = {}, query = '', pinned = {}) {
  const heard = parseSearchIntent({ q: query });
  const cooking = interpretCookingRequest(query);
  const meal = heard.meal || cooking.meal || (pinned.meal ? String(current.meal || '') : '');
  const time = Number(heard.time) > 0 ? String(heard.time)
    : Number(cooking.minutes) > 0 ? String(cooking.minutes)
      : (pinned.time ? String(current.time || '') : '');
  const diets = listOf([heard.diet, ...(Array.isArray(heard.diets) ? heard.diets : []), cooking.diet], canonicalDiet);
  const avoid = listOf([...(Array.isArray(heard.avoid) ? heard.avoid : listOf(heard.avoid, canonicalAvoid)), ...(cooking.excluded || [])], canonicalAvoid);
  const ingredients = cooking.required?.length && !cooking.dish ? cooking.required.join(',') : '';
  return {
    meal,
    time,
    diet: diets.join(','),
    avoid: avoid.join(','),
    ingredients,
    country: cooking.country || '',
  };
}
