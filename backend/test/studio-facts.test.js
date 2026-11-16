import assert from 'node:assert/strict';
import { recordingCommand, spokenLabels, labelReview, studioDraft, fitTimedLines, timelineSeconds } from '../../shared/studio-facts.js';
import { photoKind, photoToVideo } from '../studio-media.js';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
describe('Studio creator facts and commands',()=>{
 it('requires a deliberate Cuisine command rather than ordinary conversation',()=>{
  assert.equal(recordingCommand('Cuisine, pause.'),'pause');assert.equal(recordingCommand('Cuisine, continue'),'continue');
  for(const words of ['pause','continue','This cuisine needs a pause','Cuisine pause the music'])assert.equal(recordingCommand(words),null);
 });
 it('keeps stated amounts, excludes commands, and never inserts recipe quantities',()=>{
  const labels=spokenLabels([{start:0,end:3,text:"I’m adding two tablespoons of palm oil."},{start:3,end:4,text:'Cuisine, pause'},{start:4,end:7,text:'Stir until thick.'}]);
  assert.equal(labels.length,2);assert.match(labels[0].text,/Add 2 tbsp of palm oil/);assert.equal(labelReview(labels).length,2);
  assert.equal(labelReview(labels.map(x=>({...x,confirmed:true}))).length,0);
 });
 it('saves all editing state rather than only clips and caption',()=>{
  const craft={captions:[{text:'Add oil',start:0,end:2}],narration:{url:'private-audio'},music:null};
  const draft=studioDraft({clips:[{url:'blob:old',file:'original',start:0,end:3}],recipe:{id:'family'},labels:[{text:'Add oil',confirmed:true}],craft,skipped:['step-1']});
  assert.equal(draft.clips[0].url,'');assert.equal(draft.clips[0].file,'original');assert.deepEqual(draft.craft,craft);assert.equal(draft.labels[0].confirmed,true);
  const withUndo=studioDraft({clips:[{file:'cut',start:0,end:2}],undo:[{file:'original',start:0,end:8}],craft});
  assert.equal(withUndo.undo[0].file,'original');assert.equal(withUndo.undo[0].url,'');
  assert.equal(timelineSeconds([{start:0,end:4},{start:1,end:3}]),6);
  assert.deepEqual(fitTimedLines([{text:'late',start:8,end:10},{text:'over',start:1,end:9}],4).map(line=>line.text),['over']);
 });
 it('checks photo magic and rejects HTML pretending to be a photo',()=>{
  assert.equal(photoKind(Buffer.from('<html>photo</html>')),'');
  assert.equal(photoKind(Buffer.from([137,80,78,71,13,10,26,10,0,0,0,0])),'png');
 });
});
const ffmpeg=spawnSync('ffmpeg',['-version']).status===0;
(ffmpeg?describe:describe.skip)('Studio real photo rendering',function(){
 this.timeout(60000);
 it('creates a playable silent vertical clip with the chosen duration',async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'cuisine-photo-test-'));
  try{
   const image=path.join(dir,'source.png'),video=path.join(dir,'photo.mp4');
   const made=spawnSync('ffmpeg',['-nostdin','-y','-v','error','-f','lavfi','-i','color=c=olive:s=320x240','-frames:v','1',image]);assert.equal(made.status,0,String(made.stderr));
   await photoToVideo(image,video,2);
   const metadata=JSON.parse(spawnSync('ffprobe',['-v','error','-show_format','-show_streams','-of','json',video]).stdout);
   assert.ok(Math.abs(Number(metadata.format.duration)-2)<.2);assert.equal(metadata.streams[0].width,720);assert.equal(metadata.streams[0].height,1280);assert.ok(metadata.streams.some(x=>x.codec_type==='audio'));
   await assert.rejects(photoToVideo(image,video,31),/1 to 30/);
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
 });
});
