import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { recipes } from '../data.js';
import { STARTER_COLLECTION } from '../../shared/starter-collection.js';
import { REFERENCE_PLATES } from '../../shared/reference-plates.js';

describe('50-recipe starter collection', () => {
  it('has 50 unique saved recipes with ingredients, steps, and a real total time', () => {
    assert.equal(STARTER_COLLECTION.length, 50);
    assert.equal(new Set(STARTER_COLLECTION.map((item) => item.id)).size, 50);
    for (const item of STARTER_COLLECTION) {
      const recipe = recipes.find((entry) => entry.id === item.id);
      assert.ok(recipe, item.id);
      assert.ok(recipe.ingredients.length >= 2, recipe.title);
      assert.ok(recipe.steps.length >= 2, recipe.title);
      assert.equal(recipe.minutes, recipe.prepMinutes + recipe.cookMinutes + (recipe.waitMinutes || 0), recipe.title);
    }
  });
  it('keeps the six reference plates on the matching recipes', () => {
    for (const [id, plate] of Object.entries(REFERENCE_PLATES)) {
      assert.equal(String(plate.image).startsWith('/photos/'), true, plate.image);
      assert.equal(fs.existsSync(fileURLToPath(new URL(`../../web${plate.image}`, import.meta.url))), true, plate.image);
      assert.ok(STARTER_COLLECTION.some((item) => item.id === id), id);
    }
  });
});
