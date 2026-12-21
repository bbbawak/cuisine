import assert from 'node:assert/strict';
import { recipes as seedRecipes } from '../data.js';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { publishedCatalog, cuisineDirectory } from '../../shared/catalog-model.js';
import { searchCatalog } from '../../shared/catalog-search.js';
import { discoveryPicks } from '../../shared/discovery-picks.js';
import { saveOwnedRecipe, saveCreatorLibrary, loadCreatorLibrary } from '../creator-library.js';
const draft = (privacy = 'public') => ({ personId: 'cook', name: 'Amira Kitchen', title: 'Garden broth', cuisine: 'Household kitchen', cuisines: ['Japanese', 'A newly added tradition'], countries: ['Japan'], regions: ['Asia'], traditions: ['Coastal family cooking'], aliases: ['野菜スープ', 'Caldo de verduras'], cookingStyles: ['One pot'], diet: ['vegan'], meals: ['dinner'], difficulty: 'Easy', prepMinutes: 5, cookMinutes: 10, ingredients: [{ name: 'carrot', amount: '1', unit: '' }], steps: ['Simmer the sliced carrot in water until tender, about ten minutes.'], privacy });

describe('global published catalog', () => {
  it('includes arbitrary new traditions automatically and excludes private/follower recipes', () => {
    const store = { recipes: [] };
    const publicRecipe = saveOwnedRecipe(store, draft());
    saveOwnedRecipe(store, draft('private')); saveOwnedRecipe(store, draft('followers'));
    const catalog = publishedCatalog([], store.recipes);
    assert.deepEqual(catalog.map((recipe) => recipe.id), [publicRecipe.id]);
    assert.equal(catalog[0].source, 'community');
    assert.equal(catalog[0].author, 'Amira Kitchen');
    assert.ok(cuisineDirectory(catalog).some((entry) => entry.name === 'A newly added tradition'));
    for (const q of ['野菜スープ', 'Caldo de verduras', 'Amira', 'carrot', 'Coastal family cooking', 'A newly added tradition', 'Japan', 'Japanese']) assert.equal(searchCatalog(catalog, { q }).total, 1, q);
    assert.equal(searchCatalog(catalog, { q: 'carrot', cuisine: 'A newly added tradition', diet: 'vegetarian', meal: 'dinner', difficulty: 'Easy', time: 30 }).total, 1);
    assert.equal(searchCatalog(catalog, { q: 'carrot', time: 10 }).total, 0);
    assert.equal(searchCatalog(catalog, { cuisine: 'Unpublished cuisine' }).total, 0);
  });
  it('retains explicitly recorded legacy country associations without inventing origin', () => {
    const record = publishedCatalog([{id:'legacy', cuisine:'Levantine', country:'Lebanon'}])[0];
    assert.deepEqual(record.countries, ['Lebanon']);
    assert.deepEqual(record.regions, ['Asia']);
    assert.equal(record.originNote, undefined);
    const explicit = publishedCatalog([{id:'modern', cuisine:'Household', country:'Lebanon', countries:['France'], regions:['Europe']}])[0];
    assert.deepEqual(explicit.countries, ['France']);
    assert.deepEqual(explicit.regions, ['Europe']);
  });

  it('does not demote direct title matches behind the older dish dictionary', () => {
    const result = searchCatalog(publishedCatalog(seedRecipes), { q: 'rice' });
    assert.ok(result.recipes.findIndex((recipe) => recipe.title === 'Egg Fried Rice') < result.recipes.findIndex((recipe) => recipe.title === 'Jollof Rice'));
  });
  it('combines ingredient constraints with source and existing filters', () => {
    const store = { recipes: [] }; saveOwnedRecipe(store, draft());
    const catalog = publishedCatalog([{ ...draft(), id: 'seed' }], store.recipes);
    assert.equal(searchCatalog(catalog, { source: 'community', ingredients: 'carrot', diet: 'vegetarian', time: 30 }).total, 1);
    assert.equal(searchCatalog(catalog, { ingredients: 'carrot, onion' }).total, 0);
    assert.equal(searchCatalog(catalog, { ingredients: '!!!' }).total, 0);
    assert.equal(searchCatalog(catalog, { source: 'external' }).total, 0);
    assert.ok(cuisineDirectory(publishedCatalog(seedRecipes)).some((entry) => entry.kind === 'countries' && entry.name === 'Japan'));
    assert.deepEqual(publishedCatalog([{ id: 'unknown', cuisine: 'New household tradition' }])[0].countries, []);
  });
  it('does not infer origin or independent verification from labels, regions, or publication', () => {
    const catalog = publishedCatalog([], [{ ...draft(), id: 'public', ownerName: 'Cook' }]);
    assert.equal(catalog[0].originNote, undefined);
    assert.equal(catalog[0].tested, undefined);
    const store = { recipes: [] };
    assert.throws(() => saveOwnedRecipe(store, { ...draft(), cuisines: Array(31).fill('Regional tradition') }), /draft has not been shortened/);
    assert.throws(() => saveOwnedRecipe(store, { ...draft(), aliases: ['x'.repeat(101)] }), /draft has not been shortened/);
    assert.throws(() => saveOwnedRecipe(store, { ...draft(), cuisine: 'x'.repeat(101) }), /draft has not been shortened/);
    assert.throws(() => saveOwnedRecipe(store, { ...draft(), originNote: 'x'.repeat(1501) }), /draft has not been shortened/);
    assert.throws(() => saveOwnedRecipe(store, { ...draft(), originNote: 'An origin claim' }), /source link/);
    assert.throws(() => saveOwnedRecipe(store, { ...draft(), originNote: 'An origin claim', originSources: ['javascript:alert(1)'] }), /http/);
    const note = saveOwnedRecipe(store, { ...draft(), originNote: 'A sourced cook’s note', originSources: ['https://example.org/food-history'] });
    assert.deepEqual(note.originSources, ['https://example.org/food-history']);
  });
  it('preserves longer methods and ingredient lists instead of silently cutting them off', () => {
    const store = { recipes: [] };
    const ingredients = Array.from({ length: 25 }, (_, i) => ({ name: `Ingredient ${i}`, amount: '1', unit: 'tsp' }));
    const steps = Array.from({ length: 15 }, (_, i) => `Step ${i}: stir the mixture gently until it is evenly combined.`);
    const saved = saveOwnedRecipe(store, { ...draft(), ingredients, steps });
    assert.equal(saved.ingredients.length, 25); assert.deepEqual(saved.steps, steps);
    assert.throws(() => saveOwnedRecipe(store, { ...draft(), steps: Array(101).fill(steps[0]) }), /draft has not been shortened/);
  });
  it('retains more than 80 creator recipes across save and reload', () => {
    const store = { recipes: [] };
    for (let index = 0; index < 90; index++) saveOwnedRecipe(store, { ...draft(), title: `Recipe ${index}` });
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'global-catalog-'));
    try { const file = path.join(folder, 'recipes.json'); saveCreatorLibrary(file, store); assert.equal(loadCreatorLibrary(file).recipes.length, 90); }
    finally { fs.rmSync(folder, { recursive: true, force: true }); }
  });
  it('groups stored country labels and displayed cuisine labels consistently', () => {
    assert.deepEqual(publishedCatalog([{ id: 'a', cuisine: 'Cameroon' }])[0].regions, ['Africa']);
    assert.deepEqual(publishedCatalog([{ id: 'b', cuisine: 'Cameroonian' }])[0].regions, ['Africa']);
    const catalog = publishedCatalog(seedRecipes);
    for (let day = 0; day < 100; day++) {
      const picks = discoveryPicks(catalog, { limit: 4, seed: `day-${day}` });
      assert.equal(new Set(picks.map((recipe) => recipe.regions[0] || recipe.cuisine)).size, 4);
    }
  });
  it('gives every current recipe exposure and balances regions over consecutive days', function () {
    this.timeout(120000);
    const catalog = publishedCatalog(seedRecipes); const exposed = new Set(); const counts = new Map();
    // Balanced regions share the four daily slots equally, so the largest region sets how long a full
    // rotation takes. The horizon follows the catalog's real shape, with 15% headroom.
    const sizes = new Map(); for (const recipe of catalog) { const region = recipe.regions[0] || recipe.cuisine; sizes.set(region, (sizes.get(region) || 0) + 1); }
    const horizon = Math.ceil((Math.max(...sizes.values()) * sizes.size / 4) * 1.15);
    for (let day = 0; day < horizon; day++) {
      const date = new Date(Date.UTC(2026, 0, 1 + day)).toISOString().slice(0, 10);
      for (const recipe of discoveryPicks(catalog, { limit: 4, seed: `discover:${date}` })) {
        exposed.add(recipe.id); const region = recipe.regions[0] || recipe.cuisine;
        counts.set(region, (counts.get(region) || 0) + 1);
      }
    }
    assert.equal(exposed.size, catalog.length);
    // Regions stay within one day's picks of each other.
    assert.ok(Math.max(...counts.values()) - Math.min(...counts.values()) <= 4);
  });
  it('rotates across broad regions before repeating a region, regardless of cuisine count', () => {
    const recipes = ['Cameroonian', 'Nigerian', 'Ghanaian', 'Chinese', 'Indian', 'Japanese', 'Italian', 'Mexican', 'Haitian'].map((cuisine) => ({ id: cuisine, cuisine }));
    const catalog = publishedCatalog(recipes);
    const covered = new Set();
    for (let day = 0; day < 100; day++) {
      const picks = discoveryPicks(catalog, { limit: 4, seed: `day-${day}` });
      assert.equal(new Set(picks.map((recipe) => recipe.regions[0])).size, 4);
      picks.forEach((recipe) => covered.add(recipe.id));
    }
    assert.equal(covered.size, recipes.length);
  });
});
