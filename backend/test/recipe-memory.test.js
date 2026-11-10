import assert from 'node:assert/strict';
import { recipeFitsRequest, recipeRequest, rememberFlight } from '../../shared/recipe-memory.js';

describe('recipe memory', () => {
  it('treats spelling and word order as one request, and keeps countries and diets apart', () => {
    const cameroon = recipeRequest('How to cook Cameroon jollof rice');
    assert.equal(cameroon.key, recipeRequest('Cameroonian jollof').key);
    assert.equal(cameroon.key, recipeRequest('jollof rice from Cameroon').key);
    assert.equal(cameroon.key, recipeRequest('Jollof rice Cameroon for 8').key);
    assert.equal(cameroon.place, 'Cameroon');
    assert.notEqual(cameroon.key, recipeRequest('Ghanaian jollof').key);
    assert.notEqual(cameroon.key, recipeRequest('Nigerian jollof rice').key);
    assert.notEqual(recipeRequest('vegan jollof').key, recipeRequest('jollof').key);
    assert.equal(recipeRequest('jollof', { diet: 'vegan' }).diet, 'vegan');
    assert.notEqual(recipeRequest('fried rice').key, recipeRequest('jollof').key);
    assert.equal(recipeRequest('fried rice').dish, 'fried rice');
  });

  it('does not turn a food name into a country', () => {
    assert.equal(recipeRequest('turkey sandwich').place, '');
    assert.equal(recipeRequest('guinea fowl').place, '');
    assert.equal(recipeRequest('Turkish breakfast').place, 'Turkey');
  });

  it('covers dishes that are not on a fixed list', () => {
    const names = ['Eru', 'sushi', 'biryani', 'carbonara', 'mole', 'injera', 'barbecue'];
    const keys = names.map((name) => recipeRequest(name).key);
    assert.equal(new Set(keys).size, names.length);
    assert.equal(recipeRequest('Ethiopian injera').place, 'Ethiopia');
    assert.equal(recipeRequest('injera').place, '');
  });

  it('refuses a private recipe and a diet the ingredients contradict', () => {
    const request = recipeRequest('vegan jollof');
    assert.equal(recipeFitsRequest({ privacy: 'private', ingredients: [{ name: 'Rice' }], steps: ['Simmer the rice.'] }, request), false);
    assert.equal(recipeFitsRequest({ privacy: 'public', ingredients: [{ name: 'Chicken' }, { name: 'Rice' }], steps: ['Cook the chicken.'] }, request), false);
    assert.equal(recipeFitsRequest({ privacy: 'public', ingredients: [{ name: 'Peanut butter' }, { name: 'Rice' }], steps: ['Stir the peanut butter into the rice.'] }, request), true);
    assert.equal(recipeFitsRequest({ privacy: 'public', cuisine: 'Ghana', ingredients: [{ name: 'Rice' }], steps: ['Simmer the rice.'] }, recipeRequest('Cameroonian jollof')), false);
  });

  it('keeps a rice dish separate from the ingredient it contains', () => {
    assert.notEqual(recipeRequest('Kimchi Fried Rice').key, recipeRequest('Kimchi').key);
    assert.notEqual(recipeRequest('Coconut Milk Rice').key, recipeRequest('Coconut Milk').key);
  });

  it('keeps natural language time limits in the job identity', () => {
    const quick = recipeRequest('Githeri under 30 minutes');
    assert.equal(quick.minutes, '30');
    assert.equal(quick.key, recipeRequest('Githeri', { minutes: 30 }).key);
    assert.notEqual(quick.key, recipeRequest('Githeri').key);
  });

  it('excludes follower-only and unrelated records from public reuse', () => {
    assert.equal(recipeFitsRequest({ title: 'Githeri', privacy: 'followers' }, recipeRequest('Githeri')), false);
    assert.equal(recipeFitsRequest({ title: 'Kimchi Fried Rice' }, recipeRequest('Kimchi')), false);
  });

  it('runs one generation for simultaneous identical requests, and allows a retry after failure', async () => {
    let calls = 0;
    const key = 'v1|test-dish||';
    const work = () => rememberFlight(key, async () => {
      calls += 1;
      await new Promise((resolve) => setTimeout(resolve, 20));
      return 'recipe-1';
    });
    const [first, second] = await Promise.all([work(), work()]);
    assert.equal(calls, 1);
    assert.equal(first, 'recipe-1');
    assert.equal(second, 'recipe-1');
    let again = 0;
    await assert.rejects(rememberFlight(`${key}:fail`, async () => { again += 1; throw new Error('failed'); }));
    await assert.rejects(rememberFlight(`${key}:fail`, async () => { again += 1; throw new Error('failed'); }));
    assert.equal(again, 2);
  });
});
