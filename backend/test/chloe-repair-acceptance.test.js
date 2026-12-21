import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { runAgent } from '../agent.js';
import { voiceTurnRoute } from '../../shared/chloe-voice-stage1.js';

const jollof = { kind: 'recipe', dish: 'Jollof Rice', recipeId: 'jollof', servings: 4, cook: { step: 2 } };
const ask = (message, lastTurn, extras = {}) => runAgent({ message, spoken: true, context: { lastTurn, ...extras } });

describe('Chloe reported failures', () => {
  it('keeps exclusion and time filters while adding rice', async () => {
    const first = await ask('Vegetarian, no peanuts, under 30 minutes');
    const next = await ask('Something with rice', first.chefTurn);
    assert.deepEqual(next.chefTurn.constraints, { diet: 'vegetarian', excluded: ['peanut'], minutes: 30, required: ['rice'] });
    assert.ok(next.recipes.every(recipe => recipe.minutes < 30 && recipe.ingredients.some(item => /\brice\b/i.test(item.name))));
    assert.equal(voiceTurnRoute('Something with rice', { previous: first.chefTurn }).route, 'agent');
  });

  it('preserves the open recipe, step and both timers when switching to Creole', async () => {
    const timers = await ask('Pasta for 10 minutes and onion for 8', jollof);
    assert.deepEqual(timers.chefTurn.timers.map(timer => [timer.label, timer.secondsLeft]), [['Pasta', 600], ['Onion', 480]]);
    const next = await ask('Continue in Haitian Creole', timers.chefTurn);
    assert.match(next.reply, /kreyòl.*Jollof Rice/i);
    assert.equal(next.chefTurn.constraints.replyLanguage, 'ht');
    assert.equal(next.chefTurn.cook.step, 2);
    assert.deepEqual(next.chefTurn.dinnerPlan, timers.chefTurn.dinnerPlan);
  });

  it('reads the dated dinner or reports the empty history without querying pantry', async () => {
    const params = { now: '2026-12-03T19:00:00Z' };
    const empty = await ask('Same dinner as last Tuesday', jollof, params);
    assert.match(empty.reply, /no saved dinner|don’t have a saved dinner/);
    assert.match(empty.reply, /2026-12-01/);
    const found = await ask('Same dinner as last Tuesday', jollof, {
      ...params, mealHistory: [{ date: '2026-12-01', meal: 'dinner', title: 'Vegetable stew' }],
    });
    assert.match(found.reply, /Vegetable stew/);
  });

  it('holds cooking and clears a saved ZIP when asked', async () => {
    const stop = await ask('Don’t start cooking', jollof);
    assert.equal(stop.chefTurn.recipeId, jollof.recipeId);
    assert.deepEqual(stop.actions, []);
    const forget = await ask('Forget my ZIP', { ...jollof, zip: '30253', preferredZip: '30253' });
    assert.equal(forget.chefTurn.zip, '');
    assert.equal(forget.chefTurn.preferredZip, '');
    assert.equal(forget.chefTurn.zipCleared, true);
    assert.match(forget.reply, /next price check will ask for a ZIP/);
  });

  it('opens the second displayed recipe by id or asks if there is no shortlist', async () => {
    const recipe = { id: 'jollof', title: 'Jollof Rice' };
    const picked = await runAgent({ message: 'I meant the second one', context: {
      lastTurn: { kind: 'decide', ideas: ['Soup', recipe.title], suggestedIds: ['soup', recipe.id] },
    }, tools: { get_recipe: async () => recipe } });
    assert.deepEqual(picked.recipes, [recipe]);
    assert.match((await ask('I meant the second one')).reply, /don’t have a (?:second option|shortlist)/);
  });
});
