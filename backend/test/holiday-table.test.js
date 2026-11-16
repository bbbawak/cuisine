import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { holidayRecipes } from '../holiday-recipes.js';
import { timingIssues } from '../timing.js';
import { occasionMenuIds } from '../../shared/occasion-menus.js';

const ids = [
  'hol-roast-turkey',
  'hol-baked-macaroni',
  'hol-pumpkin-pie',
  'hol-glazed-ham',
  'hol-gingerbread-cookies',
  'hol-hoppin-john',
  'hol-deviled-eggs',
  'hol-grilled-bbq-chicken',
];

describe('holiday table', () => {
  it('loads the eight detailed recipes once each, with times that match the steps', () => {
    for (const id of ids) {
      const matches = holidayRecipes.filter((recipe) => recipe.id === id);
      assert.equal(matches.length, 1, id);
      const recipe = matches[0];
      assert.ok(recipe.ingredients.length >= 6, recipe.title);
      assert.ok(recipe.steps.length >= 4, recipe.title);
      assert.equal(recipe.minutes, recipe.prepMinutes + recipe.cookMinutes + recipe.waitMinutes);
      assert.deepEqual(timingIssues(recipe), [], recipe.title);
      assert.equal(recipe.aiAssisted, true);
      assert.notEqual(recipe.verification, 'kitchen-tested');
      assert.match(recipe.steps.join(' '), /about|until|when/i);
    }
  });

  it('links one macaroni recipe to Thanksgiving and Christmas', () => {
    assert.ok(occasionMenuIds('Thanksgiving').includes('hol-baked-macaroni'));
    assert.ok(occasionMenuIds('Christmas').includes('hol-baked-macaroni'));
    assert.equal(holidayRecipes.filter((recipe) => recipe.id === 'hol-baked-macaroni').length, 1);
  });

  it('keeps the new year pot and the grill on their own occasions', () => {
    for (const id of ['hol-hoppin-john', 'hol-collard-greens', 'hol-cornbread']) assert.ok(occasionMenuIds("New Year's").includes(id), id);
    assert.ok(occasionMenuIds('Fourth of July').includes('hol-grilled-bbq-chicken'));
    assert.ok(occasionMenuIds('Diwali').includes('hol-gulab-jamun'));
  });
});
