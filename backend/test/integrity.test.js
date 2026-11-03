import assert from 'assert';
import { recipes } from '../data.js';
import { auditRecipes } from '../integrity.js';

describe('recipe integrity', () => {
  it('keeps every catalog recipe followable and free of invented nutrition', () => {
    const report = auditRecipes(recipes);
    assert.deepEqual(report.incomplete, []);
    assert.equal(report.publishable.length, recipes.length);
    assert.equal(recipes.some((recipe) => recipe.nutrition), false);
  });
});