import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { planBudgetDinners } from '../budget-dinners.js';
import { createMealMeDiscovery } from '../mealme-discovery.js';
import { planOccasion } from '../planner.js';
import { interpretChefChatTurn } from '../../shared/chef-turn.js';
import { emptyKitchenAsk, extraGuestsAsk, lowStockAsk, lowStockReply, orderStatusAsk, partyAsk, stretchedDinnerReply } from '../../shared/chloe-asks.js';
import { budgetDinnerIntent, budgetGroceryItems, mergeDinnerNeeds } from '../../shared/budget-dinners.js';
import { chooseDinnerDraft, dinnerDraftIntent } from '../../shared/chloe-dinner-draft.js';
import { foodSafetyReply } from '../../shared/chloe-production.js';
import { shopUtterance } from '../../shared/chloe-shop-list.js';
import { diningIntent } from '../../shared/dining-intent.js';
import { foodSafetyGuidance } from '../../shared/food-safety-guidance.js';
import { orderReply } from '../../shared/order-states.js';
import { pantryExpiries } from '../../shared/pantry-expiry.js';
import { pantryReadiness, recipeForServings } from '../../shared/pantry-match.js';
import { approvedOrder, cartOf, fakeStore, ledgerFor, requestKey, tempDatabase } from './order-fixture.js';

// Fifteen shopper missions, run through the app's real planning, pricing, routing and order code.
// Stores, prices and cards are made up. Nothing here contacts a provider, spends money or proves a live service works.
const dish = (id, title, ingredients, extra = {}) => ({ id, title, cuisine: 'American', servings: 4, minutes: 30, meals: ['dinner'], steps: ['Cook over medium heat for 20 minutes until done.'], ingredients: ingredients.map(([name, amount, unit]) => ({ name, amount, unit })), ...extra });
const kitchen = [
  dish('chicken', 'Chicken and Rice', [['chicken breast', 2, 'lb'], ['rice', 1, 'lb']]),
  dish('beans', 'Beans and Rice', [['beans', 15, 'oz'], ['rice', 1, 'lb']]),
  dish('pasta', 'Tomato Pasta', [['pasta', 1, 'lb'], ['tomatoes', 2, 'lb']]),
  dish('eggs', 'Egg Curry', [['eggs', 8, ''], ['tomatoes', 1, 'lb']]),
  dish('tacos', 'Bean Tacos', [['tortillas', 8, ''], ['beans', 15, 'oz']]),
];
const shelf = { 'chicken breast': ['Fresh Chicken Breast', '16 oz', 5], rice: ['Long Grain White Rice', '32 oz', 2.5], beans: ['Black Beans', '15 oz', 1], pasta: ['Pasta', '16 oz', 1.5], tomatoes: ['Fresh Tomatoes', '16 oz', 2] };
const json = (body) => ({ ok: true, json: async () => body });
const kroger = async (url) => {
  if (/oauth2\/token/.test(url)) return json({ access_token: 'test' });
  if (/\/locations/.test(url)) return json({ data: [{ locationId: '01100001', name: 'TEST Kroger', address: { addressLine1: '1 Test St', city: 'Atlanta' } }] });
  const hit = shelf[new URL(url).searchParams.get('filter.term')];
  return json({ data: hit ? [{ productId: '1', upc: '0001111041700', description: hit[0], items: [{ size: hit[1], price: { regular: hit[2] } }] }] : [] });
};
const priced = (ask, recipes) => planBudgetDinners({ ...ask, zip: '30303', clientId: 'test', clientSecret: 'test', fetcher: kroger, recipes });
const today = '2026-12-28'; // a Monday

