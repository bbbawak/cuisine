import assert from 'node:assert/strict';
import { recipes } from '../data.js';
import { nearSpelling, searchCatalog } from '../../shared/catalog-search.js';
import { acceptanceErrors, reviewFindings, PROMPT_VERSION, SCHEMA_VERSION } from '../../shared/recipe-schema.js';
import { classifyQuery, recipeMatchKind } from '../../shared/dish-identity.js';

const plate = (title, extra = {}) => ({ id: title.toLowerCase().replace(/[^a-z0-9]+/g, '-'), title, cuisine: 'Test', minutes: 30, prepMinutes: 10, cookMinutes: 20, waitMinutes: 0, servings: 4, ingredients: [{ name: 'Onion', amount: '1', unit: 'pcs' }, { name: 'Oil', amount: '1', unit: 'tbsp' }], steps: ['Warm the oil and cook the onion for 10 minutes, until soft.', 'Simmer for 20 minutes, until the onion is sweet.'], ...extra });

describe('dish identity', () => {
  it('does not open a different dish that only shares letters or an ingredient', () => {
    const extras = [
      plate('Kimchi Fried Rice'),
      plate('Kuwaiti Spiced Rice'),
      plate('Okro Soup', { ingredients: [{ name: 'Okra', amount: '200', unit: 'g' }, { name: 'Pepper', amount: '1', unit: 'pcs' }] }),
      plate('Agushie stew'),
      plate('Hearty Chicken Dumpling Soup'),
    ];
    const list = [...recipes, ...extras];
    const miss = (query, banned) => {
      const found = searchCatalog(list, { q: query });
      const shown = [...found.recipes, ...(found.related || [])].map((recipe) => recipe.title);
      assert.equal(shown.some((title) => banned.test(title)), false, `${query}: ${shown.join(', ')}`);
    };
    miss('kilichi', /kimchi/i);
    miss('chin chin', /kung pao/i);
    miss('meat pie', /kuwaiti/i);
    miss('gumbo', /okro/i);
    miss('fufu', /agushie|egusi/i);
    miss('water fufu', /agushie|egusi/i);
    miss('pepper soup', /egusi/i);
    const kimchi = searchCatalog(list, { q: 'kimchi' });
    assert.equal(kimchi.recipes.some((recipe) => /fried rice/i.test(recipe.title)), false);
    assert.equal(kimchi.related.some((recipe) => /fried rice/i.test(recipe.title)), true);
    miss('soya', /suya/i);
    assert.equal(nearSpelling('kilichi', 'Kimchi Fried Rice'), false);
    assert.equal(nearSpelling('soya', 'Beef Suya'), false);
    assert.equal(searchCatalog(recipes, { q: 'suya' }).recipes.some((recipe) => recipe.id === 'suya'), true);
  });

  it('keeps a simplified shakshuka out of the standard dish result', () => {
    const found = searchCatalog(recipes, { q: 'shakshuka' });
    assert.equal(found.recipes.some((recipe) => recipe.id === 'shakshuka'), false);
    assert.equal(found.adaptations[0].id, 'shakshuka');
    assert.equal(recipeMatchKind('shakshuka', recipes.find((recipe) => recipe.id === 'shakshuka')), 'adaptation');
  });

  it('asks for a version when the dish name is broad', () => {
    const found = searchCatalog([plate('Hearty Chicken Dumpling Soup')], { q: 'dumplings' });
    assert.equal(found.recipes.length, 0);
    assert.ok(found.clarifications.some((choice) => choice.label === 'Chinese dumplings (jiaozi)'));
    assert.ok(found.clarifications.some((choice) => choice.name === 'Pierogi'));
    assert.ok(found.clarifications.some((choice) => /dumpling soup/i.test(choice.label)));
    assert.equal(classifyQuery('dumplings', []).status, 'needs_clarification');
  });

  it('recognizes name-only dishes without pretending a recipe is saved', function () {
    this.timeout(60000); // Full catalog regression on slower CI runners.
    for (const name of ['Githeri', 'Khachapuri', 'Nasi lemak', 'Palak paneer', 'Shawarma', 'Laksa', 'Okonomiyaki', 'Sinigang']) {
      const found = searchCatalog(recipes, { q: name });
      assert.equal(found.recipes.length, 0, name);
      assert.equal(found.dishes.some((dish) => dish.name.toLowerCase() === name.toLowerCase() && !dish.recipe), true, name);
      assert.equal(classifyQuery(name, recipes).status, 'resolving', name);
    }
    // Shepherd's pie now has a written holiday recipe, which must win over a name-only entry.
    assert.ok(searchCatalog(recipes, { q: "Shepherd's pie" }).recipes.some((recipe) => recipe.id === 'hol-shepherds-pie'));
    // Bulgogi now has a written catalog recipe, which must win over a name-only entry.
    assert.deepEqual(searchCatalog(recipes, { q: 'Bulgogi' }).recipes.map((recipe) => recipe.id), ['hol-bulgogi']);
    // Moqueca shipped with a saved recipe, so its dish entry links to it instead of claiming none.
    assert.equal(searchCatalog(recipes, { q: 'Moqueca' }).dishes.some((dish) => dish.name === 'Moqueca' && dish.recipe), true);
  });

  it('rejects an invalid draft and a draft for the wrong dish', () => {
    const bad = { title: 'Kilichi', servings: 0, ingredients: [], steps: ['Cook until done.'], minutes: -1 };
    assert.ok(acceptanceErrors(bad, { query: 'kilichi' }).length > 2);
    const wrong = { ...plate('Kimchi Fried Rice'), servings: 4, promptVersion: PROMPT_VERSION, schemaVersion: SCHEMA_VERSION, provenance: 'ai-generated', verificationStatus: 'kitchen-tested' };
    assert.ok(acceptanceErrors(wrong, { query: 'kilichi' }).some((error) => /different dish|kitchen-tested/i.test(error)));
    const ready = { ...plate('Githeri', { ingredients: [{ name: 'Canned maize', amount: '2', unit: 'cups' }, { name: 'Canned kidney beans', amount: '2', unit: 'cups' }], steps: ['Simmer the canned maize and canned kidney beans for 20 minutes, until they are hot and the sauce is thick.', 'Rest the pot for 10 minutes, until the steam settles.'] }), provenance: 'ai-generated', verificationStatus: 'not-kitchen-tested', description: 'AI-assisted draft. Not kitchen-tested.' };
    assert.deepEqual(acceptanceErrors(ready, { query: 'githeri' }), []);
    assert.deepEqual(reviewFindings(plate('Okro Soup'), { query: 'gumbo' }), ['The dish identity does not match the request.']);
  });
});
