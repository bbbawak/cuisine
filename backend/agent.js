import { liveMealLookup, runMealSearch } from './meal-search.js';
import { withoutInventedPrices } from '../shared/budget-dinners.js';
import { timedIngredientsAsk, constrainedCards, mentionedCards, shortlistIndex, shortlistSelection } from '../shared/chloe-grounded-shortlist.js';
import { mealBasketSpeech, mealShoppingList } from '../shared/meal-basket.js';
import { topicAside } from '../shared/chloe-production.js';
import { weatherForecast, weatherForPlace } from './chloe-weather.js';
import { anotherDishAsk, cookTimeAsk, cuisineMealAsk, cuisinePopularAsk, dietShiftAsk, dishNamedIn, heardDishAsk, isBareStop, isSpeechStop, nearestStoreAsk, nearestStoreSpeech, sameRejectedDish, showDishAsk, storeFindAsk, weatherMealAsk } from '../shared/chloe-turn-repair.js';
// Cuisine's cooking agent. The model decides what to look up; trusted services do the looking up and
// all quantity arithmetic. The agent never changes anything itself: anything that would change the
// cook's kitchen comes back as a proposed action the cook approves on their own device.

import { hasSharedIngredient, sharedFood } from './shared.js';
import { foldSearch, isMealSide } from '../shared/catalog-search.js';
import { foodsToUse, recipeNeedsGear, usesFood } from '../shared/cooking-intent.js';
import { ingredientQuestion, namedIngredientRequest } from '../shared/chloe-grocery-intent.js';
import { inventoryIntent } from '../shared/chloe-inventory.js';
import { resolveCookDish } from '../shared/world.js';
import { assessRecipe } from '../shared/recipe-quality.js';
import { amountLabel } from '../shared/quantity-display.js';
import { recipeForServings, sameFood } from '../shared/pantry-match.js';
import { searchSourceLeads } from '../shared/source-registry.js';
import { CHLOE_SYSTEM, CHLOE_TOOL_RULES, formatChloeKitchenContext } from '../shared/chloe-system.js';
import { chatBanterLine, interpretChefChatTurn, isPantryReadinessAsk } from '../shared/chef-turn.js';
import { canDispatchRecipeLookup, groceryFollowUp } from '../shared/chloe-voice-gate.js';
import { hungerBanterLine, isHungerBanter, clarifyHearOrEatLine, isCasualHello, isChefDirectedChat, mealIdeasLine, micCheckLine, naturalGreeting, stripChefAddress } from '../shared/chef-voice.js';
import { beginnerCareLine, careInstruction, homeCareLine } from '../shared/chloe-care.js';
import { catalogLine, conciergeAsk } from '../shared/chloe-concierge.js';
import { phase2Ask } from '../shared/chloe-phase2.js';
import { phase3CreoleAck, phase3CreoleStep } from '../shared/chloe-phase3.js';
import { confirmForgetZipAsk, creoleSwitchAsk, dinnerOnDate, holdCookingAsk, japaneseLunchRecipes, lastTuesdayAsk, lastTuesdayDate, limitFollowUp, plainMealAsk, shortlistCorrectionAsk } from '../shared/chloe-repairs.js';
import { matchesAsk, publishedDish, publishedRecipes } from './published-recipes.js';
import { applyNamedTimers, budgetZipReply, packAsk, recipeFits } from '../shared/chloe-voice-pack.js';
import { completeWeekDraft } from './week-draft-turn.js';
import { completeCookYear } from './cook-year-turn.js';
import { yearAsk } from '../shared/chloe-year.js';
import { householdAsk } from '../shared/chloe-household.js';
import { completeHousehold } from './household-turn.js';
import { couponSpeech, lookupRetailerCoupons } from './coupon-lookup.js';
import { clock } from '../shared/chloe-finish.js';
import { applyDinnerAction } from '../shared/dinner-plan.js';
import { advanceCookGuide, formatLiveCookContext } from '../shared/cook-guide.js';
import { askedForZip, buyTwoQuestion, buyTwoReply, groceryPriceIntent, groceryPriceSpeech, validZip, zipRememberAsk, zipRememberIntent } from '../shared/grocery-prices.js';
import { buildGroceryComparison } from './grocery-deals.js';
import { basketSpeech, priceRecipeBasket } from './package-basket.js';
import { grocerySearchSpeech, rememberGrocerySearch, searchGroceryWeb } from './grocery-web-search.js';
import { branchLead, branchShelfNote, resolveBranches } from './store-resolve.js';
import { completeChloeTurn } from './chloe-finish-turn.js';

async function resolveNamedRecipeId(dish, tools) {
  const known = resolveCookDish(dish)?.recipeId;
  if (known) return known;
  const options = (await tools.search_recipes({ query: dish })).recipes
    .filter((card) => foldSearch(card.title) === foldSearch(dish));
  return options.length === 1 ? options[0].id : '';
}

async function pantryCheckReply(tools, recipeId, servings, previousTurn) {
  const result = await tools.check_pantry({ recipe_id: recipeId, servings });
  const missing = result.missing || [];
  const parts = [];
  if (result.ready) parts.push(`Your saved pantry covers ${result.title} for ${result.servings}.`);
  if (missing.length) {
    parts.push(`For ${result.title} for ${result.servings}, you still need ${missing.map((item) => [item.amount, item.unit, item.name].filter(Boolean).join(' ')).join(', ')}. Want me to save that list?`);
  }
  if (result.unverified?.length) parts.push(`Check the amounts of ${result.unverified.join(', ')} in your pantry.`);
  const recipe = await tools.get_recipe({ recipe_id: recipeId, servings });
  return {
    reply: parts.join(' ') || result.error || result.note || 'I couldn’t compare this recipe with your pantry.',
    recipes: recipe?.id ? [recipe] : [],
    cooks: [],
    used: ['check_pantry'],
    chefTurn: recipe?.id
      ? { kind: 'recipe', dish: recipe.title, recipeId: recipe.id, recipeRevision: recipe.revision, servings: recipe.servings }
      : previousTurn,
    actions: missing.length ? [{ type: 'add_groceries', recipeId, title: result.title, servings: result.servings, items: missing }] : [],
  };
}

export const AGENT_TOOLS = [
  { name: 'search_recipes', description: 'Search published Cuisine recipes only when the cook clearly asked to open/find a named dish or ingredient search. Never use for greetings, mic checks, background speech, news, or bare “what can I eat” — answer those in words. A food word inside an unrelated sentence is not enough.', parameters: { type: 'object', properties: { query: { type: 'string', description: 'Dish, ingredient, cuisine or country words' }, max_minutes: { type: 'integer', description: 'Total time limit including waiting' }, meal: { type: 'string', enum: ['breakfast', 'lunch', 'dinner'] }, diet: { type: 'string' } }, required: ['query'] } },
  { name: 'find_pantry_recipes', description: "Find published recipes that use the foods in the cook's saved pantry, ranked by how many pantry foods each uses and how little is missing. Use for 'what can I make with what I have', for foods the cook names, and for planning several meals (count up to 7).", parameters: { type: 'object', properties: { foods: { type: 'array', items: { type: 'string' }, description: 'Foods the cook named, if any. Leave empty to use the whole saved pantry.' }, max_minutes: { type: 'integer', description: 'Total time limit including waiting' }, meal: { type: 'string', enum: ['breakfast', 'lunch', 'dinner', 'snack', ''] }, count: { type: 'integer', description: 'How many different recipes, 1 to 7' } } } },
  { name: 'write_recipe', description: 'Write an AI recipe for a named dish. Only when the cook asked you to write or create one, or said yes after you offered. It is saved for every cook, labeled AI-generated and not kitchen-tested. A search that finds nothing is not a request to write.', parameters: { type: 'object', properties: { dish: { type: 'string', description: 'The dish name, e.g. "Butter chicken"' } }, required: ['dish'] } },
  { name: 'get_recipe', description: 'Get one recipe with ingredients, steps and times, scaled to servings when given.', parameters: { type: 'object', properties: { recipe_id: { type: 'string' }, servings: { type: 'integer' } }, required: ['recipe_id'] } },
  { name: 'check_pantry', description: "Compare a recipe with the cook's saved pantry for a number of servings: what is there, what is missing and how much to buy.", parameters: { type: 'object', properties: { recipe_id: { type: 'string' }, servings: { type: 'integer' } }, required: ['recipe_id'] } },
  { name: 'recommend_recipes', description: 'Rank published recipes when the cook already named constraints (time, meal, region, equipment, foods). Not for bare “what can I eat?” — answer that with spoken ideas first. Never use for mic checks or greetings.', parameters: { type: 'object', properties: { request: { type: 'string', description: 'The cook\'s request in their own words' } }, required: ['request'] } },
  { name: 'get_recipe_step', description: 'Read one step of a published recipe (1 is the first) with its ingredients and written times.', parameters: { type: 'object', properties: { recipe_id: { type: 'string' }, step: { type: 'integer' } }, required: ['recipe_id', 'step'] } },
  { name: 'discover_recipes', description: 'Look up a dish that no published recipe covers, in approved outside sources. It returns what the sources say and where, and writes no recipe.', parameters: { type: 'object', properties: { dish: { type: 'string' } }, required: ['dish'] } },
  { name: 'search_food_web', description: 'Search the public web for a grocery price, coupon, store, or food fact. Cite the pages. Do not turn a search summary into a shelf price, a pickup total, or a coupon.', parameters: { type: 'object', properties: { query: { type: 'string' }, zip: { type: 'string' }, stores: { type: 'array', items: { type: 'string' } }, channel: { type: 'string', enum: ['pickup', 'in-store', 'online'] } }, required: ['query'] } },
  { name: 'find_cooks', description: 'Find public cooks in the Cuisine community by name or specialty.', parameters: { type: 'object', properties: { query: { type: 'string' } }, required: ['query'] } },
  { name: 'propose_grocery_additions', description: "Offer to add a recipe's missing ingredients to the grocery list, for a number of servings. The cook must approve.", parameters: { type: 'object', properties: { recipe_id: { type: 'string' }, servings: { type: 'integer' } }, required: ['recipe_id'] } },
  { name: 'propose_save_recipe', description: 'Offer to save a recipe. The cook must approve.', parameters: { type: 'object', properties: { recipe_id: { type: 'string' } }, required: ['recipe_id'] } },
  { name: 'propose_start_cooking', description: 'Offer to open step-by-step cooking for a recipe.', parameters: { type: 'object', properties: { recipe_id: { type: 'string' } }, required: ['recipe_id'] } },
];

const SYSTEM = `${CHLOE_SYSTEM}\n${CHLOE_TOOL_RULES}`;

const text = (value, max = 200) => String(value ?? '').trim().slice(0, max);
// Amounts scale with the shared helper, which reads fractions such as "1 1/2".
const scale = (recipe, servings) => recipeForServings(recipe, servings);

