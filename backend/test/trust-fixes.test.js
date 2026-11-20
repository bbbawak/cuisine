import fs from 'node:fs';
import assert from 'node:assert/strict';
import { recipes } from '../data.js';
import { replaceInferredFilters } from '../catalog-search.js';
import { cuisineName } from '../matching.js';
import { stepCues } from '../../shared/cook-cues.js';
import { stepMentions } from '../../shared/step-text.js';
import { pantryReadiness } from '../../shared/pantry-match.js';

describe('one recipe record', () => {
  it('keeps Pad Thai timing, image, sweetener, and tamarind form on the bundled recipe', () => {
    const recipe = recipes.find((item) => item.id === 'padthai');
    assert.equal(recipe.minutes, 47);
    assert.equal(recipe.image, '/photos/editorial-padthai.jpg');
    assert.ok(fs.existsSync(new URL('../../web/photos/editorial-padthai.jpg', import.meta.url)), 'the Pad Thai photo file exists');
    assert.ok(recipe.ingredients.some((item) => item.name === 'Palm sugar' && item.amount === '1'));
    assert.ok(recipe.ingredients.some((item) => /tamarind paste/i.test(item.name) && item.amount === '2'));
    assert.match(recipe.steps.join(' '), /1 tbsp palm sugar/);
    assert.match(recipe.steps.join(' '), /2 tbsp Thai cooking tamarind paste/);
  });
  it('names the two-ingredient shakshuka as that variation', () => {
    const recipe = recipes.find((item) => item.id === 'shakshuka');
    assert.match(recipe.title, /inspired by shakshuka/i);
    assert.equal(recipe.ingredients.length, 2);
    assert.match(recipe.steps[0], /4 tomatoes/);
  });
});

describe('search intent', () => {
  it('replaces breakfast inferred from the previous query', () => {
    const next = replaceInferredFilters({ meal: 'breakfast', time: '30' }, 'chicken rice under 30 minutes', {});
    assert.equal(next.meal, '');
    assert.equal(next.time, '30');
  });
  it('keeps a meal the cook pinned', () => {
    const next = replaceInferredFilters({ meal: 'breakfast', time: '30' }, 'chicken rice', { meal: true, time: true });
    assert.equal(next.meal, 'breakfast');
    assert.equal(next.time, '30');
  });
});

describe('cooking steps', () => {
  it('gives Tom Yum a quantity and a separate timer for each timed phase', () => {
    const recipe = recipes.find((item) => item.id === 'tomyum');
    const stock = recipe.steps.find((step) => /chicken (?:stock|broth)/.test(step));
    const vegetables = recipe.steps.find((step) => /mushrooms/.test(step) && /Simmer 4 minutes/.test(step));
    const shrimp = recipe.steps.find((step) => /shrimp/.test(step) && /2 to 3 minutes/.test(step));
    assert.ok(stepMentions(stock, recipe.ingredients).some((item) => item.value === 1000));
    assert.equal(stepCues(vegetables)[0].minutes, 4);
    assert.equal(stepCues(shrimp)[0].minutes, 3);
    assert.notEqual(vegetables, shrimp);
  });
});

describe('shared labels', () => {
  it('groups the country and the adjective under one cuisine name', () => {
    assert.equal(cuisineName('Cameroon'), 'Cameroon');
    assert.equal(cuisineName('Cameroonian'), 'Cameroon');
    assert.equal(cuisineName('Nigeria'), 'Nigeria');
    assert.equal(cuisineName('Nigerian'), 'Nigeria');
  });
  it('says what is present, missing, and unchecked', () => {
    const recipe = recipes.find((item) => item.id === 'shakshuka');
    const review = pantryReadiness(recipe, [{ name: 'Eggs', amount: '', unit: 'pcs' }], { servings: 2 });
    assert.match(review.label, /Add Tomato/);
    assert.match(review.label, /Check that you have 4 Eggs for 2 servings/);
  });
});
