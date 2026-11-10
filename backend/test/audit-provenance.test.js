import assert from 'node:assert/strict';
import {recipeDetailNote,provenanceLine,recipeSourceLine} from '../../shared/recipe-provenance.js';
describe('authorship and testing remain independent',()=>{
 const kitchenTest={documented:true,cookedAt:'2026-11-01',record:'Recorded preparation, ingredient weights, temperatures and tasting notes.'};
 it('does not deny a documented cooking test on an AI-assisted recipe',()=>{const recipe={source:'generated',aiAssisted:true,kitchenTest};assert.doesNotMatch(recipeDetailNote(recipe),/not cooked as a test/);assert.match(provenanceLine(recipe),/AI-assisted/);assert.match(provenanceLine(recipe),/Kitchen-tested/);assert.doesNotMatch(recipeSourceLine({...recipe,validation:{label:'AI-generated, not kitchen-tested'}}),/not kitchen-tested/);});
 it('does not assign Cuisine authorship to a tested community recipe',()=>{assert.doesNotMatch(provenanceLine({source:'community',author:'Amina',kitchenTest}),/By Cuisine/);assert.match(provenanceLine({source:'community',author:'Amina',kitchenTest}),/Amina/);});
 it('does not turn an unsupported test claim into a documented test',()=>{assert.match(recipeDetailNote({source:'generated',kitchenTest:{documented:true}}),/not cooked as a test/);});
});
