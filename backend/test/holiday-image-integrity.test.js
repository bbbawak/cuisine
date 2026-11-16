import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {describe, it} from 'node:test';
import {holidayRecipes} from '../holiday-recipes.js';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
describe('shipped holiday/season assets', () => {
  it('each listed recipe has a distinct ID and a readable local photograph/illustration asset', () => {
    assert.equal(new Set(holidayRecipes.map(r => r.id)).size, holidayRecipes.length);
    for (const r of holidayRecipes) {
      // A dish with no reviewed picture yet shows none: no guessed path, no borrowed photo, no AI label.
      if (r.photo === 'none') { assert.equal(r.image, '', r.id); assert.equal(r.imageLabel, '', r.id); continue; }
      assert.match(r.image, /^\/photos\/[a-z\d._-]+\.(?:jpg|png|webp)$/i, r.id);
      assert.ok(fs.existsSync(path.join(root, 'web', r.image.slice(1))), `${r.id}: photo missing`);
      assert.match(r.imageLabel, /AI-generated illustration/, r.id);
    }
  });
  it('holiday drinks, sweets and sides do not default to lunch/dinner', () => {
    const drinksAndDesserts = holidayRecipes.filter(r => ['drink', 'dessert'].includes(r.course));
    assert.ok(drinksAndDesserts.length > 20);
    for (const r of drinksAndDesserts) assert.ok(!r.meals.includes('dinner') && !r.meals.includes('lunch'), `${r.id} incorrectly classed as meal`);
    for (const id of ['hol-charoset', 'hol-stuffed-dates']) {
      const dish = holidayRecipes.find(r => r.id === id);
      assert.ok(dish, `Missing ${id}`);
      assert.ok(!dish.meals.includes('lunch'), `${id} incorrectly classed as lunch`);
    }
  });
});
