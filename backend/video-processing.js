import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { readJsonStore, writeJsonStore } from './durable-store.js';
import { normalizeComposition } from '../shared/studio-edit.js';

const FONT = ['/System/Library/Fonts/Supplemental/Arial.ttf', '/Library/Fonts/Arial.ttf', '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'].find((file) => fs.existsSync(file)) || '';
const plain = (value, max) => String(value || '').replace(/[:\\'%[\]]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);

function runProgram(program, args) {
  return new Promise((resolve, reject) => {
    const proc = spawn(program, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let output = '';
    let errorText = '';
    const timer = setTimeout(() => proc.kill('SIGKILL'), 120000);
    proc.stdout.on('data', (data) => { output = (output + data).slice(-100000); });
    proc.stderr.on('data', (data) => { errorText = (errorText + data).slice(-4000); });
    proc.on('error', reject);
    proc.on('close', (code) => {
      clearTimeout(timer);
      if (code === 0) resolve(output);
      else reject(new Error(errorText.trim().split('\n').at(-1) || 'The video could not be processed.'));
    });
  });
}

function coverFile(cover) {
  if (!/^\/photos\/[a-z0-9-]+\.(jpg|jpeg|png|webp)$/.test(String(cover || ''))) return '';
  const name = path.basename(cover);
  const roots = [path.resolve(process.cwd(), 'web/photos'), path.resolve(process.cwd(), '../web/photos')];
  return roots.map((root) => path.join(root, name)).find((file) => fs.existsSync(file)) || '';
}

export async function renderComposition({ clips, destination, title, caption, template, steps, labels, cover, transition = 'none', labelMotion = 'fade', captions = [], narration = null, music = null, originalVolume = 1 }) {
  const sequence = [...clips];
  const photo = coverFile(cover);
  if (photo) sequence.unshift({ path: photo, start: 0, end: 2.5, still: true });
  const probed = [];
  for (const clip of sequence) {
    const info = JSON.parse(await runProgram('ffprobe', ['-v', 'error', '-show_streams', '-of', 'json', clip.path]));
    probed.push({ ...clip, hasAudio: !clip.still && (info.streams || []).some((stream) => stream.codec_type === 'audio') });
  }
  const args = ['-nostdin', '-y', '-v', 'error'];
  const filters = [];
  let cursor = 0;
  probed.forEach((clip, index) => {
    const length = (clip.end - clip.start).toFixed(3);
    if (clip.still) args.push('-loop', '1', '-t', length, '-i', clip.path);
    else args.push('-ss', Number(clip.start).toFixed(3), '-t', length, '-i', clip.path);
    const videoIndex = cursor;
    cursor += 1;
    filters.push(`[${videoIndex}:v]scale=720:1280:force_original_aspect_ratio=decrease,pad=720:1280:(ow-iw)/2:(oh-ih)/2:color=0x101b17,setsar=1,fps=30,format=yuv420p[v${index}]`);
    if (clip.hasAudio) {
      const mutes = (clip.mutes || []).flatMap((range) => {
        const from = Math.max(0, range.start - clip.start);
        const to = Math.min(Number(length), range.end - clip.start);
        return Number.isFinite(from) && Number.isFinite(to) && to > from ? [`,volume=0:enable='between(t,${from.toFixed(3)},${to.toFixed(3)})'`] : [];
      }).join('');
      filters.push(`[${videoIndex}:a]aformat=sample_rates=44100:channel_layouts=stereo,aresample=async=1:first_pts=0${mutes}[a${index}]`);
    }
    else {
      args.push('-f', 'lavfi', '-t', length, '-i', 'anullsrc=r=44100:cl=stereo');
      filters.push(`[${cursor}:a]aformat=sample_rates=44100:channel_layouts=stereo[a${index}]`);
      cursor += 1;
    }
  });
  const lengths = probed.map((clip) => clip.end - clip.start);
  // Transitions overlap neighbouring clips; the overlap is capped so a short clip is never swallowed.
  const xfade = { fade: 'fade', slide: 'slideleft', wipe: 'wipeleft', zoom: 'zoomin' }[transition];
  const overlap = xfade && probed.length > 1 ? Math.min(0.5, ...lengths.map((length) => length / 3)) : 0;
  if (overlap >= 0.1) {
    let joinedVideo = 'v0', joinedSound = 'a0', at = 0;
    for (let index = 1; index < probed.length; index += 1) {
      at += lengths[index - 1] - overlap;
      const last = index === probed.length - 1;
      filters.push(`[${joinedVideo}][v${index}]xfade=transition=${xfade}:duration=${overlap.toFixed(3)}:offset=${at.toFixed(3)}[${last ? 'vout' : `vx${index}`}]`);
      filters.push(`[${joinedSound}][a${index}]acrossfade=d=${overlap.toFixed(3)}[${last ? 'aorig' : `ax${index}`}]`);
      joinedVideo = `vx${index}`; joinedSound = `ax${index}`;
    }
  } else filters.push(`${probed.map((_, index) => `[v${index}][a${index}]`).join('')}concat=n=${probed.length}:v=1:a=1[vout][aorig]`);
  const total = lengths.reduce((sum, length) => sum + length, 0) - (overlap >= 0.1 ? overlap * (probed.length - 1) : 0);
  let video = 'vout';
  let burned = false;
  const text = [];
  const draw = (body, size, x, y, start, end, motion = 'none') => {
    const s0 = Number(start).toFixed(2), s1 = Number(end).toFixed(2);
    // Fade, slide and pop ease in over a third of a second and fade out at the end.
    const fade = `if(lt(t,${s0}+0.3),(t-${s0})/0.3,if(gt(t,${s1}-0.3),(${s1}-t)/0.3,1))`;
    const alpha = motion === 'none' ? '' : `:alpha='${fade}'`;
    const xs = motion === 'slide' ? `${x}-(1-min(1,(t-${s0})/0.35))*160` : x;
    const ys = motion === 'pop' ? `${y}+(1-min(1,(t-${s0})/0.25))*40` : y;
    text.push(`drawtext=fontfile='${FONT}':text='${body}':fontsize=${size}:fontcolor=0xF7F6F2:box=1:boxcolor=0x252820@0.72:boxborderw=16:x='${xs}':y='${ys}'${alpha}:enable='between(t,${s0},${s1})'`);
  };
  if (FONT && template !== 'Minimal') {
    const cards = Array.isArray(labels) ? labels.filter((label) => label?.text).slice(0, 8) : [];
    cards.forEach((label) => draw(plain(label.text, 48), label.kind === 'title' ? 40 : 24, '36', label.kind === 'title' ? 'h*0.10' : label.kind === 'ingredient' ? 'h*0.18' : 'h*0.24', label.start, label.end, labelMotion));
    const heading = cards.length ? '' : plain(title, 40);
    const line = cards.length ? '' : plain(caption, 60);
    if (heading) draw(heading, template === 'Traditional Story' ? 48 : 36, '36', '56', 0, Math.min(3, total), labelMotion);
    if (line) draw(line, 24, '36', 'h-90', 0, total);
    if (!cards.length && (template === 'Step-by-Step' || template === 'Meal Prep') && steps?.length) {
      let at = 0;
      const span = total / Math.min(4, steps.length);
      steps.slice(0, 4).forEach((step) => { draw(plain(step, 48), 26, '36', 'h-180', at, at + span, labelMotion); at += span; });
    }
  }
  if (FONT) {
    // Captions sit centred in the lower third, split into at most two lines of about 32 characters.
    (Array.isArray(captions) ? captions : []).slice(0, 60).forEach((line) => {
      const rows = [''];
      for (const word of plain(line.text, 90).split(' ')) { if ((`${rows.at(-1)} ${word}`).trim().length > 32 && rows.length < 2) rows.push(word); else rows[rows.length - 1] = `${rows.at(-1)} ${word}`.trim(); }
      rows.forEach((row, index) => draw(row, 30, '(w-text_w)/2', `h*0.66+${index * 46}`, line.start, Math.min(line.end, total), 'fade'));
    });
    if (narration?.synthetic) draw('AI voice', 18, 'w-text_w-28', '28', 0, total);
  }
  if (text.length) { filters.push(`[vout]${text.join(',')}[vtext]`); video = 'vtext'; burned = true; }
  // Sound: the clips' own audio, then narration and music. Music loops to length, fades, and ducks
  // under the voice so speech stays clear.
  let sound = 'aorig';
  const extras = [];
  if (narration?.path) { args.push('-i', narration.path); extras.push(['nar', cursor]); cursor += 1; }
  if (music?.path) { args.push('-stream_loop', '-1', '-i', music.path); extras.push(['mus', cursor]); cursor += 1; }
  if (extras.length || Number(originalVolume) !== 1) {
    const fmt = 'aformat=sample_rates=44100:channel_layouts=stereo';
    const nar = extras.find(([kind]) => kind === 'nar'), mus = extras.find(([kind]) => kind === 'mus');
    const original = `[aorig]volume=${Number(originalVolume).toFixed(2)}`;
    const mixed = [mus && !nar ? `${original},asplit=2[base][key]` : `${original}[base]`];
    const inputs = ['[base]'];
    if (nar) mixed.push(`[${nar[1]}:a]${fmt},atrim=0:${total.toFixed(3)},asplit=2[nar][key]`), inputs.push('[nar]');
    if (mus) {
      const fadeOut = Math.max(0, total - 1.5).toFixed(3);
      mixed.push(`[${mus[1]}:a]${fmt},atrim=0:${total.toFixed(3)},asetpts=PTS-STARTPTS,afade=t=in:d=1,afade=t=out:st=${fadeOut}:d=1.5,volume=${Number(music.volume ?? 0.18).toFixed(2)}[musraw]`);
      mixed.push('[musraw][key]sidechaincompress=threshold=0.03:ratio=8:attack=20:release=400[mus]');
      inputs.push('[mus]');
    } else if (nar) mixed.push('[key]anullsink');
    mixed.push(`${inputs.join('')}amix=inputs=${inputs.length}:duration=first:normalize=0[aout]`);
    filters.push(...mixed);
    sound = 'aout';
  }
  args.push('-filter_complex', filters.join(';'), '-map', `[${video}]`, '-map', `[${sound}]`, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '28', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '96k', '-movflags', '+faststart', destination);
  await runProgram('ffmpeg', args);
  return { burnedText: burned, coverUsed: Boolean(photo) };
}
export function mountVideoProcessing(app,{database,directory,file,recipeSuggestion}){
  let jobs={};try{jobs=readJsonStore(file)||{};}catch{}
  const save=()=>{if(!writeJsonStore(file,jobs)){fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,JSON.stringify(jobs),{mode:0o600});}};
  for(const job of Object.values(jobs))if(['queued','processing'].includes(job.status)){job.status='failed';job.error='Processing was interrupted. Upload the clip again.';}
  const available=['ffmpeg','ffprobe'].every(program=>spawnSync(program,['-version'],{stdio:'ignore',timeout:3000}).status===0);
  const queue=[];let running=0;const children=new Set();
  const execute=(program,args)=>new Promise((resolve,reject)=>{const proc=spawn(program,args,{stdio:['ignore','pipe','pipe']});children.add(proc);let output='';const timer=setTimeout(()=>proc.kill('SIGKILL'),120000);proc.stdout.on('data',data=>output=(output+data).slice(-100000));proc.stderr.on('data',()=>{});proc.on('error',reject);proc.on('close',code=>{clearTimeout(timer);children.delete(proc);code===0?resolve(output):reject(new Error('The video could not be processed. Use a playable video up to 3 minutes.'));});});
  async function run(job){if(job.kind==='composition')return runComposition(job);job.status='processing';save();const source=path.join(directory,path.basename(job.input));const destination=path.join(directory,path.basename(job.url));
    try{const info=JSON.parse(await execute('ffprobe',['-v','error','-show_format','-show_streams','-of','json',source]));const stream=info.streams?.find(s=>s.codec_type==='video');const duration=Number(info.format?.duration);if(!stream||!Number.isFinite(duration)||duration<=0||duration>180)throw new Error('Use a playable video between 1 second and 3 minutes.');
      const start=job.options?.start||0;const end=job.options?.end||duration;if(start>=duration||end>duration||end-start<1)throw new Error('Choose a trim range of at least 1 second within your video.');
      const looks={natural:'',warm:',eq=saturation=1.12:gamma_r=1.04:gamma_b=0.97',contrast:',eq=contrast=1.12:saturation=1.05'};
      await execute('ffmpeg',['-nostdin','-y','-v','error','-ss',String(start),'-i',source,'-map','0:v:0',...(job.options?.muted?['-an']:['-map','0:a:0?']),'-vf',"scale=720:1280:force_original_aspect_ratio=decrease:force_divisible_by=2"+(looks[job.options?.look]||''),'-c:v','libx264','-preset','veryfast','-crf','25','-pix_fmt','yuv420p','-c:a','aac','-b:a','96k','-movflags','+faststart','-t',String(Math.min(180,end-start)),destination]);
      if(database)await database.registerMedia(job.url,job.ownerId);job.status='ready';job.duration=end-start;job.width=stream.width;job.height=stream.height;job.bytes=fs.statSync(destination).size;
    }catch(error){job.status='failed';job.error=error.message||'Processing failed.';try{fs.unlinkSync(destination);}catch{}}
    save();
  }
  async function runComposition(job){job.status='processing';save();const destination=path.join(directory,path.basename(job.url));
    try{const rendered=await renderComposition({clips:job.plan.clips.map((clip)=>({...clip,path:path.join(directory,path.basename(clip.url))})),destination,title:job.plan.title,caption:job.plan.caption,template:job.plan.template,steps:job.plan.steps,labels:job.plan.labels,cover:job.plan.cover,transition:job.plan.transition,labelMotion:job.plan.labelMotion,captions:job.plan.captions,narration:job.plan.narration?{...job.plan.narration,path:path.join(directory,path.basename(job.plan.narration.url))}:null,music:job.plan.music?{...job.plan.music,path:path.join(directory,path.basename(job.plan.music.url))}:null,originalVolume:job.plan.originalVolume});
      if(database)await database.registerMedia(job.url,job.ownerId);job.status='ready';job.burnedText=rendered.burnedText;job.coverUsed=rendered.coverUsed;job.bytes=fs.statSync(destination).size;
    }catch(error){job.status='failed';job.error=error.message||'Processing failed.';try{fs.unlinkSync(destination);}catch{}}
    save();
  }
  function pump(){while(running<2&&queue.length){const job=queue.shift();running++;void run(job).catch((error) => {
    job.status = 'failed';
    job.error = 'The render status could not be saved. Try rendering again.';
    console.error('Video job persistence failed:', error.code || error.name);
  }).finally(()=>{running--;pump();});}}
  app.get('/api/media/capabilities',(req,res)=>res.json({provider:process.env.VERCEL?'unavailable':'local',processing:!process.env.VERCEL&&available,compositions:!process.env.VERCEL&&available,recipeSuggestions:Boolean(recipeSuggestion),captions:'automatic with review',narration:['voice-over','ai'],music:'your own track',transitions:['none','fade','slide','wipe','zoom'],smartEdit:['pauses','highlights'],maxBytes:60*1024*1024,maxSeconds:180,formats:['mp4','mov','webm'],photoClips:!process.env.VERCEL&&available,photoFormats:['jpeg','png','webp'],maxPhotoSeconds:30,delivery:'H.264 MP4 with progressive playback; adaptive streaming requires a hosted provider'}));
  app.post('/api/media/jobs',async(req,res)=>{
    if(!req.actor)return res.status(401).json({error:'Sign in before processing a video.'});
    if(!available)return res.status(503).json({error:'Local video processing needs FFmpeg and ffprobe installed on the API host.'});
    const input=String(req.body.url||'');if(!/^\/api\/media\/videos\/[a-z0-9-]{8,80}\.(mp4|mov|webm)$/.test(input)||!await database?.ownsMedia(input,req.actor.id))return res.status(404).json({error:'That upload is not yours.'});
    const raw=req.body.options||{};const options={start:Number(raw.start)||0,end:Number(raw.end)||0,muted:raw.muted===true,look:['natural','warm','contrast'].includes(raw.look)?raw.look:'natural'};if(!Number.isFinite(options.start)||!Number.isFinite(options.end)||options.start<0||options.end<0||options.start>179||options.end>180)return res.status(400).json({error:'Use trim times between 0 and 180 seconds.'});
    const existing=Object.values(jobs).find(j=>j.input===input&&j.ownerId===req.actor.id&&JSON.stringify(j.options)===JSON.stringify(options)&&j.status!=='failed');if(existing)return res.json({job:{id:existing.id,status:existing.status}});
    if(Object.values(jobs).filter(j=>j.ownerId===req.actor.id&&['queued','processing'].includes(j.status)).length>=2)return res.status(429).json({error:'Finish your current videos before uploading another.'});
    if(database&&!await database.consumeLimit(`video-processing:${req.actor.id}`,12,3600))return res.status(429).json({error:'Your hourly upload limit has been reached. Try again later.'});
    const id=crypto.randomBytes(12).toString('hex');const job={id,ownerId:req.actor.id,input,options,url:`/api/media/videos/processed-${id}.mp4`,status:'queued',createdAt:Date.now()};jobs[id]=job;save();queue.push(job);pump();res.json({job:{id,status:job.status}});
  });
  app.post('/api/media/compositions',async(req,res)=>{
    if(!req.actor)return res.status(401).json({error:'Sign in before making a cooking video.'});
    if(!available)return res.status(503).json({error:'Local video processing needs FFmpeg and ffprobe installed on the API host.'});
    let plan;try{plan=normalizeComposition(req.body);}catch(error){return res.status(400).json({error:error.message});}
    for(const clip of plan.clips){if(!await database?.ownsMedia(clip.url,req.actor.id)||!fs.existsSync(path.join(directory,path.basename(clip.url))))return res.status(404).json({error:'That upload is not yours.'});}
    for(const sound of [plan.narration,plan.music].filter(Boolean)){if(!await database?.ownsMedia(sound.url,req.actor.id)||!fs.existsSync(path.join(directory,path.basename(sound.url))))return res.status(404).json({error:'That sound is not yours.'});}
    const key=crypto.createHash('sha256').update(JSON.stringify({owner:req.actor.id,plan})).digest('hex').slice(0,24);
    const matching = () => Object.values(jobs).find((job) => job.kind === 'composition' && job.key === key && job.status !== 'failed' && (job.status !== 'ready' || fs.existsSync(path.join(directory, path.basename(job.url)))));
    const existing = matching();
    if(existing)return res.json({job:{id:existing.id,status:existing.status,reused:true}});
    if(Object.values(jobs).filter((job)=>job.ownerId===req.actor.id&&['queued','processing'].includes(job.status)).length>=2)return res.status(429).json({error:'Finish your current videos before rendering another.'});
    if(database&&!await database.consumeLimit(`video-processing:${req.actor.id}`,12,3600))return res.status(429).json({error:'Your hourly video processing limit has been reached.'});
    const concurrent = matching();
    if (concurrent) return res.json({ job: { id: concurrent.id, status: concurrent.status, reused: true } });
    if (Object.values(jobs).filter((job) => job.ownerId === req.actor.id && ['queued', 'processing'].includes(job.status)).length >= 2) {
      return res.status(429).json({ error: 'Finish your current videos before rendering another.' });
    }
    const id=crypto.randomBytes(12).toString('hex');
    const job={id,kind:'composition',key,ownerId:req.actor.id,plan,url:`/api/media/videos/processed-${id}.mp4`,status:'queued',createdAt:Date.now()};
    jobs[id]=job;save();queue.push(job);pump();res.json({job:{id,status:job.status}});
  });
  app.get('/api/media/jobs/:id',async(req,res)=>{const job=jobs[req.params.id];if(!job||job.ownerId!==req.actor?.id)return res.status(404).json({error:'That video is unavailable.'});let previewUrl='';if(job.status==='ready')previewUrl=`${job.url}?mediaTicket=${await database.mediaTicket(job.url,req.actor.id)}`;
    res.json({job:{id:job.id,status:job.status,error:job.error,url:job.status==='ready'?job.url:undefined,previewUrl,duration:job.duration,bytes:job.bytes,burnedText:job.burnedText===true,coverUsed:job.coverUsed===true}});
  });
  app.post('/api/media/recipe-suggestion',async(req,res)=>{
    const mediaPath=String(req.body.url||'');if(!req.actor||!/^\/api\/media\/videos\/[a-z0-9-]{8,80}\.mp4$/.test(mediaPath)||!await database?.ownsMedia(mediaPath,req.actor.id))return res.status(404).json({error:'Choose a processed video you own.'});
    if(req.body.consent!==true)return res.status(400).json({error:'Confirm that selected frames and your caption may be sent to OpenAI.'});
    const job=Object.values(jobs).find(job=>job.url===mediaPath&&job.ownerId===req.actor.id&&job.status==='ready');if(!job)return res.status(400).json({error:'Wait for video processing to finish.'});
    if(!recipeSuggestion)return res.status(503).json({error:'Recipe suggestions require the configured AI service. You can still write a recipe yourself.'});
    if(!await database.consumeLimit(`video-recipe:${req.actor.id}`,6,3600))return res.status(429).json({error:'Your hourly recipe suggestion limit has been reached.'});
    const frameFiles=[];try{for(let i=0;i<3;i++){const target=path.join(directory,`frame-${crypto.randomBytes(12).toString('hex')}.jpg`);frameFiles.push(target);await execute('ffmpeg',['-nostdin','-y','-v','error','-ss',String((job.duration||1)*(i+.5)/3),'-i',path.join(directory,path.basename(mediaPath)),'-frames:v','1','-vf','scale=384:-2',target]);}
      const frames=frameFiles.map(file=>'data:image/jpeg;base64,'+fs.readFileSync(file).toString('base64'));const recipe=await recipeSuggestion(frames,String(req.body.caption||''));res.json({recipe,reviewRequired:true});
    }catch{res.status(422).json({error:'A reliable draft could not be prepared. Try a clearer cooking video or write your recipe from scratch.'});}finally{for(const target of frameFiles)try{fs.unlinkSync(target);}catch{}}
  });
  process.once('SIGTERM',()=>{for(const proc of children)proc.kill('SIGTERM');});
  return {registerUpload(url,ownerId){const id='raw-'+crypto.randomBytes(12).toString('hex');jobs[id]={id,url,input:url,ownerId,status:'uploaded',createdAt:Date.now()};save();},state(url){return Object.values(jobs).find(j=>j.input===url||j.url===url)?.status;}};
}