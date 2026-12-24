import assert from 'node:assert/strict';
import {createDurableReelWake} from '../durable-reel-wake.js';
import {createReelProcessorServer} from '../durable-reel-processor-server.js';
const token='T'.repeat(43),url='https://chloe-reel-processor-fixture.vercel.app/internal/reels/process';
const bypass='B'.repeat(43),env={CUISINE_REEL_PROCESSOR_TOKEN:token,CUISINE_REEL_PROCESSOR_URL:url,CUISINE_REEL_PROCESSOR_VERCEL_BYPASS:bypass};
describe('On-demand free reel processor',()=>{
 it('rejects untrusted destinations and weak tokens and coalesces wake calls without leaking data',async()=>{
  for(const u of ['https://evil.example/internal/reels/process',url+'?x=1',url.replace('https:','http:'),'https://user@chloe-reel-processor-fixture.vercel.app/internal/reels/process'])assert.equal(createDurableReelWake({env:{...env,CUISINE_REEL_PROCESSOR_URL:u}}),null);
  assert.equal(createDurableReelWake({env:{...env,CUISINE_REEL_PROCESSOR_TOKEN:'short'}}),null);
  assert.equal(createDurableReelWake({env:{...env,CUISINE_REEL_PROCESSOR_VERCEL_BYPASS:''}}),null);
  let requests=0,clock=1000,task,release;
  const wake=createDurableReelWake({env,now:()=>clock,keepAlive:p=>{task=p;},fetcher:async(u,i)=>{
   requests++;assert.equal(u,url);assert.equal(i.redirect,'error');assert.equal(i.method,'POST');assert.equal(i.headers.Authorization,'Bearer '+token);assert.equal(i.headers['x-vercel-protection-bypass'],bypass);assert.equal(i.body,undefined);
   return await new Promise(r=>{release=()=>r(new Response('{}'));});
  }});
  await wake();await wake();assert.equal(requests,1);release();await task;await wake();assert.equal(requests,1);
  clock+=31000;await wake();assert.equal(requests,2);release();await task;
 });
 it('requires dedicated authorization, accepts no body, and allows only one processing task at a time',async()=>{
  let calls=0,release;
  const server=createReelProcessorServer({token,run:async()=>{calls++;return await new Promise(r=>{release=()=>r({status:'ready'});});}});
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
  const post=(headers={},body)=>fetch(base+'/internal/reels/process',{method:'POST',headers,body});
  const auth={Authorization:'Bearer '+token};
  try{
   assert.equal((await fetch(base+'/healthz')).status,200);
   assert.equal((await fetch(base+'/healthz',{headers:{'x-fixture-proxy-metadata':'a'.repeat(20000)}})).status,200);
   assert.equal((await fetch(base+'/healthz',{headers:{'x-fixture-proxy-metadata':'a'.repeat(70000)}})).status,431);
   assert.equal((await post()).status,401);
   assert.equal((await post({Authorization:'Bearer '+('X'.repeat(43))})).status,401);
   assert.equal((await post(auth,'payload')).status,400);assert.equal(calls,0);
   const pending=post(auth);for(let i=0;i<30&&!release;i++)await new Promise(r=>setTimeout(r,5));
   assert.equal(calls,1);const busy=await post(auth);assert.equal(busy.status,202);assert.equal((await busy.json()).status,'busy');
   release();const ready=await pending;assert.equal(ready.status,200);assert.equal((await ready.json()).status,'ready');
  }finally{release?.();server.closeAllConnections();await new Promise(r=>server.close(r));}
 });
 it('does not report a disabled processor as available',async()=>{
  assert.throws(()=>createReelProcessorServer({token:'bad'}));
  const server=createReelProcessorServer({token,run:async()=>({status:'disabled'})});await new Promise(r=>server.listen(0,'127.0.0.1',r));
  try{const r=await fetch('http://127.0.0.1:'+server.address().port+'/internal/reels/process',{method:'POST',headers:{Authorization:'Bearer '+token}});assert.equal(r.status,503);}
  finally{server.closeAllConnections();await new Promise(r=>server.close(r));}
 });
});
