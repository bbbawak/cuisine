import assert from 'node:assert/strict';
import {shouldBootstrap,verifyRuntimeTables} from '../serverless-startup.js';
describe('serverless cold-start boundary',()=>{
 it('retains local provisioning but does not provision hosted request workers',()=>{
 assert.equal(shouldBootstrap({hosted:true,serverless:true}),false);
 assert.equal(shouldBootstrap({hosted:true,serverless:false}),true);
 assert.equal(shouldBootstrap({hosted:false,serverless:true}),true);
 });
 it('checks existing hosted tables using a read-only query',async()=>{
 const calls=[];await verifyRuntimeTables(async(sql,args)=>{calls.push({sql,args});return {rows:[{relation:'cuisine_runtime.cuisine_recipes'}]};},['cuisine_recipes']);
 assert.match(calls[0].sql,/^select /);assert.deepEqual(calls[0].args,[['cuisine_runtime.cuisine_recipes']]);
 });
 it('fails clearly if hosted provisioning is missing instead of changing its schema',async()=>{
 await assert.rejects(()=>verifyRuntimeTables(async()=>({rows:[{relation:null}]}),['cuisine_recipes']),/requires provisioning/);
 });
});
