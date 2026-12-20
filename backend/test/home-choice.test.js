import assert from 'node:assert/strict';
import { breakfastCountries, discoverDishes, kitchensFor, mealRowsForHour, rankKitchenDishes, rankMealDishes } from '../../shared/home-choice.js';

const dish = (id, cuisine, extra = {}) => ({ id, cuisine, image: '/photos/x.jpg', ...extra });

describe('home meal choice', () => {
  it('keeps American first and fills the five from saved kitchens, then Cameroon and the Caribbean', () => {
    assert.deepEqual(kitchensFor(['Italian', 'Cameroon', 'Indian', 'Mexican', 'Thai']), ['American', 'Italian', 'Cameroon', 'Indian', 'Mexican']);
    assert.deepEqual(kitchensFor([]), ['American', 'Cameroon', 'Caribbean']);
  });

  it('puts one dish from each cuisine first, with a saved kitchen and a pantry-ready dish ahead', () => {
    const ranked = rankMealDishes([
      dish('a1', 'American'),
      dish('a2', 'American'),
      dish('c1', 'Cameroon'),
      dish('t1', 'Thai'),
      dish('t2', 'Thai', { id: 't-ready' }),
    ], { preferred: ['Cameroon'], readyIds: ['t-ready'] });
    const ids = ranked.map((item) => item.id);
    assert.equal(ids[0], 'c1');
    assert.ok(ids.indexOf('t-ready') < ids.indexOf('t1'));
    assert.ok(ids.indexOf('a1') < ids.indexOf('a2'));
    assert.deepEqual(ids.filter((id) => ['c1', 'a1', 't-ready'].includes(id)), ['c1', 'a1', 't-ready']);
  });

  it('discovers pictured dishes outside the household kitchens', () => {
    const found = discoverDishes([
      dish('us', 'American'),
      dish('cm', 'Cameroon'),
      dish('plantain', 'Cameroonian'),
      dish('la', 'Louisianan', { country: 'United States' }),
      dish('ht', 'Haitian'),
      dish('th', 'Thai'),
      dish('th2', 'Thai'),
      dish('it', 'Italian', { image: '' }),
      dish('mx', 'Mexican'),
      dish('pie', 'American', { title: 'Apple Pie' }),
    ], ['American', 'Cameroon', 'Caribbean']);
    assert.deepEqual(found.map((item) => item.id), ['th', 'mx']);
  });

  it('leads a kitchen with plates from that kitchen, then other plates from the same country', () => {
    const ranked = rankKitchenDishes([
      dish('gumbo', 'Louisianan', { country: 'United States', title: 'Gumbo', minutes: 90 }),
      dish('ribs', 'American', { country: 'United States', title: 'Baby Back Ribs', minutes: 170 }),
      dish('pie', 'American', { country: 'United States', title: 'Apple Pie', minutes: 70 }),
      dish('salmon', 'American', { country: 'United States', title: 'Baked Salmon', minutes: 28 }),
    ], 'American');
    assert.deepEqual(ranked.map((item) => item.id), ['salmon', 'ribs', 'gumbo']);
  });

  it('puts the plate you can start first inside each cuisine', () => {
    const ranked = rankMealDishes([
      dish('slow', 'Thai', { minutes: 90 }),
      dish('fast', 'Thai', { minutes: 20 }),
      dish('cm', 'Cameroon', { minutes: 40 }),
    ], { preferred: ['Cameroon'] });
    assert.deepEqual(ranked.map((item) => item.id), ['cm', 'fast', 'slow']);
  });

  it('treats a Cameroonian plate as the Cameroon kitchen', () => {
    const ranked = rankMealDishes([
      dish('th', 'Thai', { minutes: 20 }),
      dish('cm', 'Cameroonian', { minutes: 40 }),
    ], { preferred: ['Cameroon'] });
    assert.equal(ranked[0].id, 'cm');
  });

  it('moves the plates the next day and keeps a pantry-ready plate in front', () => {
    const plates = [
      dish('thai-fast', 'Thai', { minutes: 20 }),
      dish('thai-slow', 'Thai', { minutes: 40 }),
      dish('mx', 'Mexican', { minutes: 25 }),
    ];
    const today = rankMealDishes(plates, { day: 0 }).map((item) => item.id);
    const tomorrow = rankMealDishes(plates, { day: 1 }).map((item) => item.id);
    assert.notDeepEqual(today, tomorrow);
    assert.deepEqual(rankMealDishes(plates, { day: 0 }).map((item) => item.id), today);
    const pinned = rankMealDishes(plates, { readyIds: ['thai-slow'], day: 4 });
    assert.equal(pinned[0].id, 'thai-slow');
    const found = discoverDishes(plates, [], 8, 1).map((item) => item.id);
    assert.deepEqual(found, ['mx', 'thai-fast']);
  });

  it('shows a few breakfasts per country and rotates the rest the next day', () => {
    const plates = [
      dish('pancakes', 'American', { country: 'United States', minutes: 25, ingredients: [{}], steps: ['Cook'] }),
      dish('toast', 'American', { country: 'United States', minutes: 15, ingredients: [{}], steps: ['Cook'] }),
      dish('casserole', 'American', { country: 'United States', minutes: 80, ingredients: [{}], steps: ['Cook'] }),
      dish('hash', 'American', { country: 'United States', minutes: 30, ingredients: [{}], steps: ['Cook'] }),
      dish('ful', 'Egypt', { country: 'Egypt', minutes: 20, ingredients: [{}], steps: ['Cook'] }),
      dish('puff', 'Cameroonian', { country: 'Cameroon', minutes: 95, ingredients: [{}], steps: ['Cook'] }),
      dish('oats', 'Global', { minutes: 12, ingredients: [{}], steps: ['Cook'] }),
    ];
    const today = breakfastCountries(plates, { day: 0, limit: 3 });
    assert.deepEqual(today.map((group) => group.name), ['United States', 'Cameroon', 'Egypt', 'Global']);
    assert.deepEqual(today[0].shown.map((item) => item.id), ['toast', 'pancakes', 'hash']);
    assert.equal(today[0].total, 4);
    const tomorrow = breakfastCountries(plates, { day: 1, limit: 3 });
    assert.deepEqual(tomorrow[0].shown.map((item) => item.id), ['pancakes', 'hash', 'casserole']);
    assert.deepEqual(tomorrow.find((group) => group.name === 'Egypt').shown.map((item) => item.id), ['ful']);
    assert.equal(today.find((group) => group.name === 'Global').kind, 'tradition');
  });

  it('keeps a pictured breakfast on the row and leaves plates with no picture for See all', () => {
    const cookable = { country: 'Nigeria', ingredients: [{}], steps: ['Cook'] };
    const plates = [
      dish('bf-ng-akara-ogi', 'Nigerian', cookable),
      ...['one', 'two', 'three', 'four'].map(id => dish(id, 'Nigerian', { ...cookable, image: '' })),
    ];
    for (let day = 0; day < 4; day += 1) {
      const [group] = breakfastCountries(plates, { day, limit: 3 });
      assert.deepEqual(group.shown.map((item) => item.id), ['bf-ng-akara-ogi']);
      assert.equal(group.total, plates.length);
    }
    const hidden = breakfastCountries([
      dish('congee', 'Chinese', { country: 'China', image: '', ingredients: [{}], steps: ['Cook'] }),
    ], { day: 0, limit: 3 });
    assert.deepEqual(hidden, []);
  });

  it('keeps breakfast on the page after the clock moves to lunch or dinner', () => {
    assert.deepEqual(mealRowsForHour(8).map((row) => row.meal), ['breakfast', 'lunch']);
    assert.deepEqual(mealRowsForHour(13).map((row) => row.meal), ['breakfast', 'lunch']);
    assert.deepEqual(mealRowsForHour(19).map((row) => row.meal), ['breakfast', 'dinner']);
  });
});
