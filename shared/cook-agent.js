import { cuisinePlace } from './world.js';
import { foodKey, pantryReadiness, rankPantryRecipes, sameFood } from './pantry-match.js';

// The assistant proposes. Quantity math stays in the pantry matcher.
// Nothing here writes a grocery list, a meal plan, or a post.
const FILLER = /^(some|a|an|the|my|our|tonight|today|left|ready|also)$/i;

export function readCookRequest(text) {
  const raw = String(text || '').trim().slice(0, 500);
  const minutes = Number((raw.match(/\b(\d{1,3})\s*(?:min|minutes|mins)\b/i) || [])[1]) || null;
  const staples = /\b(?:plus|and|with)\s+(?:some\s+)?(?:oil|salt|water)\b|\bstaples?\b.*\b(?:fine|ok|okay|allowed|available)\b|\b(?:oil|salt)\s*(?:,|and)\s*(?:salt|water|oil)\b/i.test(raw);
  // "I have eggs", "I've got eggs", "what can I make with eggs", "cook something using eggs".
  const have = raw.match(/\b(?:i have|i've got|i got|(?:make|cook|do|use)\s+(?:something\s+|anything\s+)?(?:with|using)|using)\s+([^.?!]+)/i);
  const ingredients = have ? have[1]
    .replace(/\b\d{1,3}\s*(?:min|minutes|mins)\b/ig, '')
    .split(/,|\band\b/i)
    // "only eggs", "plus oil": keep the food. A trailing question ("what can I make in") is not a food.
    .map((part) => part.trim().replace(/^(?:(?:only|just|plus|also|some|a|an|the|my|fresh)\s+)+/i, '').replace(/\b(?:what|which|how|can|could|should)\b.*$/i, '').trim())
    .filter((name) => name && !FILLER.test(name) && !/^\d+$/.test(name))
    .slice(0, 20) : [];
  let place = null;
  for (const word of raw.toLowerCase().split(/[^a-z]+/)) {
    const found = cuisinePlace(word);
    if (found) { place = { code: found.code, name: found.name }; break; }
  }
  return { text: raw, minutes: minutes && minutes <= 300 ? minutes : null, ingredients, place, staples };
}

export function isCookPlan(request, recipeId = '') {
  return Boolean(recipeId || request.place || request.minutes || request.ingredients.length);
}

function summary(recipe, readiness) {
  return {
    id: recipe.id,
    title: recipe.title,
    cuisine: recipe.cuisine || '',
    minutes: Number(recipe.minutes) || null,
    author: recipe.author || '',
    label: readiness.label,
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
  return named?.code === place.code || String(recipe.cuisine || '').toLowerCase() === place.name.toLowerCase();
}

export function proposeCook(request, recipes, pantry = [], recipeId = '') {
  const stock = pantryFor(request.ingredients, pantry);
  // Oil, salt and water count as available only when the cook says so ("plus oil and salt", "staples are fine").
  const staples = request.staples === true || request.ingredients.some((name) => /^(?:oil|salt|water|cooking oil|vegetable oil)$/i.test(String(name).trim()));
  const notes = [staples ? 'Oil, salt and water count as available, as you said.' : 'Oil, salt, and water are not assumed to be at home.'];
  const actions = [
    { id: 'open', label: 'Open recipe', needsConfirmation: false },
    { id: 'grocery', label: 'Add missing to grocery list', needsConfirmation: true },
    { id: 'plan', label: 'Place it on a day in your plan', needsConfirmation: true },
  ];
  if (recipeId) {
    const recipe = recipes.find((item) => item.id === recipeId);
    if (!recipe) return { understood: { place: '', minutes: request.minutes, ingredients: request.ingredients, recipeId }, notes: ['That recipe is not in the published catalog.'], options: [], longer: [], actions };
    const review = pantryReadiness(recipe, stock, { servings: recipe.servings, assumeStaples: false });
    return { understood: { place: recipe.cuisine || '', minutes: Number(recipe.minutes) || null, ingredients: request.ingredients, recipeId }, notes, options: [summary(recipe, review)], longer: [], actions };
  }
  let pool = (recipes || []).filter((recipe) => Array.isArray(recipe.ingredients) && recipe.ingredients.length);
  if (request.place) {
    const local = pool.filter((recipe) => placeMatches(recipe, request.place));
    if (local.length) pool = local;
    else notes.push(`No published recipe is filed under ${request.place.name}.`);
  }
  const within = request.minutes ? pool.filter((recipe) => Number(recipe.minutes) > 0 && Number(recipe.minutes) <= request.minutes) : pool;
  const longer = request.minutes ? pool.filter((recipe) => Number(recipe.minutes) > request.minutes) : [];
  if (request.minutes && !within.length) notes.push(`No published recipe here fits in ${request.minutes} minutes.`);
  else if (request.minutes && longer.length) notes.push(`${longer.length === 1 ? 'One published recipe is' : `${longer.length} published recipes are`} longer than ${request.minutes} minutes.`);
  // With named ingredients, only recipes that use at least one of them are offered, and recipes made only from
  // what was named come first. Nothing unrelated is offered as an answer.
  const named = request.ingredients.filter((name) => !/^(?:oil|salt|water|cooking oil|vegetable oil)$/i.test(String(name).trim()));
  const usesNamed = (recipe) => !named.length || (recipe.ingredients || []).some((item) => named.some((name) => sameFood(item.name, name) || String(item.name).toLowerCase().includes(String(name).toLowerCase().replace(/s$/, ''))));
  const ranked = rankPantryRecipes(within.filter(usesNamed), stock, { assumeStaples: staples });
  const fits = ranked.filter(({ readiness }) => !readiness.missing.length);
  const closest = ranked.filter(({ readiness }) => readiness.missing.length <= 5);
  if (named.length && !fits.length) notes.push(`No published recipe uses only ${named.join(', ')}${staples ? ' and kitchen staples' : ''}${request.minutes ? ` within ${request.minutes} minutes` : ''}. ${closest.length ? 'The closest are below, with what each still needs. ' : ''}You can also ask Cuisine to write an AI-assisted draft from just those foods.`);
  const options = (fits.length ? fits : closest).slice(0, 4).map(({ recipe, readiness }) => summary(recipe, readiness));
  const over = rankPantryRecipes(longer.filter(usesNamed), stock, { assumeStaples: staples }).slice(0, 3).map(({ recipe, readiness }) => summary(recipe, readiness));
  return {
    understood: { place: request.place?.name || '', minutes: request.minutes, ingredients: request.ingredients, recipeId: '' },
    notes,
    options,
    longer: over,
    actions,
  };
}
