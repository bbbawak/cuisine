import assert from 'node:assert/strict';
import {timerSeconds,pauseTimer,resumeTimer,extendTimer,startCookTimer} from '../../shared/cook-timer.js';
describe('persistent cooking timer',()=>{
 it('keeps a deadline when the step changes or the session is restored',()=>{
 const timer={step:0,remaining:300,endsAt:301000};
 const saved=JSON.parse(JSON.stringify({step:1,timer}));
 assert.equal(timerSeconds(saved.timer,61000),240);
 assert.equal(timerSeconds(saved.timer,400000),0);
 });
 it('pauses, resumes and extends without losing elapsed time',()=>{
 const timer={step:2,remaining:120,endsAt:121000};
 const paused=pauseTimer(timer,31000);assert.equal(paused.remaining,90);
 assert.equal(timerSeconds(paused,90000),90);
 const resumed=resumeTimer(paused,90000);assert.equal(resumed.endsAt,180000);
 assert.equal(timerSeconds(extendTimer(resumed,60,100000),100000),140);
 assert.equal(timerSeconds(null),null);
 });
});

describe('Cook Mode timer retries', () => {
  it('preserves the deadline for repeated named timers after reload', () => {
    const original = { id: 'first', manual: true, purpose: 'Eggs', recipeId: 'omelet', step: 1, duration: 120, remaining: 120, endsAt: 120000 };
    const restored = JSON.parse(JSON.stringify([original]));
    const retry = { ...original, id: 'retry', purpose: 'eggs', endsAt: 130000 };
    assert.deepEqual(startCookTimer(restored, retry, 10000), [original]);
    assert.equal(timerSeconds(original, 10000), 110);
    assert.equal(startCookTimer(restored, { ...retry, purpose: 'Toast' }, 10000).length, 2);
  });
  it('keeps one stable manual timer when the same purpose is requested again', () => {
    const key = 'manual:omelet:0:600:10 min';
    const first = startCookTimer([], { id: key, manual: true, purpose: '10 min', recipeId: 'omelet', step: 0, duration: 600, remaining: 600, endsAt: 600000 }, 0);
    const again = startCookTimer(first, { id: key, manual: true, purpose: '10 min', recipeId: 'omelet', step: 0, duration: 600, remaining: 600, endsAt: 700000 }, 15000);
    assert.equal(again.length, 1);
    assert.equal(timerSeconds(again[0], 15000), 585);
  });
});
