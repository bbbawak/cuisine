import assert from 'assert';
import { ingredientRecord } from '../foods.js';

describe('food records', () => {
  it('links a plain tomato to the USDA raw tomato and keeps tomato paste separate', () => {
    const tomato = ingredientRecord('Tomato');
    assert.equal(tomato.fdcId, 170457);
    assert.match(tomato.description, /Tomatoes, red, ripe, raw/);
    assert.equal(tomato.per100g.calories, 18);
    assert.equal(ingredientRecord('Tomato paste'), null);
  });

  it('uses the same egg record for the plural and leaves egusi, oil, and chicken unlinked', () => {
    assert.equal(ingredientRecord('Eggs').fdcId, ingredientRecord('Egg').fdcId);
    assert.equal(ingredientRecord('Ground egusi seeds'), null);
    assert.equal(ingredientRecord('Oil'), null);
    assert.equal(ingredientRecord('Chicken'), null);
  });
});