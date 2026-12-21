import assert from 'node:assert/strict';
import { runAgent } from '../agent.js';
import { interpretChefChatTurn } from '../../shared/chef-turn.js';
import { voiceTurnRoute } from '../../shared/chloe-voice-stage1.js';
import { CHLOE_HANDSFREE_REPLY_SHAPE } from '../../shared/chloe-handsfree.js';

const ideas = { kind: 'decide', mode: 'ideas', ideas: ['Egg Fried Rice', 'Red Lentil Soup', 'Black Bean Quesadillas'], pick: 'Egg Fried Rice' };
const thieb = { kind: 'recipe', dish: 'Thieboudienne', cuisine: 'Senegalese', recipeId: 'thieboudienne' };
const soup = { id: 'soup', title: 'Tomato soup', cuisine: 'American', ingredients: ['Tomato 4 cup'], steps: ['Simmer the tomatoes.'] };
const yassa = { id: 'yassa', title: 'Yassa Poulet', cuisine: 'Senegalese', ingredients: ['Chicken 1 lb'], steps: ['Cook the chicken.'] };
const tools = {
  search_recipes: async () => ({ recipes: [yassa, soup, { id: 'thieboudienne', title: 'Thieboudienne', cuisine: 'Senegalese' }] }),
  get_recipe: async ({ recipe_id }) => [yassa, soup, { id: 'thieboudienne', title: 'Thieboudienne', cuisine: 'Senegalese', ingredients: ['Fish 1 lb', 'Rice 2 cup'], steps: ['Simmer the fish and rice.'] }].find((recipe) => recipe.id === recipe_id) || null,
};

