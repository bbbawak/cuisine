import assert from 'node:assert/strict';
import {smoothieGuide} from '../../shared/smoothie-guide.js';
describe('smoothie guide fallback',()=>{
 it('makes the default banana and mango selection usable without a provider',()=>{const guide=smoothieGuide(['Banana','Mango']);assert.equal(guide.servings,2);assert.equal(guide.minutes,5);assert.equal(guide.ingredients.length,3);assert.equal(guide.ingredients[2].name,'Water');assert.equal(guide.steps.length,4);});
 it('does not invent ingredients, and discloses selected allergens',()=>{const guide=smoothieGuide(['Banana','Yogurt','Peanut butter','Banana']);assert.deepEqual(guide.allergens,['peanuts','milk']);assert.equal(guide.ingredients.filter(item=>item.name==='Banana').length,1);});
 it('requires a selected base and rejects unsupported names',()=>{assert.throws(()=>smoothieGuide([]));assert.throws(()=>smoothieGuide(['Peanut butter']));assert.throws(()=>smoothieGuide(['unknown']));});
});
