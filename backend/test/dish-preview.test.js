import assert from 'node:assert/strict';
import { recipes } from '../data.js';
import { previewDishes } from '../../shared/dish-preview.js';

const names = (q) => previewDishes(q, 8);

describe('curated dish preview', () => {
  it('keeps independent known dish names available when the curated catalog is empty',()=>{assert.ok(names('butternut squ').suggestions.some(item=>/butternut squash soup/i.test(item.label)));});
  it('corrects jellof rice to Jollof and keeps Thieboudienne related', () => {
    const found = names('jellof rice');
    assert.equal(found.suggestions[0].label, 'Jollof rice');
    assert.equal(found.suggestions[0].recipeId, 'jollof');
    assert.ok(found.suggestions[0].cuisines.includes('Nigeria'));
    assert.ok(found.suggestions[0].cuisines.includes('Ghana'));
    assert.deepEqual(found.related.map((item) => item.label), ['Thieboudienne']);
    assert.equal(found.corrected, 'Jollof rice');
  });
  it('recognizes jolof, jollof, egusi, eru and ndole', () => {
    assert.equal(names('gith').suggestions[0].label, 'Githeri');
    assert.equal(names('gith').suggestions.some((item) => /biscuit/i.test(item.label)), false);
    assert.equal(names('chin').suggestions.some((item) => /chinese/i.test(item.label)), false);
    assert.equal(names('chin').suggestions[0].label, 'Chin chin');
    assert.equal(names('koki').suggestions.some((item) => /kosi/i.test(item.label)), false);
    assert.ok(names('Cameroon chicken').suggestions.length);
    assert.ok(names('Cameroon chicken').suggestions.every((item) => (item.cuisines || []).includes('CM') || (item.cuisines || []).includes('Cameroon')));
    assert.ok(names('São Paulo').suggestions.some((item) => item.label === 'Feijoada' || item.label === 'Moqueca'));
    assert.ok(names('sao polo').suggestions.some((item) => item.label === 'São Paulo'));
    assert.ok(previewDishes('French onion', 4, recipes).suggestions.some((item) => item.label === 'French Onion Soup'));
    assert.equal(previewDishes('chin', 4, recipes).suggestions.some((item) => /kung pao|chinese/i.test(item.label)), false);
    assert.equal(names('jolof ric').suggestions[0].label, 'Jollof rice');
    assert.ok(/^arroz\b/i.test(names('arroz').suggestions[0].label));
    assert.ok(names('arr').suggestions.some((item) => /^arroz\b/i.test(item.label)));
    assert.equal(names('jolof').suggestions[0].recipeId, 'jollof');
    assert.equal(names('jollof').corrected, '');
    assert.equal(names('egusi').suggestions[0].recipeId, 'egusi');
    assert.equal(names('eru').suggestions.length, 1);
    assert.equal(names('eru').suggestions[0].label, 'Eru');
    assert.equal(names('ndole').suggestions[0].recipeId, 'ndole');
  });
  it('recognizes a natural country browse without advertising another country’s recipe', () => {
    const gambia = previewDishes('food from Gambia', 24, recipes);
    assert.ok(gambia.total >= 10);
    assert.ok(gambia.suggestions.some(item => item.label === 'Domoda' && !item.recipeId));
    assert.ok(gambia.suggestions.some(item => item.label === 'Jollof' && !item.recipeId));
    assert.ok(gambia.suggestions.every(item => item.cuisines.includes('Gambia')));
  });
  it('ranks literal arroz ahead of translated rice matches', () => {
    assert.match(previewDishes('arroz', 8, recipes).suggestions[0].label, /^arroz/i);
  });
  it('spreads chicken and rice across cuisines that are actually recorded', () => {
    const chicken = names('chicken').suggestions;
    // About 40 chicken dishes are recorded since December 2026; the named ones are found by their own words.
    assert.ok(names('jerk').suggestions.some((item) => item.label === 'Jerk chicken'));
    assert.ok(names('poulet').suggestions.some((item) => item.label === 'Poulet DG' && item.recipeId === 'poulet-dg'));
    assert.ok(names('chicken tagine').suggestions.some((item) => item.label === 'Chicken tagine'));
    assert.ok(new Set(chicken.flatMap((item) => item.cuisines)).size >= 4);
    const rice = names('rice').suggestions;
    assert.ok(new Set(rice.flatMap((item) => item.cuisines)).size >= 3);
    assert.ok(names('jollof').suggestions.some((item) => item.recipeId === 'jollof'));
    for (const label of ['Paella', 'Biryani', 'Nasi goreng']) assert.ok(names(label).suggestions.some((item) => item.label === label), label);
  });
  it('lists the dishes recorded for a meal, and every recorded meal together', () => {
    const breakfast = names('breakfast');
    assert.ok(breakfast.suggestions.some((item) => item.label === 'Shakshuka'));
    assert.ok(breakfast.total >= breakfast.suggestions.length);
    const all = names('all meals');
    assert.ok(all.total >= breakfast.total);
    assert.ok(all.suggestions.length);
  });
  it('does not invent a breakfast tag or a fried-rice dish', () => {
    const breakfast = names('Nigerian breakfast');
    assert.match(breakfast.mealNote, /breakfast/);
    assert.ok(breakfast.suggestions.every((item) => item.cuisines.includes('Nigeria')));
    const fried = names('fried rice');
    assert.ok(fried.suggestions.every((item) => item.label !== 'Fried rice'));
    assert.ok(fried.suggestions.some((item) => item.label === 'Kimchi fried rice'));
    assert.equal(names('').total, 0);
  });
  it('lists Cameroon dishes and soups from more than one region', () => {
    assert.ok(names('Cameroon').suggestions.some((item) => item.label === 'Eru'));
    const soups = names('soup').suggestions;
    assert.ok(new Set(soups.map((item) => item.cuisines[0])).size >= 4);
  });
  it('does not treat an ordinary food word as a misspelled dish', () => {
    for (const word of 'rice beans chicken soup eggs fish pasta bread stew salad pie okra cheese beef noodles potato banana corn lamb pork plantain lentils'.split(' ')) assert.equal(names(word).corrected, '', word);
    assert.equal(names('jellof').corrected, 'Jollof');
    assert.equal(names('biriyani').corrected, 'Biryani');
  });
});
