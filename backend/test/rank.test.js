import assert from 'assert';
import { completeness, rankRecipes } from '../rank.js';

const longStep = 'Cook over medium heat until the sauce thickens and a little oil shows on the surface.';

describe('recipe ranking', () => {
  it('prefers a complete recipe over a popular-looking short one', () => {
    const thin = {
      id: 'thin',
      title: 'Eru sketch',
      minutes: 10,
      servings: 2,
      ingredients: [{ name: 'Eru', amount: '1' }],
      steps: ['Cook.'],
      views: 10000,
    };
    const full = {
      id: 'full',
      title: 'Eru',
      minutes: 50,
      servings: 4,
      ingredients: [
        { name: 'Eru leaves', amount: '400' },
        { name: 'Waterleaf', amount: '300' },
        { name: 'Palm oil', amount: '5' },
        { name: 'Crayfish', amount: '3' },
        { name: 'Smoked fish', amount: '200' },
      ],
      steps: [longStep, longStep, longStep, longStep, longStep],
    };
    assert.ok(completeness(full) > completeness(thin));
    const ranked = rankRecipes([thin, full]);
    assert.equal(ranked.bestId, 'full');
    assert.equal(ranked.quickestId, 'thin');
  });

  it('groups recipes that list the same ingredients and keeps both', () => {
    const one = { id: 'a', title: 'Eru home', minutes: 40, servings: 4, ingredients: [{ name: 'Eru leaves', amount: '400' }, { name: 'Palm oil', amount: '4' }], steps: [longStep, longStep] };
    const two = { id: 'b', title: 'Eru weeknight', minutes: 35, servings: 4, ingredients: [{ name: 'Palm oil', amount: '3' }, { name: 'Eru leaves', amount: '350' }], steps: [longStep] };
    const ranked = rankRecipes([one, two]);
    assert.equal(ranked.groups.length, 1);
    assert.deepEqual(ranked.groups[0].ids.sort(), ['a', 'b']);
  });
});