const results = [];
describe('Chloe missions', function () {
  this.timeout(30000);
  let temp;
  before(async () => { temp = await tempDatabase(); });
  after(async () => {
    await temp.close();
    const folder = fileURLToPath(new URL('../../test-results/', import.meta.url));
    mkdirSync(folder, { recursive: true });
    writeFileSync(folder + 'chloe-missions.json', JSON.stringify({ environment: 'automated, made-up stores, prices and cards', ranAt: new Date().toISOString(), missions: results }, null, 2) + '\n');
  });
  const setup = (who) => { const store = fakeStore(); return { ...ledgerFor(temp.db, { store }), who }; };
  /** `gap` names the part of the mission the app can't do yet. A mission with a gap is never reported as complete. */
  const mission = (number, title, expected, gap, work) => it(`${number}. ${title}`, async () => {
    const row = { mission: number, title, expected, actual: [], status: 'failed', gap };
    results.push(row);
    await work((line) => row.actual.push(line), 'mission-' + number);
    row.status = gap ? 'passed_with_gap' : 'passed';
  });

  mission(1, 'Complete dinner from scratch', 'A priced dinner for four inside $40, one list, one approval, one confirmed order, cooking safety shown', 'Ordering is off in the app: no payment provider. Chloe has no approval screen. Order tested with a made-up store.', async (note, who) => {
    const ask = budgetDinnerIntent('Make dinner for four under $40');
    const plan = await priced(ask, kitchen);
    assert.ok(plan.subtotal > 0 && plan.subtotal <= 40); note(plan.speech);
    assert.match(plan.speech, /Nothing is ordered/);
    const items = budgetGroceryItems(plan);
    assert.ok(items.length);
    const { ledger, store } = setup(who);
    const order = await approvedOrder(ledger, who, cartOf(Object.fromEntries(items.map((item) => [item.name.replace(/ /g, '-'), 1]))));
    assert.equal(store.placed(), 0, 'approval alone sends nothing');
    const done = await ledger.submit(who, order.id);
    assert.equal(done.state, 'CONFIRMED'); note(orderReply([done]));
    assert.ok(foodSafetyGuidance(kitchen[0]).some((card) => /165°F/.test(card.body)));
  });

  mission(2, 'Anniversary dinner and reservation', 'The request opens restaurant search for a reservation, and never claims a booking', 'No reservation provider exists. Chloe can only open restaurant search.', async (note) => {
    const words = 'Plan a romantic anniversary dinner and book a table for two on Friday at 7';
    assert.deepEqual(diningIntent(words), { query: '', area: '', mode: 'reserve' });
    assert.equal(diningIntent('Reserve a table for two at an Italian restaurant').query, 'Italian');
    assert.equal(orderStatusAsk(words), false);
    note('Opens restaurant search in reserve mode. Nothing is booked.');
  });

  mission(3, 'Family dinner for eight under $150', 'Amounts for eight people, inside $150, anything unpriced is named', '', async (note) => {
    const ask = budgetDinnerIntent('Feed eight people for under $150.');
    assert.equal(ask.servings, 8);
    const plan = await priced(ask, kitchen.slice(0, 1));
    assert.equal(plan.lines.find((line) => line.need === 'chicken breast').packages, 4);
    assert.ok(plan.subtotal <= 150); note(plan.speech);
    const partial = await priced(ask, [dish('x', 'Saffron Rice', [['rice', 1, 'lb'], ['saffron', 1, 'g']])]);
    assert.deepEqual(partial.unpriced, ['saffron']); assert.match(partial.speech, /can’t promise/);
  });

  mission(4, 'Empty refrigerator', 'Asks for people and money, then prices every ingredient as missing', '', async (note) => {
    assert.equal(emptyKitchenAsk('My fridge is empty. What do I need for dinner tonight?'), true);
    assert.equal(emptyKitchenAsk('Empty the dishwasher'), false);
    const ask = budgetDinnerIntent('dinner for four people, $40');
    const plan = await priced(ask, kitchen);
    const recipe = kitchen.find((row) => row.id === plan.recipes[0].id);
    assert.ok(pantryReadiness(recipe, []).lines.every((line) => line.state === 'missing'));
    assert.equal(budgetGroceryItems(plan).length, recipe.ingredients.length); note(plan.speech);
  });

  mission(5, 'Thai delivery for three', 'Finds Thai restaurants for the ZIP, prices a delivery, sends nothing without approval', 'Live restaurant data and delivery were not tested. Ordering is off in the app.', async (note, who) => {
    assert.deepEqual(diningIntent('Find Thai delivery for three near 30303'), { query: 'Thai', area: '30303', mode: 'order' });
    const asked = [];
    const search = createMealMeDiscovery({ env: { MEALME_DISCOVERY_ENABLED: '1', MEALME_API_KEY: 'test', MEALME_DISCOVERY_API: 'v2' }, consumeLimit: async () => true, fetcher: async (url) => {
      asked.push(String(url));
      return Response.json({ data: /account/.test(url) ? { apiCallsFree: true } : { restaurants: [{ id: 'r1', name: 'TEST Thai Kitchen', type: 'restaurant', address: '1 Test St, Atlanta, GA, 30303', open: true }] } });
    } });
    const found = await search({ actorId: who, body: { zipCode: '30303', type: 'restaurant', query: 'Thai', fulfillment: 'delivery' } });
    assert.equal(found.status, 200); assert.equal(found.body.stores[0].name, 'TEST Thai Kitchen');
    assert.ok(asked.some((url) => /query=Thai/i.test(url)));
    const { ledger, store } = setup(who);
    const quote = await ledger.create(who, { cart: cartOf({ 'pad-thai': 3 }), requestKey: requestKey() });
    assert.equal(quote.items[0].quantity, 3); assert.ok(quote.quote.deliveryFeeCents > 0); assert.equal(store.placed(), 0);
    note(orderReply([quote]));
  });

  mission(6, 'Birthday party for 20', 'Reads 20 as guests, not dollars, and gives menu ideas with a grocery list for 20', 'Recipe pages scale to 24 people at most. No venue, cake order or invitations are booked.', async (note) => {
    const words = 'Plan a birthday party for 20 people';
    assert.deepEqual(partyAsk(words), { occasion: 'Birthdays', guests: 20 });
    assert.notEqual(interpretChefChatTurn(words).household?.kind, 'budget');
    const plan = planOccasion(kitchen, partyAsk(words));
    assert.equal(plan.guests, 20); assert.ok(plan.dishes.length >= 2); assert.match(plan.note, /budget is not applied/);
    assert.equal(mergeDinnerNeeds([kitchen[0]], 20).find((need) => need.name === 'chicken breast').needed, Math.floor(10 * 453.59237) + ' g');
    note('Ideas: ' + plan.dishes.map((row) => row.title).join(', '));
  });

  mission(7, 'Pantry replenishment', 'Names what is low from saved amounts, and adds it to the list when told', 'Chloe compares saved amounts only. There is no automatic reorder.', async (note) => {
    assert.equal(lowStockAsk('What am I running low on?'), true);
    assert.equal(lowStockAsk('What should I cook tonight?'), false);
    const log = [{ before: [{ name: 'Rice', amount: '2000', unit: 'g' }, { name: 'Milk', amount: '1', unit: 'l' }, { name: 'Salt', amount: '500', unit: 'g' }] }];
    const reply = lowStockReply([{ name: 'Rice', amount: '300', unit: 'g' }, { name: 'Salt', amount: '450', unit: 'g' }], log);
    assert.match(reply, /Rice \(300 g left of 2000\)/); assert.match(reply, /No longer in My Kitchen: Milk/); assert.doesNotMatch(reply, /Salt/);
    assert.match(lowStockReply([], []), /My Kitchen is empty/);
    assert.deepEqual(shopUtterance('Add rice and milk to my grocery list').parts, ['rice', 'milk']); note(reply);
  });

  mission(8, 'Weekly meal prep, Monday to Friday', 'Five different dinners on the five named days, one merged list, nothing saved without a yes', '', async (note) => {
    const ask = dinnerDraftIntent('Plan my dinners Monday through Friday');
    assert.deepEqual(ask.days, ['monday', 'tuesday', 'wednesday', 'thursday', 'friday']);
    const draft = chooseDinnerDraft({ ...ask, servings: 4 }, { start: today, today, meals: [] }, kitchen);
    assert.equal(draft.ok, true);
    assert.deepEqual(draft.recipes.map((row) => row.weekday), ask.days);
    assert.equal(new Set(draft.recipes.map((row) => row.recipe_id)).size, 5);
    const needs = mergeDinnerNeeds(draft.recipes.map((row) => kitchen.find((recipe) => recipe.id === row.recipe_id)), 4);
    assert.equal(needs.filter((need) => need.name === 'rice').length, 1, 'rice is bought once');
    assert.match(chooseDinnerDraft({ ...ask, servings: 4 }, { start: today, today: '2027-01-02', meals: [] }, kitchen).error, /past in this week/);
    note(draft.recipes.map((row) => row.weekday + ': ' + row.recipe_id).join(', '));
  });

  mission(9, 'Three unexpected guests', 'Scales the open dish from four to seven and changes nothing saved', '', async (note) => {
    const extra = extraGuestsAsk('Three unexpected guests are coming. Stretch this dinner.');
    assert.equal(extra, 3); assert.equal(extraGuestsAsk('Add two more eggs'), 0);
    const reply = stretchedDinnerReply(kitchen[0], recipeForServings(kitchen[0], 4 + extra));
    assert.match(reply, /For 7 instead of 4/); assert.match(reply, /3\.5 lb chicken breast, 1\.75 lb rice/); assert.match(reply, /hasn’t changed/); assert.match(reply, /allergies/);
    note(reply);
  });

  mission(10, 'Failed payment', 'A declined card orders nothing, says so, and needs a new approval', 'No real card processor is connected.', async (note, who) => {
    const { ledger, store, payments } = setup(who);
    const order = await approvedOrder(ledger, who, cartOf({ rice: 1 }));
    payments.next = 'decline';
    const declined = await ledger.submit(who, order.id);
    assert.equal(declined.state, 'AWAITING_APPROVAL'); assert.equal(store.placed(), 0); assert.equal(payments.total('capture'), 0);
    await assert.rejects(ledger.submit(who, order.id), /not been approved/);
    assert.equal(orderStatusAsk('Why did my payment fail?'), true);
    assert.match(orderReply([declined]), /payment was declined/); note(orderReply([declined]));
  });

  mission(11, 'Out-of-stock substitution', 'No price or order for a missing item, no silent swap, and a chosen substitute needs its own approval', 'The store’s own substitution policy at pickup was not tested.', async (note, who) => {
    const { ledger, store } = setup(who);
    store.unavailable.add('basmati');
    await assert.rejects(ledger.create(who, { cart: cartOf({ basmati: 1 }), requestKey: requestKey() }), (error) => error.status === 503);
    assert.equal((await ledger.list(who))[0].state, 'DRAFT');
    const swap = await approvedOrder(ledger, who, cartOf({ jasmine: 1 }), { jasmine: 'Jasmine rice' });
    assert.equal(swap.items[0].name, 'Jasmine rice');
    await ledger.submit(who, swap.id);
    const sent = store.calls.filter((call) => call.path === '/orders/quote').at(-1).body.items;
    assert.deepEqual(sent.map((item) => item.id), ['jasmine']); assert.equal(store.placed(), 1);
    note('Basmati gave no price. The chosen jasmine rice was priced and approved as a new order.');
  });

  mission(12, 'Late delivery', 'Says the courier update is overdue, promises no time, and records one problem report', 'Live courier tracking was not tested. Chloe has no report-a-problem button.', async (note, who) => {
    const { ledger, store } = setup(who);
    const order = await approvedOrder(ledger, who, cartOf({ rice: 1 }));
    await ledger.submit(who, order.id);
    const [placed] = store.orders.values();
    placed.tracking = { label: 'On the way', status: 'in_transit', updatedAt: new Date(Date.now() + 1000).toISOString(), attention: { code: 'courier_update_overdue' } };
    assert.equal(orderStatusAsk('My dinner is late. Where is my order?'), true);
    const reply = orderReply([await ledger.refresh(who, order.id)]);
    assert.match(reply, /On the way.*overdue.*may be late/); assert.doesNotMatch(reply, /\d+ minutes/);
    const report = { kind: 'delivery_issue', message: 'It has not arrived.' };
    await ledger.support(who, order.id, report); await ledger.support(who, order.id, report);
    assert.equal(new Set(store.calls.filter((call) => /support$/.test(call.path)).map((call) => call.key)).size, 1);
    note(reply);
  });

  mission(13, 'Cooking emergency', 'Immediate fixed safety words for fire, burns, cuts, choking, reactions and burning food; no false alarms', 'The first-aid wording needs review by a qualified person.', async (note) => {
    const says = [['There is a grease fire in my pan', /lid.*do not move the pan or use water/], ['Fire in the oven!', /keep the door shut.*emergency services/], ['I burned my hand', /cool running water/], ['I cut my finger badly', /press a clean cloth/i], ['Someone is choking', /911.*back blows/], ['I think I’m having an allergic reaction', /epinephrine.*911/], ['My rice is burning', /Don’t stir or scrape/], ['How do I stop the bleeding?', /press/]];
    for (const [words, expected] of says) assert.match(foodSafetyReply(words), expected, words);
    for (const calm of ['Fire roasted tomatoes', 'I love burnt ends', 'My mouth is on fire from this chili', 'How do I prevent a grease fire?', 'How do I sear a steak?', 'No allergies', 'Cut the onion', 'Give me a fire cider recipe']) assert.equal(foodSafetyReply(calm), '', calm);
    note(foodSafetyReply(says[0][0]));
  });

  mission(14, 'Order cancellation', 'Cancels at once before sending; after sending, stays pending until the store confirms, then refunds once', 'The provider has no cancel command, only a request. Chloe has no cancel button.', async (note, who) => {
    const { ledger, store, payments } = setup(who);
    const draft = await ledger.create(who, { cart: cartOf({ rice: 1 }), requestKey: requestKey() });
    assert.equal((await ledger.cancel(who, draft.id, { confirmed: true })).state, 'CANCELLED');
    const order = await approvedOrder(ledger, who, cartOf({ rice: 2 }));
    await ledger.submit(who, order.id);
    const waiting = await ledger.cancel(who, order.id, { confirmed: true });
    assert.equal(waiting.state, 'CANCEL_PENDING'); assert.match(orderReply([waiting]), /isn’t confirmed/); note(orderReply([waiting]));
    Object.assign([...store.orders.values()][0], { status: 'canceled', refundedCents: order.quote.totalCents });
    await ledger.refresh(who, order.id); await ledger.refresh(who, order.id);
    const over = await ledger.read(who, order.id);
    assert.equal(over.state, 'CANCELLED'); assert.equal(payments.total('refund'), order.quote.totalCents); note(orderReply([over]));
  });

  mission(15, 'Weekly food lifecycle', 'Plan, shop, order, stock, cook, use up what expires, store leftovers, and see what is low', 'Each step is checked here; the phone app was not driven through a whole week. Ordering is off in the app.', async (note, who) => {
    const draft = chooseDinnerDraft({ ...dinnerDraftIntent('Plan my dinners Monday through Friday'), servings: 4 }, { start: today, today, meals: [] }, kitchen);
    const recipes = draft.recipes.map((row) => kitchen.find((recipe) => recipe.id === row.recipe_id));
    const needs = mergeDinnerNeeds(recipes, 4); assert.ok(needs.length >= 5);
    const { ledger } = setup(who);
    const order = await approvedOrder(ledger, who, cartOf(Object.fromEntries(needs.map((need) => [need.name.replace(/ /g, '-'), 1]))));
    assert.equal((await ledger.submit(who, order.id)).state, 'CONFIRMED');
    const stock = [{ id: '1', name: 'chicken breast', amount: '2', unit: 'lb', expires: '2026-12-29' }, { id: '2', name: 'rice', amount: '2', unit: 'lb' }];
    assert.ok(pantryReadiness(kitchen[0], stock, { today }).lines.every((line) => line.state !== 'missing'));
    assert.deepEqual(pantryExpiries(stock, new Date(2026, 11, 28)).map((item) => item.name), ['chicken breast']);
    assert.ok(foodSafetyGuidance(kitchen[0]).some((card) => /Refrigerate/.test(card.body)));
    const reply = lowStockReply([{ name: 'rice', amount: '0.5', unit: 'lb' }], [{ before: stock }]);
    assert.match(reply, /rice \(0\.5 lb left of 2\)/); note(reply);
  });
});
