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
