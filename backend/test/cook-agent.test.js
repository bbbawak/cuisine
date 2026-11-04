import assert from 'node:assert/strict';
import { isCookPlan, proposeCook, readCookRequest } from '../../shared/cook-agent.js';

const recipes = [
  { id: 'ndole', title: 'Ndole', cuisine: 'Cameroon', minutes: 70, servings: 4, author: '', ingredients: [{ name: 'Bitterleaf', amount: '300', unit: 'g' }, { name: 'Chicken', amount: '500', unit: 'g' }] },
  { id: 'rice', title: 'Tomato rice', cuisine: 'Cameroon', minutes: 40, servings: 2, author: 'Amina', ingredients: [{ name: 'Rice', amount: '1', unit: 'cup' }, { name: 'Tomato', amount: '2', unit: 'pcs' }, { name: 'Onion', amount: '1', unit: 'pcs' }, { name: 'Oil', amount: '1', unit: 'tbsp' }] },
];

describe('cook agent', () => {
  const request = readCookRequest('I want something Cameroonian tonight. I have chicken, onions, tomatoes, and rice. I have 45 minutes.');
  const proposal = proposeCook(request, recipes, []);
  it('reads the place, the foods, and the time without writing anything', () => {
    assert.equal(request.place.name, 'Cameroon');
    assert.equal(request.minutes, 45);
    assert.deepEqual(request.ingredients, ['chicken', 'onions', 'tomatoes', 'rice']);
    assert.equal(proposal.actions.find((action) => action.id === 'grocery').needsConfirmation, true);
    assert.equal(proposal.actions.find((action) => action.id === 'plan').needsConfirmation, true);
  });
  it('keeps a longer published recipe out of the meals that fit', () => {
    assert.deepEqual(proposal.options.map((item) => item.id), ['rice']);
    assert.deepEqual(proposal.longer.map((item) => item.id), ['ndole']);
    assert.match(proposal.notes.join(' '), /longer than 45 minutes/);
    assert.match(proposal.notes.join(' '), /not assumed/);
    assert.equal(proposal.options[0].author, 'Amina');
  });
  it('checks one recipe from a video without assuming oil is at home', () => {
    const one = proposeCook(readCookRequest('Can I cook this with what I have?'), recipes, [], 'rice');
    assert.equal(one.options[0].id, 'rice');
    assert.ok(one.options[0].missing.some((line) => line.name === 'Oil'));
    assert.equal(isCookPlan(readCookRequest('How do I know the onions are soft?')), false);
  });
});
