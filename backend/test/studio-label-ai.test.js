import assert from 'node:assert/strict';
import {reviewStudioFootage} from '../studio-label-ai.js';
describe('Studio visual questions boundary',()=>{
 it('prioritizes speech, bounds frames and returns review questions without recipe fields',async()=>{
  let request;
  const fake={chat:{completions:{create:async input=>{request=input;return{choices:[{message:{content:JSON.stringify({questions:['Which oil did you add?',45],ingredients:[{name:'guessed'}]})}}]};}}}};
  const result=await reviewStudioFootage(fake,Array(12).fill('data:image/jpeg;base64,test'),[{text:'Two tablespoons of palm oil',start:0,end:3}]);
  assert.deepEqual(result,['Which oil did you add?']);assert.equal(request.messages[1].content.length,9);assert.match(request.messages[0].content,/speech has priority/);assert.match(request.messages[0].content,/Never assert a quantity/);
 });
});
