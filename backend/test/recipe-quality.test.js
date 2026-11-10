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

  it('does not treat a denial of a single tradition as an authenticity claim', () => {
    const denied = assessRecipe({ ...cookable, description: 'Not kitchen-tested, and not a claim that this is the only traditional version.' });
    assert.equal(denied.findings.some((finding) => finding.code === 'authenticity'), false);
    const claimed = assessRecipe({ ...cookable, description: 'This is the authentic original recipe.' });
    assert.equal(claimed.findings.some((finding) => finding.code === 'authenticity'), true);
  });

  it('flags an unused ingredient and ignores a negated mention', () => {
    const unused = assessRecipe({ ...cookable, ingredients: [...cookable.ingredients, { name: 'Plantain', amount: '2', unit: 'pcs' }] });
    assert.equal(unused.findings.some((finding) => finding.code === 'ingredient-unused'), true);
    const negated = assessRecipe({ ...cookable, steps: [...cookable.steps, 'This pot does not use stock.'] });
    assert.equal(negated.findings.some((finding) => finding.code === 'step-ingredient' && /stock/.test(finding.message)), false);
  });

  it('treats a named cheese, fish, or pasta as the food the method refers to', () => {
    const cheese = assessRecipe({ title: 'Cheeseburger', servings: 4, cookMinutes: 12, ingredients: [{ name: 'Cheddar', amount: '4', unit: 'slices' }, { name: 'Ground beef', amount: '450', unit: 'g' }], steps: ['Cook the beef in a pan over medium-high heat until the center reaches 71°C.', 'Lay the cheese on the patties until it melts.'] });
    assert.equal(cheese.findings.some((finding) => finding.code === 'step-ingredient' || finding.code === 'ingredient-unused'), false);
    const fish = assessRecipe({ title: 'Baked salmon', servings: 4, cookMinutes: 18, ingredients: [{ name: 'Salmon', amount: '4', unit: 'portions' }], steps: ['Heat the oven to 200°C and brush the fish until it reaches 63°C.'] });
    assert.equal(fish.findings.some((finding) => finding.code === 'step-ingredient' && /fish/.test(finding.message)), false);
    const pasta = assessRecipe({ title: 'Linguine', servings: 4, cookMinutes: 12, ingredients: [{ name: 'Linguine', amount: '300', unit: 'g' }], steps: ['Boil the linguine until tender, then toss until the noodles are coated.'] });
    assert.equal(pasta.findings.some((finding) => finding.code === 'step-ingredient' && /noodle/.test(finding.message)), false);
    const loaves = assessRecipe({ title: 'Imeretian Khachapuri', servings: 4, cookMinutes: 15, ingredients: [{ name: 'Flour', amount: '500', unit: 'g' }, { name: 'Imeretian cheese', amount: '650', unit: 'g' }], steps: ['Knead the flour into a dough until smooth.', 'Transfer two breads to the sheet and bake until the crust is golden.'] });
    assert.equal(loaves.findings.some((finding) => finding.code === 'step-ingredient' && /bread/.test(finding.message)), false);
    const warning = assessRecipe({ title: 'Green curry', servings: 4, cookMinutes: 20, ingredients: [{ name: 'Chicken', amount: '500', unit: 'g' }, { name: 'Curry paste', amount: '2', unit: 'tbsp' }], steps: ['Simmer the chicken over medium heat until it reaches 74°C.', 'Many pastes contain shrimp, so read that label.'] });
    assert.equal(warning.findings.some((finding) => finding.code === 'step-ingredient' && /shrimp/.test(finding.message)), false);
    const missing = assessRecipe({ title: 'Shrimp curry', servings: 4, cookMinutes: 20, ingredients: [{ name: 'Chicken', amount: '500', unit: 'g' }], steps: ['Simmer the chicken over medium heat until it reaches 74°C.', 'Stir in the shrimp and cook until pink.'] });
    assert.equal(missing.findings.some((finding) => finding.code === 'step-ingredient' && /shrimp/.test(finding.message)), true);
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

  it('revises salmon nigiri before it can be treated as ready', () => {
    const draft = {
      title: 'Sushi',
      difficulty: 'Easy',
      servings: 4,
      prepMinutes: 25,
      cookMinutes: 20,
      waitMinutes: 15,
      minutes: 70,
      ingredients: [
        { name: 'Japanese short-grain white rice', amount: '250', unit: 'g' },
        { name: 'water', amount: '300', unit: 'ml' },
        { name: 'unseasoned rice vinegar', amount: '3', unit: 'tbsp' },
        { name: 'salmon fillet sold specifically to be eaten raw', amount: '300', unit: 'g' },
      ],
      steps: [
        'Rinse the rice under cold water for about 3 minutes.',
        'Bring the water to a boil, about 5 minutes, then simmer the rice for about 15 minutes.',
        'Cover and steam the rice off the heat for about 10 minutes, then cool it for about 15 minutes.',
        'Slice the salmon and shape the nigiri.',
      ],
    };
    const report = assessRecipe(draft);
    assert.equal(report.findings.some((finding) => finding.code === 'raw-fish-safety'), true);
    assert.equal(report.findings.some((finding) => finding.code === 'rice-rinse'), true);
    assert.equal(report.findings.some((finding) => finding.code === 'time-mismatch'), true);
    const corrected = applySafeCorrections(draft);
    assert.equal(corrected.recipe.title, 'Salmon Nigiri Sushi');
    assert.equal(corrected.recipe.difficulty, 'Medium');
    assert.match(corrected.recipe.safetyNotes.join(' '), /not a US regulatory certification/);
    assert.match(corrected.recipe.safetyNotes.join(' '), /Pregnant people/);
    assert.equal(corrected.recipe.steps[0], draft.steps[0]);
    assert.equal(corrected.recipe.waitMinutes, 25);
    assert.equal(corrected.recipe.cookMinutes, 20);
    assert.match(corrected.recipe.safetyNotes.join(' '), /substantially clearer/);
    assert.equal(assessRecipe(corrected.recipe).findings.some((finding) => finding.code === 'raw-fish-safety' || finding.code === 'rice-rinse' || finding.code === 'time-mismatch'), false);
    const rinsed = applySafeCorrections({ ...draft, ingredients: draft.ingredients.map((item) => item.name === 'water' ? { ...item, amount: '3.3', unit: 'L' } : item), steps: ['Rinse the rice with about 3 L water until it runs substantially clearer.', 'Simmer the rice with 300 ml water in a saucepan for about 15 minutes, until tender.'] });
    const pot = rinsed.recipe.ingredients.find((item) => item.name === 'water');
    assert.equal(pot.amount, '300');
    assert.equal(pot.unit, 'ml');
    assert.match(pot.note, /Rinse water is extra/);
    const divided = applySafeCorrections({ ...rinsed.recipe, ingredients: rinsed.recipe.ingredients.map((item) => item.name === 'water' ? { ...item, note: '300 ml divided between rinsing and cooking' } : item) });
    assert.equal(divided.recipe.ingredients.find((item) => item.name === 'water').note, 'This is the water in the pot. Rinse water is extra and is drained.');
    const maki = applySafeCorrections({ title: 'Maki', ingredients: [{ name: 'Rice', amount: '200', unit: 'g' }, { name: 'water', amount: '1800', unit: 'ml' }], steps: ['Rinse the rice with 1500 ml water until substantially clearer.', 'Put the rice and 300 ml water in a saucepan and simmer for 15 minutes, until tender.'], safetyNotes: [] });
    assert.equal(maki.recipe.ingredients.find((item) => item.name === 'water').amount, '300');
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

  it('states a ground-meat temperature and blocks serving it rare', () => {
    const draft = { title: 'Beef patties', ingredients: [{ name: 'Ground beef', amount: '400', unit: 'g' }, { name: 'Salt', amount: '1', unit: 'tsp' }], steps: ['Cook the ground beef in a pan over medium heat for about 8 minutes, until browned and firm.'], safetyNotes: [] };
    const corrected = applySafeCorrections(draft);
    assert.equal(corrected.recipe.steps[0], draft.steps[0]);
    assert.match(corrected.recipe.safetyNotes.join(' '), /71°C \/ 160°F/);
    const rare = assessRecipe({ ...draft, steps: ['Cook the ground beef and serve it rare in the center.'] });
    assert.equal(rare.status, 'blocked');
    assert.equal(rare.findings.some((finding) => finding.code === 'food-safety'), true);
  });

  it('flags dried kidney beans that are never boiled and leaves waakye alone', () => {
    const report = assessRecipe({ ...cookable, ingredients: [...cookable.ingredients, { name: 'Dried red kidney beans', amount: '1', unit: 'cup' }], steps: [...cookable.steps, 'Stir in the kidney beans and warm them for about 5 minutes, until hot.'] });
    assert.equal(report.findings.some((finding) => finding.code === 'kidney-bean-safety'), true);
    const waakye = recipes.find((item) => item.id === 'waakye');
    assert.equal(assessRecipe(waakye).findings.some((finding) => finding.code === 'kidney-bean-safety'), false);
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
