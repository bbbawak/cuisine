import assert from 'node:assert/strict';
import {chooseDinnerDraft,dinnerDraftIntent} from '../../shared/chloe-dinner-draft.js';
describe('Published dinner draft selection',()=>{
 const intent=dinnerDraftIntent('Plan five dinners for two under $65. Tuesdays are busy.');
 const week={start:'2026-12-27',today:'2026-12-28',meals:[]};
 const recipes=[{id:'a',title:'A',minutes:45},{id:'b',title:'B',minutes:35},{id:'q',title:'Quick',minutes:25},{id:'c',title:'C',minutes:50},{id:'d',title:'D',minutes:40}];
 it('reserves a verified short Tuesday meal, exact servings and distinct recipes without assigning prices',()=>{
  const result=chooseDinnerDraft(intent,week,recipes);
  assert.equal(result.ok,true);assert.equal(result.recipes.length,5);
  assert.equal(result.recipes.find(r=>r.weekday==='tuesday').recipe_id,'q');
  assert(result.recipes.every(r=>r.servings===2));assert.equal(new Set(result.recipes.map(r=>r.recipe_id)).size,5);assert.equal(intent.budget,65);
 });
 it('refuses an insufficient set, no busy-night option, and occupied calendar instead of inventing matches',()=>{
  assert.equal(chooseDinnerDraft(intent,week,recipes.slice(0,4)).ok,false);
  assert.match(chooseDinnerDraft(intent,week,recipes.filter(r=>r.id!=='q')).error,/busy night/);
  assert.equal(chooseDinnerDraft(intent,{...week,meals:[{date:'2026-12-28',meal:'dinner'},{date:'2026-12-29',meal:'dinner'}]},recipes).ok,false);
 });
});

import {nextDinnerWeekStart} from '../../shared/chloe-dinner-draft.js';
import {admitChloeAudio} from '../../shared/chloe-voice-gate.js';
describe('Natural next-week dinner planning',()=>{
 it('retains both busy days, seven meals, two servings and next Monday',()=>{
  const text='Plan dinner for next week. Two people; Tuesday and Thursday I’m busy.';
  const intent=dinnerDraftIntent(text);assert.equal(intent.count,7);assert.equal(intent.servings,2);assert.equal(intent.week,'next');assert.deepEqual(intent.busyDays,['tuesday','thursday']);assert.equal(admitChloeAudio(text,{active:true}),true);assert.equal(nextDinnerWeekStart('2026-12-25'),'2026-12-28');assert.equal(nextDinnerWeekStart('2026-12-28'),'2027-01-04');
  const recipes=Array.from({length:7},(_,i)=>({id:'r'+i,title:'Recipe '+i,minutes:i<2?25:45}));const result=chooseDinnerDraft(intent,{start:'2026-12-28',today:'2026-12-25',meals:[]},recipes);assert.equal(result.ok,true);assert.equal(result.recipes.length,7);assert.equal(new Set(result.recipes.map(r=>r.recipe_id)).size,7);for(const d of ['tuesday','thursday'])assert.ok(['r0','r1'].includes(result.recipes.find(x=>x.weekday===d).recipe_id));assert(result.recipes.every(r=>r.servings===2));assert.equal(chooseDinnerDraft(intent,{start:'2026-12-28',today:'2026-12-25',meals:[]},recipes.map((r,i)=>({...r,minutes:i===0?25:45}))).ok,false);
 });
 it('does not silently guess missing serving counts',()=>{const intent=dinnerDraftIntent('Plan dinner for next week');assert.equal(intent.servings,null);assert.equal(chooseDinnerDraft(intent,{start:'2026-12-28',today:'2026-12-25',meals:[]},[]).ok,false)});
});
import {dinnerPreviewEdit} from '../../shared/chloe-dinner-draft.js';
describe('Explicit dinner preview edits',()=>{
 it('recognizes named slot edits without interpreting vague cancellation or ordering',()=>{
  assert.deepEqual(dinnerPreviewEdit('Wednesday I get home at eight. Move that long meal.'),{kind:'quick',day:'wednesday'});
  assert.deepEqual(dinnerPreviewEdit('We’re going out Thursday. Cancel that dinner.'),{kind:'cancel',day:'thursday'});
  assert.deepEqual(dinnerPreviewEdit('I have leftover roast chicken; use it on Monday.'),{kind:'leftover',day:'monday'});
  assert.equal(dinnerPreviewEdit('Cancel the plan.'),null);assert.equal(dinnerPreviewEdit('Cancel Monday and Thursday dinners.'),null);assert.equal(dinnerPreviewEdit('Order dinner on Thursday'),null);assert.equal(dinnerPreviewEdit('Yes.'),null);
 });
});
