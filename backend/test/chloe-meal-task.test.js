import assert from 'node:assert/strict';
import { worldClassicsRecipes } from '../world-classics-recipes.js';
import { recipes } from '../data.js';
import { pantryReadiness } from '../../shared/pantry-match.js';
import { emptyChloeSession, mergeChloeSession } from '../../shared/chloe-session.js';
import { mealPlanningIntent, mealTaskOptions, selectMealOption, mealTaskAllowsPreview } from '../../shared/chloe-meal-task.js';
import { admitChloeAudio, groceryFollowUp } from '../../shared/chloe-voice-gate.js';
import { drivingIntent, groceryReadback, groceryReadbackIntent, ingredientQuestion } from '../../shared/chloe-grocery-intent.js';
import { saveMeasuredGroceryList } from '../../shared/grocery-merge.js';

describe('Chloe tomorrow meal and grocery audit', () => {
  const squash = recipes.find(recipe => recipe.id === 'butternut-squash-soup');
  const soup = { ...worldClassicsRecipes.find(recipe => recipe.id === 'minestrone'), revision: 'minestrone-fixture-revision' };
  const options = mealTaskOptions([
    { id: soup.id, title: 'Minestrone vegetable soup', minutes: 65, why: 'A one-pot meal' },
    { id: 'baked-pasta', title: 'Baked pasta' },
    { id: 'chicken-stir-fry', title: 'Chicken stir-fry' },
  ]);

  it('keeps a new meal, measured list, and driving readback tied to the chosen revision', async () => {
    assert.ok(soup.id && soup.ingredients.length);
    const date = mealPlanningIntent('What do you think I should make tomorrow?');
    assert.equal(date, 'tomorrow');
    let session = emptyChloeSession({ activeRecipeId: squash?.id || 'butternut-squash-soup' });
    session = mergeChloeSession(session, { mealTask: { date, options, recipeId: '' } });
    const stale = { name: 'update_shopping_list', recipeId: session.activeRecipeId, servings: 2 };
    assert.equal(mealTaskAllowsPreview(session.mealTask, stale), false);

    const question = 'What do I need to make this soup?';
    assert.equal(ingredientQuestion(question), true);
    assert.equal(selectMealOption(question, session.mealTask)?.id, soup.id);
    session = mergeChloeSession(session, { mealTask: {
      ...session.mealTask, recipeId: soup.id, revision: soup.revision, servings: 2,
      ingredientsMissing: true,
    } });
    session = emptyChloeSession(JSON.parse(JSON.stringify(session)));
    assert.ok(session.mealTask.ingredientsMissing);
    assert.equal(mealTaskAllowsPreview(session.mealTask, stale), false);
    assert.equal(mealTaskAllowsPreview(session.mealTask, {
      name: 'update_shopping_list', recipeId: soup.id, recipeRevision: 'earlier-revision', servings: 2,
    }), false);

    assert.deepEqual(groceryFollowUp('Make a list and save it.'), { kind: 'save' });
    const review = pantryReadiness(soup, [], { servings: 2, assumeStaples: false });
    let stored;
    await saveMeasuredGroceryList({ recipe: soup, review, id: 'tomorrow', save: async value => { stored = JSON.stringify(value); } });
    const reopened = JSON.parse(stored);
    assert.equal(reopened.recipeId, soup.id);
    assert.equal(reopened.recipeRevision, soup.revision);
    assert.equal(reopened.servings, 2);
    assert.ok(reopened.items.some(item => /carrot/i.test(item.name)));
    assert.ok(reopened.items.every(item => !/squash|nutmeg|heavy cream/i.test(item.name)));

    const driving = 'Read the list to me. I’m driving.';
    assert.equal(admitChloeAudio(driving, { active: true, hasPendingGrocery: true }), true);
    assert.equal(drivingIntent(driving), 'driving');
    assert.equal(groceryReadbackIntent(driving), 'all');
    const items = reopened.items.map(item => `${item.amount} ${item.name}`);
    const reading = groceryReadback({ title: reopened.title, missing: items, saved: true });
    for (const item of items) assert.ok(reading.includes(item));
    assert.equal(groceryReadbackIntent('Repeat the last three.'), 'last-three');
    assert.equal(drivingIntent('We’ll finish when I park.'), 'driving');
    assert.equal(drivingIntent('I’m parked.'), 'parked');
  });

  it('asks which soup when the recorded choices include two soups', () => {
    const task = { options: [...options, { id: 'squash', title: 'Butternut squash soup' }] };
    assert.equal(selectMealOption('What do I need to make this soup?', task), null);
    assert.equal(selectMealOption('I’ll take the first one', task)?.id, soup.id);
  });
});
