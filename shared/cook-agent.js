import { cuisinePlace } from './world.js';
import { foodKey, pantryReadiness, rankPantryRecipes, sameFood } from './pantry-match.js';
import { recipeNeedsGear, GEAR_RULES } from './cooking-intent.js';
import { canonicalDiet, fitsDiet } from './recipe-filters.js';
import { seedRegions } from './catalog-regions.js';

// The assistant proposes. Quantity math stays in the pantry matcher.
// Nothing here writes a grocery list, a meal plan, or a post.
//
// A request has hard limits and soft signals.
//   Hard: the time, the meal, a diet, gear the cook does not have, a named protein, a named region.
//         A recipe that breaks one is never offered as a fit.
//   Soft: how many of the named foods a recipe uses, and how little it still needs.
// Where the cook is does not choose what they cook. A saved country is used only when the cook asks for something
// "local" or "from my country". Nothing here reads a location from the device.
const FILLER = /^(some|a|an|the|my|our|tonight|today|left|ready|also)$/i;
const STAPLE = /^(?:oil|salt|water|cooking oil|vegetable oil)$/i;
const PROTEIN = /^(?:chicken|beef|pork|lamb|goat|mutton|turkey|duck|fish|salmon|tuna|cod|tilapia|shrimps?|prawns?|eggs?|tofu|sausages?|bacon|ham|steak|lentils?|beans?|chickpeas?)$/i;
const DEFINING = /\b(?:chicken|beef|pork|lamb|goat|mutton|turkey|duck|fish|salmon|tuna|cod|tilapia|shrimps?|prawns?|eggs?|tofu|sausages?|bacon|ham|steak|rice|pasta|spaghetti|noodles?|bread|buns?|tortillas?|cheese|mozzarella|cheddar|egusi|palm nut)\b/i;
const MEALS = /\b(breakfast|brunch|lunch|supper|dinner)\b/i;
const DIETS = /\b(vegetarian|vegan|gluten[- ]free|dairy[- ]free|nut[- ]free|peanut[- ]free|egg[- ]free|shellfish[- ]free|pescatarian|halal|kosher|low[- ]carb|high[- ]protein)\b/gi;
// Words that start the next thought, so a list of foods stops before them.
const CLAUSE_END = /(?:,|;|\band)?\s*\b(?:i(?:'m|\s+(?:want|need|would|do not|don't|dont|have\s+(?:no|only|\d)|only|am|'m))|we(?:'re|\s+(?:want|need|are))|what|which|how|can i|could i|should i|that\s+(?:takes|is|are|can)|so that|but|because|for\s+(?:dinner|lunch|breakfast|brunch|supper|tonight|today)|(?:and\s+)?(?:i(?:'m| am)\s+)?cooking\s+for|in\s+(?:about\s+)?(?:\d|an?\s+hour|half)|within|under|no\s+(?:oven|stove|microwave|blender)|without|please|thanks)\b.*$/i;
const NUMBER_WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12 };
const SERVINGS_CLAUSE = /\b(?:(?:and\s+)?(?:i(?:'m| am)\s+)?cooking\s+for|for|serves|feed)\s+(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\s*(?:people|persons|servings|portions|guests)?\b/i;
const REGIONS = [
  [/\bafrican?\b/i, 'Africa'], [/\bcaribbean\b|\bwest indian\b|\bisland food\b/i, 'Caribbean'], [/\basian\b/i, 'Asia'], [/\beuropean\b/i, 'Europe'],
  [/\bmediterranean\b/i, 'Mediterranean'], [/\b(?:north american|american)\b/i, 'North America'],
];
const GEAR_WORDS = Object.entries(GEAR_RULES).filter(([, rule]) => rule.ask).map(([name]) => name);
const GEAR_NAMES = { oven: 'an oven', stove: 'a stove', microwave: 'a microwave', blender: 'a blender', refrigerator: 'a refrigerator' };

function findMinutes(raw) {
  const text = raw.toLowerCase();
  if (/\b(?:half an hour|half hour|30 mins?)\b/.test(text)) return 30;
  const hours = text.match(/\b(\d{1,2}(?:\.\d)?|an?|one|two|three)\s*(?:hours?|hrs?)\b/);
  if (hours) {
    const words = { a: 1, an: 1, one: 1, two: 2, three: 3 };
    const value = Number(hours[1]) || words[hours[1]];
    const extra = Number((text.match(/\b(\d{1,2})\s*(?:min|minutes|mins)\b/) || [])[1]) || 0;
    const total = Math.round(value * 60) + extra;
    return total > 0 && total <= 300 ? total : null;
  }
  const minutes = Number((text.match(/\b(\d{1,3})\s*(?:min|minutes|mins)\b/) || [])[1]) || null;
  return minutes && minutes <= 300 ? minutes : null;
}

function findServings(raw) {
  const hit = String(raw || '').match(SERVINGS_CLAUSE);
  if (!hit) return null;
  const value = Number(hit[1]) || NUMBER_WORDS[String(hit[1]).toLowerCase()] || null;
  return value && value >= 1 && value <= 24 ? value : null;
}

// Gear the cook says they do not have: "I don't have an oven", "no stove", "without a microwave".
function findMissingGear(raw) {
  const out = new Set();
  const pattern = /\b(?:i\s+(?:do not|don't|dont|do n't)\s+(?:have|own|use)|i\s+have\s+no|we\s+(?:do not|don't)\s+have|no|without|can't use|cannot use|cant use|lack(?:ing)?|broken)\s+(?:an?\s+|the\s+|my\s+|any\s+|a working\s+)?([a-z-]+(?:\s[a-z-]+)?)/gi;
  let match;
  while ((match = pattern.exec(raw))) {
    const word = match[1];
    for (const name of GEAR_WORDS) if (GEAR_RULES[name].ask.test(word)) out.add(name);
  }
  return [...out];
}

export function readCookRequest(text, options = {}) {
  const raw = String(text || '').replace(/[‘’]/g, "'").trim().slice(0, 500);
  const minutes = findMinutes(raw);
  const servings = findServings(raw);
  const staples = /\b(?:plus|and|with)\s+(?:some\s+)?(?:oil|salt|water)\b|\bstaples?\b.*\b(?:fine|ok|okay|allowed|available)\b|\b(?:oil|salt)\s*(?:,|and)\s*(?:salt|water|oil)\b/i.test(raw);
  // "I have eggs", "I've got eggs", "what can I make with eggs", "cook something using eggs".
  const have = raw.match(/\b(?:i have|i've got|i got|(?:make|cook|do|use)\s+(?:something\s+|anything\s+)?(?:with|using)|using)\s+([^.?!]+)/i);
  const ingredients = have ? have[1]
    .replace(CLAUSE_END, '')
    .replace(/\b\d{1,3}\s*(?:min|minutes|mins)\b/ig, '')
    .replace(SERVINGS_CLAUSE, '')
    .split(/,|\band\b/i)
    // "only eggs", "plus oil": keep the food. A trailing question ("what can I make in") is not a food.
    .map((part) => part.trim().replace(/^(?:(?:only|just|plus|also|some|a|an|the|my|fresh)\s+)+/i, '').replace(/\b(?:what|which|how|can|could|should)\b.*$/i, '').trim())
    .filter((name) => name && !FILLER.test(name) && !/^\d+$/.test(name) && !SERVINGS_CLAUSE.test(name) && !/\b(?:min|minutes|mins)\b/i.test(name) && name.split(' ').length <= 4)
    .slice(0, 20) : [];
  let place = null;
  for (const word of raw.toLowerCase().split(/[^a-z]+/)) {
    const found = cuisinePlace(word);
    if (found) { place = { code: found.code, name: found.name }; break; }
  }
  let region = '';
  if (!place) for (const [pattern, label] of REGIONS) if (pattern.test(raw)) { region = label; break; }
  // A saved country is a place to look only when the cook asks for local food. It is never inferred from where they are.
  const local = /\b(?:local|near me|from here|where i live|in my (?:area|country|region)|from my (?:country|region)|my country)\b/i.test(raw);
  if (!place && !region && local && options.country) {
    const home = cuisinePlace(String(options.country));
    if (home) place = { code: home.code, name: home.name };
  }
  const meal = (raw.match(MEALS) || [])[1]?.toLowerCase() || '';
  const diets = [...new Set([...raw.matchAll(DIETS)].map((hit) => canonicalDiet(hit[1])))];
  // At the store. The answer stays on the screen: no microphone is kept open, and nothing is bought or saved for the cook.
  const store = /\b(?:at the (?:grocery |super)?(?:store|market|shop)|in the (?:grocery )?(?:store|aisle)|grocery shopping|supermarket|i am shopping|i'm shopping|shopping now|what (?:do i|should i) (?:need to )?buy)\b/i.test(raw);
  return { text: raw, minutes, servings, ingredients, place, region, meal, diets, gearMissing: findMissingGear(raw), local, staples, store };
}

export function isCookPlan(request, recipeId = '') {
  return Boolean(recipeId || request.store || request.place || request.region || request.meal || request.minutes || request.ingredients.length || request.diets?.length || request.gearMissing?.length);
}

function summary(recipe, readiness, why = []) {
  return {
    id: recipe.id,
    title: recipe.title,
    cuisine: recipe.cuisine || '',
    minutes: Number(recipe.minutes) || null,
    author: recipe.author || '',
    label: readiness.label,
    why,
    missing: readiness.missing.map((line) => ({ name: line.name, amount: line.amount, unit: line.unit, text: line.text })),
    unknown: readiness.unknown.map((line) => line.text),
  };
}

function pantryFor(mentioned, pantry) {
  const rows = Array.isArray(pantry) ? pantry.filter((row) => row?.name) : [];
  const extra = mentioned.filter((name) => !rows.some((row) => foodKey(row.name) === foodKey(name))).map((name) => ({ name, amount: '', unit: '', uncertain: true }));
  return [...rows, ...extra];
}

function placeMatches(recipe, place) {
  if (!place) return true;
  const named = cuisinePlace(recipe.cuisine);
  return named?.code === place.code || String(recipe.cuisine || '').toLowerCase() === place.name.toLowerCase() || cuisinePlace(recipe.country)?.code === place.code;
}

export function recipeRegions(recipe) {
  return seedRegions[recipe.country] || seedRegions[recipe.cuisine] || (recipe.regions || []);
}

const usesFood = (recipe, name) => (recipe.ingredients || []).some((item) => sameFood(item.name, name) || String(item.name).toLowerCase().includes(String(name).toLowerCase().replace(/s$/, '')));
const STALE_DAYS = 14;
const REPEAT_DAYS = 14;

// What the cook chose to share from this device: dishes cooked, dishes saved, ideas marked "not for me". It only reorders and
// filters the published list. It never adds a dish, never changes a limit, and it is not stored here.
export function cleanSignals(raw, recipes = [], now = Date.now()) {
  if (!raw || typeof raw !== 'object') return null;
  const known = new Map((recipes || []).map((recipe) => [recipe.id, recipe]));
  const ids = (list, cap) => (Array.isArray(list) ? list : []).map((entry) => String(entry?.id ?? entry ?? '').slice(0, 80)).filter((id) => known.has(id)).slice(0, cap);
  const cooked = (Array.isArray(raw.cooked) ? raw.cooked : []).slice(0, 60).map((entry) => ({ id: String(entry?.id || '').slice(0, 80), at: Number(entry?.at) || 0 })).filter((entry) => known.has(entry.id) && entry.at > 0 && entry.at <= now + 60000);
  const saved = ids(raw.saved, 200);
  const dismissed = ids(raw.dismissed, 100);
  if (!cooked.length && !saved.length && !dismissed.length) return null;
  const cuisines = new Map();
  for (const id of [...cooked.map((entry) => entry.id), ...saved]) { const key = String(known.get(id).cuisine || '').toLowerCase(); if (key) cuisines.set(key, (cuisines.get(key) || 0) + 1); }
  return { cooked, saved, dismissed, cuisines, known };
}

// Saved inventory is not confirmed inventory. Rows nobody has touched in two weeks are listed so the cook can check them.
export function staleItems(pantry, now = Date.now(), mentioned = []) {
  const said = new Set(mentioned.map((name) => foodKey(name)));
  return (Array.isArray(pantry) ? pantry : []).filter((row) => {
    if (!row?.name || said.has(foodKey(row.name))) return false;
    const touched = Date.parse(row.updatedAt || row.purchased || '');
    return Number.isFinite(touched) && now - touched > STALE_DAYS * 86400000;
  }).map((row) => row.name);
}

function limits(request) {
  const out = [];
  if (request.meal) out.push(`${request.meal} recipes only`);
  if (request.minutes) out.push(`ready in ${request.minutes} minutes or less`);
  for (const gear of request.gearMissing || []) out.push(`no ${gear} needed`);
  for (const diet of request.diets || []) out.push(diet);
  if (request.region) out.push(`${request.region} dishes`);
  return out;
}

export function proposeCook(request, recipes, pantry = [], recipeId = '', options = {}) {
  const stock = pantryFor(request.ingredients, pantry);
  // Oil, salt and water count as available only when the cook says so ("plus oil and salt", "staples are fine").
  const staples = request.staples === true || request.ingredients.some((name) => STAPLE.test(String(name).trim()));
  const notes = [staples ? 'Oil, salt and water count as available, as you said.' : 'Oil, salt, and water are not assumed to be at home.'];
  const actions = [
    { id: 'open', label: 'Open recipe', needsConfirmation: false },
    { id: 'cook', label: 'Cook hands-free with AI Chef', needsConfirmation: false },
    { id: 'grocery', label: 'Add missing to grocery list', needsConfirmation: true },
    { id: 'plan', label: 'Place it on a day in your plan', needsConfirmation: true },
  ];
  if (request.store) {
    notes.unshift('You are shopping, so this stays on the screen. Nothing listens, and nothing is added until you tap.');
    actions.push({ id: 'list', label: 'Open the grocery list', needsConfirmation: false }, { id: 'scan', label: 'Scan a receipt or groceries to review', needsConfirmation: true });
    notes.push('A scanned receipt is reviewed by you before My Kitchen changes, and a receipt does not prove the food is still there later.');
  }
  const stale = staleItems(pantry, options.now ?? Date.now(), request.ingredients);
  const clock = options.now ?? Date.now();
  const signals = cleanSignals(options.signals, recipes, clock);
  const cookServings = Number(request.servings) > 0 ? Number(request.servings) : null;
  const understood = (recipe) => ({ store: Boolean(request.store), place: request.place?.name || '', region: request.region || '', meal: request.meal || '', minutes: request.minutes, servings: cookServings, ingredients: request.ingredients, gearMissing: request.gearMissing || [], diets: request.diets || [], recipeId: recipe || '', pantryItems: Array.isArray(pantry) ? pantry.length : 0, stale });
  if (stale.length) notes.push(`${stale.length === 1 ? 'One item in My Kitchen was' : `${stale.length} items in My Kitchen were`} last updated over ${STALE_DAYS} days ago: ${stale.slice(0, 5).join(', ')}${stale.length > 5 ? ', and more' : ''}. Check ${stale.length === 1 ? 'it is' : 'they are'} still there before you rely on ${stale.length === 1 ? 'it' : 'them'}.`);
  if (recipeId) {
    const recipe = recipes.find((item) => item.id === recipeId);
    if (!recipe) return { understood: { ...understood(recipeId), place: '' }, notes: ['That recipe is not in the published catalog.'], options: [], longer: [], actions };
    const review = pantryReadiness(recipe, stock, { servings: cookServings || recipe.servings, assumeStaples: false });
    return { understood: { ...understood(recipeId), place: recipe.cuisine || '', minutes: Number(recipe.minutes) || null }, notes, options: [summary(recipe, review)], longer: [], actions };
  }
  let pool = (recipes || []).filter((recipe) => Array.isArray(recipe.ingredients) && recipe.ingredients.length);
  if (signals?.dismissed.length) {
    const before = pool.length;
    pool = pool.filter((recipe) => !signals.dismissed.includes(recipe.id));
    if (pool.length < before) notes.push(`${before - pool.length === 1 ? 'One dish you marked not for me is' : `${before - pool.length} dishes you marked not for me are`} left out.`);
  }
  if (request.place) {
    const local = pool.filter((recipe) => placeMatches(recipe, request.place));
    if (local.length || request.strictPlace) pool = local;
    else notes.push(`No published recipe is filed under ${request.place.name}.`);
  }
  if (request.region) {
    const inRegion = pool.filter((recipe) => recipeRegions(recipe).includes(request.region));
    if (inRegion.length) pool = inRegion;
    else notes.push(`No published recipe is filed under ${request.region}.`);
  }
  // Hard limits. These never relax. When nothing is left, the answer says what was asked and offers a draft.
  if (request.meal) pool = pool.filter((recipe) => !Array.isArray(recipe.meals) || !recipe.meals.length || recipe.meals.includes(request.meal));
  for (const gear of request.gearMissing || []) pool = pool.filter((recipe) => !recipeNeedsGear(recipe, gear));
  for (const diet of request.diets || []) pool = pool.filter((recipe) => fitsDiet(recipe, diet));
  const within = request.minutes ? pool.filter((recipe) => Number(recipe.minutes) > 0 && Number(recipe.minutes) <= request.minutes) : pool;
  const longer = request.minutes ? pool.filter((recipe) => Number(recipe.minutes) > request.minutes) : [];
  if (request.minutes && !within.length) notes.push(`No published recipe here fits in ${request.minutes} minutes.`);
  else if (request.minutes && longer.length) notes.push(`${longer.length === 1 ? 'One published recipe is' : `${longer.length} published recipes are`} longer than ${request.minutes} minutes.`);
  const limit = limits(request);
  if (limit.length) notes.push(`Applied as limits, not preferences: ${limit.join(', ')}.`);
  // With named foods, a recipe must use at least one of them, and the ones that use more come first. A recipe that is
  // missing a defining food (the meat, fish, eggs, rice, pasta, bread, cheese it is built on) is "explore more", not an
  // answer, and one or two other missing foods make it "almost ready". Recipes that need nothing more come first,
  // then recipes that use a named protein, then recipes that use more of the named foods.
  const named = request.ingredients.filter((name) => !STAPLE.test(String(name).trim()));
  const proteins = named.filter((name) => PROTEIN.test(name.trim().split(' ').slice(-1)[0] || name));
  const usedCount = (recipe) => named.filter((name) => usesFood(recipe, name)).length;
  const usesNamed = (recipe) => !named.length || usedCount(recipe) >= 1;
  const buildsOn = (readiness) => readiness.missing.some((line) => DEFINING.test(line.name));
  const score = (recipe) => proteins.filter((name) => usesFood(recipe, name)).length;
  // Variety and taste only break ties. A dish cooked in the last two weeks comes later; a cuisine the cook has cooked or saved comes earlier.
  const daysSinceCooked = (recipe) => { const hit = (signals?.cooked || []).filter((entry) => entry.id === recipe.id).sort((a, b) => b.at - a.at)[0]; return hit ? Math.floor((clock - hit.at) / 86400000) : null; };
  const repeat = (recipe) => { const days = daysSinceCooked(recipe); return days !== null && days < REPEAT_DAYS ? 1 : 0; };
  const affinity = (recipe) => (signals ? signals.cuisines.get(String(recipe.cuisine || '').toLowerCase()) || 0 : 0);
  const order = (list) => list
    .filter(({ recipe, readiness }) => readiness.group !== 'more' && !buildsOn(readiness) && usesNamed(recipe))
    .map((item, place) => ({ ...item, place }))
    .sort((a, b) => (a.readiness.missing.length ? 1 : 0) - (b.readiness.missing.length ? 1 : 0) || score(b.recipe) - score(a.recipe) || usedCount(b.recipe) - usedCount(a.recipe) || repeat(a.recipe) - repeat(b.recipe) || affinity(b.recipe) - affinity(a.recipe) || a.place - b.place);
  const readinessOpts = { assumeStaples: staples, ...(cookServings ? { servings: cookServings } : {}) };
  const ranked = order(rankPantryRecipes(within, stock, readinessOpts));
  const fits = ranked.filter(({ readiness }) => !readiness.missing.length);
  // A general meal recommendation can require shopping. Pantry-specific requests retain their fit rules.
  const closest = !ranked.length && !named.length && !stock.length && !request.store
    ? within.filter(recipe => recipe.steps?.length && recipe.quality?.status !== 'blocked')
      .sort((a, b) => (Number(a.minutes) || Infinity) - (Number(b.minutes) || Infinity))
      .slice(0, 4).map(recipe => ({ recipe, readiness: pantryReadiness(recipe, stock, readinessOpts) }))
    : ranked;
  if (named.length && !fits.length) notes.push(`No published recipe uses only ${named.join(', ')}${staples ? ' and kitchen staples' : ''}${limit.length ? ' with those limits' : ''}. ${closest.length ? 'The closest are below, with what each still needs. ' : ''}You can also ask Cuisine to write an AI-assisted draft from just those foods.`);
  else if (!named.length && !within.length && !longer.length) notes.push('Nothing published fits all of that. Ask Cuisine to write an AI-assisted draft, or loosen one limit.');
  // Why this dish: only facts that are true of the recipe and the request.
  const reasons = (recipe) => {
    const out = [];
    if (request.minutes && Number(recipe.minutes) > 0) {
      out.push(Number(recipe.minutes) <= request.minutes
        ? `${recipe.minutes} minutes, inside your ${request.minutes}`
        : `${recipe.minutes} minutes, longer than your ${request.minutes}`);
    }
    const used = named.filter((name) => usesFood(recipe, name));
    if (used.length) out.push(`uses ${used.join(', ')} from what you named`);
    if ((request.gearMissing || []).length) out.push(`needs no ${request.gearMissing.join(' or ')}`);
    if (request.meal && Array.isArray(recipe.meals) && recipe.meals.includes(request.meal)) out.push(`filed as a ${request.meal} dish`);
    if (request.region && recipeRegions(recipe).includes(request.region)) out.push(`${recipe.cuisine || recipe.country} is in ${request.region}`);
    else if (request.place) out.push(`${request.place.name} cooking${request.local ? ', as you asked for local food' : ''}`);
    if (signals) {
      const days = daysSinceCooked(recipe);
      if (days !== null && days < REPEAT_DAYS) out.push(`you cooked it ${days === 0 ? 'today' : days === 1 ? 'yesterday' : `${days} days ago`}, so it is listed after fresher ideas`);
      const liked = affinity(recipe);
      if (liked >= 2) out.push(`you have cooked or saved ${liked} ${recipe.cuisine} dishes`);
    }
    return out;
  };
  const options_ = closest.slice(0, 4).map(({ recipe, readiness }) => summary(recipe, readiness, reasons(recipe)));
  const over = order(rankPantryRecipes(longer, stock, readinessOpts)).slice(0, 3).map(({ recipe, readiness }) => summary(recipe, readiness, reasons(recipe)));
  const used = signals ? { cooked: signals.cooked.length, saved: signals.saved.length, dismissed: signals.dismissed.length } : null;
  return { understood: { ...understood(''), ...(used ? { signals: used } : {}) }, notes, options: options_, longer: over, actions };
}

export { GEAR_NAMES };
