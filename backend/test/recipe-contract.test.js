import assert from 'node:assert/strict';
import { recipes } from '../data.js';
import { validateCatalog, validateRecipe } from '../../shared/recipe-contract.js';
import { fahrenheit, normalizeRecipe, withFahrenheit } from '../../shared/recipe-normalize.js';
import { recipeForServings } from '../../shared/pantry-match.js';
import { stepMinutes } from '../timing.js';

describe('recipe contract', () => {
  it('every published recipe passes every mechanical check', () => {
    const catalog = validateCatalog(recipes);
    const failing = catalog.rows.filter((row) => row.failed.length).map((row) => `${row.id}: ${row.failed.map((item) => `${item.id} (${item.detail})`).join('; ')}`);
    assert.deepEqual(failing, [], `Recipes that break the contract:\n${failing.join('\n')}`);
    assert.equal(catalog.total, recipes.length);
  });

  it('never calls a recipe kitchen-tested without a documented test', () => {
    for (const row of validateCatalog(recipes).rows) assert.notEqual(row.verification, 'kitchen-tested', row.id);
    const claimed = validateRecipe({ ...recipes[0], verificationStatus: 'kitchen-tested' });
    assert.ok(claimed.failed.some((item) => item.id === 'provenance'));
  });

  it('catches the problems it is meant to catch', () => {
    const base = recipes.find((recipe) => recipe.id === 'hol-stuffed-acorn-squash');
    const ids = (recipe) => validateRecipe(recipe).failed.map((item) => item.id);
    assert.ok(ids({ ...base, steps: ['Heat the oven to 200°C. Bake 25 minutes until soft.'] }).includes('temperature-units'));
    assert.ok(ids({ ...base, equipment: ['Skillet'] }).includes('equipment'));
    assert.ok(ids({ ...base, description: 'A delicious dish.' }).includes('specific-description'));
    assert.ok(ids({ ...base, minutes: 200 }).includes('total-time'));
    const chicken = { ...base, ingredients: [{ name: 'Chicken thighs', amount: '500', unit: 'g' }, ...base.ingredients], steps: ['Fry the chicken thighs for 10 minutes.', ...base.steps.slice(1)] };
    assert.ok(ids({ ...chicken, steps: ['Fry the chicken thighs for 10 minutes.'] }).includes('meat-doneness'));
  });
});

describe('recipe normalizer', () => {
  it('adds Fahrenheit beside Celsius with standard oven and safety values, once', () => {
    assert.equal(fahrenheit(200), 400);
    assert.equal(fahrenheit(175), 350);
    assert.equal(fahrenheit(74), 165);
    assert.equal(fahrenheit(63), 145);
    assert.equal(withFahrenheit('Heat the oven to 220°C.'), 'Heat the oven to 220°C / 425°F.');
    assert.equal(withFahrenheit('Bake at 180°C / 350°F.'), 'Bake at 180°C / 350°F.');
    assert.equal(withFahrenheit('It reads 74 °C (165 °F).'), 'It reads 74 °C (165 °F).');
  });
  it('lists equipment the steps already use and leaves other recipes untouched', () => {
    const recipe = { steps: ['Blend the tomatoes.', 'Heat the oven and bake for 20 minutes.'], equipment: ['Pot'] };
    assert.deepEqual([...normalizeRecipe(recipe).equipment].sort(), ['Blender', 'Oven', 'Pot']);
    const plain = { steps: ['Toss the leaves with the roasted peanuts.'], equipment: ['Bowl'] };
    assert.deepEqual(normalizeRecipe(plain).equipment, ['Bowl']);
  });
});

describe('Stuffed Acorn Squash', () => {
  const squash = recipes.find((recipe) => recipe.id === 'hol-stuffed-acorn-squash');

  it('has timing that matches its steps, with the filling made during the first bake', () => {
    assert.equal(squash.prepMinutes, 20);
    assert.equal(squash.cookMinutes, 40);
    assert.equal(squash.minutes, 60);
    const ovenMinutes = stepMinutes(squash.steps[0]) + stepMinutes(squash.steps[2]);
    assert.equal(ovenMinutes, squash.cookMinutes, 'the two bakes are the cook time');
    assert.match(squash.steps[1], /^While the squash bakes/);
    assert.match(squash.steps[0], /only part-cooks/);
    assert.match(squash.steps[2], /no resistance/);
    assert.match(squash.description, /One stuffed half is one serving/);
  });

  it('scales to 1, 2, 4 and 12 servings with one half per person', () => {
    for (const servings of [1, 2, 4, 12]) {
      const scaled = recipeForServings(squash, servings);
      const amount = (name) => Number(scaled.ingredients.find((item) => item.name === name).amount);
      assert.equal(amount('Acorn squash') * 2, servings, `${servings} servings need ${servings} halves`);
      assert.equal(amount('Cooked rice'), 75 * servings);
      assert.equal(amount('Mushroom'), 50 * servings);
      assert.match(scaled.steps[0], /200°C \/ 400°F/);
      assert.equal(stepMinutes(scaled.steps[0]), 25);
      assert.equal(scaled.minutes, 60);
      assert.ok(scaled.ingredients.every((item) => Number(item.amount) > 0));
    }
  });
});
