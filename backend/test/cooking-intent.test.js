import assert from 'node:assert/strict';
import { applyCookingConstraints, companionMatchPath, describeCookingRequest, interpretCookingRequest, recipeHasFood } from '../../shared/cooking-intent.js';
import { journeyGroup } from '../../shared/pantry-match.js';
import { searchCatalog } from '../../shared/catalog-search.js';
import { acceptanceErrors } from '../../shared/recipe-schema.js';
import { recipeRequest } from '../../shared/recipe-memory.js';

const plate = (title, ingredients) => ({
  id: title.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
  title,
  cuisine: 'Test',
  minutes: 40,
  servings: 4,
  ingredients: ingredients.map((name) => ({ name, amount: '100', unit: 'g' })),
  steps: ['Cook the foods over medium heat for 20 minutes, until tender.', 'Simmer for 15 minutes, until the sauce coats the food.'],
});

describe('cooking requests', () => {
  it('reads required foods without treating them as a different dish', () => {
    const heard = interpretCookingRequest('pepper soup with goat meat and chicken, extra spicy, for six people');
    assert.equal(heard.dish, 'pepper soup');
    assert.deepEqual(heard.required, ['goat meat', 'chicken']);
    assert.equal(heard.servings, 6);
    assert.equal(heard.spice, 'extra spicy');
    assert.equal(heard.constrained, true);
    const bare = interpretCookingRequest('goat');
    assert.equal(interpretCookingRequest('pepper soup with goat').required[0], 'goat meat');
    assert.equal(bare.constrained, false);
  });

  it('keeps an exclusion and does not invent a country', () => {
    const heard = interpretCookingRequest('jollof without tomatoes');
    assert.equal(heard.dish, 'jollof');
    assert.deepEqual(heard.excluded, ['tomatoes']);
    assert.equal(heard.reason, '');
  });

  it('handles an unseen dish name with the same rules', () => {
    const heard = interpretCookingRequest('karedok with cucumber');
    assert.equal(heard.dish, 'karedok');
    assert.deepEqual(heard.required, ['cucumber']);
    assert.equal(heard.constrained, false);
  });

  it('refuses nonsense, non-food, and contradictory timing', () => {
    assert.equal(interpretCookingRequest('asdfghj').intent, 'refuse');
    assert.equal(interpretCookingRequest('find me a mechanic').intent, 'refuse');
    const slow = interpretCookingRequest('slow-cooked goat meat in 10 minutes');
    assert.equal(slow.intent, 'contradiction');
    assert.match(slow.reason, /10 minutes/);
  });

  it('updates the same request when the cook adds a food', () => {
    const first = interpretCookingRequest('pepper soup with goat');
    const next = interpretCookingRequest('add chicken', first);
    assert.equal(next.followUp, true);
    assert.deepEqual(next.required, ['goat meat', 'chicken']);
    assert.match(describeCookingRequest(next), /pepper soup with goat meat and chicken/);
    assert.equal(interpretCookingRequest('add chicken').intent, 'clarify');
    assert.equal(interpretCookingRequest('Vegan Nigerian food').intent, 'find_or_create_recipe');
    assert.equal(interpretCookingRequest('What can I cook now?').intent, 'suggest');
    assert.equal(interpretCookingRequest('What can I cook with my pantry?').intent, 'pantry');
    assert.deepEqual(interpretCookingRequest('I have eggs and bread').required, ['eggs', 'bread']);
    assert.deepEqual(interpretCookingRequest('Cameroonian vegetarian dinner under 30 minutes with beans but no peanuts').excluded, ['peanuts']);
  });

  it('ranks a recipe that has every requested food ahead of a partial one', () => {
    const both = plate('Goat meat and chicken pepper soup', ['Goat meat', 'Chicken', 'Pepper']);
    const goat = plate('Goat pepper soup', ['Goat meat', 'Pepper']);
    const found = searchCatalog([both, goat], { q: 'pepper soup with goat meat and chicken' });
    assert.deepEqual(found.recipes.map((recipe) => recipe.id), [both.id]);
    assert.equal(found.alternatives[0].id, goat.id);
    assert.match(found.alternatives[0].constraintNote, /chicken/);
  });

  it('does not return a recipe that contains an excluded food', () => {
    const tomato = plate('Jollof', ['Rice', 'Tomato', 'Onion']);
    const plain = plate('Jollof with shrimp', ['Rice', 'Shrimp', 'Onion']);
    const intent = interpretCookingRequest('jollof without tomatoes');
    const found = applyCookingConstraints({ recipes: [tomato, plain], total: 2 }, intent);
    assert.equal(found.recipes.some((recipe) => recipe.id === tomato.id), false);
    assert.equal(found.recipes.some((recipe) => recipe.id === plain.id), true);
    assert.match(found.alternatives[0].constraintNote, /tomato/i);
  });

  it('keeps a different constraint from reusing the plain dish', () => {
    const plain = recipeRequest('pepper soup');
    const combined = recipeRequest('pepper soup with goat meat and chicken');
    assert.notEqual(plain.key, combined.key);
    assert.equal(plain.key.endsWith('|goat meat,chicken'), false);
  });

  it('rejects a draft that drops a required food or adds an excluded one', () => {
    const recipe = {
      title: 'Pepper soup',
      servings: 4,
      provenance: 'ai-generated',
      verificationStatus: 'not-kitchen-tested',
      prepMinutes: 10,
      cookMinutes: 20,
      restMinutes: 0,
      minutes: 30,
      ingredients: [{ name: 'Goat meat', amount: '400', unit: 'g' }, { name: 'Pepper', amount: '2', unit: 'pcs' }],
      steps: ['Brown the goat meat over medium heat for 10 minutes, until browned.', 'Simmer the pepper for 20 minutes, until fragrant.'],
    };
    assert.ok(acceptanceErrors(recipe, { query: 'pepper soup', required: ['chicken'] }).some((error) => /chicken/.test(error)));
    assert.ok(acceptanceErrors(recipe, { query: 'pepper soup', excluded: ['goat meat'] }).some((error) => /goat meat/.test(error)));
    assert.equal(recipeHasFood(recipe, 'goat'), true);
  });

  it('understands a fridge, an undecided cook, another language, and a budget', () => {
    assert.equal(interpretCookingRequest("What can I make with what's in my fridge?").intent, 'pantry');
    assert.equal(interpretCookingRequest('What can I make with my pantry?').intent, 'pantry');
    const foods = interpretCookingRequest('rice eggs tomatoes onion');
    assert.equal(foods.dish, '');
    assert.deepEqual(foods.required, ['rice', 'eggs', 'tomatoes', 'onion']);
    const lost = interpretCookingRequest("I don't know what to eat");
    assert.equal(lost.intent, 'suggest');
    assert.match(lost.reason, /Suggesting real meals|country|ingredient|time/i);
    assert.equal(interpretCookingRequest('what should I cook').intent, 'suggest');
    assert.equal(interpretCookingRequest('what should I cook?').intent, 'suggest');
    assert.equal(interpretCookingRequest('what should I cook tonight').intent, 'suggest');
    assert.equal(interpretCookingRequest('what should I cook tonight').meal, 'dinner');
    assert.equal(interpretCookingRequest('what can I cook').intent, 'suggest');
    const spanish = interpretCookingRequest('quiero cocinar arroz con pollo');
    assert.equal(spanish.dish, 'arroz con pollo');
    const budget = interpretCookingRequest('feed 5 people for $15');
    assert.equal(budget.price, 15);
    assert.equal(budget.servings, 5);
    assert.equal(interpretCookingRequest('I want to cook ndolé').dish, 'ndolé');
    const cameroon = interpretCookingRequest('I have chicken, rice, tomatoes, and onions. Make me something Cameroonian tonight.');
    assert.deepEqual(cameroon.required, ['chicken', 'rice', 'tomatoes', 'onions']);
    assert.equal(cameroon.country, 'CM');
    assert.equal(cameroon.countryName, 'Cameroon');
    assert.equal(cameroon.meal, 'dinner');
    assert.equal(cameroon.dish, '');
    const countryBrowse = interpretCookingRequest('Show me Cameroonian dishes');
    assert.equal(countryBrowse.country, 'CM');
    assert.equal(countryBrowse.dish, '');
  });

  it('reads the first companion journey seed without inventing foods', () => {
    const heard = interpretCookingRequest("I have eggs, tomatoes, and onions, 20 minutes, and I'm cooking for two.");
    assert.deepEqual(heard.required, ['eggs', 'tomatoes', 'onions']);
    assert.equal(heard.minutes, 20);
    assert.equal(heard.servings, 2);
    assert.equal(heard.dish, '');
    const typed = interpretCookingRequest('I have eggs, tomatoes, and onions, 20 minutes, and I\u2019m cooking for two.');
    assert.deepEqual(typed.required, ['eggs', 'tomatoes', 'onions']);
    assert.equal(companionMatchPath(typed), '/home/ingredients-discovery?ingredients=eggs%2Ctomatoes%2Conions&servings=2&maxMinutes=20');
    assert.equal(companionMatchPath(heard), '/home/ingredients-discovery?ingredients=eggs%2Ctomatoes%2Conions&servings=2&maxMinutes=20');
    assert.equal(companionMatchPath({ ...heard, servings: 4 }), '/home/ingredients-discovery?ingredients=eggs%2Ctomatoes%2Conions&servings=4&maxMinutes=20');
  });

  it('keeps a country or a named dish off the plain ingredient path', () => {
    const cameroon = interpretCookingRequest('I have chicken, rice, tomatoes, and onions. Make me something Cameroonian tonight.');
    assert.equal(companionMatchPath(cameroon), '');
    const named = interpretCookingRequest('How do I make jollof rice?');
    assert.equal(companionMatchPath(named), '');
  });

  it('separates cook now, almost ready, a defining miss, and an unknown amount', () => {
    assert.equal(journeyGroup({ ready: true, missing: [], unknown: [] }), 'cook');
    assert.equal(journeyGroup({ ready: false, missing: [{ name: 'black pepper' }], unknown: [] }), 'almost');
    assert.equal(journeyGroup({ ready: false, missing: [{ name: 'eggs' }], unknown: [] }), 'more');
    assert.equal(journeyGroup({ ready: false, missing: [{ name: 'pepper' }, { name: 'garlic' }, { name: 'cumin' }], unknown: [] }), 'more');
    assert.equal(journeyGroup({ ready: false, missing: [], unknown: [{ name: 'tomato' }] }), 'check');
  });
});
