import assert from 'node:assert/strict';
import {readAmount,mergeGroceries} from '../../shared/grocery-merge.js';
import {parseQuantity,pantryReadiness,recipeForServings} from '../../shared/pantry-match.js';

describe('household fraction consistency',()=>{
 it('reads ordinary fractions before the integer alternative',()=>{assert.equal(readAmount('1/2 cup').amount,0.5);assert.equal(readAmount('1/2 cup').unit,'cup');});
 it('reads every Unicode fraction produced by recipe quantity display',()=>{for(const [text,value] of [['⅛',0.125],['¼',0.25],['⅜',0.375],['½',0.5],['⅝',0.625],['¾',0.75],['⅞',0.875],['⅓',1/3],['⅔',2/3],['1½',1.5]]){assert.equal(parseQuantity(text),value,text);assert.equal(readAmount(text+' cup').amount,value,text);assert.equal(readAmount(text+' cup').unit,'cup',text);}});
 it('sums fractional shopping quantities instead of duplicating the same food',()=>{const result=mergeGroceries([{id:'rice',name:'Rice',amount:'1/2 cup',done:false}],[{name:'Rice',amount:0.5,unit:'cup'}]);assert.equal(result.items.length,1);assert.equal(result.items[0].amount,'1 cup');});
 it('keeps a fractional ensure operation idempotent',()=>{const current=[{id:'rice',name:'Rice',amount:'1½ cup',done:false}];const result=mergeGroceries(current,[{name:'Rice',amount:1.5,unit:'cup'}],{ensure:true});assert.deepEqual(result.items,current);});
 it('uses the same fractional recipe amount in portions and pantry checks',()=>{const recipe={servings:2,ingredients:[{name:'Milk',amount:'⅜',unit:'cup'}],steps:['Warm the milk gently.']};const scaled=recipeForServings(recipe,4);assert.equal(Number(scaled.ingredients[0].amount),0.75);assert.equal(pantryReadiness(scaled,[{name:'Milk',amount:'¾',unit:'cup'}]).ready,true);});
 it('scales stated mixed and small Unicode measures in cooking instructions',()=>{const recipe={servings:2,ingredients:[{name:'Milk',amount:'1⅜',unit:'cup'}],steps:['Warm 1⅜ cup milk in the pan.']};const scaled=recipeForServings(recipe,4);assert.equal(Number(scaled.ingredients[0].amount),2.75);assert.match(scaled.steps[0],/2¾ cup milk/);});
 it('does not reinterpret malformed or zero-denominator quantities',()=>{for(const text of ['1/0 cup','1/2/3 cup','-1 cup'])assert.equal(readAmount(text).amount,null,text);});
});
