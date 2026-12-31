import { describe,it } from 'node:test';
import assert from 'node:assert/strict';
import {createChefMemoryStore,chefMemoryKey} from '../../shared/chef-memory-store.js';
function fixture(){
  let account='alice',saved=['recipe-a'];const map=new Map();
  const store=createChefMemoryStore({getItem: async key=>map.get(key)||null,setItem:async(key,value)=>{map.set(key,value)}}, async()=>account,async()=>saved);
  return {map,store,account:value=>{account=value},saved:value=>{saved=value}};
}
describe('chef memory account isolation',()=>{
  it('defaults off, ignores legacy data, and records only after opt-in',async()=>{
    const {store,map}=fixture();
    map.set('cuisine.chefMemory',JSON.stringify({on:true,cooked:[{id:'private',at:1}]}));
    assert.equal(await store.recordCook('r1',1),false);
    assert.equal(await store.signals(),null);
    await store.setOn(true);
    assert.equal(await store.recordCook('r1',1),true);
    assert.deepEqual((await store.read()).cooked,[{id:'r1',at:1}]);
  });
  it('keeps separate accounts and guest state',async()=>{
    const f=fixture();await f.store.setOn(true);await f.store.dismiss('secret');
    f.account('bob');assert.equal((await f.store.read()).on,false);assert.equal(await f.store.signals(),null);
    await f.store.setOn(true);await f.store.recordCook('bob-meal',1);
    f.account(undefined);assert.equal((await f.store.read()).on,false);
    f.account('alice');assert.deepEqual((await f.store.read()).dismissed,['secret']);
    assert.notEqual(chefMemoryKey('guest'),chefMemoryKey(undefined));
  });
  it('clears memory on disable; forget preserves the opt-in without private history',async()=>{
    const f=fixture();await f.store.setOn(true);await f.store.recordCook('r',1);await f.store.forget();
    assert.deepEqual(await f.store.read(),{on:true,cooked:[],dismissed:[]});
    await f.store.recordCook('r',2);await f.store.setOn(false);
    assert.deepEqual(await f.store.read(),{on:false,cooked:[],dismissed:[]});assert.equal(await f.store.signals(),null);
  });
  it('does not return saved recipe signals when account changes during the read',async()=>{
    let account='alice',release,started;
    const waiting=new Promise(resolve=>{started=resolve});
    const map=new Map();
    const store=createChefMemoryStore({getItem:async key=>map.get(key),setItem:async(key,value)=>map.set(key,value)},async()=>account,()=>new Promise(resolve=>{release=resolve;started()}));
    await store.setOn(true);const signals=store.signals();await waiting;account='bob';release(['private-recipe']);
    assert.equal(await signals,null);
  });
});
