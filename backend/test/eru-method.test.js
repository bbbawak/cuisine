import assert from 'node:assert/strict';
import { recipes } from '../data.js';
import { stepMinutes, timingOf } from '../timing.js';
import { dishRecords } from '../../shared/world.js';

describe('Eru home method', () => {
  const eru = recipes.find((recipe) => recipe.id === 'eru');

  it('names one Southwest Cameroon pot instead of a single traditional standard', () => {
    assert.ok(eru);
    assert.equal(eru.author, '');
    assert.match(eru.originNote, /not a single (?:traditional )?standard|not every regional pot/i);
    assert.match(eru.originNote, /Okok/);
    assert.equal(eru.tags.includes('okok'), false);
    const dish = dishRecords().find((item) => item.name === 'Eru');
    assert.deepEqual(dish.aliases, []);
  });

  it('cooks waterleaf before eru and adds palm oil after the greens', () => {
    const text = eru.steps.join('\n');
    const waterleaf = text.indexOf('chopped waterleaf');
    const leaves = text.indexOf('Stir in the eru');
    const oil = text.indexOf('Pour in the palm oil');
    assert.ok(waterleaf >= 0 && waterleaf < leaves && leaves < oil);
    assert.equal(eru.ingredients.some((item) => item.name === 'Stock'), false);
    const onion = eru.ingredients.find((item) => item.name === 'Onion');
    assert.equal(onion.optional, true);
    assert.equal(eru.ingredients.some((item) => item.name === 'Salt'), true);
    assert.match(text, /bones/);
    assert.match(text, /dried/);
    assert.match(text, /water fufu or garri/i);
    assert.match(text, /Taste and add salt/);
  });

  it('keeps the cook time equal to the timed steps', () => {
    const named = eru.steps.map(stepMinutes).filter(Boolean);
    assert.deepEqual(named, [8, 15, 12]);
    assert.equal(named.reduce((sum, value) => sum + value, 0), eru.cookMinutes);
    assert.equal(eru.prepMinutes + eru.cookMinutes + eru.waitMinutes, eru.minutes);
    const timed = timingOf(eru);
    assert.equal(timed.minutes, 55);
    assert.equal(timed.cookMinutes, 35);
    assert.match(eru.timeNote, /Dried eru/);
    assert.equal(eru.guidance.some((tip) => /acid/i.test(tip.body)), false);
  });
});
