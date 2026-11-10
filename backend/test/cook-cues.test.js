import assert from 'node:assert/strict';
import { recipes } from '../data.js';
import { stepCues } from '../../shared/cook-cues.js';
import { resetTimer, timerSeconds } from '../../shared/cook-timer.js';

describe('cook cues', () => {
  it('splits the Corn Chaff boil into an add-beans timer and a tenderness check', () => {
    const step = recipes.find((recipe) => recipe.id === 'cornchaff').steps[1];
    const cues = stepCues(step);
    assert.deepEqual(cues.map((cue) => cue.purpose), ['Add the beans', 'Check corn and beans']);
    assert.deepEqual(cues.map((cue) => cue.minutes), [60, 60]);
    assert.match(cues[1].check, /does not show that they are done/);
    assert.match(step, /2 litres/);
    assert.match(step, /1 cup/);
  });

  it('does not start a second timer by itself and resets from the original duration', () => {
    const timer = { step: 1, cue: 0, purpose: 'Add the beans', duration: 3600, remaining: 10, endsAt: null, alerted: true };
    const reset = resetTimer(timer);
    assert.equal(reset.remaining, 3600);
    assert.equal(reset.endsAt, null);
    assert.equal(reset.alerted, false);
    assert.equal(timerSeconds({ ...timer, remaining: 30, endsAt: null }), 30);
  });
});
