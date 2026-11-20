import { resolveWeekSlot } from '../../shared/week-calendar.js';
import { parseWeekPlanSave } from '../../shared/week-plan-agent.js';
import assert from 'node:assert/strict';
import { dateIndex, pantryExpiries, expiryAlertKey } from '../../shared/pantry-expiry.js';
import { runLiveTool, parseToolCall } from '../../shared/live-tools.js';

describe('Chloe messages and pantry dates', () => {
  it('uses saved local calendar dates and skips missing or invalid dates', () => {
    const rows = [
      { id: '1', name: 'Milk', expires: '2026-11-19' },
      { id: '2', name: 'Spinach', expires: '2026-11-22' },
      { id: '3', name: 'Rice', expires: '2026-11-23' },
      { id: '4', name: 'Beans', expires: '2026-02-30' },
      { id: '5', name: 'Potatoes' },
    ];
    const due = pantryExpiries(rows, new Date(2026, 10, 19, 23, 45));
    assert.deepEqual(due.map((item) => [item.name, item.days]), [['Milk', 0], ['Spinach', 3]]);
    assert.equal(dateIndex('2026-02-30'), null);
    assert.equal(expiryAlertKey(due[1]), expiryAlertKey({ ...due[1], days: 1 }));
    assert.notEqual(expiryAlertKey(due[1]), expiryAlertKey({ ...due[1], days: 0 }));
  });

  it('prepares a dinner message once and never calls a send handler', async () => {
    const call = parseToolCall({ type: 'response.function_call_arguments.done', name: 'draft_cuisine_message', call_id: 'dinner', arguments: '{"recipient":"Sam","body":"Dinner is ready!"}' });
    const seen = new Set();
    let drafted = 0;
    const handlers = {
      draftMessage: async (to, body) => { drafted += 1; return { ok: true, to, body, status: 'awaiting_cook_confirmation' }; },
      sendMessage: () => assert.fail('Preparing a draft must never send it'),
    };
    assert.equal((await runLiveTool(call, handlers, seen)).output.status, 'awaiting_cook_confirmation');
    assert.equal(await runLiveTool(call, handlers, seen), null);
    assert.equal(drafted, 1);
  });
});

describe('Chloe calendar placement', () => {
  it('uses the actual calendar anchor and skips dates in the past', () => {
    assert.deepEqual(resolveWeekSlot('2026-11-19', '2026-11-19', 'sunday'), { day: 4, date: '2026-11-22' });
    assert.equal(resolveWeekSlot('2026-11-19', '2026-11-23', 'sunday'), null);
    assert.deepEqual(resolveWeekSlot('2026-12-29', '2026-12-30', 'friday'), { day: 4, date: '2027-01-01' });
  });
  it('reads a natural typed request with “on Sunday”', () => {
    const request = parseWeekPlanSave('Put butternut squash soup on Sunday for two');
    assert.equal(request.placements[0].dish, 'butternut squash soup');
    assert.equal(request.placements[0].weekday, 'sunday');
    assert.equal(request.defaultServings, 2);
  });
});
