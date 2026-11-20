import assert from 'node:assert/strict';
import { makeAgentTools, runAgent, resolveChloeLocalReply, AGENT_TOOLS } from '../agent.js';
import { pantryReadiness, sameFood } from '../../shared/pantry-match.js';

const jollof = { id: 'jollof', title: 'Jollof Rice', cuisine: 'Nigerian', minutes: 65, servings: 4, image: '/photos/jollof.jpg', source: 'catalog', ingredients: [{ name: 'Rice', amount: '400', unit: 'g' }, { name: 'Tomato', amount: '4', unit: 'piece' }, { name: 'Onion', amount: '1', unit: 'piece' }], steps: ['Fry the onion for 8 minutes.', 'Simmer the rice for 30 minutes.'] };
const tools = (pantry = []) => makeAgentTools({ searchRecipes: async ({ q }) => (/jollof|rice/i.test(q) ? [jollof] : []), getRecipe: async (id) => (id === 'jollof' ? jollof : null), pantryReadiness, findCooks: async () => [{ name: 'Ada', username: 'ada', bio: 'Jollof every Sunday' }], pantry });
// A scripted model: each call returns the next planned message.
const scripted = (plan) => { const sent = []; return { sent, chat: { completions: { create: async (request) => { sent.push(request); return { choices: [{ message: plan.shift() }] }; } } } }; };
const call = (id, name, args) => ({ id, type: 'function', function: { name, arguments: JSON.stringify(args) } });

describe('Cuisine agent', () => {
  it('short-circuits mic checks and meal-idea asks with zero recipe tools', async () => {
    const mic = resolveChloeLocalReply('Hey Chloe, can you hear me?');
    assert.match(mic.reply, /got your message/i);
    assert.equal(mic.used.length, 0);
    assert.equal(mic.chefTurn.mode, 'mic_check');
    const ideas = resolveChloeLocalReply('What do you think I can eat?');
    assert.match(ideas.reply, /egg fried rice/i);
    assert.equal(ideas.chefTurn.mode, 'ideas');
    const clarify = resolveChloeLocalReply('Let me know what I can hear', { previous: ideas.chefTurn });
    assert.match(clarify.reply, /hear you|what to eat/i);
    assert.equal(clarify.chefTurn.mode, 'clarify_hear_or_eat');
    const openai = scripted([{ role: 'assistant', content: 'should not run' }]);
    const blocked = await runAgent({ openai, model: 'm', message: 'Hey Chloe, can you hear me?', tools: tools() });
    assert.equal(openai.sent.length, 0);
    const soup = scripted([{ role: 'assistant', content: 'Peel, cube, soften, simmer, blend.' }]);
    const helped = await runAgent({ openai: soup, model: 'm', message: 'help me make butenu squash soup', tools: tools() });
    assert.equal(soup.sent[0].tools, undefined);
    assert.equal(helped.reply, 'Peel, cube, soften, simmer, blend.');
    assert.equal(helped.chefTurn.dish, 'Butternut squash soup');
    assert.deepEqual(helped.actions, []);
    assert.deepEqual(helped.recipes, []);
    assert.deepEqual(helped.used, []);
    assert.match(blocked.reply, /got your message/i);
  });
  it('offers only read tools and proposals, never direct writes to the kitchen', () => {
    // write_recipe adds a labeled AI recipe to the shared catalog for a dish it lacks; it never touches the cook's kitchen.
    assert.deepEqual(AGENT_TOOLS.map((tool) => tool.name).filter((name) => !/^(search_|get_|check_|find_|propose_|recommend_|discover_)/.test(name)), ['write_recipe']);
  });
  it('searches, checks the pantry and proposes the exact missing amounts', async () => {
    const openai = scripted([
      { role: 'assistant', content: null, tool_calls: [call('1', 'search_recipes', { query: 'jollof' })] },
      { role: 'assistant', content: null, tool_calls: [call('2', 'check_pantry', { recipe_id: 'jollof' }), call('3', 'propose_grocery_additions', { recipe_id: 'jollof' })] },
      { role: 'assistant', content: 'You have the rice and onion. You need 4 tomatoes.' },
    ]);
    const result = await runAgent({ openai, model: 'm', message: 'Can I make jollof with what I have?', tools: tools([{ name: 'Rice', amount: '1', unit: 'kg' }, { name: 'Onion', amount: '2', unit: 'piece' }]) });
    assert.equal(result.reply, 'You have the rice and onion. You need 4 tomatoes.');
    assert.deepEqual(result.recipes.map((recipe) => recipe.id), ['jollof']);
    assert.deepEqual(result.actions, [{ type: 'add_groceries', recipeId: 'jollof', title: 'Jollof Rice', items: [{ name: 'Tomato', amount: 4, unit: 'piece' }] }]);
    const pantryResult = JSON.parse(openai.sent[2].messages.find((m) => m.tool_call_id === '2').content);
    assert.deepEqual(pantryResult.missing, [{ name: 'Tomato', amount: 4, unit: 'piece' }]);
    assert.equal(openai.sent[0].tools.length, AGENT_TOOLS.length);
  });
  it('says the pantry is empty instead of guessing', async () => {
    const result = await tools([]).check_pantry({ recipe_id: 'jollof' });
    assert.equal(result.pantry, 'empty');
  });
  it('refuses unknown tools and internal helpers, and reports missing recipes', async () => {
    const openai = scripted([
      { role: 'assistant', content: null, tool_calls: [call('1', 'delete_everything', {}), call('2', 'seen', {}), call('3', 'get_recipe', { recipe_id: 'nope' })] },
      { role: 'assistant', content: 'I could not find that recipe.' },
    ]);
    const result = await runAgent({ openai, model: 'm', message: 'How do I make jollof?', tools: tools() });
    const answers = openai.sent[1].messages.filter((m) => m.role === 'tool').map((m) => JSON.parse(m.content));
    assert.deepEqual(answers.map((a) => a.error), ['Unknown tool.', 'Unknown tool.', 'No published recipe has that id.']);
    assert.deepEqual(result.actions, []);
  });
  it('collects cooks and stops after the round limit', async () => {
    const loop = { role: 'assistant', content: null, tool_calls: [call('1', 'find_cooks', { query: 'jollof' })] };
    const openai = scripted([loop, loop, loop, { role: 'assistant', content: 'Here is a cook who makes jollof.' }]);
    const result = await runAgent({ openai, model: 'm', message: 'Who makes jollof?', tools: tools(), maxRounds: 4 });
    assert.equal(result.cooks.length, 1);
    assert.equal(openai.sent[3].tool_choice, 'none');
  });
});

