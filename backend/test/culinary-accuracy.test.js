import assert from 'assert/strict';
import { recipes } from '../data.js';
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
    assert.match(String(oil.unit), /cup/i);
    assert.ok(Number(String(oil.amount).includes('/') ? 0.5 : oil.amount) >= 0.5 || String(oil.amount) === '1/2');
    assert.equal(catalog.preparationStyle, 'home-adaptation');
    const live = assessCulinaryAccuracy(catalog);
    assert.ok(!live.findings.some((item) => item.code === 'light-unlabeled'), live.findings);
    assert.ok(!live.findings.some((item) => item.code === 'dish-discourages-stock'), live.findings);
  });

  it('flags generic stock on Ndolé and passes reserved cooking liquid', () => {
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
    assert.ok(catalog.ingredients.some((item) => /reserved meat cooking liquid/i.test(item.name)));
    assert.ok(!catalog.ingredients.some((item) => /^stock$/i.test(item.name)));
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
