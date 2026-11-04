import assert from 'node:assert/strict';
import {ingredientSeedTransaction} from '../ingredient-seed.js';
describe('hosted ingredient seeding coordination',()=>{
 it('takes the same transaction-scoped lock before touching ingredient data',async()=>{
  const events=[];const tx={query:async(sql,args)=>events.push([sql,args])};
  const value=await ingredientSeedTransaction(async work=>work(tx),true,async()=>{events.push('write');return 42;});
  assert.equal(value,42);assert.deepEqual(events,[['select pg_advisory_xact_lock($1)',[721462840]],'write']);
 });
 it('does not require hosted locks for the single-writer local engine',async()=>{
  let locks=0,writes=0;await ingredientSeedTransaction(async work=>work({query:async()=>locks++}),false,async()=>writes++);
  assert.equal(locks,0);assert.equal(writes,1);
 });
});
