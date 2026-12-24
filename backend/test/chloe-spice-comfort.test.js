import assert from 'node:assert/strict';
import {mealIdeasLine,spiceComfortCraving,spiceComfortCatalog,spiceComfortLine} from '../../shared/chef-voice.js';
describe('Spicy comforting request preserves flavor and evidence',()=>{
 const phrase='I want something spicy and comforting.';
 it('does not give generic picks or invent a matched recipe if the provider has no reliable data',()=>{
  assert(spiceComfortCraving(phrase));
  assert.match(mealIdeasLine(phrase),/spicy and comforting/);
  assert.match(mealIdeasLine(phrase),/couldn’t verify/);
  assert.doesNotMatch(mealIdeasLine(phrase),/egg fried rice|red lentil soup|black bean quesadillas/i);
  assert(!spiceComfortCraving('I want something not spicy and comforting.'));
  assert(!spiceComfortCraving('I want something mild and comforting.'));
 });
 it('only names recipe records with explicit spicy tags and cookable content',()=>{
  const r=(id,tags)=>({id,title:id,tags,ingredients:[{name:'food'}],steps:['Cook.']});
  const results=spiceComfortCatalog([r('Generic',[]),r('Spicy',['spicy']),r('Comfort bowl',['spicy','comforting']),{id:'Incomplete',title:'Incomplete',tags:['spicy']}]);
  assert.deepEqual(results.map(x=>x.id),['Comfort bowl','Spicy']);
  assert.match(spiceComfortLine(results),/tagged spicy: Comfort bowl, Spicy/);
  assert.doesNotMatch(spiceComfortLine(results),/Generic|Incomplete/);
 });
});
