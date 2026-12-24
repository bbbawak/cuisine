import assert from 'node:assert/strict';
import { createSupabasePrivateVideoWorkerStorage } from '../private-reel-staging-supabase.js';
import { DIRECT_VIDEO_BYTES } from '../private-video-upload.js';

const ref='ebvxalfksspuclrfstmh';
const base=`https://${ref}.supabase.co/storage/v1`, bucket='chloe-stage-clip-012345678abc';
const env={DATABASE_URL:`postgres://postgres@db.${ref}.supabase.co/postgres`,CUISINE_STAGING:'1',VERCEL_ENV:'preview',
  CUISINE_PRIVATE_MEDIA_BUCKET:bucket,CUISINE_MEDIA_STORAGE_SECRET:'sb_secret_fixture'};
const raw=`raw-${'a'.repeat(32)}.mp4`;
const ready=`rendition-${'a'.repeat(32)}-${'b'.repeat(32)}.mp4`;
const tag='"fixture-v1"';
const payload=Buffer.from('tiny synthetic byte buffer');
const attributes={'content-type':'video/mp4','content-length':String(payload.length),etag:tag};
const bucketInfo={id:bucket,public:false,file_size_limit:DIRECT_VIDEO_BYTES,allowed_mime_types:['video/mp4','video/webm']};
const readOptions={ifMatch:tag,maxBytes:payload.length};
const putOptions={content:payload,contentType:'video/mp4',ifNoneMatch:'*'};
const stream=(state,data=payload)=>new ReadableStream({
  pull(c){state.pulls++;c.enqueue(new Uint8Array(data));c.close();},
  cancel(){state.cancelled++;},
},{highWaterMark:0});

function fixture({rawGet,put,head,readyGet,info}={}) {
  const seen=[];
  const storage=createSupabasePrivateVideoWorkerStorage({env,fetcher:async(url,opt)=>{
    seen.push({url,opt});
    assert(url.startsWith(base+'/'),'only the pinned staging project is reachable');
    assert.equal(opt.redirect,'error');
    assert.equal(opt.headers.apikey,'sb_secret_fixture');
    assert.equal(opt.headers.Authorization,undefined);
    if(url.endsWith('/bucket/'+bucket))return Response.json(info||bucketInfo);
    if(url===base+'/object/authenticated/'+bucket+'/'+raw&&opt.method==='GET')return rawGet ? rawGet() : new Response(payload,{headers:attributes});
    if(url===base+'/object/'+bucket+'/'+ready&&opt.method==='POST')return put ? put() : Response.json({Key:'ignored'}, {status:201});
    if(url===base+'/object/authenticated/'+bucket+'/'+ready&&opt.method==='HEAD')return head ? head() : new Response(null,{headers:attributes});
    if(url===base+'/object/authenticated/'+bucket+'/'+ready&&opt.method==='GET')return readyGet ? readyGet() : new Response(payload,{headers:attributes});
    throw new Error('Unexpected fixture request');
  }});
  return {storage,seen};
}

describe('disabled Supabase private video worker port', () => {
  it('is disabled when target/key cannot be safely configured', () => {
    assert.equal(createSupabasePrivateVideoWorkerStorage({env:{}}),null);
    const wrong={...env,DATABASE_URL:'postgres://postgres@db.krmxdqohgonudtllgzfm.supabase.co/postgres'};
    assert.equal(createSupabasePrivateVideoWorkerStorage({env:wrong}),null);
  });
  it('proves the exact strong conditional version and byte count before consuming a source', async()=>{
    const body={pulls:0,cancelled:0};
    const {storage,seen}=fixture({rawGet:()=>new Response(stream(body),{headers:attributes})});
    const matched=await storage.readSource(raw,readOptions);
    assert.equal(matched.version,tag);
    assert.equal(body.pulls,0);
    assert.equal(seen[1].opt.headers['If-Match'],tag);
    assert.deepEqual(Buffer.from(await new Response(matched.body).arrayBuffer()),payload);
    assert.equal(body.pulls,1);
  });
  it('never gives a changed, weak, missing, or oversized response to the renderer', async()=>{
    for(const changed of [ {...attributes,etag:'"other"'},{...attributes,etag:'W/'+tag},
      {'content-type':'video/mp4','content-length':String(payload.length)}, {...attributes,'content-length':String(payload.length+1)}]) {
      const body={pulls:0,cancelled:0};
      const {storage}=fixture({rawGet:()=>new Response(stream(body),{headers:changed})});
      await assert.rejects(storage.readSource(raw,readOptions),/could not confirm/);
      assert.equal(body.pulls,0);
      assert.equal(body.cancelled,1);
    }
  });
  it('rejects caller-supplied paths, weak conditions, and non-private or overbroad bucket policy', async()=>{
    const {storage,seen}=fixture();
    await assert.rejects(storage.readSource('/object/'+raw,readOptions));
    await assert.rejects(storage.readSource(raw,{...readOptions,ifMatch:'W/'+tag}));
    await assert.rejects(storage.putRendition(raw,putOptions));
    assert.equal(seen.length,0);
    for(const info of [{...bucketInfo,public:true},{...bucketInfo,file_size_limit:null},{...bucketInfo,allowed_mime_types:['video/mp4','text/html']}]){
      const f=fixture({info});
      await assert.rejects(f.storage.readSource(raw,readOptions));
      assert.equal(f.seen.length,1);
    }
  });
  it('creates without overwrite, then verifies independently stored bytes even without a POST ETag', async()=>{
    const {storage,seen}=fixture();
    assert.deepEqual(await storage.putRendition(ready,putOptions),{version:tag});
    const calls=seen.map(({opt})=>opt);
    assert.equal(calls[1].method,'POST');
    assert.equal(calls[1].headers['x-upsert'],'false');
    assert.equal(calls[1].headers['If-None-Match'],'*');
    assert.equal(calls[2].method,'HEAD');
    assert.equal(calls[3].headers['If-Match'],tag);
  });
  it('never treats an existing path or a mismatched/changed rendition as a successful put', async()=>{
    const duplicate=fixture({put:()=>new Response(null,{status:400})});
    await assert.rejects(duplicate.storage.putRendition(ready,putOptions));
    assert.equal(duplicate.seen.length,2,'no check or acceptance of an existing object');
    const broken=Buffer.from(payload);broken[0]^=1;
    const unequal=fixture({readyGet:()=>new Response(broken,{headers:attributes})});
    await assert.rejects(unequal.storage.putRendition(ready,putOptions));
    const changed=fixture({put:()=>new Response(null,{status:201,headers:{etag:'"first"'}})});
    await assert.rejects(changed.storage.putRendition(ready,putOptions));
    assert.equal(changed.seen[2].opt.headers['If-Match'],'"first"');
    assert.equal(changed.seen.length,3);
  });
  it('does not read from a refused range, unversioned metadata, or already aborted request', async()=>{
    const expired=fixture({rawGet:()=>new Response(null,{status:412})});
    await assert.rejects(expired.storage.readSource(raw,readOptions));
    const headless=fixture({head:()=>new Response(null,{headers:{'content-type':'video/mp4','content-length':String(payload.length)}})});
    await assert.rejects(headless.storage.putRendition(ready,putOptions));
    const aborted=fixture();
    await assert.rejects(aborted.storage.readSource(raw,{...readOptions,signal:AbortSignal.abort()}));
    assert.equal(aborted.seen.length,0);
  });
});
