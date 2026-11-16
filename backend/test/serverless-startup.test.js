import assert from 'node:assert/strict';
import {additiveStatements,ensureAdditiveTables,shouldBootstrap,verifyRuntimeTables} from '../serverless-startup.js';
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
 it('adds only empty recipe-memory and cook-session tables and does not rewrite catalog rows',async()=>{
  const calls=[];
  await ensureAdditiveTables(async(sql)=>{calls.push(sql);});
  assert.deepEqual(calls,additiveStatements);
  for (const sql of calls) {
   assert.match(sql,/^(alter table cuisine_events add column if not exists|alter table cuisine_generation_jobs add column if not exists|create table if not exists cuisine_recipe_memory|create table if not exists cuisine_generation_jobs|create table if not exists cuisine_cook_sessions|create index if not exists cuisine_cook_sessions_updated on cuisine_cook_sessions|alter table cuisine_cook_sessions enable row level security)/);
   assert.doesNotMatch(sql,/\b(drop|delete|update|insert)\b/i);
  }
 });
});
