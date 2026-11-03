import assert from 'node:assert/strict';
import { ingredientChoices, placeIngredient, storageFor } from '../../shared/kitchen-drop.js';

const recipes = [{
  id: 'jollof',
  title: 'Jollof Rice',
  ingredients: [
    { name: 'Tomato' },
    { name: 'Tomato paste' },
    { name: 'Tomato sauce' },
    { name: 'Cherry tomatoes' },
    { name: 'Rice' },
    { name: 'Eggs' },
  ],
}];

describe('kitchen ingredient drop', () => {
  it('keeps tomato, tomato paste, and tomato sauce apart', () => {
    const names = ingredientChoices('tom', recipes).map((item) => item.name);
    assert.ok(names.includes('Tomato'));
    assert.ok(names.includes('Tomato paste'));
    assert.ok(names.includes('Tomato sauce'));
    assert.ok(names.includes('Cherry tomatoes'));
    assert.equal(new Set(names.map((name) => name.toLowerCase())).size, names.length);
  });

  it('suggests a place and still lets the cook choose another', () => {
    assert.equal(storageFor('Eggs'), 'fridge');
    assert.equal(storageFor('Rice'), 'pantry');
    assert.equal(storageFor('Tomato paste'), 'pantry');
    assert.equal(storageFor('Frozen chicken'), 'freezer');
    assert.equal(storageFor('Coriander leaves'), 'fridge');
    const placed = placeIngredient([], { name: 'Eggs', location: 'pantry', id: 'pan-1' });
    assert.equal(placed.item.location, 'pantry');
    assert.equal(placed.item.amount, '');
    assert.equal(placed.item.uncertain, true);
  });

  it('saves one row per place and does not invent a second tomato', () => {
    const first = placeIngredient([], { name: 'Tomato', id: 'pan-1' });
    assert.equal(first.status, 'added');
    assert.equal(first.item.location, 'fridge');
    const again = placeIngredient(first.items, { name: 'Tomatoes', id: 'pan-2' });
    assert.equal(again.status, 'already');
    assert.equal(again.items.length, 1);
    const freezer = placeIngredient(first.items, { name: 'Tomato', location: 'freezer', id: 'pan-3' });
    assert.equal(freezer.status, 'added');
    assert.equal(freezer.items.length, 2);
  });

  it('does not treat ripe as rice', () => {
    const names = ingredientChoices('rice', [{ id: 'plantain', title: 'Plantain', ingredients: [{ name: 'Ripe plantains' }, { name: 'Rice noodles' }] }]).map((item) => item.name);
    assert.ok(names.includes('Rice'));
    assert.ok(names.includes('Rice noodles'));
    assert.equal(names.includes('Ripe plantains'), false);
  });

  it('ranks a local list quickly', () => {
    const many = Array.from({ length: 400 }, (_, index) => ({ id: `r${index}`, title: `Dish ${index}`, ingredients: [{ name: `Ingredient ${index}` }, { name: index % 7 === 0 ? 'Tomato paste' : 'Rice' }] }));
    const started = Date.now();
    const hits = ingredientChoices('tomato', many, 6);
    assert.ok(Date.now() - started < 100);
    assert.ok(hits.some((item) => item.name === 'Tomato paste'));
  });
});
