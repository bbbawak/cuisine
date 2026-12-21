import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { runAgent } from '../agent.js';
import { japaneseLunchRecipes, lastTuesdayDate } from '../../shared/chloe-repairs.js';
import { applyNamedTimers, namedTimerRequest } from '../../shared/chloe-voice-pack.js';
import { groceryPriceIntent } from '../../shared/grocery-prices.js';
import { phase3Ask } from '../../shared/chloe-phase3.js';

const rice = { id: 'rice-bowl', title: 'Rice Bowl', minutes: 20, ingredients: [{ name: 'Rice' }, { name: 'Spinach' }], steps: ['Simmer the rice.'] };
const chicken = { id: 'chicken-rice', title: 'Chicken Rice', minutes: 20, ingredients: [{ name: 'Rice' }, { name: 'Chicken' }], steps: ['Cook the chicken.'] };
const peanuts = { id: 'peanut-rice', title: 'Peanut Rice', minutes: 20, ingredients: [{ name: 'Rice' }, { name: 'Peanut' }], steps: ['Stir the rice.'] };
const slow = { id: 'slow-rice', title: 'Slow Rice', minutes: 50, ingredients: [{ name: 'Rice' }], steps: ['Simmer the rice.'] };
const tools = {
  async search_recipes() { return { recipes: [rice, chicken, peanuts, slow] }; },
  async get_recipe({ recipe_id }) { return [rice, chicken, peanuts, slow].find((recipe) => recipe.id === recipe_id); },
};

