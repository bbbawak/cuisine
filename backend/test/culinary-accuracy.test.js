import assert from 'assert/strict';
import { recipes } from '../data.js';
import { pantryReadiness } from '../../shared/pantry-match.js';
import {
  assessCulinaryAccuracy,
  auditRecipeCollection,
  classifyLiquid,
  regressionTargets,
  stageCorrection,
} from '../../shared/culinary-accuracy.js';

describe('Culinary Accuracy Engine', () => {
  it('distinguishes stockfish, cubes, reserved liquid, and bare stock', () => {
    assert.equal(classifyLiquid('Stockfish'), 'stockfish');
    assert.equal(classifyLiquid('Seasoning cube'), 'seasoning_cube');
    assert.equal(classifyLiquid('Reserved meat cooking liquid', 'from boiling beef'), 'reserved_cooking_liquid');
    assert.equal(classifyLiquid('Stock'), 'generic_stock');
    assert.equal(classifyLiquid('Water'), 'plain_water');
  });

  it('flags a light unlabeled Eru palm oil pot and accepts the labeled home adaptation', () => {
    const light = {
      id: 'eru',
      title: 'Eru',
      servings: 4,
      ingredients: [
        { name: 'Eru leaves', amount: '400', unit: 'g' },
        { name: 'Waterleaf', amount: '300', unit: 'g' },
        { name: 'Palm oil', amount: '3', unit: 'tbsp' },
        { name: 'Smoked fish', amount: '200', unit: 'g' },
      ],
      steps: ['Cook waterleaf.', 'Add eru.', 'Add palm oil.'],
    };
    const lightResult = assessCulinaryAccuracy(light);
    assert.ok(lightResult.findings.some((item) => item.code === 'light-unlabeled' || item.code === 'quantity-low'), lightResult.findings);

    const catalog = recipes.find((recipe) => recipe.id === 'eru');
    assert.ok(catalog);
    const oil = catalog.ingredients.find((item) => /palm oil/i.test(item.name));
    assert.ok(oil);
    assert.deepEqual([oil.amount, oil.unit], ['500', 'ml']);
    assert.equal(catalog.preparationStyle, 'home-adaptation');
    const live = assessCulinaryAccuracy(catalog);
    assert.ok(!live.findings.some((item) => item.code === 'light-unlabeled'), live.findings);
    assert.ok(!live.findings.some((item) => item.code === 'dish-discourages-stock'), live.findings);
  });

  it('flags generic stock on Ndolé and checks that the catalog version makes its cooking liquid', () => {
    const bad = {
      id: 'ndole',
      title: 'Ndole',
      servings: 4,
      ingredients: [
        { name: 'Bitterleaf', amount: '300', unit: 'g' },
        { name: 'Peanut butter', amount: '4', unit: 'tbsp' },
        { name: 'Stock', amount: '1', unit: 'cup' },
      ],
      steps: ['Boil bitterleaf.', 'Stir peanut butter into hot stock.'],
    };
    const badResult = assessCulinaryAccuracy(bad);
    assert.ok(badResult.findings.some((item) => item.code === 'generic-stock' || item.code === 'dish-discourages-stock'), badResult.findings);

    const catalog = recipes.find((recipe) => recipe.id === 'ndole');
    assert.equal(catalog.servings, 6);
    assert.equal(catalog.minutes, catalog.prepMinutes + catalog.cookMinutes);
    assert.match(catalog.ingredients.find((item) => item.name === 'Bitterleaf').note, /then weigh/);
    const reserve = catalog.steps.findIndex((step) => /reserve the cooking liquid/i.test(step));
    const use = catalog.steps.findIndex((step) => /stir in reserved beef cooking liquid/i.test(step));
    assert.ok(reserve >= 0 && use > reserve);
    assert.match(catalog.steps[2], /boil.*blend/i);
    assert.match(catalog.steps[3], /coat the spoon/i);
    assert.equal(catalog.originSources.length, 2);
    assert.ok(!assessCulinaryAccuracy(catalog).findings.some((item) => ['generic-stock', 'dish-discourages-stock'].includes(item.code)));

    const shopping = pantryReadiness(catalog, [], { servings: 3, assumeStaples: false });
    assert.deepEqual(shopping.missing.map((item) => item.name), ['Bitterleaf', 'Beef stew meat', 'Raw shelled groundnuts', 'Onion', 'Garlic', 'Oil']);
    assert.equal(shopping.missing.find((item) => item.name === 'Beef stew meat').amount, 250);
    assert.deepEqual(pantryReadiness(catalog, [], { assumeStaples: true }).assumed, ['Oil']);
  });

  it('stages corrections without mutating the live recipe object', () => {
    const recipe = { id: 'eru', title: 'Eru', ingredients: [{ name: 'Palm oil', amount: '3', unit: 'tbsp' }], servings: 4 };
    const staged = stageCorrection(recipe, { ingredients: [{ name: 'Palm oil', amount: '1/2', unit: 'cup' }] }, 'Raise palm oil; label adaptation.');
    assert.equal(staged.status, 'pending-review');
    assert.equal(staged.approvalRequired, true);
    assert.equal(recipe.ingredients[0].amount, '3');
  });

  it('runs a collection audit summary and keeps regression targets', () => {
    const report = auditRecipeCollection(recipes);
    assert.ok(report.total >= 40);
    assert.equal(typeof report.reviewRequired, 'number');
    assert.ok(regressionTargets().some((item) => item.id === 'eru'));
  });
});