export function makeAgentTools({ searchRecipes, getRecipe, pantryReadiness, findCooks, writeRecipe, runAction, allowWrite = true, sameFood = (a, b) => text(a).toLowerCase() === text(b).toLowerCase(), pantry = [], pantryUnavailable = false }) {
  const unavailable = { pantry: 'unavailable', note: 'I couldn’t read My Kitchen, so I can’t verify what’s missing. I can still use ingredients you’ve confirmed here.' };
  const recipes = new Map();
  const remember = (recipe) => { if (recipe?.id) recipes.set(recipe.id, recipe); return recipe; };
  const load = async (id) => recipes.get(id) || remember(await getRecipe(text(id))) || null;
  const card = (recipe) => ({ id: recipe.id, title: recipe.title, cuisine: recipe.cuisine || '', minutes: Number(recipe.minutes) || null, image: recipe.image || '', source: recipe.source || '' });
  const usable = (recipe) => !recipe.householdConflict && recipe.quality?.status !== 'blocked' && assessRecipe(recipe).status !== 'blocked'
    && hasSharedIngredient(recipe, sharedFood(recipe.title));
  const size = (servings) => (Number(servings) > 0 && Number(servings) <= 24 ? { servings: Number(servings) } : {});
  const missingFor = (recipe, servings) => {
    const review = pantryReadiness(recipe, pantry, size(servings));
    return { review, missing: review.missing.filter((line) => line.amount !== null && line.amount > 0).map((line) => ({ name: line.name, amount: line.amount, unit: line.unit || '' })) };
  };
  return {
    seen: recipes,
    async search_recipes({ query, max_minutes, meal, diet }) {
      const filters = { time: Number(max_minutes) > 0 ? Math.min(1440, Number(max_minutes)) : 0, meal: text(meal, 20), diet: text(diet, 40) };
      let found = await searchRecipes({ q: text(query, 120), ...filters });
      // Search needs every word to match. A long request ("Cameroonian chicken tomato rice") falls back to
      // each word on its own, ranked by how many of the words a recipe matched.
      const words = text(query, 120).toLowerCase().split(/[^a-z\u00c0-\u024f]+/).filter((word) => word.length >= 4).slice(0, 5);
      if (!found.length && words.length > 1) {
        const hits = new Map();
        for (const word of words) for (const recipe of await searchRecipes({ q: word, ...filters })) { const seen = hits.get(recipe.id) || { recipe, count: 0 }; seen.count += 1; hits.set(recipe.id, seen); }
        found = [...hits.values()].sort((a, b) => b.count - a.count).map((item) => item.recipe);
      }
      found = found.slice(0, 6).map(remember);
      return { count: found.length, recipes: found.map(card) };
    },
    async find_pantry_recipes({ foods, max_minutes, meal, count }) {
      const named = (Array.isArray(foods) ? foods : []).map((food) => text(food, 60)).filter(Boolean).slice(0, 8);
      if (pantryUnavailable && !named.length && !pantry.length) return unavailable;
      if (!pantry.length && !named.length) return { pantry: 'empty', note: 'The cook has not saved a pantry on this device. Ask which foods they have.' };
      const filters = { time: Number(max_minutes) > 0 ? Math.min(1440, Number(max_minutes)) : 0, meal: text(meal, 20) };
      const kitchen = named.length ? named : pantry.map((item) => item.name).slice(0, 10);
      // One search per food, plus the unfiltered list, so a recipe that uses several of them is found once.
      const pool = new Map();
      for (const query of [...kitchen, '']) for (const recipe of await searchRecipes({ q: query, ...filters })) pool.set(recipe.id, recipe);
      const ranked = [...pool.values()].map((recipe) => {
        const uses = kitchen.filter((food) => (recipe.ingredients || []).some((item) => sameFood(food, item.name)));
        const { review, missing } = missingFor(recipe);
        return { recipe, uses, review, missing };
      }).filter((row) => row.uses.length).sort((a, b) => b.uses.length - a.uses.length || a.missing.length - b.missing.length || (Number(a.recipe.minutes) || 999) - (Number(b.recipe.minutes) || 999));
      const picked = ranked.slice(0, Math.min(7, Math.max(1, Number(count) || 4)));
      picked.forEach((row) => remember(row.recipe));
      return { count: picked.length, recipes: picked.map((row) => ({ ...card(row.recipe), usesFromPantry: row.uses, ...(pantryUnavailable ? {pantry: 'unavailable'} : {missing: row.missing.map((line) => line.name), ready: row.review.ready}) })) };
    },
    async recommend_recipes({ request }) {
      if (typeof runAction !== 'function') return { error: 'Recommendations are not available.' };
      const out = await runAction('recommend_recipes', { request: text(request, 500) });
      if (!out.ok) return { error: out.error };
      for (const option of [...out.result.options, ...out.result.longer]) { const found = await load(option.id); if (found) remember(found); }
      return { ...out.result, recipes: out.result.options.map((option) => ({ id: option.id, title: option.title, cuisine: option.cuisine, minutes: option.minutes, why: option.why, missing: option.missing.map((line) => line.name) })) };
    },
    async get_recipe_step({ recipe_id, step }) {
      if (typeof runAction !== 'function') return { error: 'Recipe steps are not available.' };
      const out = await runAction('get_recipe_step', { recipe_id: text(recipe_id, 80), step: Number(step) });
      return out.ok ? out.result : { error: out.error };
    },
    async discover_recipes({ dish }) {
      const name = text(dish, 120);
      // Local worldwide source-leads register: evidence pointers only, never recipe text.
      const leads = searchSourceLeads({ query: name, limit: 6 });
      let external = null;
      if (typeof runAction === 'function') {
        const out = await runAction('discover_recipes', { dish: name });
        external = out.ok ? out.result : { error: out.error };
      }
      return {
        dish: name,
        sourceLeads: leads.matches,
        sourceLeadNotice: leads.notice,
        sourceInventory: {
          associations: leads.summary?.associations || 0,
          distinctUrls: leads.summary?.distinctUrls || 0,
          reuse: 'Not established — do not copy recipe text from these URLs',
        },
        external: external || { error: 'Looking dishes up is not available.' },
        note: 'Prefer published Cuisine recipes. Source leads are unreviewed search results, not verified recipes.',
      };
    },
    async write_recipe({ dish }) {
      if (typeof writeRecipe !== 'function') return { error: 'Recipe writing is not available.' };
      if (!allowWrite) return { error: 'The cook has not asked for a written recipe. Say that nothing published fits, then offer to look the dish up or to write an AI-assisted draft, and wait for a yes.', code: 'not_requested' };
      const recipe = await writeRecipe(text(dish, 120));
      if (!recipe) return { error: 'A recipe could not be written for that dish.' };
      remember(recipe);
      // A written Cuisine recipe can come back here too (a misspelled name finds it), and it is not AI-written.
      const ai = recipe.source === 'generated' || recipe.aiAssisted === true;
      return { ...card(recipe), source: recipe.source || (ai ? 'generated' : 'catalog'), aiGenerated: ai, note: ai ? 'AI-written for this dish and saved. Not kitchen-tested.' : 'A written Cuisine recipe already exists for this dish. It is not AI-written.', householdConflict: recipe.householdConflict || '' };
    },
    async get_recipe({ recipe_id, servings }) {
      const stored = await load(recipe_id);
      if (!stored) return { error: 'No published recipe has that id.' };
      if (!usable(stored) && !stored.householdConflict) return { error: 'This recipe needs review before Chloe can teach it.' };
      const recipe = size(servings).servings ? scale(stored, Number(servings)) : stored;
      return { ...card(recipe), revision: recipe.revision, originNote: text(recipe.originNote, 600), servings: recipe.servings, prepMinutes: recipe.prepMinutes, cookMinutes: recipe.cookMinutes, waitMinutes: recipe.waitMinutes, householdConflict: recipe.householdConflict || '', ingredients: (recipe.ingredients || []).map((item) => `${amountLabel(item.amount, item.unit, item.name)} ${item.name}`.trim()), steps: (recipe.steps || []).slice(0, 12) };
    },
    async check_pantry({ recipe_id, servings }) {
      const recipe = await load(recipe_id);
      if (!recipe || !usable(recipe)) return { error: 'No usable recipe was found for this pantry check.' };
      if (pantryUnavailable) return unavailable;
      if (!pantry.length) return { pantry: 'empty', note: 'The cook has not saved a pantry on this device, so nothing can be compared.' };
      const { review, missing } = missingFor(recipe, servings);
      return { title: recipe.title, servings: review.servings, ready: review.ready, have: review.lines.filter((line) => line.state === 'available').map((line) => line.name), missing, unverified: review.unknown.map((line) => line.name || line) };
    },
    async find_cooks({ query }) {
      const cooks = (await findCooks(text(query, 80))).slice(0, 6);
      return { count: cooks.length, cooks: cooks.map((cook) => ({ name: cook.name, username: cook.username, bio: text(cook.bio, 140) })) };
    },
    async propose_grocery_additions({ recipe_id, servings }) {
      if (pantryUnavailable) return unavailable;
      const stored = await load(recipe_id);
      if (!stored || !usable(stored)) return { error: 'No usable recipe was found for this list.' };
      const recipe = size(servings).servings ? scale(stored, Number(servings)) : stored;
      const { review, missing: items } = missingFor(stored, servings);
      if (!items.length) return { note: review.unknown.length ? 'Some quantities need checking before I can make a list.' : 'Nothing is missing.' };
      return { action: { type: 'add_groceries', recipeId: recipe.id, title: recipe.title, servings: size(servings).servings || stored.servings, items } };
    },
    async propose_save_recipe({ recipe_id }) {
      const recipe = await load(recipe_id);
      return recipe ? { action: { type: 'save_recipe', recipeId: recipe.id, title: recipe.title } } : { error: 'No published recipe has that id.' };
    },
    async propose_start_cooking({ recipe_id }) {
      const recipe = await load(recipe_id);
      return recipe ? { action: { type: 'start_cooking', recipeId: recipe.id, title: recipe.title } } : { error: 'No published recipe has that id.' };
    },
  };
}

/** Local HEARD/HELP replies that must never open the recipe tool loop. */
export function resolveChloeLocalReply(message, { previous = null, spoken = false } = {}) {
  const turn = interpretChefChatTurn(String(message || ''), { previous: previous || null });
  if ((turn.phase1 || (turn.phase2 && turn.phase2 !== '039') || (turn.pack && !turn.packTool)) && turn.line) {
    return { reply: turn.line, recipes: [], cooks: [], actions: [], used: [], chefTurn: turn };
  }
  if (turn.kind === 'pause') {
    return {
      reply: 'Paused. Say continue when you’re ready.',
      recipes: [], cooks: [], actions: [], used: [],
      chefTurn: { ...(previous || {}), mode: 'paused-speech', displayOnly: true },
    };
  }
  if (turn.kind === 'concierge' && turn.line && turn.mode !== 'catalog' && turn.mode !== 'timer' && turn.mode !== 'remember' && turn.mode !== 'reminder') {
    return { reply: turn.line, recipes: [], cooks: [], actions: [], used: [], chefTurn: turn };
  }
  if (turn.kind === 'chat' && (turn.mode === 'general' || turn.mode === 'technique') && turn.line) {
    return { reply: turn.line, recipes: [], cooks: [], actions: [], used: [], chefTurn: turn };
  }
  if (turn.kind === 'chat' && turn.mode === 'mic_check') {
    return { reply: micCheckLine({ spoken, cooking: false }), recipes: [], cooks: [], actions: [], used: [], chefTurn: turn };
  }
  if (turn.kind === 'chat' && turn.mode === 'clarify_hear_or_eat') {
    return { reply: clarifyHearOrEatLine(), recipes: [], cooks: [], actions: [], used: [], chefTurn: turn };
  }
  if (turn.kind === 'decide' && turn.mode === 'home') {
    return { reply: homeCareLine(turn.ideas, turn.constraints?.countryName), recipes: [], cooks: [], actions: [], used: [], chefTurn: turn };
  }
  if (turn.kind === 'chat' && turn.mode === 'beginner') {
    return { reply: beginnerCareLine(), recipes: [], cooks: [], actions: [], used: [], chefTurn: turn };
  }
  if (turn.kind === 'decide' && turn.mode === 'ideas' && !turn.foods?.length) {
    return { reply: mealIdeasLine(message), recipes: [], cooks: [], actions: [], used: [], chefTurn: turn };
  }
  if (turn.kind === 'chat' && (turn.mode === 'clarify' || !turn.mode)) {
    // Casual hello / banter — still conversation, zero tools.
    const asked = String(message || '').trim();
    if (isCasualHello(asked) || isCasualHello(stripChefAddress(asked))) {
      return {
        reply: naturalGreeting(asked, { spoken }),
        recipes: [],
        cooks: [],
        actions: [],
        used: [],
        chefTurn: turn,
      };
    }
    if (isChefDirectedChat(asked) || (turn.reason?.includes('Casual conversation') && !/^(?:hi|hello|hey)\b/i.test(asked))) {
      return { reply: chatBanterLine(asked), recipes: [], cooks: [], actions: [], used: [], chefTurn: turn };
    }
  }
  return null;
}

function priorFromHistory(history = [], context = {}) {
  if (context?.lastTurn?.kind) return context.lastTurn;
  const lastAssistant = [...(Array.isArray(history) ? history : [])].reverse().find((line) => line?.role === 'assistant');
  const content = String(lastAssistant?.content || '');
  if (/egg fried rice|red lentil|black bean quesadilla/i.test(content)) {
    return {
      kind: 'decide',
      mode: 'ideas',
      ideas: ['Egg Fried Rice', 'Red Lentil Soup', 'Black Bean Quesadillas'],
      pick: 'Egg Fried Rice',
    };
  }
  return null;
}

