import assert from 'node:assert/strict';
import {timerSeconds,pauseTimer,resumeTimer,extendTimer} from '../../shared/cook-timer.js';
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
