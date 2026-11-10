import assert from 'node:assert/strict';
import express from 'express';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {mountVideoProcessing} from '../video-processing.js';
import {mountStudioMedia} from '../studio-media.js';
const ffmpeg=spawnSync('ffmpeg',['-version']).status===0;
(ffmpeg?describe:describe.skip)('Studio authenticated media HTTP boundary',function(){
 this.timeout(60000);let server,base,dir;const owners=new Map();let inspected=0;
 before(async()=>{
  dir=fs.mkdtempSync(path.join(os.tmpdir(),'cuisine-studio-http-'));
  const app=express();app.use(express.json());
  app.use((req,res,next)=>{if(req.headers['x-test-user'])req.actor={id:String(req.headers['x-test-user'])};next();});
  mountStudioMedia(app,{express,directory:dir,database:{consumeLimit:async()=>true,registerMedia:async(url,id)=>owners.set(url,id),ownsMedia:async(url,id)=>owners.get(url)===id},inspect:async()=>{inspected++;return ['Which oil did you add?'];}});
  mountVideoProcessing(app, {
    directory: dir, file: path.join(dir, 'jobs.json'),
    database: {
      consumeLimit: async () => { await new Promise(resolve => setTimeout(resolve, 40)); return true; },
      registerMedia: async (url, id) => owners.set(url, id),
      ownsMedia: async (url, id) => owners.get(url) === id,
      mediaTicket: async () => 'test-ticket',
    },
  });
  await new Promise(resolve=>{server=app.listen(0,'127.0.0.1',resolve);});base=`http://127.0.0.1:${server.address().port}`;
 });
 after(async()=>{await new Promise(resolve=>server.close(resolve));fs.rmSync(dir,{recursive:true,force:true});});
 it('blocks anonymous uploads and rejects disguised images',async()=>{
  const a=await fetch(base+'/api/media/photo-clips',{method:'POST',body:'not a photo'});assert.equal(a.status,401);
  const b=await fetch(base+'/api/media/photo-clips',{method:'POST',headers:{'x-test-user':'alice','Content-Type':'image/png'},body:'<html>not an image</html>'});assert.equal(b.status,400);
 });
 it('renders an owned photo and prevents a second creator from inspecting it',async()=>{
  const image=path.join(dir,'fixture.png');assert.equal(spawnSync('ffmpeg',['-nostdin','-y','-v','error','-f','lavfi','-i','color=c=olive:s=320x240','-frames:v','1',image]).status,0);
  const response=await fetch(base+'/api/media/photo-clips?seconds=2',{method:'POST',headers:{'x-test-user':'alice','Content-Type':'image/png'},body:fs.readFileSync(image)});assert.equal(response.status,200);const photo=await response.json();assert.equal(owners.get(photo.url),'alice');assert.ok(fs.statSync(path.join(dir,path.basename(photo.url))).size>0);
  const request=user=>fetch(base+'/api/media/label-review',{method:'POST',headers:{'x-test-user':user,'Content-Type':'application/json'},body:JSON.stringify({consent:true,clips:[{url:photo.url,start:0,end:2}]})});
  assert.equal((await request('bob')).status,404);assert.equal(inspected,0);
  const own=await request('alice');assert.equal(own.status,200);assert.deepEqual((await own.json()).questions,['Which oil did you add?']);assert.equal(inspected,1);
 });
 it('serves narration only to its owner',async()=>{
  const bytes=Buffer.from('ID3\u0004\u0000\u0000\u0000\u0000\u0000\u0000\u0000\u0000');
  const made=await fetch(base+'/api/media/audio',{method:'POST',headers:{'x-test-user':'alice','Content-Type':'audio/mpeg'},body:bytes});assert.equal(made.status,200);const audio=await made.json();
  assert.equal((await fetch(base+audio.url)).status,404);assert.equal((await fetch(base+audio.url,{headers:{'x-test-user':'bob'}})).status,404);
  const own=await fetch(base+audio.url,{headers:{'x-test-user':'alice'}});assert.equal(own.status,200);assert.match(own.headers.get('cache-control'),/private/);assert.deepEqual(Buffer.from(await own.arrayBuffer()),bytes);
 });
 it('requires explicit visual-review consent before processing',async()=>{
  const response=await fetch(base+'/api/media/label-review',{method:'POST',headers:{'x-test-user':'alice','Content-Type':'application/json'},body:JSON.stringify({clips:[],consent:false})});assert.equal(response.status,400);assert.equal(inspected,1);
 });
 it('shares one export between concurrent identical requests and produces playable media', async () => {
  const url = '/api/media/videos/fixture-composition.mp4';
  const source = path.join(dir, path.basename(url));
  const made = spawnSync('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'color=c=olive:s=320x240:d=2', '-pix_fmt', 'yuv420p', source]);
  assert.equal(made.status, 0, made.stderr?.toString());
  owners.set(url, 'alice');
  const headers = {'x-test-user':'alice','Content-Type':'application/json'};
  const render = () => fetch(base + '/api/media/compositions', {
    method:'POST', headers, body:JSON.stringify({clips:[{url,start:0,end:2}]}),
  }).then(async response => {
    const body = await response.json();
    assert.equal(response.status, 200, JSON.stringify(body));
    return body.job;
  });
  const [first, second] = await Promise.all([render(), render()]);
  assert.equal(first.id, second.id);
  const endpoint = base + '/api/media/jobs/' + first.id;
  assert.equal((await fetch(endpoint, {headers:{'x-test-user':'bob'}})).status, 404);
  let job;
  for (let attempt = 0; attempt < 100; attempt += 1) {
    job = (await (await fetch(endpoint, {headers})).json()).job;
    if (job.status === 'ready' || job.status === 'failed') break;
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  assert.equal(job.status, 'ready', job.error);
  const checked = spawnSync('ffprobe', ['-v','error','-show_streams','-of','json',path.join(dir,path.basename(job.url))]);
  assert.equal(checked.status, 0, checked.stderr?.toString());
  assert.ok(JSON.parse(checked.stdout).streams.some(stream => stream.codec_type === 'video' && stream.codec_name === 'h264'));
 });

});