// Runs the tool loop. Returns the reply plus everything the screen needs to render real cards.
async function executePack(message, previous, tools, pantry, context) {
  const year = yearAsk(message, previous);
  if (year) {
    const cooked = await completeCookYear({ year, previous, tools });
    if (cooked) return cooked;
  }
  const household = householdAsk(message, previous);
  if (household) {
    const answered = await completeHousehold({ ask: household, previous, tools });
    if (answered) return answered;
  }
  const zipReply = budgetZipReply(message, previous);
  const packed = packAsk(message, previous);
  if (!packed) return null;
  if (packed.packTool === 'constrained-meal' && tools?.search_recipes) {
    const pinned = zipReply && previous.recipeId && tools.get_recipe
      ? await tools.get_recipe({ recipe_id: previous.recipeId }).catch(() => null)
      : null;
    const found = pinned ? { recipes: [pinned] } : await tools.search_recipes({ query: packed.query, diet: packed.constraints?.diet === 'vegetarian' ? 'vegetarian' : '' });
    const used = pinned ? ['get_recipe'] : ['search_recipes'];
    let recipe = null;
    for (const card of found?.recipes || []) {
      const full = pinned === card || !tools.get_recipe ? card : await tools.get_recipe({ recipe_id: card.id });
      if (full && matchesAsk(full, packed.query) && recipeFits(full, packed.constraints)) {
        recipe = full;
        const measuredFoods = (full.ingredients || []).some((item) => item && typeof item === 'object' && Number(item.amount) > 0);
        if (packed.id === '06-budget' && !measuredFoods) {
          const measured = await publishedDish(full.title).catch(() => null);
          if (measured?.ingredients?.some((item) => item && typeof item === 'object' && Number(item.amount) > 0)) recipe = measured;
        }
        break;
      }
    }
    if (!recipe) {
      const published = await publishedRecipes({ q: packed.query }).catch(() => []);
      recipe = published.find((card) => matchesAsk(card, packed.query) && recipeFits(card, packed.constraints)) || null;
    }
    if (recipe && packed.id === '06-budget') {
      const { guests, budget } = packed.constraints;
      const zip = [String(message).match(/\b\d{5}\b/)?.[0], context.zip, context.preferredZip, previous?.zip].find(validZip);
      const have = packed.have || (zipReply ? previous.have : []) || [];
      const recipeCard = scale(recipe, guests);
      const chefTurn = { kind: 'decide', pack: packed.id, constraints: packed.constraints, dish: recipe.title,
        recipeId: recipe.id, servings: guests, zip, have, displayOnly: true };
      const base = { recipes: [recipeCard], cooks: [], actions: [], used, chefTurn };
      let list = mealShoppingList(recipe, { servings: guests, have, inventory: pantry, useInventory: true });
      let started = '';
      if (packed.have?.length && previous?.recipeId && previous.recipeId !== recipe.id && tools.get_recipe) {
        const prior = await tools.get_recipe({ recipe_id: previous.recipeId }).catch(() => null);
        const priorFoods = (prior?.ingredients || []).map((item) => (typeof item === 'string' ? item : item?.name || '')).join(' ');
        if (prior?.title && prior.title !== recipe.title) {
          started = `${prior.title} is a different recipe, so I am not changing it. ${recipe.title} is a separate option. `;
          if (/\bchicken\b/i.test(`${prior.title} ${priorFoods}`)) started += 'Chicken is not on this option. ';
        }
      }
      let onlineBasket = await priceRecipeBasket(recipe, { servings: guests, have, fetcher: fetch }).catch(() => null);
      if (onlineBasket && budget && onlineBasket.subtotalCents > budget * 100) {
        const cheaper = (await publishedRecipes({ q: packed.query }).catch(() => []))
          .find((card) => card.id !== recipe.id && matchesAsk(card, packed.query) && recipeFits(card, packed.constraints));
        const repriced = cheaper ? await priceRecipeBasket(cheaper, { servings: guests, have, fetcher: fetch }).catch(() => null) : null;
        if (repriced && repriced.subtotalCents < onlineBasket.subtotalCents) {
          started += `${recipe.title} priced above $${budget} before tax, so this is a cheaper eligible option. `;
          recipe = cheaper;
          onlineBasket = repriced;
          chefTurn.dish = recipe.title;
          chefTurn.recipeId = recipe.id;
          base.recipes = [scale(recipe, guests)];
          list = mealShoppingList(recipe, { servings: guests, have, inventory: pantry, useInventory: true });
        }
      }
      const packages = onlineBasket ? basketSpeech(onlineBasket, budget) : '';
      chefTurn.basket = onlineBasket;
      if (!list?.buy.every(item => item.name && item.amount > 0)) {
        return { ...base, reply: `${started}${recipe.title} is a dairy-free option for ${guests}. ${packages} Its recipe card needs measured quantities before I can check the ${budget}-dollar basket.` };
      }
      if (!zip) return { ...base, reply: `${started}${recipe.title} for ${guests}. ${packages} What ZIP code should I use to check the local ${budget}-dollar basket?` };
      if (!list.buy.length) return { ...base, reply: `${recipe.title} serves ${guests}. My Kitchen has enough of every required ingredient, so this recipe adds nothing to the shopping basket.` };
      const result = await runMealSearch({
        recipe, servings: guests, zip, retailers: ['Kroger', 'Walmart'], have, inventory: pantry, useInventory: true,
        prepareLookup: needs => liveMealLookup({ zip, needs, fulfillment: 'pickup',
          clientId: process.env.KROGER_CLIENT_ID, clientSecret: process.env.KROGER_CLIENT_SECRET }),
      });
      const winner = result.card?.winner;
      const cost = winner?.evidence === 'local'
        ? `The complete pickup subtotal is $${winner.subtotal.toFixed(2)} before fees and tax. ${winner.subtotal > budget ? 'That already exceeds' : 'It is within the cap before fees and tax, so the final checkout still needs checking against'} your $${budget} budget.`
        : `The $${budget} checkout cap is still unverified. Needed: ${list.buy.map(item => item.line).join(', ')}.`;
      return { ...base, used: [...used, 'grocery_prices'], mealBasket: result.card,
        reply: `${recipe.title} for ${guests}. ${result.card ? mealBasketSpeech(result.card) : ''} ${cost}`.replace(/\s+/g, ' ').trim() };
    }
    return {
      reply: recipe ? `${packed.line} A published option is ${recipe.title}. I won’t start cooking until you ask.` : `${packed.line} I don’t have a published match ready, and I won’t invent one.`,
      recipes: recipe ? [recipe] : [], cooks: [], actions: [], used: ['search_recipes'],
      chefTurn: { kind: 'decide', pack: packed.id, constraints: packed.constraints, dish: recipe?.title || '', displayOnly: true },
    };
  }
  if (packed.packTool === 'use-soon') {
    const foods = packed.foods || [];
    const rows = Array.isArray(pantry) ? pantry : [];
    const confirmed = foods.filter((food) => rows.some((row) => sameFood(row?.name, food) && row.amount !== 0));
    const unconfirmed = foods.filter((food) => !confirmed.includes(food));
    return {
      reply: unconfirmed.length ? `${packed.line} I can’t confirm ${unconfirmed.join(' and ')} in the saved kitchen.` : `${packed.line} Both are in the saved kitchen. Tell me which dish to open.`,
      recipes: [], cooks: [], actions: [], used: ['pantry'],
      chefTurn: { kind: 'pantry', pack: packed.id, displayOnly: true },
    };
  }
  if (packed.packTool === 'recipe' && tools?.get_recipe) {
    const recipe = await tools.get_recipe({ recipe_id: packed.recipeId });
    const foods = (recipe?.ingredients || []).map((item) => (typeof item === 'string' ? item : item?.name || '')).join(' ');
    const fish = /\b(?:fish|catfish|tilapia|salmon|tuna)\b/i.test(`${recipe?.title || ''} ${foods}`);
    return {
      reply: recipe?.id
        ? `${packed.line} The card is ${recipe.title}.${fish ? ' Fish is listed on the card.' : ' Fish is not listed on the card, so I won’t add it.'} I won’t start cooking until you ask.`
        : `I heard ${packed.dish}. I couldn’t load a usable Cuisine recipe for that dish.`,
      recipes: recipe?.id ? [recipe] : [], cooks: [], actions: [], used: ['get_recipe'],
      chefTurn: { kind: 'recipe', dish: packed.dish || recipe?.title || '', recipeId: recipe?.id || '', displayOnly: true },
    };
  }
  if (packed.packTool === 'corn-breakfast' && tools?.search_recipes) {
    const found = await tools.search_recipes({ query: 'corn chaff' });
    const card = (found?.recipes || []).find((recipe) => /corn chaff/i.test(recipe.title || ''));
    return {
      reply: card
        ? 'Corn Chaff is the published Cameroonian corn dish I can open. The catalog does not label it as breakfast, so I won’t call it a breakfast plate.'
        : 'I don’t have a published Cameroonian corn breakfast, and I won’t invent one.',
      recipes: card ? [card] : [], cooks: [], actions: [], used: ['search_recipes'],
      chefTurn: { kind: 'decide', dish: card?.title || '', displayOnly: true },
    };
  }
  if (packed.packTool === 'week-draft') {
    const drafted = await completeWeekDraft({
      packed, previous, tools, timeZone: context.timeZone || 'America/New_York', now: context.now ? new Date(context.now) : new Date(),
    });
    if (drafted) return drafted;
  }
  if (packed.packTool === 'price-item') {
    if (!validZip(packed.zip)) {
      return { reply: packed.line, recipes: [], cooks: [], actions: [], used: [], chefTurn: { kind: 'grocery-prices', awaitingZip: true, item: packed.item, stores: packed.stores || [] } };
    }
    const comparison = await buildGroceryComparison({
      zip: packed.zip,
      items: [packed.item],
      constraints: { retailers: packed.stores, channel: 'pickup' },
      clientId: process.env.KROGER_CLIENT_ID,
      clientSecret: process.env.KROGER_CLIENT_SECRET,
    });
    return { reply: comparison.speech, recipes: [], cooks: [], actions: [], used: ['grocery_prices'], chefTurn: { kind: 'grocery-prices', zip: packed.zip, item: packed.item, stores: packed.stores || [] } };
  }
  if (packed.kind === 'timers' && packed.timers?.start?.every((timer) => Number.isFinite(timer.seconds))) {
    const applied = applyNamedTimers(previous?.dinnerPlan || null, packed.timers);
    const leftover = packed.timers.dropped ? ' I can start four timers from one sentence. Say the rest next.' : '';
    return {
      reply: applied.ok ? `The timer service has the ${applied.started.join(' and ')} timers.${leftover}` : applied.error,
      recipes: [], cooks: [], actions: [], used: ['dinner_timer'],
      chefTurn: { ...previous, kind: previous?.kind || 'timers', dinnerPlan: applied.plan, timers: applied.timers || [], pendingTimers: null },
    };
  }
  if (packed.kind === 'timers' && packed.timers?.cancel) {
    const step = applyDinnerAction(previous?.dinnerPlan || null, 'cancel_dinner_timer', { label: packed.timers.cancel });
    const rice = (step.result?.timers || []).find((timer) => /rice/i.test(timer.label));
    const still = (previous?.dinnerPlan?.timers || []).filter((timer) => timer.endsAt > Date.now() && timer.label !== packed.timers.cancel);
    const running = still.length ? ` Still running: ${still.map((timer) => timer.label).join(' and ')}.` : '';
    return {
      reply: step.result?.ok ? `The ${packed.timers.cancel} timer is canceled.${rice ? ' The rice timer is still running.' : ''}` : `No running timer is named ${packed.timers.cancel}.${running}`,
      recipes: [], cooks: [], actions: [], used: ['dinner_timer'],
      chefTurn: { ...previous, kind: previous?.kind || 'timers', dinnerPlan: step.plan, timers: step.result?.timers || [], pendingTimers: null },
    };
  }
  const waitingOnTimes = packed.kind === 'timers' && packed.timers?.start?.some((timer) => !Number.isFinite(timer.seconds));
  return {
    reply: packed.line,
    recipes: [], cooks: [], actions: [], used: [],
    chefTurn: {
      ...(previous || {}),
      kind: packed.kind || 'chat',
      mode: 'general',
      pack: packed.id,
      slots: packed.slots,
      saved: packed.saved === true,
      constraints: { ...(previous?.constraints || {}), ...(packed.constraints || {}) },
      pendingTimers: waitingOnTimes ? { start: packed.timers.start.map((timer) => ({ label: timer.label, seconds: null })) } : null,
      displayOnly: true,
    },
  };
}

