import assert from 'node:assert/strict';
import { previewDishes } from '../../shared/dish-preview.js';

const names = (q) => previewDishes(q, 8);

describe('curated dish preview', () => {
  it('keeps independent known dish names available when the curated catalog is empty',()=>{assert.ok(names('butternut squ').suggestions.some(item=>/butternut squash soup/i.test(item.label)));});
  it('corrects jellof rice to Jollof and keeps Thieboudienne related', () => {
    const found = names('jellof rice');
    assert.equal(found.suggestions[0].label, 'Jollof rice');
    assert.equal(found.suggestions[0].recipeId, 'jollof');
    assert.ok(found.suggestions[0].cuisines.includes('Nigeria'));
    assert.ok(found.suggestions[0].cuisines.includes('Ghana'));
    assert.deepEqual(found.related.map((item) => item.label), ['Thieboudienne']);
    assert.equal(found.corrected, 'Jollof rice');
  });
  it('recognizes jolof, jollof, egusi, eru and ndole', () => {
    assert.equal(names('jolof').suggestions[0].recipeId, 'jollof');
    assert.equal(names('jollof').corrected, '');
    assert.equal(names('egusi').suggestions[0].recipeId, 'egusi');
    assert.equal(names('eru').suggestions.length, 1);
    assert.equal(names('eru').suggestions[0].label, 'Eru');
    assert.equal(names('ndole').suggestions[0].recipeId, 'ndole');
  });
  it('spreads chicken and rice across cuisines that are actually recorded', () => {
    const chicken = names('chicken').suggestions;
    assert.ok(chicken.some((item) => item.label === 'Jerk chicken'));
    assert.ok(chicken.some((item) => item.label === 'Poulet DG'));
    assert.ok(chicken.some((item) => item.label === 'Chicken tagine'));
    assert.ok(new Set(chicken.flatMap((item) => item.cuisines)).size >= 4);
    const rice = names('rice').suggestions;
    assert.ok(rice.some((item) => item.recipeId === 'jollof'));
    assert.ok(rice.some((item) => item.label === 'Paella'));
    assert.ok(rice.some((item) => item.label === 'Biryani'));
    assert.ok(rice.some((item) => item.label === 'Nasi goreng'));
  });
  it('does not invent a breakfast tag or a fried-rice dish', () => {
    const breakfast = names('Nigerian breakfast');
    assert.match(breakfast.mealNote, /breakfast/);
    assert.ok(breakfast.suggestions.every((item) => item.cuisines.includes('Nigeria')));
    assert.equal(names('fried rice').total, 0);
    assert.equal(names('').total, 0);
  });
  it('lists Cameroon dishes and soups from more than one region', () => {
    assert.ok(names('Cameroon').suggestions.some((item) => item.label === 'Eru'));
    const soups = names('soup').suggestions;
    assert.ok(new Set(soups.map((item) => item.cuisines[0])).size >= 4);
  });
});
