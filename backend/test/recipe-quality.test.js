import assert from 'node:assert/strict';
import { allergenNotes, applySafeCorrections, assessRecipe, auditRecipes } from '../../shared/recipe-quality.js';
import { recipes } from '../data.js';
import { dishRecords } from '../../shared/world.js';
import { emptyLibrary, saveOwnedRecipe } from '../creator-library.js';

const cookable = {
  title: 'Tomato rice',
  cuisine: 'Test',
  diet: [],
  servings: 2,
  prepMinutes: 5,
  cookMinutes: 10,
  waitMinutes: 0,
  minutes: 15,
  image: '/photos/rice.jpg',
  credit: 'Test kitchen',
  ingredients: [
    { name: 'Rice', amount: '1', unit: 'cup' },
    { name: 'Tomato', amount: '2', unit: 'pcs' },
    { name: 'Salt', amount: '1', unit: 'tsp' },
  ],
  steps: [
    'Rinse the rice. Warm a pot over medium heat and cook the chopped tomato for about 4 minutes, until it softens.',
    'Stir in the rice and a pinch of water. Simmer for about 6 minutes, until the rice is tender. Taste and add salt.',
  ],
};

describe('recipe quality gate', () => {
  it('accepts a complete home recipe without calling it verified', () => {
    const report = assessRecipe(cookable);
    assert.equal(report.status, 'pass');
    assert.equal(report.findings.some((finding) => finding.severity === 'critical'), false);
    assert.equal(cookable.steps[0].includes('medium heat'), true);
  });

  it('blocks unsafe or empty recipes and leaves the original text alone', () => {
    const rare = assessRecipe({ ...cookable, ingredients: [{ name: 'Chicken', amount: '1', unit: 'kg' }], steps: ['Heat a pan over medium heat and serve the chicken rare in the center.'] });
    assert.equal(rare.status, 'blocked');
    assert.equal(rare.findings.some((finding) => finding.code === 'food-safety'), true);
    const filler = assessRecipe({ ...cookable, steps: ['Cook until done'] });
    assert.equal(filler.status, 'blocked');
    const vegan = assessRecipe({ ...cookable, diet: ['vegan'], ingredients: [{ name: 'Chicken', amount: '1', unit: 'kg' }, { name: 'Salt', amount: '1', unit: 'tsp' }] });
    assert.equal(vegan.findings.some((finding) => finding.code === 'diet'), true);
    assert.equal(cookable.title, 'Tomato rice');
  });

  it('flags an unused ingredient and ignores a negated mention', () => {
    const unused = assessRecipe({ ...cookable, ingredients: [...cookable.ingredients, { name: 'Plantain', amount: '2', unit: 'pcs' }] });
    assert.equal(unused.findings.some((finding) => finding.code === 'ingredient-unused'), true);
    const negated = assessRecipe({ ...cookable, steps: [...cookable.steps, 'This pot does not use stock.'] });
    assert.equal(negated.findings.some((finding) => finding.code === 'step-ingredient' && /stock/.test(finding.message)), false);
  });

  it('does not treat a serving suggestion or the word palms as a missing food', () => {
    const served = assessRecipe({ ...cookable, steps: [...cookable.steps, 'Serve with plantain.'] });
    assert.equal(served.findings.some((finding) => finding.code === 'step-ingredient'), false);
    const cooked = assessRecipe({ ...cookable, steps: [...cookable.steps, 'Stir in the plantain and simmer until it is tender.'] });
    assert.equal(cooked.findings.some((finding) => finding.code === 'step-ingredient' && /plantain/.test(finding.message)), true);
    const hands = assessRecipe({ ...cookable, steps: [...cookable.steps, 'Rub the peas between your palms so the skins float off, then rinse them until they are white.'] });
    assert.equal(hands.findings.some((finding) => /palm/.test(finding.message)), false);
  });

  it('removes a contradictory diet label and leaves the written method unchanged', () => {
    const original = { ...cookable, diet: ['vegan'], ingredients: [{ name: 'Chicken', amount: '1', unit: 'kg' }, { name: 'Salt', amount: '1', unit: 'tsp' }] };
    const corrected = applySafeCorrections(original);
    assert.deepEqual(original.diet, ['vegan']);
    assert.deepEqual(corrected.recipe.diet, []);
    assert.equal(corrected.recipe.steps[0], original.steps[0]);
    assert.equal(assessRecipe(corrected.recipe).findings.some((finding) => finding.code === 'diet'), false);
  });

  it('flags a time that is shorter than the steps', () => {
    const report = assessRecipe({ ...cookable, prepMinutes: 1, cookMinutes: 1, waitMinutes: 0, minutes: 2 });
    assert.equal(report.findings.some((finding) => finding.code === 'time-mismatch'), true);
  });

  it('refuses to save a blocked recipe and still saves a reviewable private draft', () => {
    const library = emptyLibrary();
    assert.throws(() => saveOwnedRecipe(library, {
      personId: 'p1', name: 'Ada', privacy: 'public', title: 'Chicken', cuisine: 'Test',
      ingredients: [{ name: 'Chicken', amount: '1', unit: 'kg' }],
      steps: ['Heat a pan over medium heat and serve the chicken rare.'],
      prepMinutes: 5, cookMinutes: 10, waitMinutes: 0,
    }), /not ready to publish/);
    assert.equal(library.recipes.length, 0);
    const saved = saveOwnedRecipe(emptyLibrary(), {
      personId: 'p1', name: 'Ada', privacy: 'private', ...cookable, image: '',
      description: 'An authentic tomato rice.',
    });
    assert.equal(saved.privacy, 'private');
    assert.equal(saved.quality.status, 'review');
    assert.match(allergenNotes({ ingredients: [{ name: 'Crayfish', amount: '1', unit: 'tbsp' }], steps: [] }), /shellfish/);
    assert.equal(allergenNotes({ ingredients: [{ name: 'Butternut squash', amount: '800', unit: 'g' }, { name: 'heavy cream', amount: '100', unit: 'ml' }, { name: 'Coconut milk', amount: '1', unit: 'can' }], steps: ['Stir in the cream.'] }), 'Contains milk (heavy cream). Read from the ingredient list; check the labels of packaged foods such as stock, sauces and spice mixes.');
    assert.match(allergenNotes({ ingredients: [{ name: 'Groundnut paste', amount: '200', unit: 'g' }], steps: [] }), /^Contains peanut \(Groundnut paste\)/);
    assert.equal(allergenNotes({ ingredients: [{ name: 'Rice', amount: '1', unit: 'cup' }], steps: [] }), '');
  });

  it('audits the written catalog without rewriting it', () => {
    const before = JSON.stringify(recipes);
    const report = auditRecipes(recipes, dishRecords());
    assert.equal(JSON.stringify(recipes), before);
    assert.equal(report.audited, recipes.length);
    assert.equal(report.corrected, 0);
    const eru = report.items.find((item) => item.id === 'eru');
    assert.equal(eru.quality.status === 'blocked', false);
    assert.equal(report.pass + report.review + report.blocked, report.audited);
  });
});
