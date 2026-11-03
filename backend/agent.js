// Cuisine's cooking agent. The model decides what to look up; trusted services do the looking up and
// all quantity arithmetic. The agent never changes anything itself: anything that would change the
// cook's kitchen comes back as a proposed action the cook approves on their own device.

export const AGENT_TOOLS = [
  { name: 'search_recipes', description: 'Search published Cuisine recipes by dish, ingredient, cuisine, country or tradition. Use before suggesting any recipe.', parameters: { type: 'object', properties: { query: { type: 'string', description: 'Dish, ingredient, cuisine or country words' }, max_minutes: { type: 'integer', description: 'Total time limit including waiting' }, meal: { type: 'string', enum: ['breakfast', 'lunch', 'dinner'] }, diet: { type: 'string' } }, required: ['query'] } },
  { name: 'get_recipe', description: 'Get one recipe with ingredients, steps and times.', parameters: { type: 'object', properties: { recipe_id: { type: 'string' } }, required: ['recipe_id'] } },
  { name: 'check_pantry', description: "Compare a recipe with the cook's saved pantry: what is there, what is missing and how much to buy.", parameters: { type: 'object', properties: { recipe_id: { type: 'string' } }, required: ['recipe_id'] } },
  { name: 'find_cooks', description: 'Find public cooks in the Cuisine community by name or specialty.', parameters: { type: 'object', properties: { query: { type: 'string' } }, required: ['query'] } },
  { name: 'propose_grocery_additions', description: "Offer to add a recipe's missing ingredients to the grocery list. The cook must approve.", parameters: { type: 'object', properties: { recipe_id: { type: 'string' } }, required: ['recipe_id'] } },
  { name: 'propose_save_recipe', description: 'Offer to save a recipe. The cook must approve.', parameters: { type: 'object', properties: { recipe_id: { type: 'string' } }, required: ['recipe_id'] } },
  { name: 'propose_start_cooking', description: 'Offer to open step-by-step cooking for a recipe.', parameters: { type: 'object', properties: { recipe_id: { type: 'string' } }, required: ['recipe_id'] } },
];

const SYSTEM = `You are Cuisine, a cooking agent inside the Cuisine app. Help the cook decide what to make and get it done.
- Use tools for facts. Only suggest recipes returned by search_recipes or get_recipe, and use their exact titles.
- Never state ingredient amounts, times or what the pantry holds unless a tool returned them.
- When the cook asks if they can make something, call check_pantry. If things are missing, call propose_grocery_additions.
- To change anything (groceries, saved recipes, cooking) call a propose_ tool; the cook approves it. Never say a change is done.
- If get_recipe returns a householdConflict, tell the cook it does not fit their household and why, and do not offer to cook or shop for it.
- If no published recipe fits, say so plainly. Do not invent recipes, cooks, ratings or authenticity claims.
- Keep replies short: two or three sentences, then the options.`;

const text = (value, max = 200) => String(value ?? '').trim().slice(0, max);

export function makeAgentTools({ searchRecipes, getRecipe, pantryReadiness, findCooks, pantry = [] }) {
  const recipes = new Map();
  const remember = (recipe) => { if (recipe?.id) recipes.set(recipe.id, recipe); return recipe; };
  const load = async (id) => recipes.get(id) || remember(await getRecipe(text(id))) || null;
  const card = (recipe) => ({ id: recipe.id, title: recipe.title, cuisine: recipe.cuisine || '', minutes: Number(recipe.minutes) || null, image: recipe.image || '', source: recipe.source || '' });
  const missingFor = (recipe) => {
    const review = pantryReadiness(recipe, pantry, {});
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
    async get_recipe({ recipe_id }) {
      const recipe = await load(recipe_id);
      if (!recipe) return { error: 'No published recipe has that id.' };
      return { ...card(recipe), servings: recipe.servings, prepMinutes: recipe.prepMinutes, cookMinutes: recipe.cookMinutes, waitMinutes: recipe.waitMinutes, householdConflict: recipe.householdConflict || '', ingredients: (recipe.ingredients || []).map((item) => `${[item.amount, item.unit].filter(Boolean).join(' ')} ${item.name}`.trim()), steps: (recipe.steps || []).slice(0, 12) };
    },
    async check_pantry({ recipe_id }) {
      const recipe = await load(recipe_id);
      if (!recipe) return { error: 'No published recipe has that id.' };
      if (!pantry.length) return { pantry: 'empty', note: 'The cook has not saved a pantry on this device, so nothing can be compared.' };
      const { review, missing } = missingFor(recipe);
      return { title: recipe.title, ready: review.ready, have: review.lines.filter((line) => line.state === 'available').map((line) => line.name), missing, unverified: review.unknown.map((line) => line.name || line) };
    },
    async find_cooks({ query }) {
      const cooks = (await findCooks(text(query, 80))).slice(0, 6);
      return { count: cooks.length, cooks: cooks.map((cook) => ({ name: cook.name, username: cook.username, bio: text(cook.bio, 140) })) };
    },
    async propose_grocery_additions({ recipe_id }) {
      const recipe = await load(recipe_id);
      if (!recipe) return { error: 'No published recipe has that id.' };
      const items = pantry.length ? missingFor(recipe).missing : (recipe.ingredients || []).map((item) => ({ name: item.name, amount: Number(item.amount) > 0 ? Number(item.amount) : null, unit: item.unit || '' }));
      if (!items.length) return { note: 'Nothing is missing.' };
      return { action: { type: 'add_groceries', recipeId: recipe.id, title: recipe.title, items } };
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

// Runs the tool loop. Returns the reply plus everything the screen needs to render real cards.
export async function runAgent({ openai, model, message, history = [], context = {}, tools, budgetMs = 45000, maxRounds = 4 }) {
  const started = Date.now();
  const where = context.recipeId ? `The cook is looking at recipe id ${text(context.recipeId, 120)}.` : '';
  const messages = [
    { role: 'system', content: `${SYSTEM}\n${where}` },
    ...history.slice(-6).map((line) => ({ role: line.role === 'assistant' ? 'assistant' : 'user', content: text(line.content, 1200) })),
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
    for (const call of reply.tool_calls) {
      const name = call.function?.name;
      let args = {};
      try { args = JSON.parse(call.function?.arguments || '{}'); } catch { args = {}; }
      let result;
      if (typeof tools[name] !== 'function' || name === 'seen') result = { error: 'Unknown tool.' };
      else {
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
      if (name === 'check_pantry' && result?.missing?.length) actions.push({ type: 'add_groceries', recipeId: String(args.recipe_id), title: result.title, items: result.missing });
      messages.push({ role: 'tool', tool_call_id: call.id, content: JSON.stringify(result).slice(0, 6000) });
    }
  }
  return { reply: 'I could not finish that in time. Try asking about one dish at a time.', recipes: [], cooks, actions: dedupe(actions), used };
}

function dedupe(actions) {
  const seen = new Set();
  return actions.filter((action) => { const key = `${action.type}:${action.recipeId}`; if (seen.has(key)) return false; seen.add(key); return true; });
}
