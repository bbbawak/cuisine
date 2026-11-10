import assert from 'node:assert/strict';
import { recipes } from '../data.js';
import { searchCatalog } from '../catalog-search.js';
import { canonicalDiet, fitsDiet, fitsTime } from '../../shared/recipe-filters.js';

const plate = (extra) => ({ id: 'plate', title: 'Plate', cuisine: 'Test', diet: ['Vegetarian'], minutes: 20, ingredients: [{ name: 'Tomato', amount: '1', unit: 'pcs' }], steps: ['Cook the tomato for 5 minutes.'], ...extra });

describe('diet and time filters', () => {
  it('treats Vegetarian and vegetarian as the same selection', () => {
    assert.equal(canonicalDiet('Vegetarian'), 'vegetarian');
    assert.equal(canonicalDiet('gluten free'), 'gluten-free');
    const upper = searchCatalog(recipes, { diet: 'Vegetarian', time: 30 });
    const lower = searchCatalog(recipes, { diet: 'vegetarian', time: 30 });
    assert.deepEqual(upper.recipes.map((recipe) => recipe.id), lower.recipes.map((recipe) => recipe.id));
  });

  it('uses total minutes of 30 or less, including the 30-minute boundary', () => {
    assert.equal(fitsTime(plate({ minutes: 29 }), 30), true);
    assert.equal(fitsTime(plate({ minutes: 30 }), 30), true);
    assert.equal(fitsTime(plate({ minutes: 31 }), 30), false);
    assert.equal(fitsTime(plate({ minutes: 0 }), 30), false);
    assert.equal(fitsTime(plate({ minutes: 20, steps: ['Boil the beans for 45 minutes.'] }), 30), false);
    assert.equal(fitsTime(plate({ minutes: 20, steps: ['Bake for forty-five minutes.'] }), 30), false);
    assert.equal(fitsTime(plate({ minutes: 20, steps: ['Rest the dough seven hours.'] }), 30), false);
    assert.equal(fitsDiet(plate({ ingredients: [{ name: 'Rice', amount: '1', unit: 'cup' }], steps: ['Simmer the rice in stock for 10 minutes.'] }), 'vegetarian'), false);
    assert.equal(fitsDiet(plate({ ingredients: [{ name: 'Rice', amount: '1', unit: 'cup', note: 'and vegetable stock' }], steps: ['Simmer the rice in the stock for 10 minutes.'] }), 'vegetarian'), true);
    assert.equal(fitsDiet(plate({ steps: ['Dust with flour and bake for 10 minutes.'] }), 'gluten-free'), false);
    const found = searchCatalog(recipes, { diet: 'vegetarian', time: 30 });
    assert.ok(found.recipes.every((recipe) => recipe.minutes > 0 && recipe.minutes <= 30));
    assert.equal(found.recipes.some((recipe) => recipe.id === 'shakshuka'), true);
    assert.equal(found.recipes.some((recipe) => recipe.id === 'miso'), true);
    assert.equal(found.recipes.some((recipe) => recipe.minutes > 30), false);
  });

  it('reads meat, fish sauce, gelatin, dairy, and unlabeled stock from the written recipe', () => {
    assert.equal(fitsDiet(plate({ ingredients: [{ name: 'Stock', amount: '1', unit: 'cup' }] }), 'vegetarian'), false);
    assert.equal(fitsDiet(plate({ ingredients: [{ name: 'Stock', amount: '1', unit: 'cup', note: 'vegetable' }] }), 'vegetarian'), true);
    assert.equal(fitsDiet(plate({ ingredients: [{ name: 'Fish sauce', amount: '1', unit: 'tbsp' }] }), 'vegetarian'), false);
    assert.equal(fitsDiet(plate({ ingredients: [{ name: 'Gelatin', amount: '1', unit: 'tsp' }] }), 'vegetarian'), false);
    assert.equal(fitsDiet(plate({ ingredients: [{ name: 'Oyster mushrooms', amount: '100', unit: 'g' }] }), 'vegetarian'), true);
    assert.equal(fitsDiet(plate({ steps: ['Stir in the fish sauce.'] }), 'vegetarian'), false);
    assert.equal(fitsDiet(plate({ ingredients: [{ name: 'Eggs', amount: '2', unit: 'pcs' }, { name: 'Feta', amount: '50', unit: 'g' }] }), 'vegetarian'), true);
    assert.equal(fitsDiet(plate({ ingredients: [{ name: 'Eggs', amount: '2', unit: 'pcs' }] }), 'vegan'), false);
    assert.equal(fitsDiet(plate({ ingredients: [{ name: 'Feta', amount: '50', unit: 'g' }] }), 'vegan'), false);
    assert.equal(fitsDiet(plate({ ingredients: [{ name: 'Spaghetti', amount: '200', unit: 'g' }] }), 'gluten-free'), false);
    assert.equal(fitsDiet(plate({ diet: ['Vegetarian'], ingredients: [{ name: 'Chicken', amount: '1', unit: 'kg' }] }), 'Vegetarian'), false);
  });

  it('combines independent filters and does not return a recipe that misses one', () => {
    const veganBreakfast = searchCatalog(recipes, { diet: 'vegan', meal: 'breakfast', time: 30 });
    assert.ok(veganBreakfast.recipes.every((recipe) => fitsDiet(recipe, 'vegan') && recipe.meals.includes('breakfast') && recipe.minutes <= 30));
    assert.equal(veganBreakfast.recipes.some((recipe) => recipe.id === 'shakshuka'), false);
    const cameroon = searchCatalog(recipes, { country: 'CM', meal: 'lunch', time: 30 });
    assert.ok(cameroon.recipes.every((recipe) => /cameroon/i.test(recipe.cuisine) && recipe.meals.includes('lunch') && recipe.minutes <= 30));
    assert.equal(searchCatalog(recipes, { ingredients: 'carrot', diet: 'vegetarian', time: 30 }).recipes.every((recipe) => fitsDiet(recipe, 'vegetarian') && recipe.minutes <= 30), true);
    assert.equal(searchCatalog(recipes, { ingredients: 'chicken', diet: 'vegetarian' }).total, 0);
    const cuisine = searchCatalog(recipes, { source: 'catalog', diet: 'vegetarian', time: 30 });
    assert.ok(cuisine.total >= 1);
    assert.ok(cuisine.recipes.every((recipe) => fitsDiet(recipe, 'vegetarian') && recipe.minutes <= 30 && recipe.minutes > 0));
    assert.equal(searchCatalog(recipes, { country: 'TD', diet: 'vegetarian', time: 15 }).total, 0);
    const fastest = searchCatalog(recipes, { diet: 'vegetarian', time: 30, sort: 'fastest' });
    assert.ok(fastest.recipes.every((recipe, index) => !index || recipe.minutes >= fastest.recipes[index - 1].minutes));
  });
});
