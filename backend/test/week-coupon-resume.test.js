import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { runAgent } from '../agent.js';
import { nextWeekMonday, weekDates } from '../../shared/week-draft.js';
import { chooseCoupon } from '../../shared/coupon-terms.js';
import { buyTwoReply } from '../../shared/grocery-prices.js';

const openai = { chat: { completions: { create: async () => { throw new Error('MODEL'); } } } };
const chicken = { id: 'chicken-skillet', title: 'Chicken skillet', ingredients: [{ name: 'Chicken', amount: '1', unit: 'lb' }], steps: ['Brown the chicken.'] };
const lentil = { id: 'lentil', title: 'Red lentil soup', diet: ['Vegetarian'], ingredients: [{ name: 'Red lentils', amount: '1', unit: 'cup' }], steps: ['Simmer the lentils.'] };

describe('week draft follow-through', () => {
  it('moves a meal idea to Friday and replaces a meat dish with a vegetarian one', async () => {
    const tools = {
      search_recipes: async ({ diet } = {}) => ({ recipes: diet === 'vegetarian' ? [lentil] : [chicken, lentil] }),
      get_recipe: async ({ recipe_id }) => (recipe_id === chicken.id ? chicken : lentil),
    };
    const now = new Date('2026-12-03T17:00:00Z');
    const dates = weekDates(nextWeekMonday(now, 'America/New_York'));
    let turn = (await runAgent({ openai, model: 'm', message: 'Let’s plan next week. Start with Monday.', tools, context: { now, timeZone: 'America/New_York' } })).chefTurn;
    turn = (await runAgent({ openai, model: 'm', message: 'What do you think I can eat?', tools, context: { lastTurn: turn, now } })).chefTurn;
    assert.equal(turn.pendingIdea, 'monday');
    const friday = await runAgent({ openai, model: 'm', message: 'On Friday.', tools, context: { lastTurn: turn, now } });
    assert.equal(friday.chefTurn.slots.friday.recipeId, chicken.id);
    assert.equal(friday.chefTurn.slots.friday.date, dates.friday);
    assert.equal(friday.chefTurn.slots.monday.recipeId, '');
    assert.equal(friday.chefTurn.saved, false);
    assert.match(friday.reply, new RegExp(chicken.title));
    const veg = await runAgent({ openai, model: 'm', message: 'Make it vegetarian.', tools, context: { lastTurn: friday.chefTurn, now } });
    assert.equal(veg.chefTurn.focus, 'friday');
    assert.equal(veg.chefTurn.slots.friday.recipeId, lentil.id);
    assert.equal(veg.chefTurn.slots.friday.vegetarian, true);
    assert.equal(veg.chefTurn.slots.monday.status, 'draft');
    assert.equal(veg.recipes[0].id, lentil.id);
    assert.match(veg.reply, new RegExp(lentil.title));
    assert.equal(veg.actions.length, 0);
  });

  it('does not mark an empty day vegetarian', async () => {
    const tools = { search_recipes: async () => ({ recipes: [lentil] }), get_recipe: async () => lentil };
    const opened = await runAgent({ openai, model: 'm', message: 'Let’s plan next week. Start with Monday.', tools });
    const veg = await runAgent({ openai, model: 'm', message: 'Make it vegetarian.', tools, context: { lastTurn: opened.chefTurn } });
    assert.equal(veg.chefTurn.slots.monday.recipeId, '');
    assert.equal(veg.chefTurn.slots.monday.vegetarian, null);
    assert.match(veg.reply, /empty slot/);
    assert.equal(veg.chefTurn.saved, false);
  });
});

