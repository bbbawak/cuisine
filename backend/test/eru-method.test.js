import assert from 'node:assert/strict';
import { recipes } from '../data.js';
import { stepMinutes, timingOf } from '../timing.js';
import { dishRecords } from '../../shared/world.js';

describe('Eru home method', () => {
  const eru = recipes.find((recipe) => recipe.id === 'eru');

  it('names one Southwest Cameroon pot instead of a single traditional standard', () => {
    assert.ok(eru);
    assert.equal(eru.author, '');
    assert.match(eru.originNote, /Manyu in Southwest Cameroon/);
    assert.match(eru.originNote, /separate preparation/);
    assert.ok(eru.originSources.includes('https://www.maggi.cm/sites/default/files/2022-03/Recipe%2020%20CAM.pdf'));
    assert.equal(eru.tags.includes('okok'), false);
    const dish = dishRecords().find((item) => item.name === 'Eru');
    assert.deepEqual(dish.aliases, []);
  });

  it('uses the sequence in the six-serving MAGGI Cameroon source', () => {
    assert.equal(eru.servings, 6);
    assert.match(eru.steps[1], /beef and kanda.*simmer/i);
    assert.match(eru.steps[2], /eru leaves and waterleaf.*20 minutes/i);
    assert.match(eru.steps[3], /palm oil, smoked fish, dried crayfish.*15 to 20 minutes/i);
    assert.equal(eru.ingredients.some(item => /stock|broth/i.test(item.name)), false);
    assert.match(eru.steps[0], /debone.*fish/i);
  });

  it('includes the initial meat cooking time in the total', () => {
    assert.deepEqual(eru.steps.map(stepMinutes).filter(Boolean), [20, 20]);
    assert.equal(eru.cookMinutes, 90);
    assert.equal(timingOf(eru).minutes, eru.prepMinutes + 90);
    assert.match(eru.timeNote, /kanda and beef soften/i);
  });
});
