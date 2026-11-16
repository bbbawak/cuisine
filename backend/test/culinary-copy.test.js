import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { dishDescription, hasGenericFiller, sourceName } from '../../shared/culinary-copy.js';
import { foodSafetyGuidance } from '../../shared/food-safety-guidance.js';
import { holidayRecipes } from '../holiday-recipes.js';
import { timingOf } from '../timing.js';

describe('culinary copy', () => {
  it('strips the shared holiday filler from a description', () => {
    const text = dishDescription({ description: 'Pecan Pie. One home version for this occasion. Not kitchen-tested, and not a claim that this is the only dish people serve.' });
    assert.equal(hasGenericFiller(text), false);
    assert.match(text, /Pecan Pie/);
    assert.doesNotMatch(text, /One home version/i);
  });

  it('names a source from its address', () => {
    assert.equal(sourceName('https://www.fda.gov/food/buy-store-serve-safe-food/safe-food-handling'), 'U.S. FDA');
  });

  it('writes pecan pie as a pie, with cooling in the total', () => {
    const pie = holidayRecipes.find((recipe) => recipe.id === 'hol-pecan-pie');
    assert.ok(pie);
    assert.match(pie.description, /pecans/i);
    assert.match(pie.description, /pastry|crust/i);
    assert.equal(hasGenericFiller(pie.description), false);
    assert.equal(pie.minutes, pie.prepMinutes + pie.cookMinutes + pie.waitMinutes);
    assert.ok(pie.waitMinutes >= 120);
    assert.match(pie.steps.join(' '), /wobble|set/i);
    assert.doesNotMatch(pie.steps.join(' '), /comes out clean of liquid/);
    assert.equal(timingOf(pie).timeNote || '', '');
    assert.equal(pie.image, '/photos/dish-pecan-pie.png');
    assert.match(pie.storageGuidance.join(' '), /Refrigerate/);
    assert.doesNotMatch(pie.storageGuidance.join(' '), /165°F/);
  });

  it('does not put the leftover reheat card on a recipe that already has storage', () => {
    const pie = holidayRecipes.find((recipe) => recipe.id === 'hol-pecan-pie');
    const cards = foodSafetyGuidance(pie);
    assert.equal(cards.some((card) => /165/.test(card.body)), false);
  });

  it('keeps poultry temperature guidance for a roast without its own storage line', () => {
    const cards = foodSafetyGuidance({
      title: 'Roast chicken',
      ingredients: [{ name: 'Chicken' }],
      steps: ['Roast the chicken until done.'],
    });
    assert.match(cards.map((card) => card.body).join(' '), /165°F/);
  });
});
