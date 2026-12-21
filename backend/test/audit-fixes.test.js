import assert from 'node:assert/strict';
import { scaleStepText } from '../../shared/step-text.js';
import { displayQuantity } from '../../shared/quantity-display.js';
import { allergenNotes } from '../../shared/recipe-quality.js';
import { clipSentence } from '../../shared/clip-text.js';
import { tidyIngredients } from '../../shared/ingredient-name.js';

const note = (names) => allergenNotes({ ingredients: names.map((name) => ({ name })), steps: [] });

describe('audit fixes', () => {
  it('scales ingredient amounts in steps but never cooking times, temperatures or lengths', () => {
    const onion = [{ name: 'Onion', amount: '1', unit: 'pcs' }];
    assert.equal(scaleStepText('Simmer for about 10 minutes, until the onion is tender.', onion, 1.5), 'Simmer for about 10 minutes, until the onion is tender.');
    assert.equal(scaleStepText('Bake at 180 C for 10 minutes with 2 eggs.', [{ name: 'Eggs', amount: '2', unit: '' }], 1.5), 'Bake at 180 C for 10 minutes with 3 eggs.');
  });
  it('shows eighths for small spoon and cup amounts', () => {
    assert.equal(displayQuantity(0.375, 'tsp'), '⅜');
    assert.equal(displayQuantity(0.375, 'cups'), '⅜');
    assert.equal(displayQuantity(0.125, 'tsp'), '⅛');
  });
  it('names allergens from plural and specific ingredient names, and does not call teff or crayfish something else', () => {
    assert.match(note(['Roasted peanuts']), /peanut/);
    assert.match(note(['ground almonds']), /tree nuts/);
    assert.match(note(['Walnuts']), /tree nuts/);
    assert.match(note(['Feta']), /milk/);
    assert.match(note(['Flatbread']), /wheat/);
    assert.doesNotMatch(note(['teff flour']), /wheat/);
    assert.match(note(['teff flour', 'all-purpose flour']), /wheat \(all-purpose flour\)/);
    assert.doesNotMatch(note(['Crayfish']), /\bfish \(/);
    assert.match(note(['Crayfish']), /shellfish/);
    assert.match(note(['Tortillas']), /May contain wheat/);
    assert.match(note(['Green curry paste']), /May contain fish or shellfish/);
    assert.doesNotMatch(note(['Coconut milk', 'Peanut butter']), /milk \(/);
  });
  it('clips notes at a word boundary with an ellipsis', () => {
    const text = 'Start the batter the day before so it can ferment overnight, then rest it for 10 minutes after adding the baking powder';
    const clipped = clipSentence(text, 80);
    assert.ok(clipped.endsWith('…'));
    assert.ok(text.startsWith(clipped.slice(0, -1)));
  });
  it('maps difficulty words to Easy, Medium and Hard', () => {
    assert.equal(tidyIngredients({ difficulty: 'Moderate', ingredients: [] }).difficulty, 'Medium');
    assert.equal(tidyIngredients({ difficulty: 'Hard', ingredients: [] }).difficulty, 'Hard');
    const squash = tidyIngredients({ ingredients: [{ name: 'butternut squash, peeled, seeded, and cubed', amount: '1', unit: '' }] });
    assert.equal(squash.ingredients[0].name, 'butternut squash');
    assert.match(squash.ingredients[0].note, /peeled/);
    const chicken = tidyIngredients({ ingredients: [{ name: 'Boneless, skinless chicken thighs', amount: '450', unit: 'g' }] });
    assert.equal(chicken.ingredients[0].name, 'Boneless, skinless chicken thighs');
  });
});

import { recipes } from '../data.js';
import { fitsDiet } from '../../shared/recipe-filters.js';
describe('catalog diet tags', () => {
  it('every kitchen recipe passes the diet filter for each diet it is tagged with', () => {
    const rejected = recipes.flatMap((recipe) => (recipe.diet || []).filter((diet) => !fitsDiet(recipe, diet)).map((diet) => `${recipe.id}:${diet}`));
    assert.deepEqual(rejected, []);
  });
});
