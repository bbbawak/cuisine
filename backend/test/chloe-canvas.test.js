import assert from 'node:assert/strict';
import { currentCanvasLines } from '../../shared/chloe-canvas.js';

describe('Chloe conversation canvas', () => {
  it('clears the old reply from view when a new turn starts and keeps history available', () => {
    const history = Array.from({ length: 100 }, (_, id) => ({
      id, role: id % 2 ? 'chloe' : 'user', text: String(id),
    }));
    assert.deepEqual(currentCanvasLines(history, false).map(line => line.id), [98, 99]);
    const next = { id: 100, role: 'user', text: 'Keep the same budget' };
    history.push(next);
    assert.deepEqual(currentCanvasLines(history, false), [next]);
    assert.equal(currentCanvasLines(history, true), history);
    assert.equal(history.length, 101);
  });
});
