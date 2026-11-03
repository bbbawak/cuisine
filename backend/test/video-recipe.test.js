import assert from 'node:assert/strict';
import {normalizeVideoRecipe,suggestVideoRecipe} from '../video-recipe.js';
describe('Creator-reviewed video recipe drafts',()=>{
 it('keeps unknown amounts blank and starts private without inferred culture',()=>{const result=normalizeVideoRecipe({title:'A soup',cuisine:'Invented origin',ingredients:[{name:'Carrot'}],steps:['Slice the carrot.']});assert.equal(result.privacy,'private');assert.equal(result.cuisine,'');assert.equal(result.ingredients[0].amount,'');assert.equal(result.minutes,0);});
 it('rejects non-cooking output',()=>assert.throws(()=>normalizeVideoRecipe({ingredients:[],steps:[]})));
 it('sends selected frames through the existing SDK and validates the returned draft',async()=>{let request;const fake={chat:{completions:{create:async input=>{request=input;return {choices:[{message:{content:JSON.stringify({ingredients:[{name:'Tofu',amount:'200',unit:'g'}],steps:['Slice tofu.']})}}]};}}}};const draft=await suggestVideoRecipe(fake,['data:image/jpeg;base64,test'],'My tofu');assert.equal(request.messages[1].content.length,2);assert.equal(draft.ingredients[0].name,'Tofu');assert.equal(draft.privacy,'private');});
});
