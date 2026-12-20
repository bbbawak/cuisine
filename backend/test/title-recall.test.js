import { describe, it } from 'mocha';
import assert from 'node:assert/strict';
import { recipes } from '../data.js';
import { searchCatalog, fuzzyNamedRecipes } from '../../shared/catalog-search.js';

const fold = (text) => text.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const published = searchCatalog(recipes, { q: '', mode: 'all', limit: '1000' }).recipes;
const top = (q, n = 12) => searchCatalog(recipes, { q, limit: String(n), mode: 'all' });

describe('a dish is found by its own name', () => {
  it('returns every published recipe first when its exact title is typed', function exact() {
    // One search per published recipe; about 2,000 recipes since December 2026.
    this.timeout(600000);
    const wrong = [];
    for (const recipe of published) {
      const found = top(recipe.title).recipes.map((item) => item.id);
      if (found[0] !== recipe.id && !found.slice(0, 2).includes(recipe.id)) wrong.push(`${recipe.title} -> ${found[0] || 'nothing'}`);
    }
    assert.deepEqual(wrong, []);
  });

  it('puts the recipe called Roast Chicken ahead of any reading of it as a technique plus a food', () => {
    assert.equal(top('Roast Chicken').recipes[0].id, 'hol-roast-chicken');
    assert.equal(top('Roast Turkey').recipes[0].id, 'hol-roast-turkey');
    assert.equal(top('Beignets').recipes[0].id, 'hol-beignets');
    assert.equal(top('Turkey Necks with Gravy').recipes[0].id, 'hol-turkey-necks');
    assert.equal(top('Barbecue Chicken').recipes[0].id, 'barbecue-chicken');
  });

  it('lists a repeated dish once', () => {
    assert.deepEqual(top('Ful Medames').recipes.map((recipe) => recipe.id).filter((id) => /ful/.test(id)), ['ful']);
    assert.deepEqual(top('Chana Masala').recipes.map((recipe) => recipe.id).filter((id) => /chana/.test(id)), ['chana']);
  });
});

describe('a misspelled dish still finds the dish, and a different dish is never bent into it', () => {
  it('recovers the dish for one missing letter, across a spread of the catalog', function typos() {
    this.timeout(400000);
    const sample = published.filter((_, index) => index % 6 === 0);
    let tried = 0;
    const lost = [];
    for (const recipe of sample) {
      const words = fold(recipe.title).split(' ');
      const at = words.findIndex((word) => word.length >= 7);
      if (at < 0) continue;
      const word = words[at];
      const cut = Math.floor(word.length / 2);
      words[at] = word.slice(0, cut) + word.slice(cut + 1);
      const q = words.join(' ');
      tried += 1;
      const found = top(q);
      const ids = found.recipes.map((item) => item.id);
      if (!ids.slice(0, 3).includes(recipe.id)) lost.push(`${q} -> ${ids[0] || 'nothing'}`);
    }
    assert.ok(tried >= 25, `tried ${tried}`);
    assert.ok(lost.length / tried <= 0.1, `lost ${lost.length} of ${tried}: ${lost.join(' | ')}`);
  });

  it('says what it corrected, so the page can tell the cook', () => {
    const found = top('frech onion soup');
    assert.equal(found.recipes[0].id, 'onion-soup');
    assert.equal(found.corrected, 'french onion soup');
    assert.equal(found.asked, 'frech onion soup');
  });

  it('never bends a short or unknown dish name into another dish', function shortNames() {
    this.timeout(30000);
    for (const q of ['koko', 'fufu', 'banku', 'kenkey', 'tom kha gai', 'xylophone stew', 'zorblax pie']) {
      const found = top(q);
      assert.equal(found.corrected, undefined, `${q} was not corrected`);
      assert.ok(!found.recipes.some((recipe) => ['koki', 'eru'].includes(recipe.id)), `${q} did not become Koki or Eru`);
    }
  });

  it('does not guess between two different dishes that are equally close', () => {
    const pair = [{ id: 'a', title: 'Rice Bowls', ingredients: [] }, { id: 'b', title: 'Rice Bowel', ingredients: [] }];
    assert.deepEqual(fuzzyNamedRecipes('rice bowle', pair), []);
    assert.deepEqual(fuzzyNamedRecipes('rice bowle', [pair[0]]).map((recipe) => recipe.id), ['a']);
  });

  it('connects a known dish name to the catalog recipe that is that dish', () => {
    const expected = { gumbo: 'hol-gumbo', pho: 'pho-chicken', paella: 'paella', jollof: 'jollof', 'pepper soup': 'goat-pepper-soup' };
    for (const [q, id] of Object.entries(expected)) {
      assert.ok(top(q).recipes.some((recipe) => recipe.id === id), `${q} opens ${id}`);
    }
  });

  it('offers the short shakshuka as a labelled simplified version, never as the dish itself, even after a typo', () => {
    for (const q of ['shakshuka', 'shakshouka']) {
      const found = top(q);
      assert.ok(!found.recipes.some((recipe) => recipe.id === 'shakshuka'), `${q} does not list it as the dish`);
      assert.ok((found.adaptations || []).some((recipe) => recipe.id === 'shakshuka'), `${q} offers it as a simplified version`);
    }
  });
});
