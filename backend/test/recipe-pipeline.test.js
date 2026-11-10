import assert from 'node:assert/strict';
import { accuracyCost, applyDefiningConstraint, identifyDish, moreAccurate, retrieveEvidence, sameDish, validateRecipe } from '../../shared/recipe-pipeline.js';

const soup = {
  title: 'Hearty Chicken Dumpling Soup',
  cuisine: 'American',
  diet: [],
  servings: 4,
  prepMinutes: 15,
  cookMinutes: 35,
  waitMinutes: 0,
  minutes: 50,
  ingredients: [
    { name: 'boneless chicken thighs', amount: '450', unit: 'g' },
    { name: 'carrot', amount: '1', unit: 'pcs' },
    { name: 'onion', amount: '1', unit: 'pcs' },
    { name: 'flour', amount: '120', unit: 'g' },
    { name: 'chicken broth', amount: '4', unit: 'cups' },
    { name: 'salt', amount: '1', unit: 'tsp' },
  ],
  steps: [
    'Warm a pot over medium heat. Add the chopped onion and carrot and cook for about 4 minutes, until the onion is soft.',
    'Add the chicken and the broth. Simmer for about 20 minutes, until the chicken is firm.',
    'Stir the flour with a little broth, drop spoonfuls into the pot, cover, and cook for about 10 minutes, until the dumplings are fluffy. Taste and add the salt.',
  ],
};

describe('recipe pipeline', () => {
  it('keeps the draft with fewer method problems', () => {
    const unused = validateRecipe({ ...soup, ingredients: [...soup.ingredients, { name: 'Plantain', amount: '2', unit: 'pcs' }] }, { sources: [], note: '' });
    const clean = validateRecipe(soup, { sources: [], note: '' });
    assert.equal(accuracyCost(unused) > accuracyCost(clean), true);
    assert.equal(moreAccurate(unused, clean), clean);
    assert.equal(moreAccurate(clean, unused), clean);
  });

  it('keeps similarly named dishes apart', () => {
    assert.equal(sameDish('chicken dumpling soup', 'Hearty Chicken Dumpling Soup'), true);
    assert.equal(sameDish('chicken dumpling soup', 'Chicken and dumplings'), false);
    assert.equal(sameDish('Ghanaian jollof', 'Nigerian jollof'), false);
    assert.equal(sameDish('eru', 'okok'), false);
  });

  it('names the dish without inventing a source', () => {
    const identity = identifyDish('chicken dumpling soup');
    assert.equal(identity.constraints.some((line) => line.includes('different dish')), true);
    const evidence = retrieveEvidence('chicken dumpling soup', []);
    assert.equal(evidence.sources.length, 0);
    assert.match(evidence.note, /No outside source/);
  });

  it('uses a stored food constraint without calling it a tested method', () => {
    const evidence = retrieveEvidence('egusi soup', [{ kind: 'shared-food', name: 'Egusi', names: ['egusi'], must: 'ground egusi seeds', note: 'Several West African kitchens.' }]);
    assert.equal(evidence.sources[0].kind, 'shared-food');
    const result = validateRecipe({ ...soup, title: 'Egusi soup', cookMinutes: 45, minutes: 60, ingredients: [...soup.ingredients, { name: 'egusi seeds', amount: '200', unit: 'g' }], steps: [...soup.steps, 'Stir in the egusi seeds and simmer for about 8 minutes, until the soup thickens.'] }, evidence);
    assert.equal(result.scores.evidence, 'constraint-only');
    assert.equal(result.label, 'AI-validated, not kitchen-tested');
  });

  it('blocks unsafe poultry and does not rewrite the steps', () => {
    const original = 'Heat a pan over medium heat and serve the chicken rare in the center.';
    const result = validateRecipe({ ...soup, steps: [original, 'Serve it at once, while the chicken is still rare.'] }, { sources: [], note: '' });
    assert.equal(result.confidence, 'blocked');
    assert.equal(result.scores.safety, 'fail');
    assert.equal(result.recipe.steps[0], original);
    assert.equal(result.label, '');
  });

  it('adds the poultry temperature without changing the method', () => {
    const before = soup.steps.join('|');
    const result = validateRecipe(soup, { sources: [], note: '' });
    assert.equal(result.recipe.steps.join('|'), before);
    assert.match(result.recipe.safetyNotes.join(' '), /74°C \/ 165°F/);
    assert.equal(result.confidence, 'ai-validated');
    assert.equal(result.scores.pantry, 'not-checked');
    assert.match(result.proof, /not kitchen-tested/);
    assert.match(result.proof, /not a traditional or verified/);
  });

  it('labels a generated copy of a stored recipe only when that recipe was retrieved', () => {
    const recipe = {
      title: 'Tomato rice',
      cuisine: 'Test',
      diet: [],
      servings: 2,
      prepMinutes: 5,
      cookMinutes: 10,
      minutes: 15,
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
    const evidence = retrieveEvidence('tomato rice', [{ kind: 'catalog', id: 'rice', title: 'Tomato rice' }]);
    const result = validateRecipe(recipe, evidence);
    assert.equal(result.quality.status, 'pass');
    assert.equal(result.scores.evidence, 'stored-recipe');
    assert.equal(result.label, 'AI-generated, evidence-checked');
    assert.equal(result.confidence, 'evidence-checked');
  });

  it('keeps a missing defining ingredient out of the validated label', () => {
    const checked = validateRecipe(soup, { sources: [], note: '' });
    const held = applyDefiningConstraint(checked, { name: 'Jollof', must: 'rice, tomato paste, pepper, and stock' }, false);
    assert.equal(held.confidence, 'needs-review');
    assert.equal(held.label, 'AI-generated, needs review');
    assert.equal(held.scores.culture, 'review');
    assert.equal(held.quality.findings.some((finding) => finding.code === 'defining-ingredient'), true);
    assert.equal(applyDefiningConstraint(checked, { name: 'Jollof', must: 'rice' }, true), checked);
  });

  it('rejects a filler method', () => {
    const result = validateRecipe({ ...soup, steps: ['Prep the ingredients.', 'Cook until done.'] }, { sources: [], note: '' });
    assert.equal(result.confidence, 'blocked');
    assert.equal(result.scores.instructions, 'fail');
  });
});
