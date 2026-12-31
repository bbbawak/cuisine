import assert from 'node:assert/strict';
import { recipes as catalog } from '../data.js';
import { saveMeasuredGroceryList } from '../../shared/grocery-merge.js';
import { makeAgentTools, runAgent, resolveChloeLocalReply, AGENT_TOOLS } from '../agent.js';
import { pantryReadiness, recipeForServings, sameFood } from '../../shared/pantry-match.js';

const jollof = { id: 'jollof', title: 'Jollof Rice', cuisine: 'Nigerian', minutes: 65, servings: 4, image: '/photos/jollof.jpg', source: 'catalog', ingredients: [{ name: 'Rice', amount: '400', unit: 'g' }, { name: 'Tomato', amount: '4', unit: 'piece' }, { name: 'Onion', amount: '1', unit: 'piece' }, { name: 'Tomato paste', amount: '1', unit: 'tbsp' }, { name: 'Red Pepper', amount: '1', unit: 'piece' }, { name: 'Chicken stock', amount: '2', unit: 'cup' }], steps: ['Fry the onion for 8 minutes until soft. Stir in the tomato, tomato paste, and red pepper.', 'Add the rice and chicken stock and simmer for 30 minutes, until the rice is tender.'] };
const tools = (pantry = []) => makeAgentTools({ searchRecipes: async ({ q }) => (/jollof|rice/i.test(q) ? [jollof] : []), getRecipe: async (id) => (id === 'jollof' ? jollof : null), pantryReadiness, findCooks: async () => [{ name: 'Ada', username: 'ada', bio: 'Jollof every Sunday' }], pantry: pantry.length ? [...pantry, { name: 'Tomato paste', amount: '4', unit: 'tbsp' }, { name: 'Red Pepper', amount: '3', unit: 'piece' }, { name: 'Chicken stock', amount: '6', unit: 'cup' }] : [] });
// A scripted model: each call returns the next planned message.
const scripted = (plan) => { const sent = []; return { sent, chat: { completions: { create: async (request) => { sent.push(request); return { choices: [{ message: plan.shift() }] }; } } } }; };
const call = (id, name, args) => ({ id, type: 'function', function: { name, arguments: JSON.stringify(args) } });

