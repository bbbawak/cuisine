import assert from 'node:assert/strict';
import {
  applyPlanSubstitution,
  describePantryAgainstPlan,
  improviseCookingPlan,
  parseHaveFoods,
  recommendLine,
  scalePlanServings,
} from '../../shared/chef-session.js';

describe('Chef session cooking plans', () => {
  it('improvises skillet chicken + rice with no oven without catalog', () => {
    const plan = improviseCookingPlan({
      foods: ['chicken', 'cooked rice'],
      constraints: { noOven: true, minutes: 30, meal: 'dinner' },
      catalogRecipes: [],
    });
    assert.match(plan.title, /chicken/i);
    assert.equal(plan.source, 'conversation');
    assert.ok(plan.steps.length >= 3);
    assert.ok(plan.ingredients.some((item) => /chicken/i.test(item.name)));
    assert.doesNotMatch(recommendLine(plan), /catalog dump|on the shelf/i);
  });

  it('keeps no-oven when revising quicker', () => {
    const first = improviseCookingPlan({
      foods: ['chicken', 'cooked rice'],
      constraints: { noOven: true, minutes: 40 },
      catalogRecipes: [],
    });
    const quicker = improviseCookingPlan({
      foods: first.foods,
      constraints: { ...first.constraints, minutes: 25, mood: 'quick', noOven: true },
      catalogRecipes: [],
    });
    assert.equal(quicker.noOven, true);
    assert.ok((quicker.minutes || 99) <= 40);
  });

  it('scales servings and substitutes thighs', () => {
    const plan = improviseCookingPlan({ foods: ['chicken'], constraints: { noOven: true }, catalogRecipes: [] });
    const forFour = scalePlanServings(plan, 4);
    assert.equal(forFour.servings, 4);
    const thighs = applyPlanSubstitution(forFour, { from: 'chicken', to: 'chicken thighs' });
    assert.ok(thighs.ingredients.some((item) => /thighs/i.test(item.name)));
  });

  it('reads foods from I have… lines', () => {
    assert.deepEqual(
      parseHaveFoods('You pick. I have chicken and cooked rice, no oven.').slice(0, 2),
      ['chicken', 'cooked rice'],
    );
  });

  it('does not invent a skillet supper named after Chloe', () => {
    const plan = improviseCookingPlan({ foods: ['Chlo'], constraints: { meal: 'dinner' }, catalogRecipes: [] });
    assert.doesNotMatch(plan.title, /chlo/i);
    assert.doesNotMatch(recommendLine(plan), /Chlo skillet/i);
    assert.equal(plan.foods.some((food) => /chlo/i.test(food)), false);
  });

  it('describes an empty pantry clearly', () => {
    const plan = improviseCookingPlan({ foods: ['chicken'], constraints: {}, catalogRecipes: [] });
    const { line } = describePantryAgainstPlan(plan, []);
    assert.match(line, /still need|check quantity|covered|for 2 servings/i);
  });
});
