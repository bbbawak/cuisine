import assert from 'node:assert/strict';
import {featuredSelection,eligibleFeatured} from '../../shared/featured-selection.js';
import {recipes} from '../data.js';
import {PLATED_PHOTOS} from '../../shared/plated-photos.js';
import {timingIssues} from '../timing.js';
describe('requested featured selection',()=>{
 it('tracks exactly the requested 50 dishes with no duplicate names',()=>{assert.equal(featuredSelection.length,50);assert.equal(new Set(featuredSelection.map(r=>r.title)).size,50);assert.equal(featuredSelection.filter(r=>r.collection==='Thai').length,7);});
 it('keeps missing variants out instead of substituting similar recipes',()=>{const found=eligibleFeatured(recipes);assert.ok(found.length>0);assert.equal(found.some(r=>r.id==='curry'),false);for(const item of featuredSelection.filter(r=>r.status!=='ready'))assert.ok(item.blocker);});
 it('requires a complete saved recipe, matched photograph and valid total for each approved entry',()=>{for(const item of featuredSelection.filter(r=>r.status==='ready')){const r=recipes.find(r=>r.id===item.recipeId);assert.ok(r,item.title);assert.deepEqual(timingIssues(r),[]);const photo=PLATED_PHOTOS[r.id];assert.ok(photo?.license||r.imageLicense);assert.ok(photo?.source||r.imageFile);assert.equal(eligibleFeatured([{...r,imageSource:'generated'}]).length,0);assert.equal(eligibleFeatured([{...r,steps:[]}]).length,0);}});
});
