import assert from 'node:assert/strict';
import { combineIngredients, mealPairing, mealTiming } from '../../shared/meal-pairing.js';
import { mealRecipeFor } from '../../shared/meal-recipes.js';

describe('meal pairings', () => {
  it('reads soup and grilled cheese as tomato soup plus a sandwich', () => {
    const meal = mealPairing('Soup and grilled cheese recipes');
    assert.equal(meal.title, 'Tomato soup and grilled cheese');
    assert.deepEqual(meal.dishes.map((dish) => dish.q), ['Tomato soup', 'Grilled cheese']);
  });
  it('keeps a single dish that happens to contain and', () => {
    assert.equal(mealPairing('mac and cheese'), null);
    assert.equal(mealPairing('jollof'), null);
    assert.equal(mealPairing('tomato and rice'), null);
    assert.equal(mealPairing('chicken and rice under 30 minutes'), null);
    assert.equal(mealPairing('chicken and rice under 30mins'), null);
    assert.deepEqual(mealPairing('tomato soup and grilled cheese under 30 minutes')?.dishes.map((dish) => dish.q), ['Tomato soup', 'Grilled cheese']);
    assert.equal(mealPairing('something with tomato and rice'), null);
    assert.equal(mealPairing('vegetarian dinner with beans, no peanuts, and no oven'), null);
  });
  it('adds matching amounts and leaves different units alone', () => {
    const rows = combineIngredients([
      { title: 'Soup', ingredients: [{ name: 'Butter', amount: '1', unit: 'tbsp' }, { name: 'Onion', amount: '1', unit: 'pcs' }] },
      { title: 'Sandwich', ingredients: [{ name: 'Butter', amount: '1', unit: 'tbsp' }, { name: 'Butter', amount: '10', unit: 'g' }] },
    ]);
    const spoons = rows.find((row) => row.name === 'Butter' && row.unit === 'tbsp');
    assert.equal(spoons.amount, 2);
    assert.equal(rows.filter((row) => row.name === 'Butter').length, 2);
  });
  it('reuses the saved tomato soup and grilled cheese amounts', () => {
    const soup = mealRecipeFor('Tomato soup');
    const sandwich = mealRecipeFor('Grilled cheese');
    assert.equal(soup.id, 'tomato-soup');
    assert.equal(soup.servings, 4);
    assert.equal(soup.minutes, 40);
    assert.equal(soup.prepMinutes, 10);
    assert.equal(soup.cookMinutes, 30);
    assert.equal(soup.ingredients.find((item) => item.name === 'heavy cream').amount, '100');
    assert.equal(sandwich.id, 'grilled-cheese');
    assert.equal(sandwich.minutes, 32);
    assert.equal(sandwich.cookMinutes, 22);
    assert.equal(sandwich.servings, 4);
    assert.ok(soup.steps.length >= 5);
    assert.ok(sandwich.steps.every((step) => step.length > 40));
    assert.ok(soup.ingredients.every((item) => item.amount && item.unit));
    const pepper = combineIngredients([soup, sandwich]).find((row) => row.name === 'ground black pepper');
    assert.equal(pepper.amount, 0.5);
    assert.equal(mealRecipeFor('Tomato soup (vegan)'), null);
  });
  it('uses the longer recipe when the dishes overlap, and the sum when they do not', () => {
    const timing = mealTiming([{ minutes: 35 }, { minutes: 15 }]);
    assert.equal(timing.together, 35);
    assert.equal(timing.oneAfterAnother, 50);
  });
});
