import assert from 'node:assert/strict';
import {recipeNutrition} from '../../shared/recipe-nutrition.js';
const measured={name:'Example food',amount:'100',unit:'g',composition:{per100g:{calories:200,protein:10,carbs:20,fat:5}}};
describe('complete ingredient-based nutrition estimates',()=>{
 it('scales totals and preserves per-serving amounts',()=>{const recipe={servings:2,ingredients:[measured]};const estimate=recipeNutrition(recipe,4);assert.equal(estimate.available,true);assert.equal(estimate.totals.calories,400);assert.equal(estimate.perServing.calories,100);});
 it('refuses partial totals, guessed densities and absent references',()=>{for(const missing of [{...measured,unit:'cup'},{...measured,composition:undefined},{...measured,amount:'to taste'}]){const estimate=recipeNutrition({servings:2,ingredients:[measured,missing]});assert.equal(estimate.available,false);assert.ok(estimate.missing.length);assert.equal(estimate.perServing,undefined);}});
 it('rejects invalid serving counts and malformed reference values',()=>{assert.equal(recipeNutrition({servings:2,ingredients:[measured]},0).available,false);assert.equal(recipeNutrition({servings:2,ingredients:[{...measured,composition:{per100g:{calories:-1}}}]}).available,false);});
});