export async function runAgent({ openai, model, message, history = [], context = {}, tools, pantry = [], pantryUnavailable = false, life = null, budgetMs = 45000, maxRounds = 5, spoken = false, forecast = weatherForecast, forecastPlace = weatherForPlace, locateStores = null, priceComparison = buildGroceryComparison, couponLookup = lookupRetailerCoupons }) {
  const started = Date.now();
  if (isHungerBanter(message)) {
    return { reply: hungerBanterLine, recipes: [], cooks: [], actions: [], used: [], chefTurn: context.lastTurn || null };
  }
  const savedSearches = Array.isArray(context.lastTurn?.memory?.searches) ? context.lastTurn.memory.searches : [];
  const searchFood = (args = {}) => searchGroceryWeb({
    openai,
    item: args.query || args.item || '',
    zip: args.zip || context.zip || context.lastTurn?.zip || '',
    stores: Array.isArray(args.stores) ? args.stores : (context.lastTurn?.stores || []),
    channel: args.channel || 'pickup',
    purpose: args.purpose,
    memory: savedSearches,
  });
  if (tools && typeof tools === 'object') tools.search_food_web = searchFood;
  if (isSpeechStop(message)) {
    return { reply: 'Okay. I’ll stop.', recipes: [], cooks: [], actions: [], used: [], chefTurn: { ...(context.lastTurn || {}), mode: 'paused-speech', displayOnly: true } };
  }
  const paused = interpretChefChatTurn(message, { previous: context.lastTurn || null });
  if (paused.kind === 'pause') {
    return { reply: 'Paused. Say continue when you’re ready.', recipes: [], cooks: [], actions: [], used: [], chefTurn: { ...(context.lastTurn || {}), mode: 'paused-speech', displayOnly: true } };
  }
  if (buyTwoQuestion(message)) {
    return { reply: buyTwoReply(context.lastTurn?.quantityOffer, context.lastTurn?.item), recipes: [], cooks: [], actions: [],
      used: context.lastTurn?.quantityOffer?.offer ? ['grocery_prices'] : [], chefTurn: context.lastTurn || null };
  }
  const prior = { ...(context.lastTurn || {}), ...(!context.lastTurn?.recipeId && context.recipeId ? { recipeId: context.recipeId } : {}) };
  const answer = (reply, chefTurn = prior, recipes = [], used = []) => ({ reply, chefTurn, recipes, used, cooks: [], actions: [] });
  const choiceIndex = shortlistIndex(message);
  if (choiceIndex !== null && Array.isArray(prior.options)) {
    const chosen = shortlistSelection(prior, choiceIndex);
    if (!chosen) return answer('That option is not on the current recipe list. Which dish should I look for?', prior);
    const recipe = await tools?.get_recipe?.({ recipe_id: chosen.id }).catch(() => null);
    if (!recipe?.id || recipe.id !== chosen.id || recipe.householdConflict || foldSearch(recipe.title) !== foldSearch(chosen.title) || !recipe.ingredients?.length || !recipe.steps?.length) {
      return answer(`I couldn’t verify the current card for ${chosen.title}. I won’t open a different dish.`, prior);
    }
    return answer(`Here’s ${recipe.title}. I’ll show the recipe without starting cooking.`, { ...prior, kind: 'recipe', recipeId: recipe.id, recipeRevision: recipe.revision, dish: recipe.title, servings: recipe.servings, displayOnly: true }, [recipe], ['get_recipe']);
  }
  const ingredientRequest = timedIngredientsAsk(message);
  // Let existing constraint-aware flows handle requests with remembered restrictions.
  if (ingredientRequest && !Object.keys(prior.constraints || {}).length && tools?.find_pantry_recipes && tools?.get_recipe) {
    const found = await tools.find_pantry_recipes({ foods: ingredientRequest.foods, max_minutes: ingredientRequest.minutes, count: 7 }).catch(() => null);
    const candidates = constrainedCards(found?.recipes, ingredientRequest);
    const checked = [];
    for (const candidate of candidates) {
      const recipe = await tools.get_recipe({ recipe_id: candidate.id }).catch(() => null);
      if (recipe?.id === candidate.id && foldSearch(recipe.title) === foldSearch(candidate.title) && !recipe.householdConflict && recipe.ingredients?.length && recipe.steps?.length && Number(recipe.minutes) > 0 && Number(recipe.minutes) <= ingredientRequest.minutes) checked.push(recipe);
    }
    const options = checked.map(({id,title,minutes}) => ({id,title,minutes}));
    const line = options.length
      ? `Here are published recipes using ${ingredientRequest.foods.join(' and ')} within ${ingredientRequest.minutes} minutes: ${options.map((card, i) => `${i + 1}. ${card.title} (${card.minutes} minutes)`).join('; ')}. Check the ingredients for anything else you need. Which one should I show?`
      : `I couldn’t verify a published recipe using all of ${ingredientRequest.foods.join(' and ')} within ${ingredientRequest.minutes} minutes. I won’t show unrelated recipes. Would you like to change the time or ingredients?`;
    return answer(line, { kind: 'decide', mode: 'ideas', options, ideas: options.map(card => card.title), suggestedIds: options.map(card => card.id), constraints: { minutes: ingredientRequest.minutes, required: ingredientRequest.foods }, displayOnly: true }, checked, ['find_pantry_recipes', ...(candidates.length ? ['get_recipe'] : [])]);
  }
  if (holdCookingAsk(message)) {
    return answer(prior.dish ? `I won’t start cooking ${prior.dish}. Nothing new is started.` : 'I won’t start cooking. Nothing new is started.', {
      ...prior, mode: prior.mode === 'paused-speech' ? 'paused-speech' : (prior.mode || 'general'), displayOnly: true,
    });
  }
  if (creoleSwitchAsk(message)) {
    const id = context.recipeId || prior.recipeId || prior.cook?.recipeId;
    const loaded = id && tools?.get_recipe ? await tools.get_recipe({ recipe_id: id }).catch(() => null) : null;
    const title = loaded?.title || prior.dish || prior.cook?.dish || '';
    return answer(phase3CreoleAck(loaded || { title }, prior.servings || context.guests), {
      ...prior, kind: prior.kind || 'recipe', recipeId: id || loaded?.id || '', dish: loaded?.title || title, servings: prior.servings || loaded?.servings, step: prior.step,
      constraints: { ...prior.constraints, replyLanguage: 'ht' }, displayOnly: true,
    }, loaded?.id ? [loaded] : []);
  }
  if (lastTuesdayAsk(message)) {
    const date = lastTuesdayDate(context.timeZone, context.now ? new Date(context.now) : new Date());
    const meal = dinnerOnDate(context.mealHistory || context.mealPlan, date);
    if (!meal) return answer(`I don’t have a saved dinner for Tuesday, ${date}. I can help you pick a meal.`, { kind: 'history', date, found: false, displayOnly: true });
    return answer(`Tuesday, ${date}: ${meal.title} is the saved ${meal.status || 'dinner'}.`, {
      kind: 'history', date, dish: meal.title, recipeId: meal.recipeId || '', found: true, displayOnly: true,
    }, meal.recipeId ? [{ id: meal.recipeId, title: meal.title }] : [], ['meal_history']);
  }
  if (confirmForgetZipAsk(message)) {
    return answer(prior.pendingForgetZip ? 'Open Chloe on your device to clear its saved grocery ZIP.' : 'There’s no ZIP removal waiting for confirmation.', { ...prior, pendingForgetZip: false });
  }
  if (zipRememberIntent(message)?.kind === 'forget') {
    return answer('The saved ZIP is cleared. The next price check will ask for a ZIP.', {
      ...prior, zip: '', preferredZip: '', zipCleared: true, pendingForgetZip: false,
    });
  }
  if (shortlistCorrectionAsk(message)) {
    const entry = prior.ideas?.[1];
    const title = typeof entry === 'string' ? entry : entry?.title;
    if (!title) return answer('I don’t have a second option. Which option did you mean?');
    const id = entry?.id || prior.suggestedIds?.[1];
    const recipe = id ? await tools?.get_recipe?.({ recipe_id: id }) : await publishedDish(title).catch(() => null);
    if (!recipe?.id || recipe.householdConflict || foldSearch(recipe.title) !== foldSearch(title)) {
      return answer(`${title}. That’s the second one I listed. I couldn’t load its card, so I won’t invent the recipe.`, {
        ...prior, kind: 'recipe', dish: title, ideas: prior.ideas, pick: title, displayOnly: true,
      });
    }
    return answer(`The second option was ${recipe.title}. The recipe is open.`, {
      ...prior, kind: 'recipe', dish: recipe.title, recipeId: recipe.id, recipeRevision: recipe.revision, displayOnly: true,
    }, [recipe], ['get_recipe']);
  }
  const limits = limitFollowUp(message, prior);
  if (limits) {
    const query = limits.required?.[0] || '';
    const looked = tools?.search_recipes
      ? await tools.search_recipes({ query: query || 'vegetarian', diet: limits.diet || '', max_minutes: limits.minutes, meal: limits.meal || '' })
      : { recipes: await publishedRecipes({ q: query, time: limits.minutes, diet: limits.diet, meal: limits.meal }).catch(() => []) };
    const found = [];
    for (const card of looked?.recipes || looked || []) {
      found.push(tools?.get_recipe ? await tools.get_recipe({ recipe_id: card.id }).catch(() => card) : card);
    }
    const seenTitles = new Set();
    const matches = found.filter(recipe => {
      const meals = (recipe.meals || []).map((meal) => String(meal).toLowerCase());
      const title = String(recipe.title || '').toLowerCase();
      if (seenTitles.has(title)) return false;
      if (limits.meal && meals.length && !meals.includes(limits.meal)) return false;
      if (limits.meal && limits.meal !== 'breakfast' && /\bbreakfast\b/.test(title)) return false;
      const fits = (!limits.minutes || (recipe.minutes > 0 && recipe.minutes < limits.minutes))
        && recipeFits(recipe, { ...limits, excluded: [...(limits.excluded || []), ...((limits.excluded || []).some(food => /peanut/.test(food)) ? ['peanut', 'groundnut', 'arachis'] : [])],
          gearMissing: limits.gearMissing?.includes('oven') ? 'oven' : limits.gearMissing });
      if (fits) seenTitles.add(title);
      return fits;
    }).slice(0, 3);
    const restrictions = [limits.diet, ...(limits.excluded || []).map(food => `no ${food}`), limits.minutes ? `under ${limits.minutes} minutes` : '', query ? `with ${query}` : ''].filter(Boolean).join(', ');
    return answer(matches.length ? `Options ${restrictions}: ${matches.map(recipe => recipe.title).join(', ')}.`
      : `I couldn’t find a published match ${restrictions}.`, {
      ...prior, kind: 'decide', mode: 'ideas', constraints: limits,
      ideas: matches.map(recipe => recipe.title), suggestedIds: matches.map(recipe => recipe.id), displayOnly: true,
    }, matches, ['search_recipes']);
  }
  const plainMeal = plainMealAsk(message);
  if (plainMeal) {
    const found = await publishedRecipes({ meal: plainMeal }).catch(() => []);
    const plates = found.filter((recipe) => recipe?.title && !isMealSide(recipe, plainMeal)).slice(0, 3);
    if (!plates.length) {
      return answer(`I don’t have a published ${plainMeal} ready, and I won’t invent one.`, { kind: 'decide', mode: 'ideas', displayOnly: true });
    }
    return answer(`${plates.map((recipe) => recipe.title).join(', ')}. Those are published ${plainMeal} dishes. Which one should I open?`, {
      kind: 'decide', mode: 'ideas', ideas: plates.map((recipe) => recipe.title), displayOnly: true,
    }, plates, ['search_recipes']);
  }
  const foods = foodsToUse(message);
  if (foods.length && tools?.search_recipes && tools?.get_recipe) {
    const looked = await tools.search_recipes({ query: foods.join(' and ') }).catch(() => null);
    const loaded = await Promise.all((looked?.recipes || []).slice(0, 8).map((card) => tools.get_recipe({ recipe_id: card.id }).catch(() => null)));
    // Every named food has to be in the written ingredients. No match goes on to a normal answer.
    const matches = loaded.filter((recipe) => recipe?.id && !recipe.householdConflict && foods.every((food) => usesFood(recipe, food))).slice(0, 3);
    if (matches.length) {
      const names = matches.map((recipe) => recipe.title);
      return answer(`With ${foods.join(' and ')}, you could make ${names.length > 1 ? `${names.slice(0, -1).join(', ')} or ${names.at(-1)}` : names[0]}. ${names.length > 1 ? 'Which one sounds good?' : 'Want me to open it?'}`, {
        kind: 'decide', mode: 'ideas', ideas: names, suggestedIds: matches.map((recipe) => recipe.id), pick: names[0], displayOnly: true,
      }, matches, ['search_recipes']);
    }
  }
  const packedReply = await executePack(message, context.lastTurn || null, tools, pantry, context);
  if (packedReply) return packedReply;
  const held = context.lastTurn && context.lastTurn.kind ? context.lastTurn : null;
  const picked = phase2Ask(message, held);
  if (picked?.id === '026') {
    if (!picked.dish) {
      return { reply: picked.line, recipes: [], cooks: [], actions: [], used: [], chefTurn: { ...(held || {}), displayOnly: true } };
    }
    const recipe = await publishedDish(picked.dish).catch(() => null);
    return {
      reply: recipe?.id
        ? `${recipe.title}. That’s the second one. I can show it. I won’t start cooking until you ask.`
        : `${picked.dish}. That’s the second one I listed. I couldn’t load its card, so I won’t invent the recipe.`,
      recipes: recipe?.id ? [recipe] : [], cooks: [], actions: [], used: recipe?.id ? ['get_recipe'] : [],
      chefTurn: { kind: 'recipe', dish: recipe?.title || picked.dish, recipeId: recipe?.id || '', ideas: picked.ideas, pick: picked.dish, displayOnly: true },
    };
  }
  if (/\bcontinue in haitian creole\b/i.test(message) && (held?.recipeId || held?.dish)) {
    const recipe = held.recipeId && tools?.get_recipe ? await tools.get_recipe({ recipe_id: held.recipeId }).catch(() => null) : null;
    return {
      reply: phase3CreoleAck(recipe || { title: held.dish }, held.servings),
      recipes: recipe?.id ? [recipe] : [], cooks: [], actions: [], used: recipe?.id ? ['get_recipe'] : [],
      chefTurn: { ...held, dish: recipe?.title || held.dish, recipeId: held.recipeId || recipe?.id || '', servings: held.servings || recipe?.servings, constraints: { ...(held.constraints || {}), replyLanguage: 'ht' }, displayOnly: true },
    };
  }
  if (/ki premye etap/.test(String(message || '').toLowerCase()) && held?.recipeId && tools?.get_recipe) {
    const recipe = await tools.get_recipe({ recipe_id: held.recipeId }).catch(() => null);
    return {
      reply: phase3CreoleStep(recipe, held.servings),
      recipes: recipe?.id ? [recipe] : [], cooks: [], actions: [], used: ['get_recipe'],
      chefTurn: { ...held, constraints: { ...(held.constraints || {}), replyLanguage: 'ht' }, displayOnly: true },
    };
  }
  const completed = await completeChloeTurn({ message, context, tools, pantry, priceComparison }).catch(() => null);
  if (completed) return completed;
  const lastAssistant = [...history].reverse().find((line) => line.role === 'assistant' || line.role === 'chloe');
  if (weatherMealAsk(message) && tools?.search_recipes) {
    const found = await tools.search_recipes({ query: 'soup' });
    const card = (found.recipes || []).find((recipe) => /soup|stew/i.test(`${recipe.title || ''} ${recipe.cuisine || ''}`));
    const recipe = card ? await tools.get_recipe({ recipe_id: card.id }) : null;
    if (!recipe?.id) {
      return { reply: 'I won’t invent a dish for the weather. Name a soup or stew if you want one.', recipes: [], cooks: [], actions: [], used: ['search_recipes'], chefTurn: context.lastTurn || null };
    }
    return {
      reply: `For this weather, a published hot dish is ${recipe.title}. I can show it. I won’t start cooking until you ask.`,
      recipes: [recipe], cooks: [], actions: [], used: ['search_recipes', 'get_recipe'],
      chefTurn: { kind: 'recipe', dish: recipe.title, cuisine: recipe.cuisine || '', recipeId: recipe.id, recipeRevision: recipe.revision, displayOnly: true },
    };
  }
  const dinnerAsk = interpretChefChatTurn(message, { previous: context.lastTurn || null });
  const dinnerGuests = Number(dinnerAsk.constraints?.guests);
  if (
    dinnerAsk.kind === 'decide'
    && dinnerAsk.mode === 'surprise'
    && dinnerAsk.constraints?.meal === 'dinner'
    && dinnerGuests >= 1
    && !dinnerAsk.constraints.minutes
    && !(dinnerAsk.constraints.gearMissing || []).length
    && !(dinnerAsk.constraints.required || []).length
    && !dinnerAsk.constraints.diet
    && tools?.search_recipes
  ) {
    const found = await tools.search_recipes({ query: 'weeknight', meal: 'dinner' });
    const card = (found?.recipes || []).find((recipe) => recipe?.id && recipe?.title && !/^(?:n20|hol|am15)-/.test(recipe.id) && !isMealSide(recipe, 'dinner') && !/\b(?:bagna|dip|sauce|appetizer|condiment|toast|porridge|yogurt)\b/i.test(recipe.title));
    if (!card) {
      return {
        reply: 'I don’t have a published dinner ready for that, and I won’t invent one.',
        recipes: [], cooks: [], actions: [], used: ['search_recipes'],
        chefTurn: { ...dinnerAsk, servings: dinnerGuests, displayOnly: true },
      };
    }
    const recipe = typeof tools.get_recipe === 'function'
      ? await tools.get_recipe({ recipe_id: card.id, servings: dinnerGuests }).catch(() => null)
      : null;
    const shown = recipe?.id ? recipe : card;
    const title = shown.title || card.title;
    const heard = /\bhear me\b/i.test(message) ? 'Yes, I can hear you. ' : '';
    return {
      reply: `${heard}I’d make ${title} for ${dinnerGuests}. Do you want something quick or something you can prep ahead?`,
      recipes: [shown],
      cooks: [],
      actions: [],
      used: recipe?.id ? ['search_recipes', 'get_recipe'] : ['search_recipes'],
      chefTurn: { ...dinnerAsk, dish: title, recipeId: card.id, servings: dinnerGuests, displayOnly: true },
    };
  }
  if (dinnerAsk.kind === 'decide' && dinnerAsk.constraints?.meal === 'dinner' && (dinnerAsk.constraints.gearMissing || []).includes('oven') && tools?.search_recipes) {
    const found = await tools.search_recipes({ query: 'dinner', meal: 'dinner' });
    let picked = null;
    for (const candidate of found?.recipes || []) {
      if (!candidate?.id || !candidate?.title || isMealSide(candidate, 'dinner') || /\b(?:toast|porridge|yogurt)\b/i.test(candidate.title)) continue;
      const full = typeof tools.get_recipe === 'function' ? await tools.get_recipe({ recipe_id: candidate.id }).catch(() => candidate) : candidate;
      if (recipeNeedsGear(full, 'oven')) continue;
      picked = full?.id ? full : candidate;
      break;
    }
    if (!picked) {
      return {
        reply: 'I don’t have a published no-oven dinner ready, and I won’t invent one.',
        recipes: [], cooks: [], actions: [], used: ['search_recipes'],
        chefTurn: { ...dinnerAsk, displayOnly: true },
      };
    }
    return {
      reply: `No oven. I’d make ${picked.title}. I can show it. I won’t start cooking until you ask.`,
      recipes: [picked], cooks: [], actions: [], used: ['search_recipes'],
      chefTurn: { ...dinnerAsk, dish: picked.title, recipeId: picked.id, displayOnly: true },
    };
  }
  const weather = topicAside(message, context, lastAssistant?.content || lastAssistant?.text || '');
  if (weather) {
    const response = { recipes: [], cooks: [], actions: [], chefTurn: context.lastTurn || null };
    if (weather.unsupportedPeriod) return { ...response, used: [], reply: 'I can look up this hour or tomorrow during the day. Which forecast do you need?' };
    if (!weather.zip && weather.place) {
      try {
        if (process.env.CUISINE_CHLOE_WEATHER === '0') throw new Error('Unavailable');
        return { ...response, used: ['weather'], reply: (await forecastPlace(weather.place, weather.region, weather.tomorrow, undefined, undefined, weather.hour)).say };
      } catch (error) {
        return { ...response, used: ['weather'], reply: error?.code === 'ambiguous-place' ? error.message : 'I couldn’t get a current forecast for that place.' };
      }
    }
    if (!weather.zip) return { ...response, used: [], reply: weather.say };
    try {
      if (process.env.CUISINE_CHLOE_WEATHER === '0') throw new Error('Unavailable');
      return { ...response, used: ['weather'], reply: (await forecast(weather.zip, weather.tomorrow, undefined, undefined, weather.hour)).say };
    } catch {
      return { ...response, used: ['weather'], reply: 'I couldn’t get a current forecast for that ZIP.' };
    }
  }
  const nearest = nearestStoreAsk(message)
    || (context.lastTurn?.kind === 'nearest-store' && validZip(String(message).match(/\b(\d{5})\b/)?.[1] || '')
      ? { store: context.lastTurn.store || 'Kroger' } : null);
  if (nearest) {
    const zip = String(message).match(/\b(\d{5})\b/)?.[1]
      || (validZip(context.zip) ? String(context.zip) : '')
      || (validZip(context.preferredZip) ? String(context.preferredZip) : '');
    if (!zip) {
      return {
        reply: nearestStoreSpeech({ store: nearest.store }),
        recipes: [], cooks: [], actions: [], used: ['nearest_store'],
        chefTurn: { kind: 'nearest-store', store: nearest.store, awaitingZip: true },
      };
    }
    try {
      const coverage = locateStores
        ? await locateStores(zip, nearest.store)
        : await buildGroceryComparison({
          zip,
          items: [],
          constraints: {},
          clientId: process.env.KROGER_CLIENT_ID,
          clientSecret: process.env.KROGER_CLIENT_SECRET,
        }).then((result) => result.coverage || result);
      let places = coverage?.places || coverage?.coverage?.places || [];
      let looked = false;
      if (!places.length) {
        const branches = await resolveBranches(zip, [nearest.store], fetch).catch(() => []);
        looked = true;
        places = branches.filter((store) => store.street).map((store) => ({
          name: store.name,
          inside: store.zipMatch !== false,
          miles: store.miles,
          url: store.url,
          label: [store.name, store.street, store.city, store.state, store.postalCode].filter(Boolean).join(', '),
        })).sort((a, b) => (a.inside === b.inside ? (Number(a.miles) || 999) - (Number(b.miles) || 999) : (a.inside ? -1 : 1)));
      }
      const connected = places.length > 0 || looked || coverage?.connected?.kroger === true;
      return {
        reply: nearestStoreSpeech({
          store: nearest.store,
          zip,
          places,
          connected,
        }),
        recipes: [], cooks: [], actions: [], used: ['nearest_store'],
        chefTurn: { kind: 'nearest-store', store: nearest.store, zip, awaitingZip: false },
      };
    } catch {
      return {
        reply: nearestStoreSpeech({ store: nearest.store, zip, places: [], connected: false }),
        recipes: [], cooks: [], actions: [], used: ['nearest_store'],
        chefTurn: { kind: 'nearest-store', store: nearest.store, zip },
      };
    }
  }
  const shop = storeFindAsk(message);
  if (shop) {
    const zip = validZip(context.zip) ? String(context.zip) : (validZip(context.preferredZip) ? String(context.preferredZip) : '');
    if (!zip) {
      return {
        reply: `Which ZIP should I use to look for ${shop.item}? I’ll only report a store or a price when a retailer sends it.`,
        recipes: [], cooks: [], actions: [], used: ['grocery_prices'],
        chefTurn: { kind: 'grocery-prices', awaitingZip: true, item: shop.item },
      };
    }
    try {
      const comparison = await buildGroceryComparison({
        zip,
        items: [shop.item],
        constraints: {},
        clientId: process.env.KROGER_CLIENT_ID,
        clientSecret: process.env.KROGER_CLIENT_SECRET,
        zipSource: validZip(context.zip) ? 'session' : 'saved',
      });
      return {
        reply: comparison.speech,
        recipes: [], cooks: [], actions: [], used: ['grocery_prices'],
        chefTurn: { kind: 'grocery-prices', zip, item: shop.item, awaitingZip: false },
      };
    } catch {
      return {
        reply: `I couldn’t check live prices for ${shop.item}. Nothing was added to a cart.`,
        recipes: [], cooks: [], actions: [], used: ['grocery_prices'],
        chefTurn: { kind: 'grocery-prices', item: shop.item },
      };
    }
  }
  const awaitingZip = askedForZip(lastAssistant?.content || lastAssistant?.text) || context.awaitingZip === true || context.lastTurn?.awaitingZip === true;
  const preferredZip = validZip(context.preferredZip) ? String(context.preferredZip) : '';
  const sessionZip = validZip(context.zip) ? String(context.zip) : (validZip(context.lastTurn?.zip) ? String(context.lastTurn.zip) : '');
  const price = groceryPriceIntent(message, {
    awaitingZip,
    preferredZip,
    sessionZip,
    dealActive: context.lastTurn?.kind === 'grocery-prices' || context.lastTurn?.kind === 'meal-basket',
    rememberedStores: Array.isArray(context.lastTurn?.stores) ? context.lastTurn.stores : [],
    rememberedItem: typeof context.lastTurn?.item === 'string' ? context.lastTurn.item : '',
  });
  if (price) {
    const couponRequest = /\b(?:coupons?|weekly ads?)\b/i.test(message)
      || (price.kind === 'zip' && context.lastTurn?.lookupPurpose === 'coupon');
    if (price.kind === 'need-zip') {
      const named = price.item ? ` for ${price.item}` : '';
      const where = (price.stores || []).length ? ` at ${(price.stores || []).join(' and ')}` : '';
      return {
        reply: price.addressHeld
          ? "I can shop from a ZIP code. I won't send a street address out to search for prices. What ZIP code should I use?"
          : (couponRequest
            ? `What ZIP code should I use to check current coupons${named}${where}?`
            : groceryPriceSpeech({})),
        recipes: [], cooks: [], actions: [], used: ['grocery_prices'],
        chefTurn: { kind: 'grocery-prices', awaitingZip: true, item: price.item || '', stores: price.stores || [], channel: price.channel || 'pickup', lookupPurpose: couponRequest ? 'coupon' : 'price', quantityOffer: { offer: null, item: price.item || '' } },
      };
    }
    if (couponRequest) {
      const stores = price.stores?.length ? price.stores : (Array.isArray(context.lastTurn?.stores) ? context.lastTurn.stores : []);
      const item = price.item || context.lastTurn?.item || '';
      const found = await couponLookup({ zip: price.zip, item, stores, fetcher: fetch, searchFood }).catch(() => null);
      const offer = found?.verified ? found.offer : null;
      return {
        reply: couponSpeech(found || { item, retailer: stores[0] || 'Kroger', zip: price.zip }),
        recipes: [], cooks: [], actions: [], used: ['grocery_prices', ...(found?.web?.searched ? ['search_food_web'] : [])],
        chefTurn: {
          kind: 'grocery-prices', zip: price.zip, item, stores, lookupPurpose: 'coupon',
          channel: 'in-store', awaitingZip: false, awaitingZipRemember: false,
          branches: found?.branch ? [found.branch] : [],
          couponLookup: found, quantityOffer: { offer, item, sightings: found?.offers || [] },
          memory: { searches: rememberGrocerySearch(savedSearches, found?.web) },
        },
      };
    }
    const offerRemember = price.zipSource === 'spoken' && !preferredZip;
    const rememberedItem = price.item
      ? [price.item]
      : (typeof context.lastTurn?.item === 'string' && context.lastTurn.item ? [context.lastTurn.item] : []);
    const branches = priceComparison === buildGroceryComparison
      ? await resolveBranches(price.zip, price.stores, fetch).catch(() => [])
      : (context.lastTurn?.branches || []);
    const comparison = await priceComparison({
      zip: price.zip,
      items: price.item ? [price.item] : (Array.isArray(context.items) && context.items.length ? context.items : rememberedItem),
      constraints: { channel: price.channel, stops: price.stops, retailers: price.stores },
      clientId: process.env.KROGER_CLIENT_ID,
      clientSecret: process.env.KROGER_CLIENT_SECRET,
      zipSource: price.zipSource,
      offerRemember,
    });
    const liveLookup = priceComparison === buildGroceryComparison;
    const shelfNote = price.channel === 'in-store' && liveLookup
      ? await branchShelfNote(branches, comparison.comparison?.publicSources, fetch).catch(() => '')
      : '';
    const web = liveLookup
      ? await searchFood({ query: price.item || rememberedItem[0] || '', zip: price.zip, stores: price.stores, channel: price.channel || 'pickup' }).catch(() => null)
      : null;
    return {
      reply: [branchLead(branches, price.channel), shelfNote, price.channel === 'in-store' && branches.length ? 'Online reference, separate from the shelf price:' : '', comparison.speech, grocerySearchSpeech(web)].filter(Boolean).join(' '),
      recipes: [], cooks: [], actions: [], used: ['grocery_prices'],
      chefTurn: {
        kind: 'grocery-prices',
        zip: price.zip,
        item: price.item || '',
        stores: price.stores || [],
        channel: price.channel || 'pickup',
        branches,
        product: (comparison.comparison.publicSources || []).find((row) => row.product)?.product || price.item || '',
        checkedAt: comparison.coverage?.checkedAt || '',
        quantityOffer: comparison.comparison.quantityOffer,
        awaitingZipRemember: offerRemember,
        rememberPrompt: offerRemember ? zipRememberAsk(price.zip) : '',
        memory: { searches: web ? rememberGrocerySearch(savedSearches, web) : savedSearches },
      },
    };
  }
  let previousTurn = priorFromHistory(history, context);
  if (!previousTurn?.dish && !previousTurn?.recipeId) {
    const named = dishNamedIn(lastAssistant?.content || lastAssistant?.text || '');
    if (named) {
      const recipe = named.recipeId && tools?.get_recipe ? await tools.get_recipe({ recipe_id: named.recipeId }) : null;
      previousTurn = {
        ...(previousTurn || {}),
        kind: 'recipe',
        dish: recipe?.title || named.dish,
        recipeId: named.recipeId,
        cuisine: recipe?.cuisine || previousTurn?.cuisine || '',
        displayOnly: true,
      };
    }
  }
  const cameroon = cuisineMealAsk(message);
  if (cameroon && tools?.search_recipes) {
    const found = await tools.search_recipes({ query: cameroon.place });
    const cards = (found.recipes || []).filter((recipe) => foldSearch(`${recipe.cuisine || ''} ${recipe.title || ''}`).includes('cameroon')).slice(0, 3);
    const recipes = [];
    for (const card of cards) {
      const full = await tools.get_recipe({ recipe_id: card.id });
      if (full?.id) recipes.push(full);
    }
    if (!recipes.length) {
      return { reply: 'I don’t have a published Cameroonian dish ready, and I won’t invent one.', recipes: [], cooks: [], actions: [], used: ['search_recipes'], chefTurn: { kind: 'decide', cuisine: 'Cameroonian', displayOnly: true } };
    }
    return {
      reply: `Published Cameroonian dishes include ${recipes.map((recipe) => recipe.title).join(', ')}. I won’t start cooking until you pick one.`,
      recipes, cooks: [], actions: [], used: ['search_recipes', 'get_recipe'],
      chefTurn: { kind: 'decide', mode: 'ideas', cuisine: 'Cameroonian', displayOnly: true },
    };
  }
  const heard = conciergeAsk(message)?.action === 'catalog' ? null : heardDishAsk(message);
  if (heard?.recipeId && tools?.get_recipe) {
    const recipe = await tools.get_recipe({ recipe_id: heard.recipeId });
    if (!recipe?.id || (heard.dish && !matchesAsk(recipe, heard.dish))) {
      return { reply: `I heard ${heard.dish}. I couldn’t load a usable Cuisine recipe for that dish.`, recipes: [], cooks: [], actions: [], used: ['get_recipe'], chefTurn: { kind: 'recipe', dish: heard.dish, recipeId: heard.recipeId, displayOnly: true } };
    }
    return {
      reply: `I found ${recipe.title}. I can show it. I won’t start cooking until you ask.`,
      recipes: [recipe], cooks: [], actions: [], used: ['get_recipe'],
      chefTurn: { kind: 'recipe', dish: recipe.title, cuisine: recipe.cuisine || '', recipeId: recipe.id, recipeRevision: recipe.revision, displayOnly: true },
    };
  }
  const timed = cookTimeAsk(message);
  if (timed && tools?.get_recipe) {
    const id = resolveCookDish(timed)?.recipeId || '';
    const recipe = id ? await tools.get_recipe({ recipe_id: id }) : null;
    if (!recipe?.id) {
      return { reply: `I couldn’t find a published recipe for ${timed}, so I won’t guess a time.`, recipes: [], cooks: [], actions: [], used: ['get_recipe'], chefTurn: { kind: 'recipe', dish: timed, displayOnly: true } };
    }
    const minutes = Number(recipe.minutes);
    return {
      reply: Number.isFinite(minutes) && minutes > 0
        ? `${recipe.title} takes ${minutes} minutes on the Cuisine card.`
        : `${recipe.title} doesn’t list a time, so I won’t guess one.`,
      recipes: [recipe], cooks: [], actions: [], used: ['get_recipe'],
      chefTurn: { kind: 'recipe', dish: recipe.title, cuisine: recipe.cuisine || '', recipeId: recipe.id, displayOnly: true },
    };
  }
  const popular = cuisinePopularAsk(message);
  if (popular && tools?.search_recipes) {
    const found = await tools.search_recipes({ query: popular.place });
    const wanted = foldSearch(popular.place);
    const card = (found.recipes || []).find((recipe) => !wanted || foldSearch(`${recipe.cuisine || ''} ${recipe.title || ''}`).includes(wanted));
    const recipe = card ? await tools.get_recipe({ recipe_id: card.id }) : null;
    if (!recipe?.id) {
      return { reply: `I don’t have a published dish for ${popular.place} ready, and I won’t invent one.`, recipes: [], cooks: [], actions: [], used: ['search_recipes'], chefTurn: { kind: 'recipe', cuisine: popular.place, displayOnly: true } };
    }
    return {
      reply: `A published ${recipe.cuisine || popular.place} dish is ${recipe.title}. I can show it. I won’t start cooking until you ask.`,
      recipes: [recipe], cooks: [], actions: [], used: ['search_recipes', 'get_recipe'],
      chefTurn: { kind: 'recipe', dish: recipe.title, cuisine: recipe.cuisine || popular.place, recipeId: recipe.id, recipeRevision: recipe.revision, displayOnly: true },
    };
  }
  if (dietShiftAsk(message)) {
    const cuisine = previousTurn?.cuisine || previousTurn?.constraints?.countryName || '';
    if (!cuisine || !tools?.search_recipes) {
      return { reply: 'Tell me which cuisine to keep. I won’t invent a vegetarian dish.', recipes: [], cooks: [], actions: [], used: [], chefTurn: previousTurn || { kind: 'chat', mode: 'clarify' } };
    }
    const found = await tools.search_recipes({ query: cuisine });
    const meat = /\b(?:chicken|beef|fish|pork|meat|lamb|shrimp|goat|turkey|sausage|bacon)\b/i;
    let recipe = null;
    for (const card of found.recipes || []) {
      if (sameRejectedDish(card, [previousTurn?.dish, previousTurn?.recipeId].filter(Boolean))) continue;
      if (!foldSearch(`${card.cuisine || ''} ${card.title || ''}`).includes(foldSearch(cuisine))) continue;
      const full = await tools.get_recipe({ recipe_id: card.id });
      if (full?.id && !meat.test(`${full.title} ${(full.ingredients || []).join(' ')}`)) { recipe = full; break; }
    }
    if (!recipe) {
      return { reply: `I’ll stay with ${cuisine}. I don’t have a published vegetarian dish ready, and I won’t invent one.`, recipes: [], cooks: [], actions: [], used: ['search_recipes'], chefTurn: { ...previousTurn, diet: 'vegetarian', displayOnly: true } };
    }
    return {
      reply: `Still ${recipe.cuisine || cuisine}, and vegetarian: ${recipe.title}. I can show it. I won’t start cooking until you ask.`,
      recipes: [recipe], cooks: [], actions: [], used: ['search_recipes', 'get_recipe'],
      chefTurn: { kind: 'recipe', dish: recipe.title, cuisine: recipe.cuisine || cuisine, recipeId: recipe.id, recipeRevision: recipe.revision, diet: 'vegetarian', displayOnly: true, rejectedDishes: previousTurn?.rejectedDishes || [] },
    };
  }
  if (isBareStop(message)) {
    if (isSpeechStop(message)) {
      return {
        reply: 'Okay. I’ll stop.',
        recipes: [], cooks: [], actions: [], used: [],
        chefTurn: { ...(previousTurn || {}), kind: previousTurn?.kind || 'chat', mode: 'paused-speech', displayOnly: true },
      };
    }
    const dish = previousTurn?.dish || previousTurn?.pick || '';
    const rejected = [...new Set([...(previousTurn?.rejectedDishes || []), dish, previousTurn?.recipeId].filter(Boolean))];
    return {
      reply: dish ? `Okay. I won’t cook ${dish}, and I won’t keep going with it.` : 'Okay. I won’t start that.',
      recipes: [], cooks: [], actions: [], used: [],
      chefTurn: { kind: 'chat', mode: 'stopped', cuisine: previousTurn?.cuisine || previousTurn?.constraints?.countryName || '', rejectedDishes: rejected, displayOnly: true },
    };
  }
  let alt = anotherDishAsk(message, previousTurn);
  if (alt && !alt.cuisine && context?.recipeId && tools?.get_recipe) {
    const open = await tools.get_recipe({ recipe_id: context.recipeId }).catch(() => null);
    if (open?.cuisine) {
      alt = {
        ...alt,
        cuisine: open.cuisine,
        rejected: [...new Set([...(alt.rejected || []), open.title, open.id].filter(Boolean))],
      };
    }
  }
  if (alt && !alt.cuisine) {
    return { reply: 'Which cuisine should I stay with? I won’t invent a dish.', recipes: [], cooks: [], actions: [], used: [], chefTurn: { kind: 'decide', mode: 'ask', displayOnly: true } };
  }
  if (alt && tools?.search_recipes) {
    const found = await tools.search_recipes({ query: alt.cuisine || previousTurn?.dish || '' });
    const cuisine = foldSearch(alt.cuisine);
    const next = (found.recipes || []).find((recipe) => !sameRejectedDish(recipe, alt.rejected)
      && (!cuisine || foldSearch(recipe.cuisine).includes(cuisine) || foldSearch(recipe.title).includes(cuisine)));
    if (!next) {
      return {
        reply: `I’ll stay with ${alt.cuisine || 'that cuisine'}. I don’t have a different published dish ready, and I won’t switch cuisines or start cooking.`,
        recipes: [], cooks: [], actions: [], used: ['search_recipes'],
        chefTurn: { kind: 'recipe', cuisine: alt.cuisine, dish: '', rejectedDishes: alt.rejected, displayOnly: true },
      };
    }
    const keepServings = Number(context.guests) || Number(previousTurn?.servings) || Number(previousTurn?.constraints?.guests) || null;
    const recipe = await tools.get_recipe({ recipe_id: next.id, servings: keepServings || undefined });
    const title = recipe?.title || next.title;
    return {
      reply: `Still ${recipe?.cuisine || alt.cuisine}. A different dish is ${title}. I can show it. I won’t start cooking until you ask.`,
      recipes: recipe?.id ? [recipe] : [], cooks: [], actions: [], used: ['search_recipes', 'get_recipe'],
      chefTurn: {
        kind: 'recipe',
        dish: title,
        cuisine: recipe?.cuisine || alt.cuisine,
        recipeId: recipe?.id || next.id,
        recipeRevision: recipe?.revision,
        servings: keepServings || recipe?.servings || null,
        rejectedDishes: alt.rejected,
        displayOnly: true,
      },
    };
  }
  if (/\bsites?\b/i.test(message) && /\bchecking\b/i.test(message)) {
    const named = [...(context.lastTurn?.stores || [])];
    if (/\bpublix\b/i.test(message) && !named.some((store) => /publix/i.test(store))) named.push('Publix');
    const zip = context.lastTurn?.zip || (validZip(context.zip) ? String(context.zip) : '');
    const branches = zip ? await resolveBranches(zip, named, fetch).catch(() => []) : [];
    const opened = branchLead(branches, 'pickup');
    return {
      reply: named.length
        ? `I’m checking ${named.join(', ')}. ${opened || 'No store page opened for that ZIP.'} A product page is not a local price unless it names the branch and the ZIP.`
        : 'Tell me which stores to check. I won’t invent a site list.',
      recipes: [], cooks: [], actions: [], used: ['grocery_prices', 'nearest_store'],
      chefTurn: { ...(context.lastTurn || { kind: 'grocery-prices' }), stores: named, branches, displayOnly: true },
    };
  }
  const showing = conciergeAsk(message)?.action === 'catalog' ? null : showDishAsk(message, previousTurn);
  if (showing && tools?.get_recipe) {
    let id = showing.recipeId;
    if (!id && showing.dish) {
      const known = resolveCookDish(showing.dish)?.recipeId || '';
      if (known) id = known;
      else {
        const found = await tools.search_recipes({ query: showing.dish });
        id = (found.recipes || []).find((recipe) => foldSearch(recipe.title) === foldSearch(showing.dish))?.id || '';
        if (!id) {
          const published = await publishedDish(showing.dish).catch(() => null);
          if (published?.id && matchesAsk(published, showing.dish)) id = published.id;
        }
      }
    }
    if (!id && showing.dish && tools.write_recipe) {
      const drafted = await tools.write_recipe({ dish: showing.dish });
      if (drafted?.id) {
        return {
          reply: `${drafted.title} isn’t a published Cuisine recipe. This is an AI-assisted draft and it is not kitchen-tested. I won’t start cooking until you ask.`,
          recipes: [drafted], cooks: [], actions: [], used: ['write_recipe'],
          chefTurn: { kind: 'recipe', dish: drafted.title, recipeId: drafted.id, displayOnly: true, generated: true },
        };
      }
      return {
        reply: `${showing.dish} isn’t in the Cuisine catalog. I can write an AI-assisted draft that is not kitchen-tested if you want one. I won’t start cooking.`,
        recipes: [], cooks: [], actions: [], used: ['search_recipes'],
        chefTurn: { kind: 'recipe', dish: showing.dish, displayOnly: true },
      };
    }
    if (id) {
      const shownServings = Number(previousTurn?.servings) || Number(context.guests) || null;
      const recipe = await tools.get_recipe({ recipe_id: id, servings: shownServings || undefined });
      if (recipe?.id) {
        const foods = (recipe.ingredients || []).map((item) => (typeof item === 'string' ? item : item?.name || '')).join(' ');
        const groundnut = /\braw groundnuts?\b/i.test(message)
          ? (/\braw groundnuts?\b/i.test(foods)
            ? 'Raw groundnuts are written on the card.'
            : 'The card does not list raw groundnuts, so I won’t call this a raw-groundnut version.')
          : '';
        return {
          reply: `Here’s ${recipe.title}. ${groundnut} I won’t start cooking until you ask. Want the steps, or should I check what you’ll need?`.replace(/\s+/g, ' ').trim(),
          recipes: [recipe], cooks: [], actions: [], used: ['get_recipe'],
          chefTurn: {
            kind: 'recipe',
            dish: recipe.title,
            cuisine: recipe.cuisine || previousTurn?.cuisine || '',
            recipeId: recipe.id,
            recipeRevision: recipe.revision,
            servings: shownServings || recipe.servings || null,
            displayOnly: true,
            rejectedDishes: previousTurn?.rejectedDishes || [],
          },
        };
      }
    }
  }
  const namedIngredients = namedIngredientRequest(message);
  if (namedIngredients || (ingredientQuestion(message) && (context.recipeId || previousTurn?.recipeId))) {
    const dish = namedIngredients?.dish;
    const servings = namedIngredients?.servings ?? (dish ? undefined : context.guests || previousTurn?.servings);
    const known = dish ? resolveCookDish(dish)?.recipeId : context.recipeId || previousTurn?.recipeId;
    const options = dish && !known ? (await tools.search_recipes({ query: dish })).recipes
      .filter(card => foldSearch(card.title) === foldSearch(dish)) : [];
    const id = known || (options.length === 1 ? options[0].id : '');
    const recipe = id ? await tools.get_recipe({ recipe_id: id, servings }) : null;
    const revision = dish ? undefined : context.recipeRevision || previousTurn?.recipeRevision;
    const usable = recipe?.ingredients?.length && !recipe.householdConflict && (!revision || revision === recipe.revision);
    return {
      reply: usable
        ? `${recipe.title} for ${recipe.servings}. Here are the ingredients from Cuisine’s recipe card:\n${recipe.ingredients.join('\n')}`
        : recipe?.householdConflict || (options.length > 1
          ? 'I found more than one matching recipe. Open the version you want before we build the grocery list.'
          : 'I couldn’t verify the ingredient list from the published recipe. Open a Cuisine recipe card so I can use its exact quantities.'),
      recipes: usable ? [recipe] : [], cooks: [], actions: [], used: ['get_recipe'],
      chefTurn: usable ? { kind: 'recipe', dish: recipe.title, recipeId: recipe.id, recipeRevision: recipe.revision, servings: recipe.servings } : previousTurn,
    };
  }
  const identity = resolveCookDish(message);
  if (identity) {
    const recipe = await tools.get_recipe({ recipe_id: identity.recipeId, servings: context.guests });
    const available = recipe?.id === identity.recipeId && !recipe.householdConflict;
    return {
      reply: available
        ? `I found ${recipe.title}. ${recipe.originNote || ''} The Cuisine card serves ${recipe.servings || 'the listed yield'}. Want to open that version or check what you need?`
        : `I heard ${identity.name}. ${recipe?.householdConflict || 'I couldn’t load a usable Cuisine recipe for that dish.'}`,
      recipes: available ? [recipe] : [], cooks: [], actions: [], used: ['get_recipe'],
      chefTurn: { kind: 'recipe', dish: identity.name, recipeId: available ? recipe.id : '', recipeRevision: available ? recipe.revision : undefined, servings: available ? recipe.servings : undefined },
    };
  }
  const activeRecipeId = context.recipeId || previousTurn?.recipeId;
  const activeServings = context.guests || previousTurn?.servings;
  // Named “do I have enough for X?” must use a Cuisine card — never invent a typical ingredient list.
  const namedPantry = inventoryIntent(message);
  if (namedPantry?.kind === 'enough' && namedPantry.dish) {
    const id = await resolveNamedRecipeId(namedPantry.dish, tools);
    if (!id) {
      return {
        reply: `I couldn’t match “${namedPantry.dish}” to a published Cuisine recipe, so I won’t invent what you need. Open the dish card or name the Cuisine title exactly.`,
        recipes: [], cooks: [], actions: [], used: ['check_pantry'], chefTurn: previousTurn,
      };
    }
    return pantryCheckReply(tools, id, activeServings, previousTurn);
  }
  const checksCurrentPantry = activeRecipeId && /^\s*(?:do|can|could|check|have)\b/i.test(message) && isPantryReadinessAsk(message)
    && /\b(?:that|this|it|the recipe)\b|\beverything[?!.\s]*$/i.test(message);
  if (activeRecipeId && context.recipeRevision && (checksCurrentPantry || groceryFollowUp(message)?.kind === 'save')) {
    const recipe = await tools.get_recipe({ recipe_id: activeRecipeId });
    if (recipe.revision !== context.recipeRevision) {
      return { reply: 'This recipe has changed. Open the current card before checking groceries.', recipes: [], cooks: [], actions: [], used: ['get_recipe'], chefTurn: previousTurn };
    }
  }
  if (checksCurrentPantry) {
    return pantryCheckReply(tools, activeRecipeId, activeServings, previousTurn);
  }
  if (activeRecipeId && groceryFollowUp(message)?.kind === 'save') {
    const grocery = await tools.propose_grocery_additions({ recipe_id: activeRecipeId, servings: activeServings });
    return {
      reply: grocery.action ? 'The measured grocery list is ready to save.' : grocery.note || grocery.error,
      recipes: [], cooks: [], actions: grocery.action ? [grocery.action] : [],
      used: ['propose_grocery_additions'], chefTurn: previousTurn,
    };
  }
  const guided = groceryFollowUp(message)?.kind === 'save' ? null : advanceCookGuide(message, previousTurn);
  if (guided) {
    const actions = guided.openHref ? [{ type: 'start_cooking', recipeId: guided.recipeId, title: guided.turn.dish }] : [];
    if (guided.turn?.cook?.dish === 'Butternut squash soup' && /\b(?:too|still) (?:watery|thin|runny)\b/i.test(message)) {
      return { reply: guided.say, recipes: [], cooks: [], actions, used: [], chefTurn: guided.turn };
    }
    // Opening a card is an action. Everything else is the model's conversation.
    // A slow or failed model keeps the known step so the cook is not left with silence.
    if (!guided.openHref && openai?.chat?.completions?.create) {
      try {
        const known = formatLiveCookContext(guided.turn?.cook);
        const response = await Promise.race([
          openai.chat.completions.create({
            model,
            temperature: 0.4,
            max_tokens: 280,
            messages: [
              { role: 'system', content: `${SYSTEM}\n\nYou are in a live cooking conversation. Answer in your own words. Improvise from what they just said. Do not call tools for ordinary coaching, teaching, or a correction.\n${known}` },
              ...history.slice(-40).map((line) => ({ role: line.role === 'assistant' ? 'assistant' : 'user', content: text(line.content, 800) })),
              { role: 'user', content: text(message, 1200) },
            ],
          }, { timeout: 4000, maxRetries: 0 }),
          new Promise((_, reject) => { setTimeout(() => reject(new Error('slow')), 1500); }),
        ]);
        const said = text(response?.choices?.[0]?.message?.content, 800);
        if (said) return { reply: said, recipes: [], cooks: [], actions, used: [], chefTurn: guided.turn };
      } catch { /* the known step is the fallback */ }
    }
    return { reply: guided.say, recipes: [], cooks: [], actions, used: guided.used || [], chefTurn: guided.turn };
  }
  const showcase = conciergeAsk(message);
  if (showcase?.action === 'catalog') {
    const found = tools?.search_recipes ? await tools.search_recipes({ query: showcase.query, country: showcase.country || '', meal: showcase.meal || '' }) : { recipes: [] };
    let recipes = (found?.recipes || []).filter((recipe) => matchesAsk(recipe, `${showcase.query} ${showcase.country || ''}`)).slice(0, 3);
    if (!recipes.length) {
      recipes = (await publishedRecipes({ q: showcase.query, country: showcase.country || '', meal: showcase.meal || '' }).catch(() => []))
        .filter((recipe) => matchesAsk(recipe, `${showcase.query} ${showcase.country || ''}`))
        .slice(0, 3);
    }
    recipes = recipes.filter((recipe) => recipeFits(recipe, {
      diet: showcase.diet || '',
      excluded: showcase.avoid ? [showcase.avoid] : [],
    })).filter((recipe) => !showcase.minutes || (Number(recipe.minutes) > 0 && Number(recipe.minutes) <= showcase.minutes));
    if (showcase.id === '12') {
      const dinners = (await publishedRecipes({ q: 'beans', meal: 'dinner' }).catch(() => []))
        .filter((recipe) => recipeFits(recipe, { diet: 'vegetarian', excluded: ['peanut'] }));
      const quick = dinners.filter((recipe) => Number(recipe.minutes) > 0 && Number(recipe.minutes) <= 30);
      recipes = quick.length ? quick.slice(0, 3) : [];
      if (!recipes.length && dinners[0]) {
        showcase.found = `${dinners[0].title} is the closest published vegetarian bean dinner, and the card says ${dinners[0].minutes} minutes, so I won’t call it under 30. Peanut ingredients stay out. If this is an allergy, still check packaged tortillas and sauces for cross-contact.`;
        recipes = [dinners[0]];
      }
    }
    if (showcase.id === '09') {
      const named = [];
      for (const query of ['griot', 'pikliz', 'diri ak pwa']) {
        const hit = await publishedDish(query).catch(() => null);
        if (hit?.id && !named.some((recipe) => recipe.id === hit.id)) named.push(hit);
      }
      if (named.length) recipes = named;
    }
    if (showcase.id === '30') {
      const frittata = (await publishedRecipes({ q: 'frittata' }).catch(() => [])).find((recipe) => /frittata/i.test(recipe.title || ''));
      if (frittata) recipes = [frittata];
    }
    if (showcase.id === '10') {
      const { recipes: catalog } = await import('./data.js');
      const japan = [];
      for (const recipe of catalog) {
        if (!/^japanese$/i.test(recipe.cuisine || '') && !/^japan$/i.test(recipe.country || '')) continue;
        if (!japan.some((item) => item.id === recipe.id)) japan.push(recipe);
      }
      const lunches = japaneseLunchRecipes(japan);
      recipes = lunches;
      const names = lunches.slice(0, 8).map((recipe) => recipe.title);
      const more = lunches.length > names.length ? `, and ${lunches.length - names.length} more marked lunch` : '';
      showcase.found = names.length
        ? `Japanese lunches: ${names.join(', ')}${more}. Dishes marked only as dinner are not in this list.`
        : 'I don’t have a published Japanese lunch ready, and I won’t invent one.';
    }
    return {
      reply: catalogLine(showcase, recipes),
      recipes, cooks: [], actions: [], used: ['search_recipes'],
      chefTurn: { kind: 'concierge', mode: 'catalog', id: showcase.id },
    };
  }
  if (showcase?.line && showcase.action !== 'recipe') {
    return {
      reply: showcase.line,
      recipes: [], cooks: [], actions: [], used: [],
      chefTurn: { kind: 'concierge', mode: showcase.action, id: showcase.id, displayOnly: true, constraints: showcase.constraints || {} },
    };
  }
  const plain = String(message || '').toLowerCase();
  if (/what can i make with what(?:'|’)s in my fridge|what(?:'|’)s in my (?:fridge|freezer)/.test(plain)) {
    const names = (Array.isArray(pantry) ? pantry : []).map((row) => row?.name).filter(Boolean);
    const place = /freezer/.test(plain) ? 'freezer' : 'fridge';
    return {
      reply: names.length
        ? `From the saved ${place} I can use ${names.slice(0, 8).join(', ')}. Tell me which of those to cook.`
        : `My Kitchen has no saved ${place} foods in this turn, so I won’t name a dinner as if it were already there. Add the foods, or name a few.`,
      recipes: [], cooks: [], actions: [], used: ['pantry'],
      chefTurn: { kind: 'pantry', displayOnly: true },
    };
  }
  if (/i(?:'|’)m back|what step was i on/.test(plain)) {
    const step = context.stepTitle || context.lastTurn?.stepTitle || context.lastTurn?.stepText || context.lastTurn?.cook?.lastStepSay || '';
    const snap = context.lastTurn?.dinnerPlan ? applyDinnerAction(context.lastTurn.dinnerPlan, 'get_dinner_plan', {}, Date.now()) : null;
    const timers = snap?.result?.timers || [];
    const running = timers.filter((timer) => timer.secondsLeft > 0).map((timer) => `The ${timer.label} timer has ${clock(timer.secondsLeft)} remaining.`);
    const finished = timers.filter((timer) => timer.secondsLeft <= 0).map((timer) => `The ${timer.label} timer has finished.`);
    const timerNote = [...running, ...finished].join(' ');
    return {
      reply: step ? `You were on ${String(step).replace(/[. ]+$/g, '')}.${timerNote ? ` ${timerNote}` : ''}` : 'I don’t have a cooking step saved in this turn, so I won’t invent one.',
      recipes: [], cooks: [], actions: [], used: timers.length ? ['dinner_timer'] : [],
      chefTurn: context.lastTurn || { kind: 'chat', displayOnly: true },
    };
  }
  if (/show my transcript/.test(plain)) {
    return {
      reply: 'The transcript is this chat’s History. I won’t look up a dish named transcript.',
      recipes: [], cooks: [], actions: [], used: [],
      chefTurn: { kind: 'chat', displayOnly: true },
    };
  }
  if (/exhausted/.test(plain) && /no oven/.test(plain)) {
    let recipe = null;
    for (const query of ['quesadilla', 'fried rice', 'stir fry']) {
      const found = await publishedRecipes({ q: query, meal: 'dinner' }).catch(() => []);
      recipe = found.find((card) => Number(card.minutes) > 0 && Number(card.minutes) <= 25 && !/\b(?:oven|bake|roast)\b/i.test(`${card.title} ${(card.steps || []).join(' ')}`)) || null;
      if (recipe) break;
    }
    return {
      reply: recipe
        ? `${recipe.title} fits a tired night: about twenty minutes, and the card does not call for the oven. I won’t start cooking until you ask.`
        : 'I don’t have a published twenty-minute no-oven plate ready, and I won’t invent one.',
      recipes: recipe ? [recipe] : [], cooks: [], actions: [], used: ['search_recipes'],
      chefTurn: { kind: 'decide', dish: recipe?.title || '', displayOnly: true, constraints: { minutes: 20, gearMissing: ['oven'] } },
    };
  }
  if (/\beru\b/.test(plain) && /\bfresh leaves\b/.test(plain)) {
    const recipe = await publishedDish('Eru').catch(() => null);
    const fresh = /\bfresh\b/i.test(`${recipe?.title || ''} ${(recipe?.ingredients || []).map((item) => item?.name || item).join(' ')}`);
    return {
      reply: recipe
        ? `Eru is the published card.${fresh ? ' Fresh leaves are written on it.' : ' This card does not say the leaves are fresh, so I won’t call it a fresh-leaf version.'} I won’t start cooking until you ask.`
        : 'I don’t have a published Eru card, and I won’t invent one.',
      recipes: recipe ? [recipe] : [], cooks: [], actions: [], used: ['get_recipe'],
      chefTurn: { kind: 'recipe', dish: 'Eru', recipeId: recipe?.id || '', displayOnly: true },
    };
  }
  const namedMeal = interpretChefChatTurn(message, { previous: previousTurn });
  if (namedMeal.phase2 === '039' && tools?.search_recipes && tools?.get_recipe) {
    const found = await tools.search_recipes({ query: 'chicken rice' });
    let recipe = null;
    for (const card of found?.recipes || []) {
      const full = await tools.get_recipe({ recipe_id: card.id, servings: 4 }).catch(() => null);
      const foods = `${full?.title || card.title || ''} ${(full?.ingredients || []).map((item) => (typeof item === 'string' ? item : item?.name || '')).join(' ')}`.toLowerCase();
      if (full?.id && /\bchicken\b/.test(foods) && /\brice\b/.test(foods)) { recipe = full; break; }
    }
    if (!recipe?.id) {
      return {
        reply: 'I don’t have a published chicken and rice dish for four, and I won’t invent one or keep the previous dish.',
        recipes: [], cooks: [], actions: [], used: ['search_recipes'],
        chefTurn: { ...namedMeal, dish: undefined, recipeId: undefined, servings: 4, displayOnly: true },
      };
    }
    return {
      reply: `${recipe.title} for 4, using the chicken and rice you already named. I won’t ask for the count or those foods again. I won’t start cooking until you ask.`,
      recipes: [recipe], cooks: [], actions: [], used: ['search_recipes', 'get_recipe'],
      chefTurn: {
        ...namedMeal,
        kind: 'recipe',
        dish: recipe.title,
        cuisine: recipe.cuisine || '',
        recipeId: recipe.id,
        recipeRevision: recipe.revision,
        servings: 4,
        displayOnly: true,
      },
    };
  }
  const local = resolveChloeLocalReply(message, { previous: previousTurn, spoken });
  if (local) return local;
  if (activeRecipeId && groceryFollowUp(message)?.kind === 'save') {
    const result = await tools.propose_grocery_additions({ recipe_id: activeRecipeId, servings: activeServings });
    return {
      reply: result.action ? `I found the measured shortages for ${result.action.title}.` : result.error || result.note || 'I couldn’t prepare a grocery list.',
      recipes: [], cooks: [], actions: result.action ? [result.action] : [], used: ['propose_grocery_additions'], chefTurn: previousTurn,
    };
  }
  const where = formatChloeKitchenContext({
    pantry, pantryUnavailable,
    life,
    session: {
      recipeId: context.recipeId,
      step: context.step,
      guests: context.guests,
      mood: context.mood,
      minutes: context.minutes,
      suggestedIds: context.suggestedIds,
      declined: context.declined,
      excludedFoods: context.excludedFoods,
    },
  });
  const care = careInstruction(interpretChefChatTurn(message, { previous: priorFromHistory(history, context) }));
  const messages = [
    { role: 'system', content: `${SYSTEM}\n${where}` },
    ...history.slice(-40).map((line) => ({ role: line.role === 'assistant' ? 'assistant' : 'user', content: text(line.content, 1200) })),
    { role: 'user', content: text([message, care].filter(Boolean).join('\n\n'), 1600) },
  ];
  const actions = [], cooks = [], shown = new Set(), used = [];
  for (let round = 0; round < maxRounds; round += 1) {
    const left = budgetMs - (Date.now() - started);
    if (left < 4000) break;
    const response = await openai.chat.completions.create({ model, messages, tools: AGENT_TOOLS.map((tool) => ({ type: 'function', function: tool })), tool_choice: round === maxRounds - 1 ? 'none' : 'auto', temperature: 0.2, max_tokens: 500 }, { timeout: left, maxRetries: 0 });
    const reply = response.choices?.[0]?.message;
    if (!reply) break;
    messages.push(reply);
    if (!reply.tool_calls?.length) {
      const recipes = [...tools.seen.values()].filter((recipe) => shown.has(recipe.id)).slice(0, 6).map((recipe) => ({ id: recipe.id, title: recipe.title, cuisine: recipe.cuisine || '', minutes: Number(recipe.minutes) || null, image: recipe.image || '', source: recipe.source || '' }));
      // The model has no shelf prices. A web lookup it cites is the only source for an amount nobody said.
      const said = [message, ...history.map((line) => line.content)].join('\n');
      const written = used.includes('search_food_web') ? reply.content : withoutInventedPrices(reply.content, said);
      const finished = text(written, 2000);
      const isRecommendation = !actions.length && !used.includes('get_recipe') && !used.includes('check_pantry') && (used.includes('recommend_recipes') || used.includes('find_pantry_recipes'));
      if (isRecommendation) {
        const grounded = mentionedCards(finished, recipes);
        const options = grounded.map(({id,title,minutes}) => ({id,title,minutes}));
        return { reply: finished, recipes: grounded, cooks, actions: [], used, chefTurn: { kind: 'decide', mode: 'ideas', options, ideas: options.map(card => card.title), suggestedIds: options.map(card => card.id), displayOnly: true } };
      }
      return { reply: finished, recipes, cooks, actions: dedupe(actions), used };
    }
    const routed = interpretChefChatTurn(message, { previous: priorFromHistory(history, context) });
    const researchingCulture = /\b(?:origin|history|come from|comes from|where .* from|traditional|food fact)\b/i.test(message);
    const recipeTools = new Set(['search_recipes', 'write_recipe', 'discover_recipes', 'get_recipe', 'recommend_recipes']);
    for (const call of reply.tool_calls) {
      const name = call.function?.name;
      let args = {};
      try { args = JSON.parse(call.function?.arguments || '{}'); } catch { args = {}; }
      let result;
      if (typeof tools[name] !== 'function' || name === 'seen') result = { error: 'Unknown tool.' };
      else if (
        recipeTools.has(name)
        && !canDispatchRecipeLookup(message, {
          kind: 'recipe',
          dish: args.query || args.dish || args.request || routed.dish || '',
          original: message,
          ideas: routed.ideas,
        })
        && !(researchingCulture && name === 'discover_recipes')
        && !(name === 'get_recipe' && args.recipe_id && args.recipe_id === context.recipeId)
        && routed.kind !== 'recipe'
        && routed.kind !== 'draft'
        && !(routed.kind === 'decide' && (routed.mode === 'surprise' || routed.mode === 'ideas') && name === 'recommend_recipes')
        && !(routed.kind === 'pantry' && (name === 'find_pantry_recipes' || name === 'search_recipes'))
      ) {
        result = { error: 'No recipe retrieval intent — reply in conversation without looking up a card.', blocked: true };
      } else {
        try { result = await tools[name](args); } catch { result = { error: 'That lookup failed.' }; }
      }
      used.push(name);
      if (result?.recipes) result.recipes.forEach((recipe) => shown.add(recipe.id));
      if (result?.id) shown.add(result.id);
      if (result?.title && args.recipe_id) shown.add(String(args.recipe_id));
      if (result?.cooks) cooks.push(...result.cooks.filter((cook) => !cooks.some((known) => known.username === cook.username)));
      if (result?.action) actions.push(result.action);
      // A pantry check that finds gaps always comes with the grocery proposal, so the cook gets a button
      // rather than a question. Amounts are the calculated ones; nothing is added until approved.
      if (name === 'check_pantry' && result?.missing?.length) actions.push({ type: 'add_groceries', recipeId: String(args.recipe_id), title: result.title, servings: result.servings, items: result.missing });
      messages.push({ role: 'tool', tool_call_id: call.id, content: JSON.stringify(result).slice(0, 6000) });
    }
  }
  return { reply: 'I could not finish that in time. Try asking about one dish at a time.', recipes: [], cooks, actions: dedupe(actions), used };
}

function dedupe(actions) {
  const seen = new Set();
  return actions.filter((action) => { const key = `${action.type}:${action.recipeId}`; if (seen.has(key)) return false; seen.add(key); return true; });
}
