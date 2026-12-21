import assert from 'node:assert/strict';
import { interpretChefChatTurn } from '../../shared/chef-turn.js';
import { catalogLine, conciergeAsk } from '../../shared/chloe-concierge.js';
import { mealDealIntent } from '../../shared/meal-basket.js';
import { groceryPriceIntent } from '../../shared/grocery-prices.js';
import { applyDinnerAction } from '../../shared/dinner-plan.js';
import { cookingMemoryIntent } from '../../shared/chloe-return.js';
import { parseWeekPlanQuery } from '../../shared/week-plan-agent.js';
import { voiceTurnRoute } from '../../shared/chloe-voice-stage1.js';
import { resolveChloeLocalReply } from '../agent.js';

const spoken = (text) => resolveChloeLocalReply(text)?.reply || '';

describe('Chloe concierge capabilities', () => {
  it('keeps dinner for two and a twenty-minute no-oven night on the meal picker', () => {
    const dinner = interpretChefChatTurn('Can you hear me? I need dinner for two.');
    assert.equal(dinner.kind, 'decide');
    assert.equal(dinner.micAck, true);
    assert.equal(dinner.constraints.guests, 2);
    const tired = interpretChefChatTurn("I'm exhausted. Surprise me. Twenty minutes, no oven.");
    assert.equal(tired.kind, 'decide');
    assert.equal(tired.constraints.minutes, 20);
    assert.ok(tired.constraints.gearMissing.includes('oven'));
  });

  it('switches to Haitian Creole only when asked and does not lecture', () => {
    const reply = spoken('Can we switch to Haitian Creole? Kisa m ka fè pou dine pou de moun? Mwen pa gen fou.');
    assert.match(reply, /Wi, ann pale kreyòl/);
    assert.match(reply, /diri kole/);
    assert.doesNotMatch(reply, /language|translation|switching/i);
    assert.match(spoken('Say it in English.'), /continue in English/);
  });

  it('reads the cooking step, remembers 7 PM, and does not steal a driving list', () => {
    assert.equal(cookingMemoryIntent("I'm back. What step was I on?"), 'current-step');
    const memory = conciergeAsk('Remember that we eat around seven, and pin this recipe conversation.');
    assert.equal(memory.dinnerTime, '7:00 PM');
    assert.equal(memory.pin, false);
    assert.equal(parseWeekPlanQuery("I'm driving. Make a grocery list for pasta tonight and leave off mushrooms."), null);
    assert.match(spoken("I'm driving. Make a grocery list for pasta tonight and leave off mushrooms."), /when you’re parked/);
    assert.doesNotMatch(spoken("I'm driving. Make a grocery list for pasta tonight and leave off mushrooms."), /saved the list/i);
  });

  it('opens Mbongo Tchobi from Bongo Chobi and does not invent a Japanese plate', () => {
    const dish = interpretChefChatTurn('How do I make Bongo Chobi with fish?');
    assert.equal(dish.dish, 'Mbongo Tchobi');
    assert.equal(dish.recipeId, 'mbongotchobi');
    const japan = conciergeAsk('Show me Japanese lunches. Then show all Japanese dishes in Cuisine.');
    assert.equal(catalogLine(japan, []), japan.miss);
    assert.match(catalogLine(japan, [{ title: 'Onigiri' }]), /Onigiri/);
    assert.doesNotMatch(catalogLine(japan, []), /start with onigiri/i);
  });

  it('compares a named meal without inventing a price and keeps a store finder off the price path', () => {
    const meal = mealDealIntent('Compare Walmart and Kroger for taco night in 30243. Pickup.');
    assert.equal(meal.dish, 'taco night');
    assert.deepEqual(meal.stores, ['Walmart', 'Kroger']);
    assert.equal(meal.zip, '30243');
    assert.equal(meal.fulfillment, 'pickup');
    const sites = mealDealIntent("Show me the sites you're checking. Include Publix.", { mealDeal: meal });
    assert.ok(sites.stores.includes('Publix'));
    assert.equal(groceryPriceIntent('Find the closest Kroger. ZIP 30243.').kind, 'places');
    assert.equal(groceryPriceIntent("What's the closest Kroger store?").kind, 'need-zip');
    assert.equal(mealDealIntent('Compare Walmart, Publix, and Kroger'), null);
  });

  it('starts a named timer without a dinner menu', () => {
    const ask = conciergeAsk('Set an eight-minute timer for pasta and show my onion timer.');
    assert.equal(ask.label, 'Pasta');
    assert.equal(ask.seconds, 480);
    const started = applyDinnerAction(null, 'start_dinner_timer', { label: ask.label, seconds: ask.seconds }, 1_700_000_000_000);
    assert.equal(started.result.ok, true);
    assert.equal(started.plan.timers[0].label, 'Pasta');
    assert.equal(started.result.timers[0].secondsLeft, 480);
  });

  it('refuses carts, invented budgets, visual doneness, and unpublished posts', () => {
    const cart = spoken('Put those groceries in my Kroger cart for pickup.');
    assert.match(cart, /won’t say they were added/i);
    assert.doesNotMatch(cart, /order placed|added to your cart/i);
    const budget = spoken('Plan five dinners for two under $65. Tuesdays are busy.');
    assert.match(budget, /won’t say the week fits \$65/);
    const sauce = spoken('Does this sauce look right? I can show you.');
    assert.match(sauce, /can’t see it/i);
    assert.doesNotMatch(sauce, /clinging|coats the spoon/i);
    const post = spoken('Post my sauce video with the recipe.');
    assert.match(post, /won’t publish/i);
    assert.equal(voiceTurnRoute('Post my sauce video with the recipe.').route, 'agent');
  });

  it('keeps coupon and stock answers conditional', () => {
    assert.match(spoken("They're out of mozzarella. Can I still keep the basket under $25?"), /won’t say the total is under \$25/);
    assert.match(spoken('Scan this receipt and update my kitchen.'), /dish soap/);
    assert.match(spoken('I used three eggs. What should I use up next?'), /won’t guess the old count/);
    assert.match(spoken('Save what I just cooked as my recipe. I used two onions.'), /before anything is saved/);
  });
});
