import assert from 'node:assert/strict';
import { searchCatalog } from '../../shared/catalog-search.js';
const base={servings:2,cuisine:'Japanese',countries:['Japan'],regions:['Asia'],meals:['dinner'],difficulty:'Easy',source:'catalog',diet:[],tags:['occasion:thanksgiving'],steps:['Simmer over medium heat for 5 minutes, until tender.']};
const food=(id,title,minutes,ingredients,extra={})=>({...base,id,title,minutes,ingredients:ingredients.map(name=>({name,amount:'1',unit:'g'})),...extra});
const recipes=[food('quick','Quick chicken bowl',15,['Chicken','Rice']),food('slow','Slow chicken bowl',75,['Chicken','Rice']),food('cream','Creamy chicken bowl',10,['Chicken','Cream']),food('vegan','Vegetable rice bowl',12,['Carrot','Rice']),food('slowvegan','Long vegetable rice bowl',60,['Carrot','Rice']),food('breakfast','Breakfast chicken',15,['Chicken','Rice'],{meals:['breakfast']})];
describe('search constraint handoffs',()=>{
 it('retains a time bound while stripping an excluded ingredient clause',()=>{
  const result=searchCatalog(recipes,{q:'chicken without dairy under 20 minutes'});
  assert.deepEqual(result.recipes.map(x=>x.id).sort(),['breakfast','quick']);
 });
 it('keeps a stricter pinned time bound in the exclusion path',()=>{
  assert.equal(searchCatalog(recipes,{q:'chicken without dairy under 20 minutes',time:10}).total,0);
 });
 it('keeps an occasion scoped when only constraints remain',()=>{
  const foreign=food('foreign','Other chicken',10,['Chicken','Rice'],{tags:[]});
  const result=searchCatalog([...recipes,foreign],{q:'Thanksgiving without dairy under 20 minutes'});
  assert.ok(result.recipes.length);
  assert.ok(result.recipes.every(r=>r.tags.includes('occasion:thanksgiving')));
  assert.ok(result.recipes.every(r=>r.minutes<=20));
 });
 it('enforces time and diet on region discovery recipes',()=>{
  const result=searchCatalog(recipes,{q:'Asian food',time:20,diet:'vegan'});
  assert.deepEqual(result.recipes.map(r=>r.id),['vegan']);
 });
 it('enforces pinned filters on occasion collections',()=>{
  const result=searchCatalog(recipes,{q:'Thanksgiving',time:20,diet:'vegan',meal:'dinner'});
  assert.deepEqual(result.recipes.map(r=>r.id),['vegan']);
 });
 it('enforces meal and several dietary restrictions together',()=>{
  const result=searchCatalog(recipes,{q:'chicken without dairy under 20 minutes',meal:'dinner',avoid:'milk',ai:'exclude'});
  assert.deepEqual(result.recipes.map(r=>r.id),['quick']);
 });
});

describe('collection constraint boundaries',()=>{
 const recipe={id:'quick',title:'Vegetable bowl',cuisine:'Japanese',countries:['Japan'],ingredients:[{name:'Rice'},{name:'Carrot'}],steps:['Simmer 5 minutes.'],minutes:10,tags:['occasion:easter'],meals:['dinner']};
 it('does not present raw regional dishes as verified filtered matches',()=>{const r=searchCatalog([recipe],{q:'Asian food',diet:'vegan',time:20});assert.deepEqual(r.recipes.map(x=>x.id),['quick']);assert.equal(r.dishes.length,0);assert.doesNotMatch(r.notice,/Showing 60/);});
 it('keeps raw region exploration without recipe constraints',()=>assert.ok(searchCatalog([recipe],{q:'Asian food'}).dishes.length));
 for(const [label,extra]of [['ingredients',{ingredients:[]}],['steps',{steps:[]}],['ID',{id:undefined}]])it('excludes a collection recipe missing '+label,()=>{assert.equal(searchCatalog([{...recipe,...extra}],{q:'Easter',time:20}).recipes.length,0);});
 it('describes an empty filtered occasion as empty',()=>{const r=searchCatalog([recipe],{q:'Easter',time:1});assert.equal(r.total,0);assert.match(r.notice,/No stored Easter recipe/i);assert.doesNotMatch(r.notice,/Suggested dishes/);});
 it('does not silently broaden an occasion with no stored matching records',()=>{const r=searchCatalog([{...recipe,title:'Chicken rice',ingredients:[{name:'Chicken'}],tags:[]}],{q:'Easter chicken',time:20});assert.equal(r.recipes.length,0);assert.match(r.notice,/No stored Easter recipe/i);});
});
