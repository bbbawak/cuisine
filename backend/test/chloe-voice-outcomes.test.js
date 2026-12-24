import { foodSafetyReply } from '../../shared/chloe-production.js';
import { shopUtterance } from '../../shared/chloe-shop-list.js';
import assert from 'node:assert/strict';
import { chloePantryStatement } from '../../shared/chloe-voice-gate.js';
import { phase4Ask } from '../../shared/chloe-phase4.js';
import { groceryPriceIntent } from '../../shared/grocery-prices.js';
import { voiceCatalogMatches, hostingIntent, hostingRecipeMatches, kitchenProactiveSuggestion } from '../../shared/chloe-voice-outcomes.js';
import { parseStatement, applyStatement } from '../../src/lib/pantry.js';
const recipe=(id,props={})=>({id,title:id,cuisine:'Japanese',meals:['lunch'],course:'main',minutes:20,servings:2,ingredients:[{name:'Rice',amount:'1',unit:'cup'},{name:'Black beans',amount:'1',unit:'cup'}],steps:['Cook rice. Warm beans.'],...props});
describe('Chloe voice blueprint outcomes',()=>{
 it('returns only verified Japanese lunch records, never unrelated fallback dinners or incomplete recipes',()=>{
  const lunch=recipe('Lunch bowl'), dinner=recipe('Dinner only',{meals:['dinner']}), wrong=recipe('French lunch',{cuisine:'French'}), incomplete=recipe('No steps',{steps:[]});
  assert.deepEqual(voiceCatalogMatches({id:'10'},[lunch,dinner,wrong,incomplete]),[lunch]);
  assert.deepEqual(voiceCatalogMatches({id:'10'},[wrong,dinner]),[]);
 });
 it('enforces meal, time, actual beans, vegetarian ingredients, and peanuts exclusion on the returned payload',()=>{
  const good=recipe('Bean dinner',{meals:['dinner']});
  const bad=[recipe('Peanut dinner',{meals:['dinner'],ingredients:[...good.ingredients,{name:'peanut oil'}]}), recipe('Chicken beans',{meals:['dinner'],ingredients:[...good.ingredients,{name:'chicken'}]}),recipe('Slow beans',{meals:['dinner'],minutes:90}),recipe('No beans',{meals:['dinner'],ingredients:[{name:'Rice'}]}),recipe('Lunch beans')];
  assert.deepEqual(voiceCatalogMatches({id:'12'},[...bad,good]),[good]);
 });
 it('handles real guest count and a complete invitation draft without inventing PM or sending',()=>{
  const a=hostingIntent('I am hosting eight people Saturday.');assert.equal(a.kind,'clarify-count');assert.equal(a.state.guests,null);
  const b=hostingIntent('Eight guests plus me.',a.state);assert.equal(b.state.guests,9);assert.equal(b.state.day,'saturday');
  const c=hostingIntent('I have eight guests plus me Saturday at 6; draft an invite');assert.equal(c.kind,'invite');assert.match(c.line,/9 people total.*Invitation draft.*Saturday at 6:00.*confirm AM or PM.*Nothing has been sent/s);
  assert.equal(hostingIntent('I do not intend to invite everyone to dinner'),null);
 });
 it('uses budget and time exactly, only applies dairy avoidance after the user says it',()=>{
  const first=hostingIntent('Four friends are coming; I have $70 and one hour to cook.');assert.equal(first.kind,'menu');assert.equal(first.state.guests,5);assert.equal(first.state.minutes,60);assert.equal(first.state.budget,70);assert.equal(first.state.avoid,undefined);
  const second=hostingIntent('Use my saved ZIP. One friend avoids dairy.',first.state);assert.equal(second.kind,'menu');assert.deepEqual(second.state.avoid,['milk']);assert.equal(second.state.useSavedZip,true);assert.equal(second.state.guests,5);
  const good=recipe('Rice beans',{meals:['dinner']});const bad=recipe('Cream rice',{meals:['dinner'],ingredients:[{name:'heavy cream'}]});
  assert.deepEqual(hostingRecipeMatches(second.state,[bad,good]),[good]);
  const add=hostingIntent('One more person is coming.',second.state);assert.equal(add.state.guests,6);
  const fresh=hostingIntent('Three friends are coming tonight; I have one hour to cook.',second.state);assert.equal(fresh.state.guests,4);assert.equal(fresh.state.avoid,undefined);assert.equal(fresh.state.budget,undefined);assert.equal(fresh.state.day,'tonight');
 });
 it('reviews several measured pantry foods, applies all once and declines incomplete entries',()=>{
  const stock=[{id:'e',name:'Eggs',amount:'8',unit:'piece',location:'fridge'}];
  const action=parseStatement('I bought six eggs and two plantains',stock);assert.equal(action.type,'batch-add');assert.match(action.summary,/6 eggs.*fridge.*2 plantains.*pantry/i);assert.equal(stock[0].amount,'8');
  const result=applyStatement(stock,action);assert.equal(result.items.find(r=>r.name.toLowerCase()==='eggs').amount,'14');assert.equal(result.items.find(r=>r.name.toLowerCase()==='plantains').amount,'2');
  assert.equal(parseStatement('I bought 6 eggs and plantains',stock).confirm,false);assert.equal(parseStatement('I bought 6 eggs and 2 dish soaps',stock).confirm,false);
 });
 it('retains ZIP response with requested fulfilment and prior named stores/items',()=>{
   const a=groceryPriceIntent('30253. Pickup.',{awaitingZip:true,rememberedStores:['Kroger','Walmart'],rememberedItem:'limes and cilantro'});assert.equal(a.kind,'zip');assert.equal(a.zip,'30253');assert.equal(a.channel,'pickup');assert.deepEqual(a.stores,['Kroger','Walmart']);
   assert.equal(groceryPriceIntent('30253',{awaitingZip:true,rememberedChannel:'delivery'}).channel,'delivery');
   assert.equal(groceryPriceIntent('30253. In person.',{awaitingZip:true}).channel,'in-store');
   assert.equal(groceryPriceIntent('30253. Pickup.'),null);
   assert.equal(groceryPriceIntent('Check the prices again',{dealActive:true,sessionZip:'30253',rememberedChannel:'delivery'}).channel,'delivery');
 });
 it('does not mistake a grocery photo request for text inventory additions',()=>{
   assert.equal(chloePantryStatement('Add these groceries to My Kitchen.'),'');
   assert.equal(phase4Ask('Add these groceries to My Kitchen.').task,'groceries');
   assert.equal(chloePantryStatement('Add six eggs to my pantry.'),'I bought six eggs');
 });
 it('accepts a short grocery-item clarification only during an explicit pending price request',()=>{
   const ctx={awaitingItems:true,sessionZip:'30253',rememberedChannel:'delivery',rememberedStores:['Walmart']};
   const a=groceryPriceIntent('Limes and cilantro.',ctx);assert.deepEqual(a.items,['Limes','cilantro']);assert.equal(a.channel,'delivery');assert.equal(a.zip,'30253');assert.deepEqual(a.stores,['Walmart']);
   assert.equal(groceryPriceIntent('Limes and cilantro.'),null);assert.equal(groceryPriceIntent('No',ctx),null);assert.equal(groceryPriceIntent('My phone number',ctx),null);
 });
 it('only uses opt-in and actual stored evidence for proactive suggestions',()=>{
  const now=new Date(2026,11,24,10), inventory=[{id:'chicken',name:'Chicken',amount:'2',location:'freezer'},{id:'pepper',name:'Peppers',amount:'2',expires:'2026-12-25'}];
  const meals=[{date:'2026-12-25',meal:'dinner',title:'Roast chicken',recipe_id:'chicken-roast'}];const outcomes=[1,2,3].map(i=>({title:'Pasta',status:'finished',at:now.getTime()-i*86400000}));
  assert.equal(kitchenProactiveSuggestion({enabled:false,inventory,meals,outcomes,now}),null);
  assert.match(kitchenProactiveSuggestion({enabled:true,inventory,meals,outcomes,now}).line,/saved dinner is Roast chicken.*frozen chicken/);
  assert.match(kitchenProactiveSuggestion({enabled:true,inventory,meals:[],outcomes,now}).line,/Peppers.*2026-12-25/);
  assert.match(kitchenProactiveSuggestion({enabled:true,inventory:[],meals:[],outcomes,now}).line,/three pasta meals/);
  assert.equal(kitchenProactiveSuggestion({enabled:true,inventory:[],meals:[],outcomes:[],now}),null);
 });
});

describe('cross-domain and emergency guard',()=>{
 it('does not mutate a grocery list for media-editing instructions',()=>{ assert.equal(shopUtterance('Add French captions and a voiceover.'),null); assert.equal(shopUtterance('Add 2 apples').kind,'add'); });
 it('recognizes kitchen emergencies without waiting for recipe search',()=>{ assert.match(foodSafetyReply('Something is burning!'),/do not move the pan or use water.*get outside and call emergency services/); assert.equal(foodSafetyReply('How do I avoid burning garlic?'),''); });
 it('never treats under-temperature poultry as safe',()=>{assert.match(foodSafetyReply('My chicken is dark but only 145°F inside.'),/Do not serve.*165°F/);});
});
