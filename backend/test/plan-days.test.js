import assert from 'node:assert/strict';
import { selectedPlanDays } from '../../shared/plan-days.js';
describe('household cooking schedules', () => {
  it('maps any chosen weekdays relative to the actual plan start', () => {
    assert.deepEqual(selectedPlanDays('2026-10-30', [2, 3]), [5, 6]);
    assert.deepEqual(selectedPlanDays('2026-10-30', [0, 6]), [2, 3]);
    assert.deepEqual(selectedPlanDays('2026-10-30', [2, 3], 3), []);
  });
  it('supports no special days and rejects invalid calendar input', () => {
    assert.deepEqual(selectedPlanDays('2026-10-30', []), []);
    assert.deepEqual(selectedPlanDays('2026-02-30', [0, 6]), []);
    assert.deepEqual(selectedPlanDays('2026-10-30', [99, -1]), []);
  });
});
