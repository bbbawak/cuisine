import assert from 'node:assert/strict';
import { applyDinnerAction, dinnerSnapshot } from '../../shared/dinner-plan.js';
import { validateAction, toolDefinitions } from '../../shared/chef-actions.js';
import { completedVoiceCalls, runLiveTool } from '../../shared/live-tools.js';

const at = (hour, minute) => new Date(2026, 10, 19, hour, minute).getTime();
const input = { hour: 19, minute: 0, dishes: [{ name: 'Chicken', minutes: 45 }, { name: 'Rice', minutes: 25 }, { name: 'Broccoli', minutes: 10 }] };
const make = () => applyDinnerAction(null, 'plan_dinner', input, at(18, 0)).plan;

describe('Chloe dinner coordination', () => {
  it('works backward from dinner and starts no timers', () => {
    const result = dinnerSnapshot(make(), at(18, 0));
    assert.deepEqual(result.dishes.map(({ name, startAt }) => [name, startAt]), [
      ['Chicken', at(18, 15)], ['Rice', at(18, 35)], ['Broccoli', at(18, 50)],
    ]);
    assert.equal(result.serveAt, at(19, 0));
    assert.deepEqual(result.timers, []);
  });

  it('moves an unstarted side when a running dish needs longer', () => {
    const { plan: chicken } = applyDinnerAction(make(), 'update_dinner_dish', { dish: 'Chicken', state: 'started' }, at(18, 15));
    const { plan } = applyDinnerAction(chicken, 'update_dinner_dish', { dish: 'rice', state: 'started' }, at(18, 35));
    const { plan: later, result } = applyDinnerAction(plan, 'update_dinner_dish', { dish: 'Rice', state: 'estimate', remaining_minutes: 15 }, at(18, 55));
    assert.equal(result.serveAt, at(19, 10));
    assert.equal(result.lateByMinutes, 10);
    assert.equal(result.dishes.find(({ name }) => name === 'Broccoli').startAt, at(19, 0));
    const done = applyDinnerAction(later, 'update_dinner_dish', { dish: 'Rice', state: 'done' }, at(18, 58));
    assert.equal(done.result.serveAt, at(19, 8));
    assert.equal(done.result.dishes.find(({ name }) => name === 'Rice').state, 'done');
  });

  it('rejects past targets and too few dishes, and handles a target that is already impossible', () => {
    assert.equal(applyDinnerAction(null, 'plan_dinner', input, at(19, 0)).result.ok, false);
    assert.equal(validateAction('plan_dinner', { ...input, dishes: input.dishes.slice(0, 1) }).ok, false);
    assert.equal(validateAction('plan_dinner', { ...input, dishes: [{ name: 'Rice', minutes: 8, extra: true }, input.dishes[0]] }).ok, false);
    assert.deepEqual(toolDefinitions(['plan_dinner'])[0].parameters.properties.dishes.items.required, ['name', 'minutes']);
    const late = applyDinnerAction(null, 'plan_dinner', input, at(18, 30));
    assert.equal(late.result.serveAt, at(19, 15));
  });

  it('keeps timer deadlines across reload, deduplicates names and cancels only the requested timer', () => {
    const timer = applyDinnerAction(make(), 'start_dinner_timer', { label: 'Rice', seconds: 600 }, at(18, 35));
    const resumed = JSON.parse(JSON.stringify(timer.plan));
    assert.equal(dinnerSnapshot(resumed, at(18, 37)).timers[0].secondsLeft, 480);
    assert.equal(applyDinnerAction(resumed, 'start_dinner_timer', { label: 'rice', seconds: 300 }, at(18, 37)).result.ok, false);
    assert.equal(applyDinnerAction(resumed, 'plan_dinner', input, at(18, 37)).result.ok, false);
    assert.equal(dinnerSnapshot(resumed, at(18, 46)).timers[0].secondsLeft, 0);
    const cancel = applyDinnerAction(resumed, 'cancel_dinner_timer', { label: 'rice' }, at(18, 40));
    assert.deepEqual(cancel.result.timers, []);
  });

  it('dispatches a completed voice tool and ignores its duplicate', async () => {
    const [call] = completedVoiceCalls({ type: 'response.done', response: { status: 'completed', output: [
      { type: 'function_call', name: 'plan_dinner', arguments: JSON.stringify(input), call_id: 'coordination' },
    ] } });
    const seen = new Set();
    const handlers = { dinner: (name, args) => applyDinnerAction(null, name, args, at(18, 0)).result };
    const result = await runLiveTool(call, handlers, seen);
    assert.equal(result.output.targetAt, at(19, 0));
    assert.equal(await runLiveTool(call, handlers, seen), null);
  });
});
