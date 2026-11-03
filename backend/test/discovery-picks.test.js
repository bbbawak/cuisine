import assert from 'node:assert/strict';
import { discoveryPicks } from '../../shared/discovery-picks.js';

const recipes = [
  ...Array.from({ length: 20 }, (_, index) => ({ id: `many-${index}`, cuisine: 'Kitchen A', image: 'photo.jpg' })),
  ...['B', 'C', 'D', 'E', 'F'].map((name) => ({ id: name, cuisine: `Kitchen ${name}`, image: '' })),
];

describe('inclusive discovery defaults', () => {
  it('does not let the largest cuisine group dominate the starting selection', () => {
    const picks = discoveryPicks(recipes, { limit: 4, seed: 'today' });
    assert.equal(picks.length, 4);
    assert.equal(new Set(picks.map((recipe) => recipe.cuisine)).size, 4);
  });
  it('is independent of catalog ordering and photo availability', () => {
    const ids = (items) => discoveryPicks(items, { limit: 4, seed: 'today' }).map((item) => item.id);
    assert.deepEqual(ids(recipes), ids([...recipes].reverse()));
    assert.deepEqual(ids(recipes), ids(recipes.map((item) => ({ ...item, image: item.image ? '' : 'photo.jpg' }))));
  });
  it('rotates across all available cuisines instead of keeping a fixed regional shortlist', () => {
    const cuisines = new Set(Array.from({ length: 100 }, (_, day) => discoveryPicks(recipes, { limit: 1, seed: `day-${day}` })[0].cuisine));
    assert.equal(cuisines.size, 6);
  });
  it('keeps small views bounded and avoids duplicate records', () => {
    const picks = discoveryPicks([...recipes, recipes[0]], { limit: 100, seed: 'today' });
    assert.equal(picks.length, recipes.length);
    assert.equal(new Set(picks.map((item) => item.id)).size, picks.length);
    assert.deepEqual(discoveryPicks([], { limit: 4 }), []);
    assert.deepEqual(discoveryPicks(recipes, { limit: 0 }), []);
  });
});