describe('Cuisine agent grocery proposals', () => {
  it('turns a pantry check with gaps into an approvable grocery proposal even if the model only asks', async () => {
    const openai = scripted([
      { role: 'assistant', content: null, tool_calls: [call('1', 'check_pantry', { recipe_id: 'jollof' })] },
      { role: 'assistant', content: 'You need tomatoes. Want me to add them?' },
    ]);
    const result = await runAgent({ openai, model: 'm', message: 'Can I make jollof?', tools: tools([{ name: 'Rice', amount: '1', unit: 'kg' }, { name: 'Onion', amount: '2', unit: 'piece' }]) });
    assert.deepEqual(result.actions, [{ type: 'add_groceries', recipeId: 'jollof', title: 'Jollof Rice', items: [{ name: 'Tomato', amount: 4, unit: 'piece' }] }]);
  });
});

describe('Cuisine agent search', () => {
  it('falls back to single words when a long request matches nothing, best matches first', async () => {
    const kati = { id: 'kati', title: 'Kati Kati', cuisine: 'Cameroonian', ingredients: [{ name: 'Chicken' }], steps: [] };
    const ndole = { id: 'ndole', title: 'Ndole', cuisine: 'Cameroonian', ingredients: [{ name: 'Bitterleaf' }], steps: [] };
    const searchRecipes = async ({ q }) => (q.includes(' ') ? [] : q === 'cameroonian' ? [ndole, kati] : q === 'chicken' ? [kati] : []);
    const tools = makeAgentTools({ searchRecipes, getRecipe: async () => null, pantryReadiness, findCooks: async () => [], pantry: [] });
    const result = await tools.search_recipes({ query: 'Cameroonian chicken tonight' });
    assert.deepEqual(result.recipes.map((recipe) => recipe.id), ['kati', 'ndole']);
  });

  it('finds recipes that use the pantry, most pantry foods first, and puts the pantry in the prompt', async () => {
    const kati = { id: 'kati', title: 'Kati Kati', minutes: 55, servings: 4, ingredients: [{ name: 'Chicken', amount: '1', unit: 'kg' }, { name: 'Onion', amount: '1', unit: 'piece' }] };
    const fried = { id: 'fried', title: 'Egg Fried Rice', minutes: 20, servings: 2, ingredients: [{ name: 'Cooked rice', amount: '3', unit: 'cup' }, { name: 'Eggs', amount: '2', unit: 'piece' }] };
    const pilau = { id: 'pilau', title: 'Chicken and Spinach Rice', minutes: 45, servings: 4, ingredients: [{ name: 'boneless chicken thighs', amount: '500', unit: 'g' }, { name: 'long-grain rice', amount: '1', unit: 'cup' }, { name: 'baby spinach', amount: '100', unit: 'g' }] };
    const pantry = [{ name: 'Chicken', amount: '1', unit: 'kg' }, { name: 'Rice', amount: '2', unit: 'kg' }, { name: 'Spinach', amount: '300', unit: 'g' }];
    const kit = makeAgentTools({ searchRecipes: async () => [fried, kati, pilau], getRecipe: async () => null, pantryReadiness, sameFood, findCooks: async () => [], pantry });
    const found = await kit.find_pantry_recipes({ foods: ['chicken', 'rice', 'spinach'] });
    assert.deepEqual(found.recipes.map((recipe) => recipe.id), ['pilau', 'kati']);
    assert.deepEqual(found.recipes[0].usesFromPantry, ['chicken', 'rice', 'spinach']);
    const openai = scripted([{ role: 'assistant', content: 'Here you go.' }]);
    await runAgent({ openai, model: 'm', message: 'Plan five dinners from what I own', tools: kit, pantry });
    assert.match(openai.sent[0].messages[0].content, /Confirmed pantry entries: Chicken 1 kg; Rice 2 kg; Spinach 300 g/);
  });

  it('writes a recipe for a dish nobody has published, and scales a pantry check to the people eating', async () => {
    const butter = { id: 'butter-chicken', title: 'Butter Chicken', source: 'generated', aiAssisted: true, servings: 4, ingredients: [{ name: 'Chicken', amount: '600', unit: 'g' }] };
    const written = [];
    const kit = makeAgentTools({ searchRecipes: async () => [], getRecipe: async (id) => (id === 'butter-chicken' ? butter : null), pantryReadiness, sameFood, findCooks: async () => [], writeRecipe: async (dish) => { written.push(dish); return butter; }, pantry: [{ name: 'Chicken', amount: '1', unit: 'kg' }] });
    const result = await kit.write_recipe({ dish: 'butter chicken' });
    assert.equal(result.aiGenerated, true);
    const catalogJollof = makeAgentTools({ searchRecipes: async () => [], getRecipe: async () => null, pantryReadiness, sameFood, findCooks: async () => [], writeRecipe: async () => ({ id: 'jollof', title: 'Jollof Rice', source: 'catalog', ingredients: [] }) });
    assert.equal((await catalogJollof.write_recipe({ dish: 'jellof' })).aiGenerated, false);
    assert.deepEqual(written, ['butter chicken']);
    const six = await kit.check_pantry({ recipe_id: 'butter-chicken', servings: 8 });
    assert.equal(six.servings, 8);
    assert.deepEqual(six.missing, [{ name: 'Chicken', amount: 200, unit: 'g' }]);
  });
  it('refuses to write a recipe when the cook did not ask for one, and says what to offer instead', async () => {
    const written = [];
    const kit = makeAgentTools({ searchRecipes: async () => [], getRecipe: async () => null, pantryReadiness, sameFood, findCooks: async () => [], writeRecipe: async (dish) => { written.push(dish); return null; }, allowWrite: false });
    const result = await kit.write_recipe({ dish: 'okro soup' });
    assert.equal(result.code, 'not_requested');
    assert.match(result.error, /offer to look the dish up/);
    assert.deepEqual(written, []);
  });
  it('sends recommend, step and discover through the validated action door and reports its errors plainly', async () => {
    const seen = [];
    const kit = makeAgentTools({ searchRecipes: async () => [], getRecipe: async () => null, pantryReadiness, sameFood, findCooks: async () => [], runAction: async (name, args) => { seen.push([name, args]); return name === 'get_recipe_step' ? { ok: false, code: 'not_found', error: 'No step 9.' } : name === 'recommend_recipes' ? { ok: true, result: { options: [{ id: 'jollof', title: 'Jollof', cuisine: 'Nigeria', minutes: 40, why: ['uses your rice'], missing: [{ name: 'Tomato paste' }] }], longer: [] } } : { ok: true, result: { name } }; } });
    const rec = await kit.recommend_recipes({ request: 'dinner' });
    assert.deepEqual(rec.recipes, [{ id: 'jollof', title: 'Jollof', cuisine: 'Nigeria', minutes: 40, why: ['uses your rice'], missing: ['Tomato paste'] }]);
    assert.deepEqual(await kit.get_recipe_step({ recipe_id: 'jollof', step: 9 }), { error: 'No step 9.' });
    const discovered = await kit.discover_recipes({ dish: 'okro soup' });
    assert.equal(discovered.dish, 'okro soup');
    assert.equal(discovered.external?.name, 'discover_recipes');
    assert.ok(Array.isArray(discovered.sourceLeads));
    assert.deepEqual(seen.map(([name]) => name), ['recommend_recipes', 'get_recipe_step', 'discover_recipes']);
  });
});

