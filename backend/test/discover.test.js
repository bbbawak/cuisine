import assert from 'assert';
import { exactDishes } from '../../shared/dish-identity.js';
import { catalogDishPage, discover, dishRecords, matchDishes, mergeBundledDishes, recordedCountryCodes } from '../world.js';

describe('worldwide search', () => {
  it('lists countries from the first letter, including ones with no recipes', () => {
    const found = discover({ q: 'c' }).countries.map((country) => country.name);
    assert.ok(found.includes('Cameroon'));
    assert.ok(found.includes('Chad'));
    assert.ok(found.includes("Côte d'Ivoire"));
    assert.ok(found.includes('Canada'));
    assert.equal(discover({ q: 'kuwait' }).country.name, 'Kuwait');
    assert.ok(discover({ country: 'Chad' }).dishes.some((dish) => dish.name === 'Daraba'));
    assert.equal(discover({ country: 'Chad' }).dishes.every((dish) => dish.recipe === false), true);
  });

  it('records every West African groundnut soup kitchen, including Cameroon', () => {
    const dish = dishRecords().find((item) => item.name === 'Groundnut soup');
    for (const code of ['GH', 'NG', 'CM', 'SN', 'ML', 'GM', 'GN', 'GW', 'SL', 'LR', 'CI', 'BF', 'BJ', 'TG']) assert.ok(dish.countryCodes.includes(code), code);
    assert.ok(dish.countries.includes('Cameroon'));
    assert.deepEqual(recordedCountryCodes('groundnut-soup'), dish.countryCodes);
  });

  it('finds Côte d\'Ivoire from Ivory and from an unaccented spelling', () => {
    assert.equal(discover({ q: 'ivory' }).country.name, "Côte d'Ivoire");
    assert.equal(discover({ q: 'cote' }).countries.some((country) => country.name === "Côte d'Ivoire"), true);
  });

  it('shows Cameroon dishes that start with E, including names without a recipe', () => {
    const names = discover({ q: 'e', country: 'CM' }).dishes.map((dish) => dish.name);
    assert.ok(names.includes('Eru'));
    assert.ok(names.includes('Ekwang'));
    assert.ok(names.includes('Ekoki'));
    assert.ok(names.includes('Egusi soup'));
    const ekwang = discover({ q: 'ekwang', country: 'CM' }).dishes[0];
    assert.equal(ekwang.recipe, false);
    const eru = discover({ q: 'eru', country: 'CM' }).dishes[0];
    assert.equal(eru.recipeId, 'eru');
    const egusi = discover({ q: 'egusi', country: 'CM' }).dishes[0];
    assert.equal(egusi.shared, true);
  });

  it('finds the same Koki recipe from another name, a description, and a steamed or bean category', () => {
    assert.equal(discover({ q: 'koki beans' }).dishes.some((dish) => dish.recipeId === 'koki'), true);
    const described = matchDishes('cameroonian steamed bean pudding').map((dish) => dish.recipeId);
    assert.deepEqual(described, ['koki']);
    const steamed = matchDishes('steamed');
    assert.ok(steamed.some((dish) => dish.recipeId === 'koki'));
    assert.ok(steamed.every((dish) => /steam|koki/i.test(`${dish.name} ${dish.summary || ''} ${(dish.aliases || []).join(' ')}`)), 'every match is a steamed dish');
    const beans = matchDishes('beans').map((dish) => dish.recipeId);
    assert.ok(beans.includes('koki'));
    assert.ok(beans.includes('waakye'));
    assert.equal(matchDishes('central africa').some((dish) => dish.recipeId === 'koki'), true);
    assert.deepEqual(matchDishes('koki corn').map((dish) => dish.name), ['Koki corn']);
    assert.deepEqual(matchDishes('ekomba').map((dish) => dish.name), ['Ekomba']);
    assert.equal(matchDishes('ekomba')[0].recipeId, 'recipe-ekomba');
    assert.equal(catalogDishPage('ekomba').recipes[0].id, 'recipe-ekomba');
    assert.equal(exactDishes('komba')[0].name, 'Ekomba');
    assert.equal(matchDishes('kenyan beans and maize')[0].name, 'Githeri');
    assert.equal(exactDishes('kenyan beans and maize')[0].name, 'Githeri');
    assert.equal(matchDishes('central africa').some((dish) => dish.recipeId === 'jollof'), true);
  });

  it('keeps biscuits and gravy available when the database has no gravy dish', () => {
    const found = mergeBundledDishes([], 'Gravy');
    assert.equal(found.added, 1);
    assert.equal(found.results[0].name, 'Biscuits and gravy');
    // Since December 2026 the catalog has a biscuits and gravy recipe; the dish links to it.
    assert.equal(found.results[0].recipeId, 'am15-us-biscuits-and-gravy');
    assert.deepEqual(found.results[0].countryCodes, ['US']);
    const again = mergeBundledDishes([{ name: 'biscuits and gravy' }], 'gravy');
    assert.equal(again.added, 0);
  });
});
