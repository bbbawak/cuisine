import assert from 'node:assert/strict';
import { nearSpelling, searchCatalog, searchResultLine } from '../../shared/catalog-search.js';
import { interpretPlaceQuery } from '../../shared/food-discovery.js';
import { shouldWriteGeneratedDish } from '../../shared/generate-dish.js';

const recipes = [
  { id: 'jollof', title: 'Jollof Rice', cuisine: 'Nigeria', country: 'Nigeria', minutes: 90, meals: ['dinner'], ingredients: [{ name: 'Rice', amount: '2 cups' }], steps: [{ text: 'Simmer the rice.' }] },
  { id: 'padthai', title: 'Pad Thai', cuisine: 'Thai', country: 'Thailand', minutes: 47, meals: ['dinner'], ingredients: [{ name: 'Rice noodles', amount: '200 g' }], steps: [{ text: 'Toss the noodles.' }] },
];

describe('food discovery', () => {
  it('recognizes Githeri with no published recipe', () => {
    const found = searchCatalog(recipes, { q: 'GITHERI' });
    assert.equal(found.recipes.length, 0);
    assert.equal(found.dishes[0].name, 'Githeri');
    assert.equal(found.dishes[0].recipe, false);
    assert.match(found.dishes[0].countries.join(' '), /Kenya/);
    assert.match(found.dishes[0].summary, /maize-and-bean/);
    assert.ok(found.relatedDishes.some((dish) => dish.name === 'Ugali'));
    assert.equal(shouldWriteGeneratedDish('githeri', { unlisted: true, dish: true }), true);
  });

  it('keeps a published recipe ahead of a missing dish', () => {
    const found = searchCatalog(recipes, { q: 'jollof' });
    assert.equal(found.recipes[0].id, 'jollof');
    assert.equal(found.clarifications, undefined);
  });

  it('opens a country collection from a phrase', () => {
    const gambia = interpretPlaceQuery('all recipes from Gambia');
    assert.equal(gambia.clarify, false);
    assert.equal(gambia.code, 'GM');
    const found = searchCatalog(recipes, { q: 'all recipes from Gambia' });
    assert.equal(found.geographic.code, 'GM');
    assert.equal(found.recipes.some((recipe) => recipe.id === 'jollof'), false);
  });

  it('asks before treating an ambiguous place spelling as a dish', () => {
    const place = interpretPlaceQuery('sao polo');
    assert.equal(place.clarify, true);
    assert.ok(place.choices.some((choice) => choice.name === 'São Paulo'));
    assert.ok(place.choices.some((choice) => /Tom/i.test(choice.name)));
  });

  it('calls a misspelling the dish, and an ingredient mention an ingredient mention', () => {
    const githeri = { title: 'Githeri', description: 'A maize-and-bean dish.', ingredients: [{ name: 'Canned maize' }, { name: 'Kidney beans' }] };
    const spelling = searchResultLine('githeru', [githeri]);
    assert.equal(spelling, 'Showing Githeri for “githeru”.');
    assert.equal(/ingredient|description|mention/i.test(spelling), false);
    assert.equal(searchResultLine('GITHERI', [githeri]), '1 recipe matches “GITHERI”.');
    assert.equal(searchResultLine('maize', [githeri]), '1 recipe mentions “maize” in the ingredients or description.');
    const found = searchCatalog([{ ...githeri, id: 'githeri', steps: [{ text: 'Simmer the maize and beans.' }] }], { q: 'githeru' });
    assert.equal(found.corrected, 'githeri');
    assert.equal(found.recipes[0].title, 'Githeri');
  });

  it('does not turn Mofongo into Mbongo or Couscous into Corn fufu', () => {
    const mbongo = { id: 'mbongotchobi', title: 'Mbongo Tchobi', cuisine: 'Cameroon', country: 'Cameroon', minutes: 50, meals: ['dinner'], ingredients: [{ name: 'Fish', amount: '1 kg' }], steps: [{ text: 'Simmer the fish in mbongo spice.' }] };
    const asked = searchCatalog([mbongo], { q: 'mofongo' });
    assert.equal(asked.corrected || '', '');
    assert.equal(asked.recipes.length, 0);
    assert.equal(nearSpelling('mofongo', 'Mbongo Tchobi'), false);
    const couscous = searchCatalog([], { q: 'couscous' });
    assert.equal(couscous.dishes.some((dish) => dish.name === 'Corn fufu'), false);
    const french = searchCatalog([], { q: 'Couscous de maïs' });
    assert.equal(french.dishes[0].name, 'Corn fufu');
    const spelled = searchCatalog([], { q: 'githeru' });
    assert.equal(spelled.corrected, 'githeri');
    assert.equal(spelled.dishes[0].name, 'Githeri');
    assert.equal(spelled.recipes.length, 0);
  });

  it('opens São Paulo as a city inside Brazil', () => {
    const place = interpretPlaceQuery('São Paulo');
    assert.equal(place.clarify, false);
    assert.equal(place.kind, 'city');
    assert.equal(place.code, 'BR');
  });
});
