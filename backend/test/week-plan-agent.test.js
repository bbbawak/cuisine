import assert from 'node:assert/strict';
import { interpretChefChatTurn } from '../../shared/chef-turn.js';
import {
  applyPlanMove,
  applyPlanPlacements,
  findPlanMeal,
  parseWeekPlanMove,
  parseWeekPlanQuery,
  parseWeekPlanSave,
  weekdayNameToPlanDay,
} from '../../shared/week-plan-agent.js';

describe('Chloe Week Plan agent', () => {
  it('parses a three-meal week with Friday for one', () => {
    const parsed = parseWeekPlanSave(
      'Add chicken tacos Monday, Cameroonian Eru Wednesday, and salmon with rice Friday. Two people except Friday is just me. Save the recipes and make my grocery list.',
    );
    assert.ok(parsed);
    assert.equal(parsed.placements.length, 3);
    assert.equal(parsed.placements[0].dish.toLowerCase(), 'chicken tacos');
    assert.equal(parsed.placements[0].planDay, weekdayNameToPlanDay('monday'));
    assert.equal(parsed.placements[0].cookFor, 2);
    assert.match(parsed.placements[1].dish, /eru/i);
    assert.equal(parsed.placements[1].planDay, weekdayNameToPlanDay('wednesday'));
    assert.match(parsed.placements[2].dish, /salmon/i);
    assert.equal(parsed.placements[2].cookFor, 1);
    assert.equal(parsed.saveRecipes, true);
  });

  it('routes save, move, and when-asks through chef turns', () => {
    const save = interpretChefChatTurn(
      'Put tacos on Monday, Eru on Wednesday, and salmon on Friday.',
    );
    assert.equal(save.kind, 'week_plan');
    assert.equal(save.mode, 'save');

    const move = interpretChefChatTurn('Move Eru to Thursday', {
      previous: { kind: 'week_plan', mode: 'save', constraints: {} },
    });
    assert.equal(move.kind, 'week_plan');
    assert.equal(move.mode, 'move');
    assert.equal(parseWeekPlanMove('Move Eru to Thursday').toPlanDay, weekdayNameToPlanDay('thursday'));

    const when = interpretChefChatTurn('When am I making Eru?');
    assert.equal(when.kind, 'week_plan');
    assert.equal(when.mode, 'query');
    assert.equal(parseWeekPlanQuery('When am I making Eru?').dish.toLowerCase(), 'eru');
  });

  it('does not treat idea-only week questions as saves', () => {
    assert.equal(parseWeekPlanSave('What could I cook this week?'), null);
    assert.equal(parseWeekPlanSave('Let’s plan next week. Start with Monday.'), null);
    assert.notEqual(interpretChefChatTurn('What could I cook this week?').kind, 'week_plan');
  });

  it('moves Eru and keeps Friday servings at one', () => {
    let week = { start: '2026-11-16', days: [] };
    week = applyPlanPlacements(week, [
      { planDay: 1, meal: 'dinner', cookFor: 2, recipe: { id: 'tacos', title: 'Chicken Tacos', servings: 4, ingredients: [{ name: 'Tortilla', amount: '8', unit: 'pcs' }] } },
      { planDay: 3, meal: 'dinner', cookFor: 2, recipe: { id: 'eru', title: 'Eru', servings: 4, ingredients: [{ name: 'Eru leaves', amount: '2', unit: 'cups' }] } },
      { planDay: 5, meal: 'dinner', cookFor: 1, recipe: { id: 'salmon', title: 'Salmon with rice', servings: 2, ingredients: [{ name: 'Salmon', amount: '1', unit: 'pcs' }] } },
    ]);
    assert.equal(findPlanMeal(week, { dish: 'Eru' }).day, 3);
    assert.equal(findPlanMeal(week, { planDay: 5 }).cookFor, 1);

    week = applyPlanMove(week, { fromPlanDay: 3, toPlanDay: 4, meal: 'dinner' });
    assert.equal(findPlanMeal(week, { dish: 'Eru' }).day, 4);
    assert.equal(findPlanMeal(week, { planDay: 5 }).cookFor, 1);
    assert.equal(findPlanMeal(week, { planDay: 3 }), null);
  });
});