describe('coupon resume', () => {
  const flour = {
    retailer: 'Kroger', product: 'All-purpose flour 5 lb', link: 'https://www.kroger.com/savings/weeklyad',
    validFrom: '2026-12-01', validTo: '2026-12-09', dealNote: 'Must buy 2', minQuantity: 2,
  };
  const single = { ...flour, product: 'Long grain rice 2 lb', dealNote: 'Must buy 1', minQuantity: 1, link: 'https://www.kroger.com/savings/cl/coupons/' };

  function lookup(offers) {
    return async ({ item, zip, stores }) => {
      const choice = chooseCoupon(offers, { item, retailer: stores[0], now: Date.parse('2026-12-03T17:00:00Z') });
      return {
        zip, item, retailer: stores[0], branch: { name: 'Kroger McDonough Crossing', street: '301 Jonesboro Rd', city: 'McDonough', postalCode: '30253', url: 'https://www.kroger.com/stores/grocery/ga/mcdonough/mcdonough-crossing/011/00405' },
        checked: [{ url: 'https://www.kroger.com/savings/weeklyad', source: 'official-page', status: 200 }],
        checkedAt: '2026-12-03T17:00:00.000Z', offers: choice.offers, offer: choice.offer, verified: choice.verified, ambiguous: choice.ambiguous,
      };
    };
  }

  async function resume(offers, message = 'Any coupons for flour at Kroger?') {
    const first = await runAgent({ openai, model: 'm', message, tools: {}, couponLookup: lookup(offers) });
    const zip = await runAgent({
      openai, model: 'm', message: '30253', tools: {}, couponLookup: lookup(offers),
      context: { lastTurn: first.chefTurn },
    });
    const one = await runAgent({
      openai, model: 'm', message: 'Does the buy-two deal apply if I only need one?', tools: {},
      context: { lastTurn: zip.chefTurn },
    });
    return { first, zip, one };
  }

  it('keeps a two-item offer from applying to one bag', async () => {
    const { first, zip, one } = await resume([flour]);
    assert.equal(first.chefTurn.lookupPurpose, 'coupon');
    assert.equal(first.chefTurn.item, 'flour');
    assert.deepEqual(first.chefTurn.stores, ['Kroger']);
    assert.equal(zip.chefTurn.quantityOffer.offer.minQuantity, 2);
    assert.equal(zip.chefTurn.couponLookup.checked[0].url, 'https://www.kroger.com/savings/weeklyad');
    assert.match(one.reply, /does not meet that quantity/);
    assert.equal(buyTwoReply(zip.chefTurn.quantityOffer, 'flour').includes('$'), false);
  });

  it('applies an offer whose terms allow one', async () => {
    const { zip, one } = await resume([single], 'Any coupons for rice at Kroger?');
    assert.equal(zip.chefTurn.item, 'rice');
    assert.equal(zip.chefTurn.quantityOffer.offer.minQuantity, 1);
    assert.match(one.reply, /single unit/);
  });

  it('answers from an advertised price when the ad has no buy-two rule', async () => {
    const advertised = {
      retailer: 'Kroger', product: 'Store brand brown sugar', advertisedPrice: 2, dealNote: 'With Card',
      link: 'https://flipp.com/item/1', validFrom: '2026-12-02', validTo: '2026-12-09',
    };
    const { zip, one } = await resume([advertised], 'Any coupons for sugar at Kroger?');
    assert.equal(zip.chefTurn.quantityOffer.offer, null);
    assert.equal(zip.chefTurn.quantityOffer.sightings[0].product, advertised.product);
    assert.match(zip.reply, /Store brand brown sugar/);
    assert.match(zip.reply, /\$2\.00/);
    assert.match(one.reply, /does not require two/);
    assert.match(one.reply, /one package of sugar/);
  });

  it('leaves eligibility unverified when no offer has a quantity rule', async () => {
    const { zip, one } = await resume([]);
    assert.equal(zip.chefTurn.quantityOffer.offer, null);
    assert.match(zip.reply, /couldn’t find a current/i);
    assert.match(one.reply, /couldn’t verify whether one/);
    assert.equal(one.chefTurn.lookupPurpose, 'coupon');
  });
});
