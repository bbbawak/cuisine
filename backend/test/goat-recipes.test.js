import assert from 'node:assert/strict';
import { recipes } from '../data.js';
import { goatRecipes } from '../goat-recipes.js';
import { searchCatalog } from '../../shared/catalog-search.js';
import { countriesWithWrittenRecipes } from '../home-feed.js';
import { foodSafetyGuidance } from '../../shared/food-safety-guidance.js';

describe('goat dishes', () => {
  it('opens Peppered Goat Meat first for "pepper with goat meat", with the soup and curry goat after it', () => {
    const found = searchCatalog(recipes, { q: 'pepper with goat meat', mode: 'all' }).recipes.map((recipe) => recipe.id);
    assert.equal(found[0], 'peppered-goat-meat');
    assert.ok(found.includes('goat-pepper-soup'));
    assert.ok(found.includes('curry-goat'));
  });

  it('finds the dish by its other name and by the plain word goat', () => {
    assert.equal(searchCatalog(recipes, { q: 'asun', mode: 'all' }).recipes[0]?.id, 'peppered-goat-meat');
    const goat = searchCatalog(recipes, { q: 'goat', mode: 'all' }).recipes.map((recipe) => recipe.id);
    for (const id of ['peppered-goat-meat', 'goat-pepper-soup', 'curry-goat']) assert.ok(goat.includes(id), id);
  });

  it('writes real amounts and steps that name the heat, the food, and how you know it is ready', () => {
    for (const recipe of goatRecipes) {
      assert.ok(recipe.ingredients.length >= 8, recipe.id);
      assert.ok(recipe.ingredients.every((item) => item.name && Number(item.amount) > 0 && item.unit), `${recipe.id} amounts`);
      assert.ok(recipe.steps.length >= 5, recipe.id);
      assert.ok(recipe.steps.some((step) => /71°C \/ 160°F/.test(step)), `${recipe.id} gives a thermometer reading`);
      assert.ok(recipe.steps.filter((step) => /\b(low|medium|high)\b/i.test(step)).length >= 3, `${recipe.id} names the heat`);
      assert.doesNotMatch(recipe.steps.join(' '), /prep the ingredients|cook until done/i);
      assert.equal(recipe.minutes, recipe.prepMinutes + recipe.cookMinutes + (recipe.waitMinutes || 0));
      assert.equal(recipe.image, '', 'no stand-in picture');
      assert.equal(recipe.aiAssisted, true);
    }
  });

  it('counts a country once it has a written recipe, even without a picture', () => {
    const base = { title: 'A', ingredients: [{ name: 'x' }], steps: ['s'], meals: ['dinner'] };
    assert.equal(countriesWithWrittenRecipes([{ ...base, cuisine: 'Nigeria' }, { ...base, cuisine: 'Nigeria' }, { ...base, cuisine: 'Haiti', image: '' }]), 2);
    assert.equal(countriesWithWrittenRecipes([{ ...base, cuisine: 'Peru', meals: [] }]), 0, 'a recipe Explore would not list is not counted');
    assert.equal(countriesWithWrittenRecipes([{ title: 'No steps', cuisine: 'Peru', ingredients: [{ name: 'x' }], steps: [] }]), 0);
  });

  it('does not call a goat dish poultry because the bouillon cube is chicken flavored', () => {
    for (const recipe of goatRecipes) assert.ok(!foodSafetyGuidance({ ...recipe, storageGuidance: [] }).some((card) => /poultry/i.test(card.title)), recipe.id);
    const cube = { ingredients: [{ name: 'Seasoning cube', note: 'chicken bouillon cube' }, { name: 'Goat meat' }], steps: ['Simmer.'] };
    assert.ok(!foodSafetyGuidance(cube).some((card) => /poultry/i.test(card.title)));
    assert.ok(foodSafetyGuidance({ ingredients: [{ name: 'Chicken thighs' }], steps: ['Roast.'] }).some((card) => /poultry/i.test(card.title)));
  });
});
