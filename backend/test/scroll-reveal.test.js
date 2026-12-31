import assert from 'node:assert/strict';
import { REVEAL_DISTANCE, revealRange } from '../../shared/scroll-reveal.js';

const page = { scroll: 0, view: 800, content: 3000 };
const progress = (range, scroll) => Math.min(1, Math.max(0, (scroll - range.start) / range.distance));

describe('phone scroll reveal', () => {
  it('never hides anything that is already on screen', () => {
    for (const top of [0, 400, 799]) assert.equal(revealRange({ ...page, top }), null);
    assert.equal(revealRange({ ...page, scroll: 600, top: 1200 }), null);
  });
  it('brings a block in as it enters from the bottom', () => {
    const range = revealRange({ ...page, top: 1500 });
    assert.equal(progress(range, 700), 0);
    assert.equal(progress(range, 700 + REVEAL_DISTANCE / 2), 0.5);
    assert.equal(progress(range, 700 + REVEAL_DISTANCE), 1);
  });
  it('always finishes by the end of the page, even for a short last block', () => {
    for (const height of [10, 40, 119, REVEAL_DISTANCE, 900]) {
      const range = revealRange({ ...page, top: page.content - height });
      assert.equal(progress(range, page.content - page.view), 1, `a last block ${height} high`);
    }
  });
  it('leaves blocks alone until their position is known', () => {
    assert.equal(revealRange({ top: NaN, scroll: 0, view: 800, content: 900 }), null);
    assert.equal(revealRange({ top: 1200, scroll: 0, view: 0, content: 0 }), null);
    assert.equal(revealRange({ top: 1200, scroll: 0, view: 800, content: 1000 }), null);
  });
});
