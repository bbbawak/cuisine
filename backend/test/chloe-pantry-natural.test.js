import assert from 'node:assert/strict';
import { stockQuestion, stockAnswer, adjacentPantryDecision } from '../../shared/chloe-inventory.js';
import { admitChloeAudio } from '../../shared/chloe-voice-gate.js';
describe('Natural pantry questions and contextual confirmation',()=>{
 it('checks plain named food variants while excluding other common questions',()=>{
  for(const text of ['Do I have rice?','Do we still have any rice?','Chloe, do I have rice?']) {assert.equal(stockQuestion(text),'rice');assert.equal(stockAnswer(stockQuestion(text),[{name:'Jasmine rice',amount:'400',unit:'g',location:'pantry'}],'stocked'),'400 g Jasmine rice in the pantry.');assert.equal(admitChloeAudio(text,{active:true}),true);}
  for(const text of ['Do I have enough?','Do I have everything to cook pasta?','Do I have appointments?','Do I have time?','Do I have access?']) assert.equal(stockQuestion(text),'',text);
 });
 it('requires the exact adjacent pantry preview and no competing draft',()=>{
  const summary='Subtract 3 eggs.'; const previous={role:'chloe',text:summary+' Say “confirm pantry update” or use the button.'};
  assert.equal(adjacentPantryDecision('Yes.',previous,summary),'yes');assert.equal(adjacentPantryDecision('No, thanks.',previous,summary),'no');
  for(const p of [null,{role:'user',text:previous.text},{role:'chloe',text:'Do you want to order it?'},{role:'chloe',text:'My Kitchen is updated.'}])assert.equal(adjacentPantryDecision('yes',p,summary),'');
  assert.equal(adjacentPantryDecision('yes',previous,summary,true),'');assert.equal(adjacentPantryDecision('yes',previous,'Subtract 2 eggs.'),'');assert.equal(adjacentPantryDecision('yes, order it',previous,summary),'');assert.equal(adjacentPantryDecision('yes',previous,''),'');
 });
});
