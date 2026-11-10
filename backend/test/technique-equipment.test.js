import assert from 'node:assert/strict';
import { recipes } from '../data.js';
import { interpretCookingRequest, recipeNeedsGear } from '../../shared/cooking-intent.js';
import { searchCatalog } from '../catalog-search.js';
import { interpretPlaceQuery, interpretRegionQuery } from '../../shared/food-discovery.js';

const make = (steps, extra = {}) => ({ id: 'x', title: 'Test dish', steps, ingredients: [{ name: 'rice', amount: '1', unit: 'cup' }], ...extra });

describe('cooking method and missing equipment', () => {
  it('reads a method only when it is an instruction, not a dish name', () => {
    assert.equal(interpretCookingRequest('how to grill fish').technique, 'grill');
    assert.equal(interpretCookingRequest('how to grill fish').dish, 'fish');
    assert.equal(interpretCookingRequest('steam vegetables').technique, 'steam');
    assert.equal(interpretCookingRequest('air fryer fish').technique, 'air fryer');
    assert.equal(interpretCookingRequest('baked beans').technique, '');
    assert.equal(interpretCookingRequest('baked beans').dish, 'baked beans');
  });

  it('reads "without a oven" as missing equipment, not as a food to leave out', () => {
    const heard = interpretCookingRequest('lunch without a oven');
    assert.deepEqual(heard.excludedGear, ['oven']);
    assert.deepEqual(heard.excluded, []);
    assert.deepEqual(interpretCookingRequest('dessert with no blender').excludedGear, ['blender']);
    assert.deepEqual(interpretCookingRequest('jollof without an onion').excluded, ['onion']);
    assert.deepEqual(interpretCookingRequest('jollof without an onion').excludedGear, []);
  });

  it('names the equipment a written method needs', () => {
    assert.equal(recipeNeedsGear(make(['Bake at 200C for 25 minutes until golden.']), 'oven'), true);
    assert.equal(recipeNeedsGear(make(['Roast the pepper until the skin blisters.']), 'oven'), true);
    assert.equal(recipeNeedsGear(make(['Simmer in a pot over low heat for 20 minutes until tender.']), 'oven'), false);
    assert.equal(recipeNeedsGear(make(['Blend the soup until smooth.']), 'blender'), true);
    assert.equal(recipeNeedsGear(make(['Simmer in a pot for 20 minutes.']), 'stove'), true);
  });

  it('never returns a recipe that needs the oven for an oven-free search', () => {
    const result = searchCatalog(recipes, { q: 'dinner without an oven' });
    for (const recipe of result.recipes) assert.equal(recipeNeedsGear(recipe, 'oven'), false, `${recipe.title} needs an oven`);
    assert.match(result.notice || '', /oven/i);
  });

  it('says so when no recipe matches the method, instead of showing unrelated recipes', () => {
    const result = searchCatalog(recipes, { q: 'smoke zzzfoodthatdoesnotexist' });
    assert.equal(result.recipes.length, 0);
  });

  it('reads plant-based, meat-free and coeliac wording as diets', () => {
    assert.equal(interpretCookingRequest('plant-based stew').diet, 'vegan');
    assert.equal(interpretCookingRequest('meatless stew').diet, 'vegetarian');
    const result = searchCatalog(recipes, { q: 'coeliac friendly rice' });
    for (const recipe of result.recipes) assert.ok(!/\bwheat flour\b|\bsoy sauce\b/i.test(JSON.stringify(recipe.ingredients)), recipe.title);
  });

  it('reads "using a, b, c" as the whole list of foods', () => {
    assert.deepEqual(interpretCookingRequest('dinner using onion, tomato, garlic').required, ['onion', 'tomato', 'garlic']);
  });

  it('names festivals as occasions so the page can say it keeps no festival menus', () => {
    assert.equal(interpretCookingRequest('Diwali dinner ideas').occasion, 'diwali');
    assert.equal(interpretCookingRequest('what should I cook for Eid al-Fitr').occasion, 'eid al-fitr');
    const result = searchCatalog(recipes, { q: 'Diwali dinner ideas' });
    assert.match(result.notice || '', /diwali/i);
  });

  it('does not turn a dish name that is one edit from a country into that country', () => {
    assert.equal(interpretPlaceQuery('Pelau'), null);
    assert.equal(interpretPlaceQuery('Gambya').code, 'GM');
  });
});

describe('a near match is never presented as the dish that was asked for', () => {
  const shown = (result) => [...(result.recipes || []).map((recipe) => recipe.title), ...(result.dishes || []).map((dish) => dish.name)];

  it('does not spell-correct the request wrapper into a dish', () => {
    const result = searchCatalog(recipes, { q: "I'd like to make Bakso tonight" });
    assert.ok(!shown(result).includes('Sushi'));
  });

  it('does not fix one word of a multi-word dish and then show the other dish', () => {
    for (const q of ['Roti canai recipe', 'kothtuh roti', 'albanian baked lamb yogurt']) {
      const result = searchCatalog(recipes, { q });
      assert.ok(!shown(result).some((name) => /rösti|larb|pepián/i.test(name)), `${q} showed ${shown(result)}`);
    }
  });

  it('still finds a dish named inside a longer request and still corrects a single misspelled name', () => {
    assert.ok(shown(searchCatalog(recipes, { q: 'teach me to cook Jollof rice tonight' })).some((name) => /jollof/i.test(name)));
    assert.ok(shown(searchCatalog(recipes, { q: 'how to make jollof rice for 8 people' })).some((name) => /jollof/i.test(name)));
    assert.equal(searchCatalog(recipes, { q: 'jellof roce' }).corrected, 'jollof rice');
  });
});

describe('regions without an official country list', () => {
  it('writes out the common Middle East, Latin America, Balkans and Pacific Islands groupings', () => {
    const middleEast = interpretRegionQuery('Middle Eastern food');
    assert.ok(middleEast.codes.includes('LB') && middleEast.codes.includes('TR') && middleEast.codes.includes('IR'));
    assert.ok(!middleEast.codes.includes('AM') && !middleEast.codes.includes('GE'));
    assert.ok(interpretRegionQuery('Latin American food').codes.includes('MX'));
    assert.ok(!interpretRegionQuery('Latin American food').codes.includes('JM'));
    assert.ok(interpretRegionQuery('Balkan cuisine').codes.includes('RS'));
    const pacific = interpretRegionQuery('Pacific Islander food');
    assert.ok(pacific.codes.includes('FJ') && !pacific.codes.includes('AU'));
  });
});

describe('regions without an official country list', () => {
  it('writes out the common Middle East, Latin America, Balkans and Pacific Islands groupings', () => {
    const middleEast = interpretRegionQuery('Middle Eastern food');
    assert.ok(middleEast.codes.includes('LB') && middleEast.codes.includes('TR') && middleEast.codes.includes('IR'));
    assert.ok(!middleEast.codes.includes('AM') && !middleEast.codes.includes('GE'));
    assert.ok(interpretRegionQuery('Latin American food').codes.includes('MX'));
    assert.ok(!interpretRegionQuery('Latin American food').codes.includes('JM'));
    assert.ok(interpretRegionQuery('Balkan cuisine').codes.includes('RS'));
    const pacific = interpretRegionQuery('Pacific Islander food');
    assert.ok(pacific.codes.includes('FJ') && !pacific.codes.includes('AU'));
  });
});
