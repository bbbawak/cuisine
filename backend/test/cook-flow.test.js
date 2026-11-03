import assert from 'node:assert/strict';
import { completedPlan, pendingPlanMeals, parseCookPlan, cookHref, clearMealCompletion } from '../../shared/cook-flow.js';

const week = { start: '2026-10-30', days: [
  { id: 'miso', day: 1, meal: 'lunch' },
  { id: 'egusi', day: 1, meal: 'dinner' },
  { id: 'miso', day: 2, meal: 'dinner' },
] };
const context = { start: week.start, day: 1, meal: 'lunch' };

describe('Plan to Cook handoff', () => {
  it('queues only today, in meal order, and leaves completed slots out', () => {
    assert.deepEqual(pendingPlanMeals(week, '2026-10-30').map((item) => item.id), ['miso', 'egusi']);
    assert.deepEqual(pendingPlanMeals({ ...week, cooked: ['1:lunch'] }, '2026-10-30').map((item) => item.id), ['egusi']);
    assert.deepEqual(pendingPlanMeals(week, '2026-11-15'), []);
    assert.deepEqual(pendingPlanMeals(week, '2026-10-29'), []);
  });
  it('marks precisely the selected slot, keeping another occurrence of the recipe pending', () => {
    const finished = completedPlan(week, context, 'miso');
    assert.deepEqual(finished.cooked, ['1:lunch']);
    assert.equal(pendingPlanMeals(finished, '2026-10-31')[0].id, 'miso');
    assert.equal(completedPlan(finished, context, 'miso'), finished);
    assert.equal(week.cooked, undefined);
  });
  it('does not alter a replacement week, a swapped recipe, or an unplanned cook', () => {
    assert.equal(completedPlan({ ...week, start: '2026-11-01' }, context, 'miso'), null);
    assert.equal(completedPlan(week, context, 'jollof'), null);
    assert.equal(completedPlan(week, undefined, 'miso'), null);
    assert.equal(completedPlan(week, { ...context, meal: 'breakfast' }, 'miso'), null);
  });
  it('validates handoff parameters and retains them in resume links', () => {
    assert.deepEqual(parseCookPlan({ planStart: week.start, planDay: '1', planMeal: 'lunch' }), context);
    assert.equal(parseCookPlan({ planStart: '2026-02-31', planDay: '1', planMeal: 'lunch' }), undefined);
    assert.equal(parseCookPlan({ planStart: week.start, planDay: '8', planMeal: 'lunch' }), undefined);
    assert.equal(parseCookPlan({ planStart: week.start, planDay: '1', planMeal: 'snack' }), undefined);
    assert.ok(cookHref('miso', context).includes('planMeal=lunch'));
    assert.equal(cookHref('miso'), '/cook/miso');
  });
  it('keeps old dinner-only completion marks compatible', () => {
    const legacy = { start: week.start, days: [{ id: 'miso', day: 1 }], cooked: [1] };
    assert.deepEqual(pendingPlanMeals(legacy, week.start), []);
  });
  it('preserves chosen servings in resumed cooking without losing its planned meal', () => {
    const url = new URL(cookHref('miso',context,3),'http://local');
    assert.equal(url.searchParams.get('servings'),'3');
    assert.equal(url.searchParams.get('planMeal'),'lunch');
    assert.equal(cookHref('miso',undefined,0),'/cook/miso');
  });

  it('clears completion only for a replaced meal, including legacy dinner marks',()=>{
    const original={...week,cooked:[1,'1:lunch','2:dinner']};
    assert.deepEqual(clearMealCompletion(original,1,'dinner').cooked,['1:lunch','2:dinner']);
    assert.deepEqual(clearMealCompletion(original,1,'lunch').cooked,[1,'2:dinner']);
    assert.deepEqual(original.cooked,[1,'1:lunch','2:dinner']);
  });

});