describe('eight Chloe regressions', () => {
  it('keeps Japanese lunch and leaves a dinner-only dish out', () => {
    const picked = japaneseLunchRecipes([
      { id: 'onigiri', title: 'Onigiri', cuisine: 'Japanese', meals: ['lunch'], tags: [] },
      { id: 'kaiseki', title: 'Kaiseki', cuisine: 'Japanese', meals: ['dinner'], tags: [] },
      { id: 'teriyaki', title: 'Teriyaki', cuisine: 'Japanese', meals: ['lunch', 'dinner'], tags: [] },
    ]);
    assert.deepEqual(picked.map((recipe) => recipe.id), ['onigiri', 'teriyaki']);
  });

  it('adds rice without dropping vegetarian, peanut, or the time limit', async () => {
    const first = await runAgent({ message: 'Vegetarian, no peanuts, under 30 minutes.', tools });
    assert.deepEqual(first.chefTurn.constraints, { diet: 'vegetarian', excluded: ['peanut'], minutes: 30, required: [] });
    assert.deepEqual(first.recipes.map((recipe) => recipe.id), ['rice-bowl']);
    const second = await runAgent({ message: 'Something with rice.', context: { lastTurn: first.chefTurn }, tools });
    assert.deepEqual(second.chefTurn.constraints.required, ['rice']);
    assert.equal(second.chefTurn.constraints.diet, 'vegetarian');
    assert.deepEqual(second.chefTurn.constraints.excluded, ['peanut']);
    assert.equal(second.chefTurn.constraints.minutes, 30);
    assert.deepEqual(second.recipes.map((recipe) => recipe.id), ['rice-bowl']);
  });

  it('continues Jollof in Creole and reads the same first step', async () => {
    const open = { kind: 'recipe', dish: 'Jollof Rice', recipeId: 'jollof', servings: 6, step: 2 };
    const jollof = { id: 'jollof', title: 'Jollof Rice', servings: 6, steps: ['Fry the tomato paste until it darkens.'] };
    const creoleTools = { async get_recipe() { return jollof; } };
    const creole = await runAgent({ message: 'Continue in Haitian Creole.', context: { lastTurn: open }, tools: creoleTools });
    assert.match(creole.reply, /Jollof Rice/);
    assert.match(creole.reply, /6/);
    assert.equal(creole.chefTurn.recipeId, 'jollof');
    assert.equal(creole.chefTurn.servings, 6);
    assert.equal(creole.chefTurn.step, 2);
    assert.equal(creole.chefTurn.constraints.replyLanguage, 'ht');
    const step = await runAgent({ message: 'Ki premye etap la?', context: { lastTurn: creole.chefTurn }, tools: creoleTools });
    assert.equal(step.chefTurn.recipeId, 'jollof');
    assert.match(step.reply, /Jollof Rice|resèt/);
    assert.equal(phase3Ask('Say it in English.'), null);
  });

  it('reads last Tuesday from meal history and does not ask the pantry', async () => {
    const now = new Date('2026-12-03T18:00:00Z');
    const date = lastTuesdayDate('America/New_York', now);
    assert.equal(date, '2026-12-01');
    const missing = await runAgent({ message: 'Same dinner as last Tuesday.', context: { timeZone: 'America/New_York', now: now.toISOString(), mealHistory: [] } });
    assert.match(missing.reply, /don’t have a saved dinner/);
    assert.match(missing.reply, /2026-12-01/);
    assert.doesNotMatch(missing.reply, /pantry/i);
    const found = await runAgent({
      message: 'Same dinner as last Tuesday.',
      context: { timeZone: 'America/New_York', now: now.toISOString(), mealHistory: [{ date, meal: 'dinner', title: 'Jollof Rice', recipeId: 'jollof', status: 'cooked' }] },
    });
    assert.match(found.reply, /Jollof Rice/);
    assert.equal(found.chefTurn.recipeId, 'jollof');
  });

  it('starts pasta and onion timers once, and a retry does not duplicate them', () => {
    const asked = namedTimerRequest('Pasta for 10 minutes and onion for 8.');
    assert.deepEqual(asked.start.map((timer) => [timer.label, timer.seconds]), [['Pasta', 600], ['Onion', 480]]);
    const first = applyNamedTimers(null, asked, 1_700_000_000_000);
    assert.equal(first.ok, true);
    assert.equal(first.timers.length, 2);
    const again = applyNamedTimers(first.plan, asked, 1_700_000_000_000);
    assert.equal(again.ok, false);
    assert.match(again.error, /already running/i);
    assert.equal(again.timers.length, 2);
    const missing = namedTimerRequest('Start a pasta timer and an onion timer.');
    assert.equal(missing.start[0].seconds, null);
  });

  it('selects the second shown recipe and asks when the shortlist is missing', async () => {
    const ideas = ['Jollof Rice', 'Egusi Soup', 'Eru'];
    const picked = await runAgent({
      message: 'I meant the second one.',
      context: { lastTurn: { kind: 'decide', ideas, pick: 'Jollof Rice' } },
      tools: { async get_recipe() { return null; }, async search_recipes() { return { recipes: [] }; } },
    });
    assert.match(picked.reply, /Egusi Soup/);
    assert.match(picked.chefTurn.dish, /egusi/i);
    const none = await runAgent({ message: 'I meant the second one.', context: { lastTurn: { kind: 'decide', ideas: [] } } });
    assert.match(none.reply, /which option/i);
  });

  it('does not start cooking and leaves a paused cook paused', async () => {
    let started = false;
    const paused = { kind: 'recipe', dish: 'Jollof Rice', recipeId: 'jollof', mode: 'paused-speech' };
    const held = await runAgent({
      message: 'Don’t start cooking.',
      context: { lastTurn: paused },
      tools: { async propose_start_cooking() { started = true; return { action: { type: 'start_cooking' } }; } },
    });
    assert.equal(started, false);
    assert.equal(held.actions.length, 0);
    assert.equal(held.chefTurn.mode, 'paused-speech');
    assert.equal(held.chefTurn.dish, 'Jollof Rice');
    assert.match(held.reply, /won’t start cooking/i);
  });

  it('forgets the ZIP and the next price check asks again', async () => {
    const cleared = await runAgent({ message: 'Forget my ZIP.', context: { lastTurn: { kind: 'grocery-prices', zip: '30253' }, preferredZip: '30253', zip: '30253' } });
    assert.equal(cleared.chefTurn.zip, '');
    assert.equal(cleared.chefTurn.zipCleared, true);
    const next = groceryPriceIntent('What is the price of rice?', { preferredZip: cleared.chefTurn.preferredZip, sessionZip: cleared.chefTurn.zip });
    assert.equal(next.kind, 'need-zip');
  });
});
