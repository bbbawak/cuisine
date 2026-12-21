import assert from 'node:assert/strict';
import { shouldBarge } from '../../shared/chloe-barge.js';

describe('Chloe barge-in', () => {
  it('stops a reply when the cook talks over it', () => {
    assert.equal(shouldBarge({ playing: true }), true);
    assert.equal(shouldBarge({ playing: false }), false);
    assert.equal(shouldBarge({ playing: true, playedForMs: 200 }), false);
    assert.equal(shouldBarge({ playing: true, playedForMs: 400 }), true);
  });
});
