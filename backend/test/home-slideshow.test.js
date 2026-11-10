import {recipeSourceLine} from '../../shared/recipe-provenance.js';
import assert from 'node:assert/strict';
import {timingIssues} from '../timing.js';
import {recipes} from '../data.js';
import {starterRecipes} from '../starter-recipes.js';
import {nextSlide,slideMatches,slideshowCategories} from '../../shared/home-slideshow.js';
describe('home recipe slideshow collection',()=>{
 it('keeps every published recipe complete and does not repeat an id',()=>{
  assert.ok(recipes.length>=50);assert.equal(new Set(recipes.map(r=>r.id)).size,recipes.length);
  for(const r of recipes){assert.ok(r.title&&r.cuisine&&r.servings>0);assert.ok(r.ingredients.length>=2);assert.ok(r.steps.length>=2);assert.ok(Number.isFinite(r.minutes));}
 });
 it('provides each requested category from recipe metadata',()=>{
  for(const category of slideshowCategories)assert.ok(recipes.some(r=>slideMatches(r,category)),category);
  assert.equal(slideMatches({cuisine:'French',ingredients:[{name:'Mushroom'}]},'Seafood'),false);
  assert.equal(slideMatches({cuisine:'Thai',ingredients:[{name:'Shrimp'}]},'Seafood'),true);
 });
 it('keeps sources, photo credits and honest AI provenance on new recipes',()=>{
  assert.equal(starterRecipes.length,14);
  for(const r of starterRecipes){assert.equal(r.aiAssisted,true);assert.equal(r.imageSource,'photograph');assert.equal(r.imageLevel,2);assert.ok(r.imageCredit.includes('Wikimedia Commons'));assert.ok(r.imageLicense);assert.ok(r.originSources.every(url=>url.startsWith('https://')));assert.equal(r.minutes,r.prepMinutes+r.cookMinutes+r.waitMinutes);}
 });
 it('does not count previously refrigerated rice as a new waiting instruction',()=>{assert.deepEqual(timingIssues(recipes.find(r=>r.id==='nasigoreng')),[]);});
 it('retains the AI label when a starter is indexed as catalog content',()=>{assert.match(recipeSourceLine({...starterRecipes[0],source:'catalog'}),/AI/);});
 it('wraps both ways and handles empty and single-item slideshows',()=>{
  assert.equal(nextSlide(49,50),0);assert.equal(nextSlide(0,50,-1),49);assert.equal(nextSlide(0,0),0);assert.equal(nextSlide(0,1),0);
 });
});
