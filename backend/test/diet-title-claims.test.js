import assert from 'node:assert/strict';
import { assessRecipe } from '../../shared/recipe-quality.js';

const base = {
  title: 'Tomato rice',
  cuisine: 'Test',
  diet: [],
  servings: 2,
  prepMinutes: 5,
  cookMinutes: 10,
  waitMinutes: 0,
  minutes: 15,
  image: '/photos/rice.jpg',
  credit: 'Test kitchen',
  ingredients: [{ name: 'Rice', amount: '1', unit: 'cup' }, { name: 'Tomato', amount: '2', unit: 'pcs' }, { name: 'Salt', amount: '1', unit: 'tsp' }],
  steps: [
    'Rinse the rice. Warm a pot over medium heat and cook the chopped tomato for about 4 minutes, until it softens.',
    'Stir in the rice and a pinch of water. Simmer for about 6 minutes, until the rice is tender. Taste and add salt.',
  ],
};
const titleFindings = (recipe) => assessRecipe(recipe).findings.filter((finding) => finding.code === 'diet-title');

describe('a diet word in the title is a claim the ingredients must support', () => {
  it('flags a vegan title with ground crayfish even when no diet label is stored', () => {
    const found = titleFindings({ ...base, title: 'Vegan Eru Delight', ingredients: [...base.ingredients, { name: 'Ground crayfish', amount: '2', unit: 'tbsp' }] });
    assert.equal(found.length, 1);
    assert.equal(found[0].severity, 'critical');
  });
  it('flags a vegetarian title with fish', () => {
    assert.equal(titleFindings({ ...base, title: 'Vegetarian Stew', ingredients: [...base.ingredients, { name: 'Catfish', amount: '300', unit: 'g' }] }).length, 1);
  });
  it('flags a gluten-free title with soy sauce or bread crumbs', () => {
    assert.equal(titleFindings({ ...base, title: 'Gluten-Free Teriyaki', ingredients: [...base.ingredients, { name: 'Soy sauce', amount: '2', unit: 'tbsp' }] }).length, 1);
    assert.equal(titleFindings({ ...base, title: 'Gluten Free Chicken', ingredients: [...base.ingredients, { name: 'Bread crumbs', amount: '1', unit: 'cup' }] }).length, 1);
  });
  it('flags a nut-free title with peanut butter', () => {
    assert.equal(titleFindings({ ...base, title: 'Nut-Free Pad Thai', ingredients: [...base.ingredients, { name: 'Peanut butter', amount: '2', unit: 'tbsp' }] }).length, 1);
  });
  it('accepts honest titles', () => {
    assert.equal(titleFindings({ ...base, title: 'Vegan Tomato Rice' }).length, 0);
    assert.equal(titleFindings({ ...base, title: 'Gluten-Free Jollof Rice' }).length, 0);
    assert.equal(titleFindings({ ...base, title: 'Gluten-Free Noodle Soup', ingredients: [{ name: 'Rice noodles', amount: '200', unit: 'g' }, { name: 'Tomato', amount: '2', unit: 'pcs' }] }).length, 0);
    assert.equal(titleFindings({ ...base, title: 'Vegan Coconut Curry', ingredients: [{ name: 'Coconut milk', amount: '400', unit: 'ml' }, { name: 'Peanut butter', amount: '2', unit: 'tbsp' }] }).length, 0);
  });
});
