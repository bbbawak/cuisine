import assert from 'node:assert/strict';
import { recipes } from '../data.js';
import { searchCatalog } from '../../shared/catalog-search.js';

const search = (q, extra = {}) => searchCatalog(recipes, { q, mode: 'all', ...extra });
const ids = (result) => result.recipes.map((recipe) => recipe.id);
const MEATS = /\b(goat|chicken|beef|pork|lamb|mutton|turkey|duck|ham|bacon|sausage|fish|salmon|shrimp|prawn|cod|tuna|lobster|crab|oyster|anchov)/i;
const hasMeat = (recipe) => (recipe.ingredients || []).some((item) => MEATS.test(item.name));

describe('real search journeys', () => {
  it('reads an unfinished sentence without inventing a food after the trailing "and"', async () => {
    const { interpretCookingRequest } = await import('../../shared/cooking-intent.js');
    assert.deepEqual(interpretCookingRequest('pepper with goat meat and').required, ['goat meat']);
    assert.deepEqual(interpretCookingRequest('chicken with rice and').required, ['rice']);
    assert.deepEqual(interpretCookingRequest('with beans and plantain and').required, ['beans', 'plantain']);
  });

  it('completes a long phrase as a whole, never with unrelated ingredients', () => {
    const found = search('pepper with goat meat and');
    for (const name of found.completions || []) assert.match(name, /goat/i, `${name} fits the phrase`);
  });

  it('"pepper with goat meat and" reads as a spicy goat dish and does not invent an ingredient after the "and"', () => {
    const result = search('pepper with goat meat and');
    const found = ids(result);
    assert.equal(found[0], 'peppered-goat-meat');
    assert.ok(found.includes('goat-pepper-soup'));
    assert.ok(found.indexOf('peppered-goat-meat') < found.indexOf('goat-pepper-soup') || found.indexOf('goat-pepper-soup') < found.indexOf('curry-goat'));
    assert.ok(!found.includes('pepperpot'), 'a weak relative is not a primary match');
    for (const recipe of result.recipes) assert.ok((recipe.ingredients || []).some((item) => /goat/i.test(item.name)), `${recipe.id} contains goat`);
  });

  it('keeps Asun, goat pepper soup and Jamaican curry goat as three different dishes', () => {
    assert.deepEqual(ids(search('Nigerian asun')), ['peppered-goat-meat']);
    assert.deepEqual(ids(search('goat meat pepper soup')), ['goat-pepper-soup']);
    assert.deepEqual(ids(search('Jamaican curry goat')), ['curry-goat']);
    assert.equal(new Set(['peppered-goat-meat', 'goat-pepper-soup', 'curry-goat']).size, 3);
  });

  it('finds the Cameroon and Nigeria pepper soup under either country, and does not drop the goat', () => {
    assert.deepEqual(ids(search('Cameroonian pepper soup with goat')), ['goat-pepper-soup']);
    assert.ok(ids(search('Nigerian pepper soup')).includes('goat-pepper-soup'));
  });

  it('ranks the preparation that was asked for above a dish that only shares an ingredient', () => {
    const found = ids(search('goat pepper'));
    assert.ok(found.indexOf('goat-pepper-soup') < found.indexOf('curry-goat') || !found.includes('curry-goat'));
    assert.ok(found.indexOf('peppered-goat-meat') < found.indexOf('curry-goat') || !found.includes('curry-goat'));
  });

  it('does not tell a cook that goat meat is missing from Cuisine when it is only the second ingredient that is missing', () => {
    const result = search('pepper soup with goat meat and chicken');
    assert.equal(result.total, 0, 'no recipe has both, and none is passed off as a match');
    assert.match(result.notice || '', /goat meat and chicken/);
  });

  it('understands "traditional", "authentic" and "classic" as wording, not as ingredients', () => {
    assert.ok(ids(search('traditional Nigerian breakfast')).includes('akara'));
    assert.deepEqual(ids(search('authentic jollof rice')), ids(search('jollof rice')));
  });

  it('opens okro soup and Cameroon food', () => {
    for (const recipe of search('okro soup').recipes) assert.match(JSON.stringify(recipe.ingredients), /okra|okro/i, `${recipe.id} uses okra`);
    assert.equal(ids(search('ndole'))[0], 'ndole');
    const cameroon = search('food from Cameroon');
    assert.ok(cameroon.total >= 10);
    for (const recipe of cameroon.recipes) assert.ok(/cameroon/i.test(`${recipe.cuisine} ${(recipe.countries || []).join(' ')} ${recipe.country || ''}`), recipe.id);
  });

  it('never returns a recipe that breaks a hard limit', () => {
    const vegetarian = search('vegetarian dinner under 30 minutes');
    assert.ok(vegetarian.total > 0);
    for (const recipe of vegetarian.recipes) { assert.ok(!hasMeat(recipe), `${recipe.id} has meat`); assert.ok(Number(recipe.minutes) <= 30, `${recipe.id} takes ${recipe.minutes}`); }
    const noOven = search('chicken dinner without an oven');
    for (const recipe of noOven.recipes) {
      assert.ok(hasMeat(recipe) && (recipe.ingredients || []).some((item) => /chicken/i.test(item.name)), `${recipe.id} has chicken`);
      assert.doesNotMatch(`${(recipe.equipment || []).join(' ')} ${(recipe.steps || []).join(' ')}`, /\boven\b|\bbake\b|\broast\b|\bbroil/i, `${recipe.id} needs an oven`);
    }
    const conflict = search('vegetarian goat pepper soup');
    assert.equal(conflict.total, 0, 'a vegetarian filter never lets goat through');
    assert.ok(!ids(conflict).some((id) => /goat/.test(id)));
  });

  it('says plainly when a dish is unknown instead of returning something unrelated', () => {
    const result = search('xyzzyberry quibblepie');
    assert.equal(result.total, 0);
    assert.deepEqual(ids(result), []);
  });

  it('holds under random combinations of foods, places and limits (never throws, never breaks a hard filter)', function randomized() {
    this.timeout(60000);
    let seed = 20261115;
    const next = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
    const pick = (list) => list[Math.floor(next() * list.length)];
    const foods = ['goat', 'chicken', 'rice', 'tomato', 'okra', 'beans', 'fish', 'beef', 'plantain', 'pepper', 'peanut', 'egg', 'lentil', 'corn', 'cassava'];
    const places = ['', 'Nigerian', 'Cameroonian', 'Haitian', 'Italian', 'Indian', 'Mexican', 'Ghanaian'];
    const frames = ['{p} {f} soup', '{f} with {g}', '{p} {f} and', 'something with {f} and {g}', '{f} dinner under 30 minutes', 'vegetarian {p} {f}', 'what can I make with {f}'];
    for (let round = 0; round < 80; round += 1) {
      const q = pick(frames).replace('{p}', pick(places)).replace('{f}', pick(foods)).replace('{g}', pick(foods)).replace(/\s+/g, ' ').trim();
      const result = search(q);
      assert.ok(Array.isArray(result.recipes), q);
      assert.ok(new Set(ids(result)).size === ids(result).length, `${q}: no duplicates`);
      if (/^vegetarian/.test(q)) for (const recipe of result.recipes) assert.ok(!hasMeat(recipe), `${q}: ${recipe.id} has meat`);
      if (/under 30 minutes/.test(q)) for (const recipe of result.recipes) assert.ok(Number(recipe.minutes) <= 30, `${q}: ${recipe.id}`);
    }
  });
});

describe('picture identity', () => {
  it('never maps one picture file to dishes from different cuisines, and never gives a recipe a stand-in', () => {
    const owners = new Map();
    for (const recipe of recipes) {
      if (!recipe.image || /^https?:/.test(recipe.image)) continue;
      const list = owners.get(recipe.image) || [];
      list.push(recipe);
      owners.set(recipe.image, list);
    }
    for (const [file, list] of owners) assert.equal(new Set(list.map((recipe) => recipe.cuisine)).size, 1, `${file} is shared by ${list.map((recipe) => `${recipe.id} (${recipe.cuisine})`).join(', ')}`);
    for (const id of ['peppered-goat-meat', 'goat-pepper-soup']) assert.equal(recipes.find((recipe) => recipe.id === id).image, '', `${id} shows no picture until a verified one exists`);
  });
});
