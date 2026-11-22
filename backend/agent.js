// Cuisine's cooking agent. The model decides what to look up; trusted services do the looking up and
// all quantity arithmetic. The agent never changes anything itself: anything that would change the
// cook's kitchen comes back as a proposed action the cook approves on their own device.

import { hasSharedIngredient, sharedFood } from './shared.js';
import { foldSearch } from '../shared/catalog-search.js';
import { ingredientQuestion, namedIngredientRequest } from '../shared/chloe-grocery-intent.js';
import { inventoryIntent } from '../shared/chloe-inventory.js';
import { resolveCookDish } from '../shared/world.js';
import { assessRecipe } from '../shared/recipe-quality.js';
import { amountLabel } from '../shared/quantity-display.js';
import { recipeForServings } from '../shared/pantry-match.js';
import { searchSourceLeads } from '../shared/source-registry.js';
import { CHLOE_SYSTEM, CHLOE_TOOL_RULES, formatChloeKitchenContext } from '../shared/chloe-system.js';
import { interpretChefChatTurn, isPantryReadinessAsk } from '../shared/chef-turn.js';
import { canDispatchRecipeLookup, groceryFollowUp } from '../shared/chloe-voice-gate.js';
import { clarifyHearOrEatLine, mealIdeasLine, micCheckLine } from '../shared/chef-voice.js';
import { advanceCookGuide, formatLiveCookContext } from '../shared/cook-guide.js';
import { askedForZip, groceryPriceIntent, groceryPriceSpeech, validZip, zipRememberAsk } from '../shared/grocery-prices.js';
import { buildPriceCoverage } from './grocery-prices.js';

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
  { name: 'find_cooks', description: 'Find public cooks in the Cuisine community by name or specialty.', parameters: { type: 'object', properties: { query: { type: 'string' } }, required: ['query'] } },
  { name: 'propose_grocery_additions', description: "Offer to add a recipe's missing ingredients to the grocery list, for a number of servings. The cook must approve.", parameters: { type: 'object', properties: { recipe_id: { type: 'string' }, servings: { type: 'integer' } }, required: ['recipe_id'] } },
  { name: 'propose_save_recipe', description: 'Offer to save a recipe. The cook must approve.', parameters: { type: 'object', properties: { recipe_id: { type: 'string' } }, required: ['recipe_id'] } },
  { name: 'propose_start_cooking', description: 'Offer to open step-by-step cooking for a recipe.', parameters: { type: 'object', properties: { recipe_id: { type: 'string' } }, required: ['recipe_id'] } },
];

const SYSTEM = `${CHLOE_SYSTEM}\n${CHLOE_TOOL_RULES}`;

const text = (value, max = 200) => String(value ?? '').trim().slice(0, max);
// Amounts scale with the shared helper, which reads fractions such as "1 1/2".
const scale = (recipe, servings) => recipeForServings(recipe, servings);

export function makeAgentTools({ searchRecipes, getRecipe, pantryReadiness, findCooks, writeRecipe, runAction, allowWrite = true, sameFood = (a, b) => text(a).toLowerCase() === text(b).toLowerCase(), pantry = [] }) {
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
      return { count: picked.length, recipes: picked.map((row) => ({ ...card(row.recipe), usesFromPantry: row.uses, missing: row.missing.map((line) => line.name), ready: row.review.ready })) };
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
      if (!pantry.length) return { pantry: 'empty', note: 'The cook has not saved a pantry on this device, so nothing can be compared.' };
      const { review, missing } = missingFor(recipe, servings);
      return { title: recipe.title, servings: review.servings, ready: review.ready, have: review.lines.filter((line) => line.state === 'available').map((line) => line.name), missing, unverified: review.unknown.map((line) => line.name || line) };
    },
    async find_cooks({ query }) {
      const cooks = (await findCooks(text(query, 80))).slice(0, 6);
      return { count: cooks.length, cooks: cooks.map((cook) => ({ name: cook.name, username: cook.username, bio: text(cook.bio, 140) })) };
    },
    async propose_grocery_additions({ recipe_id, servings }) {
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
  if (turn.kind === 'chat' && turn.mode === 'mic_check') {
    return { reply: micCheckLine({ spoken, cooking: false }), recipes: [], cooks: [], actions: [], used: [], chefTurn: turn };
  }
  if (turn.kind === 'chat' && turn.mode === 'clarify_hear_or_eat') {
    return { reply: clarifyHearOrEatLine(), recipes: [], cooks: [], actions: [], used: [], chefTurn: turn };
  }
  if (turn.kind === 'decide' && turn.mode === 'ideas') {
    return { reply: mealIdeasLine(), recipes: [], cooks: [], actions: [], used: [], chefTurn: turn };
  }
  if (turn.kind === 'chat' && (turn.mode === 'clarify' || !turn.mode)) {
    // Casual hello / banter — still conversation, zero tools.
    if (/^(?:hi|hello|hey)\b/i.test(String(message || '').trim()) || turn.reason?.includes('Casual conversation')) {
      return {
        reply: spoken
          ? 'Hey — I’m here. Tell me a dish, what’s in the fridge, or ask what you can eat.'
          : 'Hey — I’m here. Tell me a dish, what’s in the fridge, or ask what you can eat.',
        recipes: [],
        cooks: [],
        actions: [],
        used: [],
        chefTurn: turn,
      };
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
export async function runAgent({ openai, model, message, history = [], context = {}, tools, pantry = [], life = null, budgetMs = 45000, maxRounds = 5, spoken = false }) {
  const started = Date.now();
  const lastAssistant = [...history].reverse().find((line) => line.role === 'assistant' || line.role === 'chloe');
  const awaitingZip = askedForZip(lastAssistant?.content || lastAssistant?.text) || context.awaitingZip === true;
  const preferredZip = validZip(context.preferredZip) ? String(context.preferredZip) : '';
  const sessionZip = validZip(context.zip) ? String(context.zip) : '';
  const price = groceryPriceIntent(message, { awaitingZip, preferredZip, sessionZip });
  if (price) {
    if (price.kind === 'need-zip') {
      return {
        reply: groceryPriceSpeech({}),
        recipes: [], cooks: [], actions: [], used: ['grocery_prices'],
        chefTurn: { kind: 'grocery-prices', awaitingZip: true },
      };
    }
    const coverage = await buildPriceCoverage({
      zip: price.zip,
      items: Array.isArray(context.items) ? context.items : [],
      clientId: process.env.KROGER_CLIENT_ID,
      clientSecret: process.env.KROGER_CLIENT_SECRET,
    });
    const offerRemember = price.zipSource === 'spoken' && !preferredZip;
    return {
      reply: groceryPriceSpeech({ zip: price.zip, coverage, zipSource: price.zipSource, offerRemember }),
      recipes: [], cooks: [], actions: [], used: ['grocery_prices'],
      chefTurn: {
        kind: 'grocery-prices',
        zip: price.zip,
        awaitingZipRemember: offerRemember,
        rememberPrompt: offerRemember ? zipRememberAsk(price.zip) : '',
      },
    };
  }
  const previousTurn = priorFromHistory(history, context);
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
    pantry,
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
  const messages = [
    { role: 'system', content: `${SYSTEM}\n${where}` },
    ...history.slice(-40).map((line) => ({ role: line.role === 'assistant' ? 'assistant' : 'user', content: text(line.content, 1200) })),
    { role: 'user', content: text(message, 1200) },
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
      return { reply: text(reply.content, 2000), recipes, cooks, actions: dedupe(actions), used };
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
