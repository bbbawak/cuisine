import assert from 'node:assert/strict';
import { runAgent } from '../agent.js';
import { cuisinePopularAsk, deniedKitchenScene, dishNamedIn, inventedKitchenCaption, isBareStop, showDishAsk } from '../../shared/chloe-turn-repair.js';
import { voiceTurnRoute } from '../../shared/chloe-voice-stage1.js';
import { topicAside } from '../../shared/chloe-production.js';

const thieb = { id: 'thieboudienne', title: 'Thieboudienne', cuisine: 'Senegalese', ingredients: ['Fish 1 lb', 'Rice 2 cup'], steps: ['Simmer the fish and rice.'] };
const yassa = { id: 'yassa', title: 'Yassa Poulet', cuisine: 'Senegalese', ingredients: ['Chicken 1 lb', 'Onion 2 cup'], steps: ['Cook the chicken.'] };
const beans = { id: 'ndambe', title: 'Senegalese black-eyed peas', cuisine: 'Senegalese', ingredients: ['Black-eyed peas 1 cup', 'Tomato 1 cup'], steps: ['Simmer the peas.'] };
const soup = { id: 'soup', title: 'Tomato soup', cuisine: 'American', ingredients: ['Tomato 4 cup'], steps: ['Simmer the tomatoes.'] };
const cards = [thieb, yassa, beans, soup];
const tools = {
  search_recipes: async () => ({ recipes: cards }),
  get_recipe: async ({ recipe_id }) => cards.find((recipe) => recipe.id === recipe_id) || null,
};
const senegalReply = 'A popular dish in Senegal is Thieboudienne, a fish and rice dish.';

describe('CHL-022 answer the question that was asked', () => {
  it('keeps Senegal, then a different dish, a vegetarian dish, and a picture of that dish', async () => {
    const popular = await runAgent({ message: "What's a popular dish in Senegal", tools });
    assert.equal(popular.chefTurn.dish, 'Thieboudienne');
    assert.equal(popular.chefTurn.displayOnly, true);
    assert.equal(popular.actions.length, 0);
    assert.match(popular.reply, /Thieboudienne/);
    assert.doesNotMatch(popular.reply, /English|switch languages|vibrant/i);

    const history = [{ role: 'assistant', content: senegalReply }];
    assert.equal(dishNamedIn(senegalReply).dish, 'Thieboudienne');
    const other = await runAgent({ message: 'Something else.', history, tools });
    assert.equal(other.chefTurn.dish, 'Yassa Poulet');
    assert.equal(other.chefTurn.cuisine, 'Senegalese');
    assert.equal(other.actions.length, 0);
    assert.match(other.reply, /won’t start cooking/i);
    assert.doesNotMatch(other.reply, /English|switch languages|Thieboudienne/i);

    const vegetarian = await runAgent({ message: 'Something vegetarian.', history, tools });
    assert.equal(vegetarian.chefTurn.dish, 'Senegalese black-eyed peas');
    assert.equal(vegetarian.chefTurn.diet, 'vegetarian');
    assert.doesNotMatch(vegetarian.reply, /risotto|tofu|English/i);

    const picture = showDishAsk('Show me a picture.', { dish: 'Thieboudienne', recipeId: 'thieboudienne' });
    assert.equal(picture.dish, 'Thieboudienne');
    const shown = await runAgent({ message: 'Show me a picture.', history, tools });
    assert.equal(shown.chefTurn.dish, 'Thieboudienne');
    assert.equal(shown.chefTurn.displayOnly, true);
    assert.match(shown.reply, /Thieboudienne/);
    assert.doesNotMatch(shown.reply, /expiry|English|arborio/i);
  });

  it('answers a weather meal from the catalog and still asks for a ZIP for the forecast', async () => {
    for (const said of ['whats good for thos weather', "what's good for this weather", 'What food is good for this weather?']) {
      assert.equal(topicAside(said), null, said);
      assert.equal(voiceTurnRoute(said).route, 'agent', said);
      const meal = await runAgent({ message: said, tools });
      assert.equal(meal.chefTurn.dish, 'Tomato soup', said);
      assert.doesNotMatch(meal.reply, /ZIP code|English|switch languages/i, said);
    }
    const forecast = await runAgent({ message: "What's the weather outside?", tools });
    assert.match(forecast.reply, /ZIP/);
    assert.equal(forecast.recipes.length, 0);
  });

  it('stops talking, continues the open dish, and does not treat a hearing check as a new meal', async () => {
    assert.equal(isBareStop('Stop talking'), true);
    assert.equal(voiceTurnRoute('Stop talking').route, 'agent');
    assert.equal(voiceTurnRoute('Continue.', { previous: { dish: 'Thieboudienne' } }).kind, 'continue');
    assert.equal(voiceTurnRoute('Can you hear me?').kind, 'mic_check');
    assert.equal(voiceTurnRoute('Hey Chloe').kind, 'greeting');
    assert.equal(cuisinePopularAsk("What's a popular dish in Senegal?  l.").place, 'senegal');
    assert.equal(voiceTurnRoute("What's a popular dish in Senegal?  l.").route, 'agent');
    assert.equal(voiceTurnRoute('i dont have a pot on the stuff').kind, 'no-scene');
    assert.equal(deniedKitchenScene('i dont have a pot on the stuff'), true);
    assert.equal(inventedKitchenCaption('From what I can see, it looks like you have a pot on the stove'), true);
    const lost = await runAgent({ message: 'Something else.', tools });
    assert.match(lost.reply, /Which cuisine/);
    assert.equal(lost.recipes.length, 0);
  });
});
