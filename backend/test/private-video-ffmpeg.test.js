import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { createPrivateVideoFfmpeg } from '../private-video-ffmpeg.js';
import { createPrivateVideoProcessor } from '../private-video-processor.js';

const id='a'.repeat(32), lease='b'.repeat(32);
const sourceKey=`raw-${id}.mp4`, outputKey=`rendition-${id}-${lease}.mp4`;
const version='"source-version"';
const source=bytes=>({key:sourceKey,bytes,ifMatch:version,type:'video/mp4'});
const destination={key:outputKey,contentType:'video/mp4',upsert:false};
const which=program=>{
  const executable=spawnSync('which',[program],{encoding:'utf8'});
  return executable.status===0?executable.stdout.trim():null;
};
const ffmpeg=which('ffmpeg'), ffprobe=which('ffprobe');
const syntheticBytes=Buffer.from('0000ftyp0000video placeholder');

describe('disabled FFmpeg adapter validation', () => {
  it('does not activate without explicit absolute executable paths', () => {
    assert.equal(createPrivateVideoFfmpeg({storage:{},ffmpeg:'ffmpeg',ffprobe:'ffprobe'}),null);
  });
  it('rejects an observed version mismatch without reading or storing the object', async () => {
    let consumed=0, put=0, checks=0;
    const storage={
      async readSource(key,options){
        assert.equal(key,sourceKey);
        assert.equal(options.ifMatch,version);
        return {version:'"wrong"',bytes:syntheticBytes.length,body:Readable.from((async function*(){consumed++;yield syntheticBytes;})())};
      },
      async putRendition(){put++;},
    };
    const ff=createPrivateVideoFfmpeg({storage,ffmpeg:'/not-executed-ffmpeg',ffprobe:'/not-executed-ffprobe'});
    await assert.rejects(ff.render({source:source(syntheticBytes.length),destination,renew:async()=>{checks++;return true;}}),/safely processed/);
    assert.equal(consumed,0);
    assert.equal(put,0);
    assert.equal(checks,1);
  });
  it('rejects mismatched destination, wrong MIME and lease loss before touching storage', async () => {
    let reads=0;
    const ff=createPrivateVideoFfmpeg({storage:{readSource:async()=>{reads++;}},ffmpeg:'/not-executed-ffmpeg',ffprobe:'/not-executed-ffprobe'});
    await assert.rejects(ff.render({source:source(32),destination:{...destination,upsert:true},renew:async()=>true}));
    await assert.rejects(ff.render({source:{...source(32),type:'video/quicktime'},destination,renew:async()=>true}));
    await assert.rejects(ff.render({source:source(32),destination,renew:async()=>false}));
    assert.equal(reads,0);
  });
  it('returns an explicit processing failure when configured executables are missing', async () => {
    const storage={readSource:async()=>({version,bytes:syntheticBytes.length,body:Readable.from([syntheticBytes])})};
    const ff=createPrivateVideoFfmpeg({storage,ffmpeg:'/nonexistent-chloe-ffmpeg',ffprobe:'/nonexistent-chloe-ffprobe'});
    await assert.rejects(ff.render({source:source(syntheticBytes.length),destination,renew:async()=>true}),/safely processed/);
  });
});

