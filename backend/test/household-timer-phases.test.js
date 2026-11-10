import assert from 'node:assert/strict';
import {recipes} from '../data.js';
import {stepCues} from '../../shared/cook-cues.js';
describe('authored cooking timer phases',()=>{
 it('retains risotto onion and rice phases separately',()=>{const step=recipes.find(r=>r.id==='risotto').steps[2];const cues=stepCues(step);assert.deepEqual(cues.map(c=>c.minutes),[5,1]);assert.match(cues[0].purpose,/onion/i);assert.match(cues[1].purpose,/rice/i);});
 it('retains paella vegetable and tomato phases separately',()=>{const step=recipes.find(r=>r.id==='paella').steps[1];assert.deepEqual(stepCues(step).map(c=>c.minutes),[8,4]);});
 it('parses compound and ranged hours as complete durations',()=>{assert.equal(stepCues('Simmer for 1 hour 15 minutes, until tender.')[0].minutes,75);assert.equal(stepCues('Simmer for 1 hour to 1 hour 15 minutes, until tender.')[0].minutes,75);assert.equal(stepCues('Bake 20–25 minutes.')[0].minutes,25);});
 it('does not turn stirring frequency or a total summary into a second cooking phase',()=>{const cues=stepCues('Simmer 60 minutes, stirring every 10 minutes. This takes 60 minutes in all.');assert.equal(cues.length,1);assert.equal(cues[0].minutes,60);assert.equal(stepCues('Fry 5 minutes. Total time is 10 minutes.')[0].minutes,5);});
 it('keeps conditional follow-up explicit instead of silently combining its time',()=>{const cues=stepCues('Bake 20 minutes. If still firm, bake 5 minutes more.');assert.deepEqual(cues.map(c=>c.minutes),[20,5]);assert.match(cues[1].purpose,/If still firm/);assert.match(cues[1].check,/instruction applies/);});
});
