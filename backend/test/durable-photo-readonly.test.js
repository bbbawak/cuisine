import assert from 'node:assert/strict';
import { createLibrary } from '../images.js';
import { configureDurableStore, durableHealthy, flushDurableStore, writeJsonStore } from '../durable-store.js';
const file='/tmp/image-library.json';const dish=(id,image='')=>({id,title:'Fixture '+id,cuisine:'Fixture',ingredients:[{name:'Rice',amount:'1',unit:'cup'}],steps:['Cook rice.'],image,imageSource:image?'generated':''});
describe('Hosted recipe presentation never queues automatic durable picture writes',()=>{
 afterEach(()=>configureDurableStore(null,new Map()));
 it('isolates read-only presentation from a failing durable database and preserves provenance',async()=>{
  const calls=[];configureDurableStore({saveDocument:async(...args)=>{calls.push(args);throw Object.assign(Error('Synthetic failed write'),{code:'ETIMEDOUT'});}},new Map([["image-library.json",[]]]));
  const library=createLibrary({file});
  for(let i=0;i<60;i++){const r=library.attach(dish('r'+i,'/photos/fixture-'+i+'.jpg'),{persist:false});assert.equal(r.url,'/photos/fixture-'+i+'.jpg');assert.equal(r.source,'generated');assert.equal(r.id,'');}
  await flushDurableStore();assert.equal(calls.length,0);assert.equal(library.records.length,0);assert.equal(durableHealthy(),true);
  library.attach(dish('write','/photos/fixture.jpg'));await assert.rejects(flushDurableStore());assert.equal(calls.length,1);assert.equal(durableHealthy(),false);
 });
 it('does not overwrite existing records, use counters or approved uploaded photos during preview',()=>{
  const library=createLibrary();const base=dish('a','/photos/a.jpg');library.seed([base]);const before=structuredClone(library.records);const preview=library.attach(dish('a','/photos/new.jpg'),{persist:false});assert.equal(preview.url,'/photos/new.jpg');assert.deepEqual(library.records,before);assert.ok(preview.id);
 });
 it('does not run a later queued document write after the first failure',async()=>{
  const calls=[];configureDurableStore({saveDocument:async key=>{calls.push(key);throw Object.assign(Error('Synthetic'),{code:'53300'});}},new Map());
  writeJsonStore('/tmp/image-library.json',[]);writeJsonStore('/tmp/feed.json',[]);await assert.rejects(flushDurableStore());assert.deepEqual(calls,['image-library.json']);assert.equal(durableHealthy(),false);
 });
});
