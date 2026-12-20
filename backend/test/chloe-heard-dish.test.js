import assert from 'node:assert/strict';
import { runAgent } from '../agent.js';
import { namedIngredientRequest } from '../../shared/chloe-grocery-intent.js';
import { cookTimeAsk, cuisineMealAsk, heardDishAsk, showDishAsk } from '../../shared/chloe-turn-repair.js';
import { voiceTurnRoute } from '../../shared/chloe-voice-stage1.js';

const ndole = { id: 'ndole', title: 'Ndole', cuisine: 'Cameroonian', minutes: 90, ingredients: ['Bitterleaf 2 cup', 'Peanut 1 cup'], steps: ['Simmer the bitterleaf until tender.'] };
const eru = { id: 'eru', title: 'Eru', cuisine: 'Cameroonian', minutes: 70, ingredients: ['Eru leaves 2 cup'], steps: ['Simmer the leaves.'] };
const egusi = { id: 'egusi', title: 'Egusi soup', cuisine: 'Nigerian', minutes: 50, ingredients: ['Egusi 1 cup'], steps: ['Simmer the egusi.'] };

function kit(recipes) {
  return {
    search_recipes: async ({ query }) => ({ recipes: recipes.filter((recipe) => `${recipe.cuisine} ${recipe.title}`.toLowerCase().includes(String(query).toLowerCase()) || /cameroon|soup/i.test(query) && /cameroon|soup/i.test(recipe.cuisine + recipe.title)) }),
    get_recipe: async ({ recipe_id }) => recipes.find((recipe) => recipe.id === recipe_id) || null,
  };
}

describe('heard dish questions', () => {
  it('answers Cameroon, Ndole ingredients, Ndole time, Egusi, and a Ndole picture', async () => {
    const tools = kit([ndole, eru, egusi]);
    const meal = await runAgent({ message: 'I need something Cameroonian, a Cameroonian meal.', tools });
    assert.match(meal.reply, /Ndole/);
    assert.match(meal.reply, /Eru/);
    assert.match(meal.reply, /won’t start cooking/i);
    assert.equal(meal.actions.length, 0);
    assert.equal(voiceTurnRoute('I need something Cameroonian, a Cameroonian meal.').route, 'agent');

    const need = namedIngredientRequest('Okay, what do I need to cook Dolle?');
    assert.equal(need.dish, 'Ndole');
    const ingredients = await runAgent({ message: 'Okay, what do I need to cook Dolle?', tools });
    assert.match(ingredients.reply, /Ndole/);
    assert.match(ingredients.reply, /Bitterleaf/);

    assert.equal(cookTimeAsk('So my quick query, how long is it going to take me to cook dolly?'), 'ndole');
    const time = await runAgent({ message: 'So my quick query, how long is it going to take me to cook dolly?', tools });
    assert.match(time.reply, /90 minutes/);
    assert.doesNotMatch(time.reply, /I guess|about an hour or so/i);

    const made = heardDishAsk('All right, can you make me goosh at least?');
    assert.equal(made.dish, 'Egusi soup');
    const egusiReply = await runAgent({ message: 'All right, can you make me goosh at least?', tools });
    assert.match(egusiReply.reply, /Egusi/);
    assert.match(egusiReply.reply, /won’t start cooking/i);
    assert.equal(egusiReply.actions.length, 0);

    const picture = showDishAsk('Hey, Cuisine. Hey, Chloe, can you show me a picture of Dolly?');
    assert.match(picture.dish, /ndole/i);
    const shown = await runAgent({ message: 'Hey, Cuisine. Hey, Chloe, can you show me a picture of Dolly?', tools });
    assert.match(shown.reply, /Ndole/);
    assert.match(shown.reply, /won’t start cooking/i);
    assert.equal(cuisineMealAsk('how long is it going to take me to cook dolly?'), null);
  });
});
