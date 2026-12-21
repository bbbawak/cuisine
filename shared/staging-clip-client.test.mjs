import assert from 'node:assert/strict';
import test from 'node:test';
import { createStagingClipClient,parseStagingClipCapability,stagingClipUploadUrl } from './staging-clip-client.js';

const origin='https://clippy-staging.invalid';
const id='a'.repeat(32), lease='b'.repeat(32), type='video/mp4';
const signed=`https://ebvxalfksspuclrfstmh.supabase.co/storage/v1/object/upload/sign/chloe-stage-clip-123456abcdef/raw-${id}.mp4?token=fixture`;
const path=`/api/media/videos/rendition-${id}-${lease}.mp4`;
const caps={scope:'staging-private',acceptsTicketRequests:true,archive:true,publish:false,maxBytes:6291456,contentTypes:[type],ticketLifetimeMs:900000};
const limits=parseStagingClipCapability(caps);
const file=new Blob([Buffer.alloc(32)],{type});

test('no capabilities without explicit private-only, no-publish scope',()=>{
  assert.ok(limits);
  for(const fake of [{}, {...caps,publish:true},{...caps,scope:'public'},{...caps,maxBytes:Infinity},{...caps,contentTypes:['text/html']}])
    assert.equal(parseStagingClipCapability(fake),null);
});
test('signed destination pins the staging origin, dedicated bucket and exact single ticket path and token',()=>{
  assert.equal(stagingClipUploadUrl(signed,id,type),signed);
  for(const bad of [signed.replace('ebvxalfksspuclrfstmh','krmxdqohgonudtllgzfm'),signed.replace('chloe-stage-clip-123456abcdef','public-photos'),
    signed.replace('raw-','rendition-'),signed.replace('mp4?','webm?'),signed+'&token=another',signed+'&other=1',signed+'#token',signed.replace('https://','https://username@')])
    assert.equal(stagingClipUploadUrl(bad,id,type),null);
  assert.equal(stagingClipUploadUrl(signed,'c'.repeat(32),type),null);
});
test('capability, no-auth signed PUT, queue, owner media read and scoped archive never publish',async()=>{
  const calls=[];let polls=0;
  const client=createStagingClipClient({
    appOrigin:origin,getToken:async()=> 'app-owner-session',now:()=>10000,delayFor:async()=>{},
    fetcher:async(url,opt)=>{
      calls.push({url,opt});
      if(url===signed){
        assert.equal(opt.method,'PUT');assert.equal(opt.credentials,'omit');assert.equal(opt.redirect,'error');
        assert.equal(opt.headers.Authorization,undefined);assert.equal(opt.referrerPolicy,'no-referrer');assert.equal(opt.body,file);
        return new Response('',{status:201});
      }
      assert.equal(opt.headers.Authorization,'Bearer app-owner-session');
      if(url.endsWith('/capabilities'))return Response.json(caps);
      if(url.endsWith('/tickets')){
        assert.deepEqual(JSON.parse(opt.body),{bytes:32,type});
        return Response.json({ticket:{id,uploadUrl:signed,expiresAt:910000,method:'PUT',contentType:type}},{status:201});
      }
      if(url.endsWith('/complete'))return Response.json({job:{id,status:'queued'}},{status:202});
      if(url.endsWith('/archive'))return Response.json({job:{id,status:'archived'}});
      if(url.endsWith('/'+id))return Response.json({job:++polls===1?{id,status:'processing'}:{id,status:'ready',playbackPath:path}});
      if(url===origin+path)return new Response(Buffer.alloc(32),{headers:{'Content-Type':type,'Content-Length':'32'}});
      throw Error('Unexpected fixture fetch');
    },
  });
  assert.equal((await client.upload(file,limits)).status,'queued');
  const ready=await client.poll(id);assert.equal(ready.status,'ready');
  assert.equal((await client.preview(ready)).size,32);
  assert.equal((await client.archive(id)).status,'archived');
  assert.equal(calls.filter(x=>x.url===signed).length,1);
  assert.ok(!calls.some(x=>x.url.includes('/api/feed')));
});
test('no external PUT happens when capabilities are refused or when a forged signed response is received',async()=>{
  let calls=0;
  const client=createStagingClipClient({appOrigin:origin,getToken:async()=> 'owner',now:()=>100,fetcher:async(url)=>{
    calls++;return url.endsWith('/capabilities')?Response.json(caps):Response.json({ticket:{id,method:'PUT',contentType:type,expiresAt:500,
      uploadUrl:signed.replace('ebvxalfksspuclrfstmh','krmxdqohgonudtllgzfm')}});
  }});
  await assert.rejects(client.upload(file,limits));
  assert.equal(calls,2);
  const guest=createStagingClipClient({appOrigin:origin,getToken:async()=>'',fetcher:async()=>{calls++;}});
  assert.equal(await guest.capability(),null);
  assert.equal(calls,2);
});
test('polling is bounded and cancellation can stop it without touching archive',async()=>{
  let requests=0;
  const client=createStagingClipClient({appOrigin:origin,getToken:async()=> 'owner',delayFor:async()=>{},
    fetcher:async()=>{requests++;return Response.json({job:{id,status:'processing'}});}});
  assert.equal((await client.poll(id)).status,'processing');
  assert.equal(requests,24);
  const cancelled=new AbortController();
  await assert.rejects(client.poll(id,cancelled.signal,()=>cancelled.abort()),{name:'AbortError'});
  assert.equal(requests,25);
});
test('the preview never requests a foreign ticket path or accepts oversized bytes',async()=>{
  let calls=0;
  const client=createStagingClipClient({appOrigin:origin,getToken:async()=> 'owner',fetcher:async()=>{
    calls++;return new Response(file,{headers:{'Content-Type':type,'Content-Length':String(6291457)}});
  }});
  await assert.rejects(client.preview({id,status:'ready',playbackPath:'https://other.invalid/'+path}));
  assert.equal(calls,0);
  await assert.rejects(client.preview({id,status:'ready',playbackPath:path}));
  assert.equal(calls,1);
});