describe('Phase 2 reasoning', () => {
  it('keeps the twenty prompts in the spoken instructions', () => {
    assert.match(CHLOE_HANDSFREE_REPLY_SHAPE, /PHASE 2/);
    assert.match(CHLOE_HANDSFREE_REPLY_SHAPE, /Can you hear me/);
    assert.match(CHLOE_HANDSFREE_REPLY_SHAPE, /Continue in French/);
    assert.match(CHLOE_HANDSFREE_REPLY_SHAPE, /does not start cooking/);
  });

  it('021 and 022 stay conversational and do not search', async () => {
    for (const said of ["Hey, what's up?", 'Can you hear me?']) {
      const turn = interpretChefChatTurn(said);
      assert.notEqual(turn.kind, 'recipe', said);
      assert.equal(turn.dish, undefined, said);
      const route = voiceTurnRoute(said);
      assert.equal(route.route, 'local', said);
      const result = await runAgent({ message: said, tools: { search_recipes: async () => { throw new Error('search'); } } });
      assert.equal(result.used.length, 0, said);
      assert.doesNotMatch(result.reply, /couldn’t load|AI-assisted draft/i, said);
    }
    assert.equal(voiceTurnRoute('Can you hear me?').kind, 'mic_check');
    assert.match(interpretChefChatTurn("Hey, what's up?").reason, /Casual conversation|greeting|Phase 2/i);
  });

  it('023 offers a meal when the person is hungry', async () => {
    const turn = interpretChefChatTurn("I'm hungry.");
    assert.equal(turn.mode, 'ideas');
    const result = await runAgent({ message: "I'm hungry.", tools });
    assert.match(result.reply, /egg fried rice|lentil|quesadilla/i);
    assert.equal(result.actions.length, 0);
  });

  it('023 keeps meal ideas when a dinner for two is already open', async () => {
    const previous = {
      kind: 'decide',
      mode: 'surprise',
      dish: 'Abacha',
      recipeId: 'c49-ng-abacha',
      constraints: { meal: 'dinner', guests: 2 },
    };
    const turn = interpretChefChatTurn("I'm hungry.", { previous });
    assert.equal(turn.mode, 'ideas');
    assert.equal(turn.constraints.guests, undefined);
    const result = await runAgent({ message: "I'm hungry.", context: { lastTurn: previous }, tools: { search_recipes: async () => { throw new Error('search'); } } });
    assert.match(result.reply, /egg fried rice|lentil|quesadilla/i);
    assert.doesNotMatch(result.reply, /Abacha for 2/);
    assert.equal(result.used.length, 0);
  });

  it('keeps the open dish when there is no list to pick from', () => {
    const open = { kind: 'recipe', dish: 'Abacha', recipeId: 'c49-ng-abacha' };
    const second = interpretChefChatTurn('I want the second one.', { previous: open });
    assert.match(second.line, /won’t guess/);
    assert.equal(second.dish, 'Abacha');
    const rejected = interpretChefChatTurn("No, I don't want that.", { previous: second });
    assert.match(rejected.line, /Abacha/);
  });

  it('024 does not offer the open dinner again when the last turn has no cuisine', async () => {
    const abacha = { id: 'c49-ng-abacha', title: 'Abacha', cuisine: 'Nigeria' };
    const egusi = { id: 'egusi', title: 'Egusi', cuisine: 'Nigeria' };
    const result = await runAgent({
      message: 'Something else.',
      context: {
        recipeId: 'c49-ng-abacha',
        lastTurn: { kind: 'decide', mode: 'ideas', pick: 'Egg Fried Rice', ideas: ['Egg Fried Rice', 'Red Lentil Soup'] },
      },
      tools: {
        search_recipes: async () => ({ recipes: [abacha, egusi] }),
        get_recipe: async ({ recipe_id }) => [abacha, egusi].find((recipe) => recipe.id === recipe_id) || null,
      },
    });
    assert.equal(result.chefTurn.dish, 'Egusi');
    assert.match(result.reply, /Nigeria/);
    assert.match(result.reply, /won’t start cooking/i);
  });

  it('024 stays in the cuisine for something else', async () => {
    const result = await runAgent({
      message: 'Something else.',
      history: [{ role: 'assistant', content: 'A popular dish in Senegal is Thieboudienne, a fish and rice dish.' }],
      tools,
    });
    assert.equal(result.chefTurn.dish, 'Yassa Poulet');
    assert.match(result.reply, /won’t start cooking/i);
    assert.equal(result.actions.length, 0);
  });

  it('025 through 034 keep the subject, the choice, and the limits', async () => {
    const more = interpretChefChatTurn('Tell me more about that.', { previous: thieb });
    assert.equal(more.phase2, '025');
    assert.match(more.line, /Thieboudienne/);
    assert.match(more.line, /won’t start cooking/i);

    const second = interpretChefChatTurn('I want the second one.', { previous: ideas });
    assert.equal(second.dish, 'Red Lentil Soup');
    assert.match(second.line, /second one/);
    assert.equal(second.displayOnly, true);

    const correction = interpretChefChatTurn('I meant Senegalese, not Italian.');
    assert.equal(correction.constraints.countryName, 'Senegalese');
    assert.equal(correction.constraints.rejectedCuisine, 'Italian');
    assert.match(correction.line, /Senegalese, not Italian/);

    const rejected = await runAgent({ message: "No, I don't want that.", context: { lastTurn: thieb }, tools });
    assert.match(rejected.reply, /won’t keep going with Thieboudienne/);
    assert.equal(rejected.actions.length, 0);

    const rice = interpretChefChatTurn('Maybe something with rice…');
    assert.equal(rice.phase2, '029');
    assert.deepEqual(rice.constraints.required, ['rice']);
    assert.match(rice.line, /one-pot rice/);

    const heard = interpretChefChatTurn('Chebujen');
    assert.equal(heard.dish, 'Thieboudienne');
    assert.match(heard.line, /Senegalese fish and rice/);
    const heardByMic = interpretChefChatTurn('Chatvúčen');
    assert.equal(heardByMic.dish, 'Thieboudienne');
    const cyrillic = interpretChefChatTurn('Севюджен', { previous: { cuisine: 'Senegalese', dish: 'Nigerian Fried Rice', recipeId: 'c49-ng-nigerian-fried-rice' } });
    assert.match(cyrillic.line, /I heard “Севюджен\.” Did you mean Thieboudienne\?/);
    assert.equal(cyrillic.recipeId, 'c49-ng-nigerian-fried-rice');
    const ambiguous = interpretChefChatTurn('Çeviyücen', { previous: { constraints: { countryName: 'Senegalese' }, dish: 'Nigerian Fried Rice', recipeId: 'c49-ng-nigerian-fried-rice' } });
    assert.match(ambiguous.line, /I heard “Çeviyücen\.” Did you mean Thieboudienne\?/);
    assert.equal(ambiguous.recipeId, 'c49-ng-nigerian-fried-rice');
    assert.doesNotMatch(String(interpretChefChatTurn('chicken').line || ''), /Thieboudienne/);
    assert.doesNotMatch(String(interpretChefChatTurn('thanks').line || ''), /Thieboudienne/);
    const chatgpt = interpretChefChatTurn('ChatGPT');
    assert.equal(chatgpt.recipeId, undefined);
    assert.equal(chatgpt.dish, undefined);
    assert.doesNotMatch(String(chatgpt.line || ''), /Thieboudienne/);

    const meat = interpretChefChatTurn('No meat.');
    assert.ok(meat.constraints.excluded.includes('meat'));
    const mead = interpretChefChatTurn('No mead.');
    assert.ok(mead.constraints.excluded.includes('meat'));
    assert.match(mead.line, /leave meat out/);
    assert.match(meat.line, /chicken, beef, or pork/);

    const limits = interpretChefChatTurn('Under $10, vegetarian, no oven.');
    assert.equal(limits.constraints.budget, 10);
    assert.equal(limits.constraints.diet, 'vegetarian');
    assert.ok(limits.constraints.gearMissing.includes('oven'));
    assert.match(limits.line, /all three/);

    const tired = interpretChefChatTurn("I'm exhausted.");
    assert.equal(tired.constraints.minutes, 15);
    assert.match(tired.line, /Egg fried rice/);

    const rush = interpretChefChatTurn('I only have ten minutes.');
    assert.equal(rush.constraints.minutes, 10);
    assert.match(rush.line, /Ten minutes/);
    assert.match(rush.line, /won’t start a long simmer/);
  });

  it('035 and 036 answer the question that was asked', async () => {
    const history = await runAgent({ message: 'Who invented the microwave?', tools: { search_recipes: async () => { throw new Error('search'); } } });
    assert.match(history.reply, /Percy Spencer/);
    assert.equal(history.used.length, 0);
    assert.doesNotMatch(history.reply, /look up a dish/i);

    const weather = await runAgent({ message: "What's the weather?", context: { lastTurn: { kind: 'recipe', dish: 'Tomato soup' } }, tools });
    assert.match(weather.reply, /ZIP/);
    assert.equal(weather.recipes.length, 0);
  });

  it('037 stays in English and 038 switches only when asked', () => {
    const english = interpretChefChatTurn('What should I cook for dinner?');
    assert.equal(english.phase2, '037');
    assert.notEqual(english.constraints?.replyLanguage, 'fr');
    assert.match(english.line, /egg fried rice/);
    assert.doesNotMatch(String(english.line || ''), /français|switch languages|kreyòl/i);

    const french = interpretChefChatTurn('Continue in French.', { previous: thieb });
    assert.equal(french.constraints.replyLanguage, 'fr');
    assert.match(french.line, /français/);
    assert.match(french.line, /Thieboudienne/);
    assert.doesNotMatch(french.line, /switch languages|Never mention language/i);
  });

  it('keeps a new limit off the previously open recipe', () => {
    const open = { kind: 'recipe', dish: 'Abacha', recipeId: 'c49-ng-abacha', servings: 2, constraints: { guests: 2, excluded: ['meat'] } };
    const dinner = interpretChefChatTurn('What should I cook for dinner?', { previous: open });
    assert.equal(dinner.phase2, '037');
    assert.equal(dinner.recipeId, undefined);
    assert.match(dinner.line, /Meat stays out/);
    const rush = interpretChefChatTurn('I only have ten minutes.', { previous: { ...open, constraints: { minutes: 15, mood: 'quick' } } });
    assert.equal(rush.phase2, '034');
    assert.equal(rush.constraints.minutes, 10);
    assert.equal(rush.recipeId, undefined);
    assert.equal(voiceTurnRoute('I only have ten minutes.').route, 'local');
    assert.equal(voiceTurnRoute('What should I cook for dinner?', { previous: open }).route, 'local');
    assert.equal(voiceTurnRoute('Maybe something with rice.').route, 'local');
  });

  it('039 opens a published chicken and rice dish for four and does not keep Abacha', async () => {
    const chicken = { id: 'claypot', title: 'Claypot chicken rice', cuisine: 'Chinese', ingredients: [{ name: 'Chicken thighs' }, { name: 'Rice' }], servings: 4 };
    const abacha = { id: 'c49-ng-abacha', title: 'Abacha', cuisine: 'Nigeria', ingredients: [{ name: 'Cassava' }] };
    const localTools = {
      search_recipes: async () => ({ recipes: [abacha, chicken] }),
      get_recipe: async ({ recipe_id, servings }) => {
        const recipe = [abacha, chicken].find((item) => item.id === recipe_id);
        return recipe ? { ...recipe, servings: servings || recipe.servings } : null;
      },
    };
    const picked = await runAgent({
      message: 'Dinner for four with the chicken and rice I have.',
      context: { recipeId: 'c49-ng-abacha', guests: 2, lastTurn: { kind: 'recipe', dish: 'Abacha', recipeId: 'c49-ng-abacha', servings: 2 } },
      tools: localTools,
    });
    assert.equal(picked.chefTurn.dish, 'Claypot chicken rice');
    assert.equal(picked.chefTurn.recipeId, 'claypot');
    assert.equal(picked.chefTurn.servings, 4);
    assert.equal(picked.chefTurn.displayOnly, true);
    assert.equal(picked.actions.length, 0);
    assert.match(picked.reply, /won’t ask/);
    assert.match(picked.reply, /won’t start cooking/);
    const shown = await runAgent({ message: 'Show me the recipe.', context: { guests: 4, lastTurn: picked.chefTurn }, tools: localTools });
    assert.equal(shown.chefTurn.dish, 'Claypot chicken rice');
    assert.equal(shown.chefTurn.servings, 4);
    assert.equal(shown.actions.length, 0);
    assert.match(shown.reply, /won’t start cooking/);
  });

  it('039 does not ask again and 040 does not start cooking', async () => {
    const known = interpretChefChatTurn('Dinner for four with the chicken and rice I have.');
    assert.equal(known.constraints.guests, 4);
    assert.deepEqual(known.constraints.required, ['chicken', 'rice']);
    assert.match(known.line, /won’t ask/);
    assert.doesNotMatch(known.line, /how many|what do you have/i);

    const shown = await runAgent({ message: 'Show me the recipe.', context: { lastTurn: thieb }, tools });
    assert.equal(shown.chefTurn.displayOnly, true);
    assert.equal(shown.actions.length, 0);
    assert.match(shown.reply, /Thieboudienne/);
    assert.match(shown.reply, /won’t start cooking/i);
  });
});
