import assert from 'assert';
import { matchRecipe, covers } from '../matching.js';
import { recipes } from '../data.js';

const picked = ['Tomato', 'Onion', 'Rice', 'Spinach', 'Chicken', 'Eggs', 'Garlic'];

function find(title) {
  const recipe = recipes.find((item) => item.title === title || item.id === title.toLowerCase());
  assert.ok(recipe, title);
  return matchRecipe(recipe, picked);
}

describe('ingredient coverage', () => {
  it('does not treat tomato as tomato paste', () => {
    assert.equal(covers('Tomato', 'Tomato'), true);
    assert.equal(covers('Tomato', 'Tomato paste'), false);
    assert.equal(covers('Rice', 'Rice noodles'), false);
    assert.equal(covers('Egusi', 'Ground egusi seeds'), true);
  });
});

describe('named dishes from tomato, onion, rice, spinach, chicken, eggs, and garlic', () => {
  it('does not mark egusi ready without egusi seeds', () => {
    const match = find('Egusi Soup');
    assert.notEqual(match.status, 'cook');
    assert.ok(match.definingMissing.some((name) => /egusi/i.test(name)));
  });

  it('does not mark poulet moambe ready without palm nut sauce', () => {
    const match = find('Poulet Moambe');
    assert.notEqual(match.status, 'cook');
    assert.ok(match.definingMissing.some((name) => /palm nut/i.test(name)));
  });

  it('does not mark jollof ready from tomato, onion, and rice alone', () => {
    const match = find('Jollof Rice');
    assert.equal(match.status, 'explore');
    assert.ok(match.missing.some((name) => /pepper/i.test(name)));
    assert.ok(match.missing.some((name) => /paste/i.test(name)));
    assert.ok(match.missing.some((name) => /stock|broth/i.test(name)));
  });

  it('does not mark ndole ready when bitterleaf and raw groundnuts are missing', () => {
    const match = find('Ndole');
    assert.notEqual(match.status, 'cook');
    assert.ok(match.definingMissing.some((name) => /bitterleaf/i.test(name)));
    assert.ok(match.missing.some((name) => /raw shelled groundnuts/i.test(name)));
  });

  it('labels the short shakshuka as a simplified recipe the cook can make', () => {
    const match = find('Shakshuka');
    assert.equal(match.variation, 'simplified');
    assert.equal(match.status, 'cook');
  });

  it('marks a recipe cook now only when its own ingredient list is covered', () => {
    const match = matchRecipe({
      id: 'garlic-chicken',
      title: 'Garlic Chicken with Spinach and Rice',
      cuisine: 'Home cooking',
      ingredients: [
        { name: 'Chicken', amount: '1', unit: 'lb' },
        { name: 'Spinach', amount: '3', unit: 'cups' },
        { name: 'Rice', amount: '1', unit: 'cup' },
        { name: 'Garlic', amount: '3', unit: 'cloves' },
        { name: 'Oil', amount: '2', unit: 'tbsp' },
        { name: 'Salt', amount: '1', unit: 'tsp' },
      ],
    }, picked);
    assert.equal(match.status, 'cook');
    assert.deepEqual(match.missing, []);
    assert.ok(match.assumed.includes('Oil'));
  });
});