describe('Cuisine agent', () => {
  it('uses the published Egusi card for the named four-serving question and follow-up list', async () => {
    const card = catalog.find(recipe => recipe.id === 'egusi');
    const kit = makeAgentTools({ getRecipe: async id => id === card.id ? card : null, pantryReadiness });
    const result = await runAgent({ message: "I'm making Egusi Soup for four. What ingredients do I need?", tools: kit });
    assert.equal(result.chefTurn.recipeId, card.id);
    assert.equal(result.chefTurn.servings, 4);
    const scaled = recipeForServings(card, 4);
    scaled.ingredients.forEach(item => assert.ok(result.reply.includes(item.name)));
    assert.match(result.reply, /2 tbsp Oil/i);
    assert.doesNotMatch(result.reply, /palm oil|crayfish/i);
    const save = await runAgent({ message: 'Save the list in my grocery list', context: { lastTurn: result.chefTurn }, tools: kit });
    assert.equal(save.actions[0].recipeId, card.id);
    assert.equal(save.actions[0].servings, 4);
  });

  it('resolves dictated Mbongo aliases to the same fish recipe and carries it into an explicit save', async () => {
    const card = catalog.find(recipe => recipe.id === 'mbongotchobi');
    const kit = makeAgentTools({ getRecipe: async id => id === card.id ? card : null, pantryReadiness });
    for (const alias of ['Bongo jobi', 'Bongo Chobi', 'Bongo Choppy', 'Mbongo Tchobi', 'Mbongo’o Tchobi', "Bongo'o Tjobi"]) {
      const result = await runAgent({ message: `I wanna cook ${alias}`, tools: kit });
      assert.equal(result.chefTurn.recipeId, card.id);
      assert.match(result.recipes[0].ingredients.join(' '), /catfish.*mbongo spice/i);
      assert.doesNotMatch(result.recipes[0].ingredients.join(' '), /black-eyed peas/i);
      const save = await runAgent({ message: 'Make a list and save it', context: { lastTurn: result.chefTurn }, tools: kit });
      assert.equal(save.actions[0].recipeId, card.id);
      assert.ok(save.actions[0].items.some(item => item.name === 'Mbongo spice'));
    }
    const wrong = { ...card, ingredients: card.ingredients.map(item => /^mbongo/i.test(item.name) ? { ...item, name: 'Black-eyed peas' } : item) };
    const untrusted = makeAgentTools({ getRecipe: async () => wrong, pantryReadiness });
    const rejected = await runAgent({ message: 'I wanna cook Bongo jobi', tools: untrusted });
    assert.equal(rejected.recipes.length, 0);
    assert.match(rejected.reply, /couldn’t load a usable/);
  });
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
  it('passes earlier household constraints to Chloe after several typed follow-ups', async () => {
    const openai = scripted([{ role: 'assistant', content: 'I will keep it at eight servings.' }]);
    const history = [
      { role: 'user', content: 'I am serving eight people and have no oven.' },
      ...Array.from({ length: 10 }, (_, index) => ({ role: index % 2 ? 'assistant' : 'user', content: `Follow-up ${index}` })),
    ];
    await runAgent({ openai, model: 'm', message: 'Make Friday cheaper and keep everything else.', tools: tools(), history });
    assert.ok(openai.sent[0].messages.some(message => message.content === history[0].content));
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
    assert.deepEqual(result.actions, [{ type: 'add_groceries', recipeId: 'jollof', title: 'Jollof Rice', servings: 4, items: [{ name: 'Tomato', amount: 4, unit: 'piece' }] }]);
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
    const result = await runAgent({ openai, model: 'm', message: 'How do I make the recipe for unknown stew?', context: { recipeId: 'nope' }, tools: tools() });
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
  it('declines to save from a stale recipe revision after a refresh', async () => {
    const result = await runAgent({
      message: 'Save what I’m missing', context: { recipeId: 'jollof', recipeRevision: 'older-revision', guests: 6 },
      tools: tools(),
    });
    assert.deepEqual(result.actions, []);
    assert.match(result.reply, /recipe has changed/i);
  });

  it('checks a remembered recipe and servings without a model round trip', async () => {
    const pantry = [{ name: 'Rice', amount: '1', unit: 'kg' }, { name: 'Onion', amount: '2', unit: 'piece' }];
    const openai = scripted([]);
    const result = await runAgent({
      openai, model: 'm', message: 'Do I have everything to cook that?',
      context: { recipeId: 'jollof', guests: 6, lastTurn: { kind: 'chat', mode: 'joke' } },
      pantry, tools: tools(pantry),
    });
    assert.equal(openai.sent.length, 0);
    assert.deepEqual(result.used, ['check_pantry']);
    assert.match(result.reply, /Jollof Rice for 6.*6 piece Tomato.*save that list/i);
    assert.equal(result.actions[0].servings, 6);
  });

  it('compares a named dish to the pantry from a Cuisine card without inventing ingredients', async () => {
    const pantry = [{ name: 'Rice', amount: '1', unit: 'kg' }, { name: 'Onion', amount: '2', unit: 'piece' }];
    const openai = { chat: { completions: { create: async () => { throw new Error('model must not run for named pantry checks'); } } } };
    const result = await runAgent({
      openai,
      model: 'm',
      message: 'Do I have everything for Jollof rice? Save what I am missing.',
      pantry,
      tools: tools(pantry),
    });
    assert.equal(openai.chat.completions.create.called, undefined);
    assert.deepEqual(result.used, ['check_pantry']);
    assert.match(result.reply, /Jollof/i);
    assert.doesNotMatch(result.reply, /typically/i);
    assert.ok(result.actions?.[0]?.type === 'add_groceries' || /covers|still need|empty/i.test(result.reply));
  });

  it('uses existing meal and pantry on “Save what I’m missing”', async () => {
    const pantry = [{ name: 'Rice', amount: '1', unit: 'kg' }, { name: 'Onion', amount: '2', unit: 'piece' }];
    const openai = scripted([
      { role: 'assistant', tool_calls: [call('save', 'propose_grocery_additions', { recipe_id: 'jollof', servings: 6 })] },
      { role: 'assistant', content: 'For six, you need six tomatoes.' },
    ]);
    const result = await runAgent({
      openai, model: 'm', message: 'Save what I’m missing',
      context: { recipeId: 'jollof', guests: 6 }, pantry, tools: tools(pantry),
      history: [{ role: 'user', content: 'Jollof rice for six. I have rice and onions.' }],
    });
    assert.deepEqual(result.actions, [{
      type: 'add_groceries', recipeId: 'jollof', title: 'Jollof Rice',
      servings: 6, items: [{ name: 'Tomato', amount: 6, unit: 'piece' }],
    }]);
  });

  it('saves a named and timestamped guest list with only the measured shortages', async () => {
    const pantry = [{ name: 'Rice', amount: '1', unit: 'kg' }, { name: 'Onion', amount: '2', unit: 'piece' }];
    const review = pantryReadiness(jollof, [...pantry,
      { name: 'Tomato paste', amount: '4', unit: 'tbsp' },
      { name: 'Red Pepper', amount: '3', unit: 'piece' },
      { name: 'Chicken stock', amount: '6', unit: 'cup' },
    ], { servings: 6, assumeStaples: false });
    const now = new Date('2026-11-21T19:00:00Z');
    const store = new Map();
    const list = await saveMeasuredGroceryList({
      recipe: jollof, review, id: 'guest-list', now,
      save: async entry => { store.set(entry.id, JSON.stringify(entry)); },
    });
    assert.deepEqual(JSON.parse(store.get('guest-list')), list);
    assert.equal(list.title, 'Jollof Rice for 6');
    assert.equal(list.savedAt, now.toISOString());
    assert.deepEqual(list.items.map(({ name, amount }) => [name, amount]), [['Tomato', '6 piece']]);
    await assert.rejects(saveMeasuredGroceryList({
      recipe: jollof, review, id: 'failed', now,
      save: async () => { throw new Error('Storage unavailable'); },
    }), /Storage unavailable/);
  });

  it('turns a pantry check with gaps into an approvable grocery proposal even if the model only asks', async () => {
    const openai = scripted([
      { role: 'assistant', content: null, tool_calls: [call('1', 'check_pantry', { recipe_id: 'jollof' })] },
      { role: 'assistant', content: 'You need tomatoes. Want me to add them?' },
    ]);
    const result = await runAgent({ openai, model: 'm', message: 'Can I make jollof?', tools: tools([{ name: 'Rice', amount: '1', unit: 'kg' }, { name: 'Onion', amount: '2', unit: 'piece' }]) });
    assert.deepEqual(result.actions, [{ type: 'add_groceries', recipeId: 'jollof', title: 'Jollof Rice', servings: 4, items: [{ name: 'Tomato', amount: 4, unit: 'piece' }] }]);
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
    const butter = { id: 'butter-chicken', title: 'Butter Chicken', source: 'generated', aiAssisted: true, servings: 4, minutes: 30, cookMinutes: 30, ingredients: [{ name: 'Chicken', amount: '600', unit: 'g' }, { name: 'Butter', amount: '20', unit: 'g' }, { name: 'Tomato', amount: '200', unit: 'g' }], steps: ['Melt the butter over medium heat. Add the tomato and simmer until thick.', 'Add the chicken and simmer until it reaches 74°C / 165°F.'] };
    const written = [];
    const kit = makeAgentTools({ searchRecipes: async () => [], getRecipe: async (id) => (id === 'butter-chicken' ? butter : null), pantryReadiness, sameFood, findCooks: async () => [], writeRecipe: async (dish) => { written.push(dish); return butter; }, pantry: [{ name: 'Chicken', amount: '1', unit: 'kg' }, { name: 'Butter', amount: '100', unit: 'g' }, { name: 'Tomato', amount: '500', unit: 'g' }] });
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

  it('opens a published dinner at the stated servings and opens the keyboard when asked to type', async () => {
    const card = catalog.find(recipe => recipe.id === 'lentilsoup');
    const kit = makeAgentTools({
      searchRecipes: async ({ q, meal }) => (/dinner/i.test(q) || meal === 'dinner' ? [card] : []),
      getRecipe: async id => (id === card.id ? card : null),
      pantryReadiness,
    });
    const result = await runAgent({ message: 'I need dinner for two.', tools: kit });
    assert.equal(result.chefTurn.recipeId, card.id);
    assert.equal(result.chefTurn.servings, 2);
    assert.match(result.reply, new RegExp(card.title));
    assert.match(result.reply, /for 2/);
    assert.equal(result.recipes[0].servings, 2);
    const typed = resolveChloeLocalReply('Let me type instead.');
    assert.match(typed.reply, /keyboard is open/i);
  });
});


describe('Chloe ingredient-constrained shortlist continuity', () => {
  it('uses the same verified cards and order in the reply and follow-up, without calling the model', async () => {
    const recipe = { id: 'tomato-pasta', title: 'Tomato Pasta', minutes: 20, ingredients: ['pasta','tomatoes'], steps: ['Cook pasta.'], servings: 2, revision: 'r1' };
    const wrong = { id: 'salad', title: 'Greek Salad', minutes: 15, usesFromPantry: ['tomatoes'] };
    const openai = scripted([]);
    const kit = { find_pantry_recipes: async args => { assert.deepEqual(args.foods,['pasta','tomatoes']); assert.equal(args.max_minutes,20); return {recipes:[wrong,{...recipe,usesFromPantry:['pasta','tomatoes']}]}; }, get_recipe: async ({recipe_id}) => recipe_id === recipe.id ? recipe : null };
    const result = await runAgent({openai, model:'m', message:'What can I cook in 20 minutes with pasta and tomatoes?', tools:kit});
    assert.deepEqual(result.recipes.map(card=>card.id),[recipe.id]);
    assert.match(result.reply,/Tomato Pasta/);
    assert.doesNotMatch(result.reply,/Greek Salad/);
    const next = await runAgent({openai,model:'m',message:'Show me the first pasta recipe, please.',context:{lastTurn:result.chefTurn},tools:kit});
    assert.equal(next.chefTurn.recipeId,recipe.id);
    assert.deepEqual(next.actions,[]);
    assert.equal(openai.sent.length,0);
  });
  it('does not substitute an unrelated card when no verified recipe meets both ingredients', async () => {
    const openai = scripted([]);
    const result = await runAgent({openai,model:'m',message:'What can I cook in 20 minutes with pasta and tomatoes?',tools:{find_pantry_recipes:async()=>({recipes:[{id:'salad',title:'Greek Salad',minutes:15,usesFromPantry:['tomatoes']}]}),get_recipe:async()=>{throw new Error('unrelated recipe must not load');}}});
    assert.deepEqual(result.recipes,[]);
    assert.match(result.reply,/couldn’t verify/);
    assert.equal(openai.sent.length,0);
  });
});