(ffmpeg&&ffprobe ? describe : describe.skip)('real FFmpeg and ffprobe with synthetic local media', function() {
  this.timeout(18000);
  let work, bytes, webm;
  before(async()=>{
    work=await mkdtemp(path.join(tmpdir(),'chloe-ffmpeg-test-'));
    const clip=path.join(work,'fixture.mp4');
    const result=spawnSync(ffmpeg,['-nostdin','-y','-v','error','-f','lavfi','-i','color=c=olive:s=320x240:r=12:d=1.2',
      '-c:v','libx264','-pix_fmt','yuv420p',clip],{timeout:10000});
    assert.equal(result.status,0,'expected fixture generation with an H.264 codec');
    bytes=await readFile(clip);
    const web=path.join(work,'fixture.webm');
    const webResult=spawnSync(ffmpeg,['-nostdin','-y','-v','error','-f','lavfi','-i','color=c=navy:s=320x240:r=12:d=1.2','-c:v','libvpx-vp9',web],{timeout:10000});
    assert.equal(webResult.status,0,'expected fixture generation with a WebM codec');
    webm=await readFile(web);
  });
  after(async()=>{if(work)await rm(work,{recursive:true,force:true});});
  function adapter(fixture,key=sourceKey){
    const written=new Map();
    const ff=createPrivateVideoFfmpeg({
      ffmpeg,ffprobe,workspaceRoot:work,
      storage:{
        async readSource(actual,opts){
          assert.equal(actual,key);assert.equal(opts.ifMatch,version);assert.equal(opts.maxBytes,fixture.length);
          return {version,bytes:fixture.length,body:Readable.from([fixture])};
        },
        async putRendition(actual,opts){
          assert.equal(actual,outputKey);assert.equal(opts.ifNoneMatch,'*');assert.equal(opts.contentType,'video/mp4');
          assert(!written.has(actual),'create-only');
          written.set(actual,Buffer.from(opts.content));
          return {version:'"rendition-version"'};
        },
      },
    });
    return {ff,written};
  }
  it('renders real H.264 MP4, checks it again, only writes the versioned attempt key, and frees scratch', async()=>{
    const {ff,written}=adapter(bytes);
    const result=await ff.render({source:source(bytes.length),destination,renew:async()=>true});
    assert.equal(result.sourceVersion,version);
    assert.equal(result.sourceValidated,true);
    assert.equal(result.version,'"rendition-version"');
    assert.equal(result.bytes,written.get(outputKey).length);
    assert.equal(written.get(outputKey).subarray(4,8).toString(),'ftyp');
    assert.deepEqual((await readdir(work)).sort(),['fixture.mp4','fixture.webm']);
  });
  it('renders a separately verified WebM container into MP4', async()=>{
    const key=`raw-${id}.webm`;
    const {ff,written}=adapter(webm,key);
    const result=await ff.render({source:{...source(webm.length),key,type:'video/webm'},destination,renew:async()=>true});
    assert.equal(result.type,'video/mp4');
    assert.ok(written.has(outputKey));
  });
  it('never writes if the lease expires before upload or the source header is wrong', async()=>{
    const healthy=adapter(bytes);
    let attempts=0;
    await assert.rejects(healthy.ff.render({source:source(bytes.length),destination,renew:async()=>++attempts<3}));
    assert.equal(healthy.written.size,0);
    const corrupt=adapter(Buffer.alloc(32,7));
    await assert.rejects(corrupt.ff.render({source:source(32),destination,renew:async()=>true}));
    assert.equal(corrupt.written.size,0);
  });
  it('hands an actual synthetic rendition back to the worker after version re-inspection', async()=>{
    const {ff,written}=adapter(bytes);
    let leased={id,ownerId:'fixture-account',key:sourceKey,bytes:bytes.length,type:'video/mp4',version,leaseId:lease};
    const accepted=[];
    const worker=createPrivateVideoProcessor({
      queue:{
        async claim(){const current=leased;leased=null;return current;},
        async renew(){return true;},
        async fail(){throw new Error('Unexpected worker failure');},
        async finish(job,rendition){accepted.push({owner:job.ownerId,...rendition});return true;},
      },
      storage:{
        async inspect(key){
          if(key===sourceKey)return {bytes:bytes.length,type:'video/mp4',version};
          const found=written.get(key);
          return found ? {bytes:found.length,type:'video/mp4',version:'"rendition-version"'} : null;
        },
      },
      processor:ff,
    });
    assert.deepEqual(await worker.once(),{status:'ready'});
    assert.deepEqual(accepted,[{owner:'fixture-account',key:outputKey,version:'"rendition-version"'}]);
    assert.deepEqual(await worker.once(),{status:'idle'});
  });
});
