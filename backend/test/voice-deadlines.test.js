import assert from 'node:assert/strict';
import { voiceDeadline } from '../../shared/voice-deadlines.js';

describe('Chloe voice deadlines', () => {
  function fixture() {
    const callbacks = new Set();
    return {
      deadline: voiceDeadline({ set: callback => { callbacks.add(callback); return callback; }, clear: callback => callbacks.delete(callback) }),
      expire: () => { for (const callback of [...callbacks]) { callbacks.delete(callback); callback(); } },
    };
  }

  it('detects a missing transcript even when an earlier transcript arrives late', () => {
    const { deadline, expire } = fixture();
    let missing = '';
    deadline.wait('previous', 6500, () => { missing = 'previous'; });
    deadline.wait('latest', 6500, () => { missing = 'latest'; });
    assert.equal(deadline.resolve('previous'), false);
    expire();
    assert.equal(missing, 'latest');
  });

  it('clears playback and transcription checks after the matching event or disconnect', () => {
    const { deadline, expire } = fixture();
    const unexpected = () => assert.fail('The warning should have been cancelled.');
    deadline.wait(0, 3500, unexpected);
    assert.equal(deadline.resolve(1), false);
    assert.equal(deadline.resolve(0), true);
    expire();
    deadline.wait('latest', 6500, unexpected);
    deadline.cancel();
    expire();
  });
});
