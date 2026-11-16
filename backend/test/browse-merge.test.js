import { describe, it } from 'mocha';
import assert from 'node:assert/strict';
import { recipes } from '../data.js';
import { bundledBrowseExtras } from '../browse-merge.js';
import { searchCatalog } from '../../shared/catalog-search.js';

const published = searchCatalog(recipes, { q: '', mode: 'all', limit: '1000' }).recipes;

describe('browse adds shipped recipes the database lacks', () => {
  it('adds exactly the shipped recipes that are not stored, once each', () => {
    const stored = new Set(published.filter((_, index) => index % 3 !== 0).map((recipe) => recipe.id));
    const extras = bundledBrowseExtras(recipes, {}, stored);
    assert.ok(extras.length > 20);
    assert.equal(new Set(extras.map((recipe) => recipe.id)).size, extras.length);
    assert.ok(extras.every((recipe) => !stored.has(recipe.id)));
    assert.equal(extras.length + stored.size, published.length);
  });

  it('adds nothing when the database already holds everything', () => {
    assert.equal(bundledBrowseExtras(recipes, {}, new Set(published.map((recipe) => recipe.id))).length, 0);
  });

  it('keeps the hero dishes in a plain browse of a database that lacks them', () => {
    const extras = bundledBrowseExtras(recipes, {}, new Set()).map((recipe) => recipe.id);
    for (const id of ['pizza-margherita', 'lasagna', 'peppered-goat-meat']) assert.ok(extras.includes(id), id);
  });

  it('obeys the same hard filters as the stored results', () => {
    const veg = bundledBrowseExtras(recipes, { diet: 'vegetarian' }, new Set());
    assert.ok(veg.length > 0);
    assert.ok(veg.every((recipe) => !/goat|chicken|beef|pork|lamb|shrimp|fish|salmon/i.test(recipe.ingredients.map((item) => item.name).join(' '))), 'no meat in a vegetarian browse');
    const quick = bundledBrowseExtras(recipes, { time: '30' }, new Set());
    assert.ok(quick.every((recipe) => Number(recipe.minutes) <= 30));
    const dinner = bundledBrowseExtras(recipes, { meal: 'dinner' }, new Set());
    assert.ok(dinner.every((recipe) => (recipe.meals || []).includes('dinner')));
  });
});
