import assert from 'assert';
import { hasIngredients, planMeals } from '../planner.js';

const kitchen = [
  { id: 'empty', title: 'Mystery', cuisine: 'Nigeria', minutes: 20, difficulty: 'Easy', ingredients: [] },
  { id: 'jollof', title: 'Jollof Rice', cuisine: 'Nigeria', minutes: 50, difficulty: 'Medium', tags: ['rice'], ingredients: [{ name: 'Rice', amount: '2' }, { name: 'Tomato', amount: '3' }] },
  { id: 'waakye', title: 'Waakye', cuisine: 'Ghana', minutes: 40, difficulty: 'Easy', tags: ['quick'], ingredients: [{ name: 'Rice', amount: '2' }, { name: 'Beans', amount: '1' }] },
  { id: 'tacos', title: 'Black Bean Tacos', cuisine: 'Mexican', minutes: 25, difficulty: 'Easy', tags: ['quick'], ingredients: [{ name: 'Beans', amount: '2' }, { name: 'Onion', amount: '1' }] },
  { id: 'aglio', title: 'Spaghetti Aglio e Olio', cuisine: 'Italian', minutes: 25, difficulty: 'Easy', tags: ['quick'], ingredients: [{ name: 'Spaghetti', amount: '400' }, { name: 'Garlic', amount: '4' }] },
  { id: 'miso', title: 'Miso Soup', cuisine: 'Japanese', minutes: 15, difficulty: 'Easy', tags: ['quick'], ingredients: [{ name: 'Miso', amount: '2' }, { name: 'Tofu', amount: '150' }] },
];

describe('meal plan', () => {
  it('skips a dish with no ingredients and follows the preference', () => {
    assert.equal(hasIngredients(kitchen[0]), false);
    const plan = planMeals(kitchen, { goals: 'Balanced dinners', days: '3', preferences: 'West African and weeknight-easy' });
    assert.deepEqual(plan.days.map((item) => item.id), ['waakye', 'jollof', 'tacos']);
    assert.equal(plan.days.some((item) => item.id === 'empty'), false);
    assert.equal(new Set(plan.days.map((item) => item.cuisine)).size, 3);
    assert.ok(plan.days[0].ingredients.length >= 2);
    assert.match(plan.days[0].why, /West African|shorter/);
  });

  it('leaves out a food the cook said not to use', () => {
    const plan = planMeals(kitchen, { goals: 'Balanced dinners', days: '3', preferences: 'West African', notes: 'No beans.' });
    assert.equal(plan.days.some((item) => item.id === 'waakye' || item.id === 'tacos'), false);
    assert.match(plan.note, /beans/);
  });

  it('treats an open week as a spread of cuisines', () => {
    const plan = planMeals(kitchen, { goals: 'Balanced dinners', days: '3', preferences: '' });
    assert.equal(plan.days.length, 3);
    assert.equal(new Set(plan.days.map((item) => item.cuisine)).size, 3);
    assert.match(plan.note, /not one kitchen/);
    assert.doesNotMatch(plan.note, /Nothing in the kitchen matched/);
  });

  it('keeps the meal that was named as the first dinner', () => {
    const plan = planMeals([
      { id: 'curry', title: 'Green Curry', cuisine: 'Thai', minutes: 35, difficulty: 'Medium', ingredients: [{ name: 'Coconut milk', amount: '400' }, { name: 'Spinach', amount: '100' }] },
      { id: 'padthai', title: 'Pad Thai', cuisine: 'Thai', minutes: 30, difficulty: 'Medium', ingredients: [{ name: 'Rice noodles', amount: '200' }, { name: 'Egg', amount: '2' }] },
      { id: 'eru', title: 'Eru', cuisine: 'Cameroon', minutes: 50, difficulty: 'Medium', ingredients: [{ name: 'Eru leaves', amount: '400' }, { name: 'Palm oil', amount: '5' }] },
      { id: 'tacos', title: 'Black Bean Tacos', cuisine: 'Mexican', minutes: 25, difficulty: 'Easy', ingredients: [{ name: 'Beans', amount: '2' }, { name: 'Onion', amount: '1' }] },
    ], { days: '3', preferences: 'eru' });
    assert.equal(plan.days[0].id, 'eru');
    assert.match(plan.days[0].why, /meal you named/);
    assert.match(plan.note, /Eru is the meal you named/);
    const thai = planMeals([
      { id: 'curry', title: 'Green Curry', cuisine: 'Thai', minutes: 35, difficulty: 'Medium', ingredients: [{ name: 'Coconut milk', amount: '400' }, { name: 'Spinach', amount: '100' }] },
      { id: 'padthai', title: 'Pad Thai', cuisine: 'Thai', minutes: 30, difficulty: 'Medium', ingredients: [{ name: 'Rice noodles', amount: '200' }, { name: 'Egg', amount: '2' }] },
      { id: 'tacos', title: 'Black Bean Tacos', cuisine: 'Mexican', minutes: 25, difficulty: 'Easy', ingredients: [{ name: 'Beans', amount: '2' }, { name: 'Onion', amount: '1' }] },
    ], { days: '3', preferences: 'pad thai' });
    assert.equal(thai.days[0].id, 'padthai');
  });

  it('still fills the days when the preference matches nothing', () => {
    const plan = planMeals(kitchen, { goals: 'Balanced dinners', days: '3', preferences: 'Icelandic fermented shark' });
    assert.equal(plan.days.length, 3);
    assert.match(plan.note, /did not match|Nothing in the kitchen matched/);
  });
});
