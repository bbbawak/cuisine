import assert from 'node:assert/strict';
import {recipes} from '../data.js';
import {auditCatalog,completeSeedMetadata} from '../../shared/recipe-audit.js';
import {recipeImageKey} from '../../shared/recipe-image-key.js';
import {withBackfilledImage} from '../../shared/recipe-image.js';
import {recipeHref,recipeReferences} from '../../shared/recipe-links.js';
import {mergeGroceries} from '../../shared/grocery-merge.js';
describe('Catalog reliability regressions',()=>{
 it('separates editorial review from schema completeness',()=>{const report=auditCatalog(recipes);assert.equal(report.totals.duplicateIds,0);assert.ok(report.totals.awaitingEditorialReview>0);});
 it('preserves creator metadata',()=>{const r={id:'mine',source:'community'};assert.equal(completeSeedMetadata(r),r);});
 it('requires approved images matching the complete recipe',()=>{const r=recipes[0],row={state:'ready',reviewStatus:'pending',key:recipeImageKey(r),image:'/photos/test.jpg'};assert.equal(withBackfilledImage(r,{[r.id]:row}),r);row.reviewStatus='approved';assert.equal(withBackfilledImage(r,{[r.id]:row}).image,row.image);const changed={...r,steps:[...r.steps,'Finish differently.']};assert.equal(withBackfilledImage(changed,{[r.id]:row}),changed);});
 it('preserves uploaded images',()=>{const r={...recipes[0],imageSource:'upload'};assert.equal(withBackfilledImage(r,{}),r);});
 it('merges amounts and retains both recipe links',()=>{const result=mergeGroceries([{id:'egg',name:'Eggs',amount:'2 piece',recipeRefs:[{id:'a'}]}],[{name:'Eggs',amount:3,unit:'piece',recipeRefs:[{id:'b'}]}]);assert.equal(result.items[0].amount,'5 piece');assert.deepEqual(result.items[0].recipeRefs.map(r=>r.id),['a','b']);});
 it('adds source links without doubling covered quantities',()=>{const result=mergeGroceries([{id:'egg',name:'Eggs',amount:'5 piece'}],[{name:'Eggs',amount:2,unit:'piece',recipeRefs:[{id:'b'}]}],{ensure:true});assert.equal(result.items[0].amount,'5 piece');assert.equal(result.referencesChanged,true);});
 it('encodes IDs and handles invalid references',()=>{assert.equal(recipeHref('a/b'),'/home/recipe/a%2Fb');assert.throws(()=>recipeHref(''));assert.deepEqual(recipeReferences(null),[]);});
});
