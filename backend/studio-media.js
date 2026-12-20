import { recordingCommand } from '../shared/studio-facts.js';
// Cuisine Studio's sound, captions and smart editing. Everything here either measures the cook's own
// footage (silence, scene changes) or is created at the cook's request (voice-over upload, AI narration,
// transcription); nothing is applied to a video until the cook keeps it and renders.
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const AUDIO_URL = /^\/api\/media\/audio\/audio-[a-z0-9-]{8,80}\.(m4a|mp3|webm|wav|ogg)$/;

// What kind of audio a file holds, from its first bytes, so a renamed file cannot pass as audio.
export function photoKind(bytes) {
  if (!bytes || bytes.length < 12) return '';
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpg';
  if (bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) return 'png';
  if (bytes.subarray(0,4).toString() === 'RIFF' && bytes.subarray(8,12).toString() === 'WEBP') return 'webp';
  return '';
}
export async function photoToVideo(source, destination, seconds) {
  if (!Number.isFinite(seconds) || seconds < 1 || seconds > 30) throw new Error('Choose a photo duration from 1 to 30 seconds.');
  await run('ffmpeg', ['-nostdin','-y','-v','error','-loop','1','-i',source,'-f','lavfi','-i','anullsrc=r=44100:cl=stereo','-t',String(seconds),'-vf',"scale=720:1280:force_original_aspect_ratio=decrease,pad=720:1280:(ow-iw)/2:(oh-ih)/2:color=0x101b17,setsar=1",'-r','30','-c:v','libx264','-preset','veryfast','-pix_fmt','yuv420p','-c:a','aac','-shortest','-movflags','+faststart',destination]);
}

export function audioKind(bytes) {
  if (!bytes || bytes.length < 12) return '';
  const head = bytes.subarray(0, 12);
  if (head.subarray(0, 3).toString() === 'ID3' || (head[0] === 0xff && (head[1] & 0xe0) === 0xe0)) return 'mp3';
  if (head.subarray(4, 8).toString() === 'ftyp') return 'm4a';
  if (head[0] === 0x1a && head[1] === 0x45 && head[2] === 0xdf && head[3] === 0xa3) return 'webm';
  if (head.subarray(0, 4).toString() === 'RIFF' && head.subarray(8, 12).toString() === 'WAVE') return 'wav';
  if (head.subarray(0, 4).toString() === 'OggS') return 'ogg';
  return '';
}

// Silence ranges inside [start, end] become cuts; what is left is kept, merged when gaps are tiny.
export function keepRanges(start, end, silences, { minKeep = 0.8, pad = 0.15 } = {}) {
  const quiet = silences.map(([from, to]) => [Math.max(start, from + pad), Math.min(end, to - pad)]).filter(([from, to]) => to - from > 0.3).sort((a, b) => a[0] - b[0]);
  const kept = [];
  let cursor = start;
  for (const [from, to] of quiet) { if (from > cursor) kept.push([cursor, from]); cursor = Math.max(cursor, to); }
  if (end > cursor) kept.push([cursor, end]);
  const merged = [];
  for (const range of kept) { const last = merged.at(-1); if (last && range[0] - last[1] < 0.25) last[1] = range[1]; else merged.push([...range]); }
  return merged.filter(([from, to]) => to - from >= minKeep).map(([from, to]) => [round(from), round(to)]);
}

// Highlights: windows with the most visual change, kept in their original order, up to the target length.
export function pickHighlights(clips, { target = 30, window = 3, playful = false } = {}) {
  const windows = [];
  const protectedRanges = [];
  let plate = null;
  clips.forEach((clip, index) => {
    const marks = (clip.marks || []).filter((mark) => mark.at >= clip.start && mark.at < clip.end);
    const finalShot = marks.filter((mark) => mark.kind === 'plate').at(-1);
    if (playful && finalShot && clip.end - clip.start >= 0.5) {
      const start = Math.min(Math.max(clip.start, finalShot.at - 0.4), clip.end - 0.5);
      plate = { url: clip.url, start: round(start), end: round(Math.min(clip.end, start + 1.8)) };
    }
    if (clip.locked) { protectedRanges.push({ index, url: clip.url, start: clip.start, end: clip.end }); return; }
    for (let at = clip.start; at < clip.end - 0.39999; at += window) {
      const to = Math.min(clip.end, at + window);
      const marked = marks.some((mark) => mark.at >= at && mark.at < to);
      const score = (clip.changes || []).filter((time) => time >= at && time < to).length + (marked ? 100 : 0) + (at === clip.start ? 0.5 : 0);
      windows.push({ index, url: clip.url, start: round(at), end: round(to), score });
    }
  });
  const chosen = [...protectedRanges];
  let total = chosen.reduce((sum, item) => sum + item.end - item.start, 0);
  if (plate && target - total < 2.3) plate = null;
  if (plate) total += plate.end - plate.start;
  for (const item of [...windows].sort((a, b) => b.score - a.score || a.index - b.index || a.start - b.start)) {
    const room = target - total;
    if (room < 0.41 || chosen.length >= (plate ? 15 : 16)) break;
    const end = round(Math.min(item.end, item.start + room));
    if (end - item.start < 0.4) continue;
    chosen.push({ ...item, end });
    total += end - item.start;
  }
  chosen.sort((a, b) => a.index - b.index || a.start - b.start);
  const joined = [];
  for (const item of chosen) {
    const last = joined.at(-1);
    if (last && last.index === item.index && Math.abs(last.end - item.start) < 0.01) last.end = item.end;
    else joined.push({ ...item });
  }
  return [...(plate ? [plate] : []), ...joined.map(({ url, start, end }) => ({ url, start, end }))];
}

// Transcribed segments are timed against each clip's own audio; place them on the finished timeline.
export function timelineCaptions(perClip, { transition = 0 } = {}) {
  const captions = [];
  let offset = 0;
  perClip.forEach(({ start, end, segments }, index) => {
    for (const segment of segments || []) {
      const from = Math.max(start, Number(segment.start) + start), to = Math.min(end, Number(segment.end) + start);
      const text = String(segment.text || '').replace(/\s+/g, ' ').trim();
      if (text && !recordingCommand(text) && to - from >= 0.3) captions.push({ start: round(offset + from - start), end: round(offset + to - start), text: text.slice(0, 90) });
    }
    offset += end - start - (index < perClip.length - 1 ? transition : 0);
  });
  return captions.slice(0, 60);
}

const round = (value) => Math.round(value * 100) / 100;

function run(program, args, { timeout = 120000 } = {}) {
  return new Promise((resolve, reject) => {
    const proc = spawn(program, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '', err = '';
    const timer = setTimeout(() => proc.kill('SIGKILL'), timeout);
    proc.stdout.on('data', (data) => { out = (out + data).slice(-200000); });
    proc.stderr.on('data', (data) => { err = (err + data).slice(-200000); });
    proc.on('error', reject);
    proc.on('close', (code) => { clearTimeout(timer); code === 0 ? resolve({ out, err }) : reject(new Error(err.trim().split('\n').at(-1) || 'Processing failed.')); });
  });
}

export async function detectSilences(file, start, end) {
  const { err } = await run('ffmpeg', ['-nostdin', '-v', 'info', '-ss', String(start), '-t', String(end - start), '-i', file, '-af', 'silencedetect=noise=-35dB:d=0.6', '-f', 'null', '-']);
  const starts = [...err.matchAll(/silence_start: ([\d.]+)/g)].map((m) => Number(m[1]) + start);
  const ends = [...err.matchAll(/silence_end: ([\d.]+)/g)].map((m) => Number(m[1]) + start);
  return starts.map((from, i) => [from, ends[i] ?? end]);
}

export async function detectChanges(file, start, end) {
  const { err } = await run('ffmpeg', ['-nostdin', '-v', 'info', '-ss', String(start), '-t', String(end - start), '-i', file, '-vf', "scale=160:-2,select='gt(scene,0.18)',showinfo", '-an', '-f', 'null', '-']);
  return [...err.matchAll(/pts_time:([\d.]+)/g)].map((m) => Number(m[1]) + start);
}

export function mountStudioMedia(app, { database, directory, express, speak, transcribe, inspect }) {
  const owns = async (url, actor) => Boolean(actor && database && await database.ownsMedia(url, actor.id));
  const fileFor = (url) => path.join(directory, path.basename(url));
  const limit = async (key, count) => !database || await database.consumeLimit(key, count, 3600);
  const clipsFrom = async (raw, actor) => {
    const clips = (Array.isArray(raw) ? raw : []).slice(0, 16).map((clip) => ({ url: String(clip?.url || ''), start: Math.max(0, Number(clip?.start) || 0), end: Number(clip?.end) || 0 }));
    for (const clip of clips) {
      if (!/^\/api\/media\/videos\/[a-z0-9-]{8,80}\.(mp4|mov|webm)$/.test(clip.url) || clip.end - clip.start < 0.4 || clip.end > 180 || !await owns(clip.url, actor) || !fs.existsSync(fileFor(clip.url))) throw Object.assign(new Error('Each clip must be one of your uploads.'), { status: 404 });
    }
    if (!clips.length) throw Object.assign(new Error('Add a clip first.'), { status: 400 });
    return clips;
  };
  const save = async (bytes, kind, actor) => {
    const name = `audio-${Date.now().toString(36)}-${crypto.randomBytes(6).toString('hex')}.${kind}`;
    fs.writeFileSync(path.join(directory, name), bytes);
    const url = `/api/media/audio/${name}`;
    if (database) await database.registerMedia(url, actor.id);
    return url;
  };
  const fail = (res, error, fallback) => res.status(error.status || 502).json({ error: error.status ? error.message : fallback });

  app.post('/api/media/label-review', async (req,res)=>{
    if(!req.actor)return res.status(401).json({error:'Sign in to review footage.'});
    if(req.body?.consent!==true)return res.status(400).json({error:'Confirm sending sampled images and speech captions for review.'});
    if(!inspect)return res.status(503).json({error:'Visual review is not configured.'});
    if(!await limit(`studio-review:${req.actor.id}`,8))return res.status(429).json({error:'Your hourly footage review limit has been reached.'});
    const temp=[];
    try{
      const clips=await clipsFrom(req.body.clips,req.actor);const frames=[];
      for(const clip of clips.slice(0,8)){
        const target=path.join(directory,`review-${crypto.randomBytes(12).toString('hex')}.jpg`);temp.push(target);
        await run('ffmpeg',['-nostdin','-y','-v','error','-ss',String((clip.start+clip.end)/2),'-i',fileFor(clip.url),'-frames:v','1','-vf','scale=480:-2',target]);
        frames.push(`data:image/jpeg;base64,${fs.readFileSync(target).toString('base64')}`);
      }
      const captions=Array.isArray(req.body.captions)?req.body.captions.slice(0,60):[];
      res.json({questions:await inspect(frames,captions),note:'Sampled frames can miss actions. Confirm facts in your own words; no visual quantity is treated as measured.'});
    }catch(error){fail(res,error,'The footage review could not be completed. Your clips are unchanged.');}
    finally{for(const file of temp)try{fs.unlinkSync(file);}catch{}}
  });

  // A still is explicitly converted to a still-image segment; it does not simulate a technique.
  app.post('/api/media/photo-clips', express.raw({ type: () => true, limit: 8 * 1024 * 1024 }), async (req, res) => {
    if (!req.actor) return res.status(401).json({ error: 'Sign in to prepare photo clips.' });
    if (!await limit(`studio-photo:${req.actor.id}`, 20)) return res.status(429).json({ error: 'Your hourly photo preparation limit has been reached.' });
    const bytes = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    const kind = photoKind(bytes);
    const seconds = Number(req.query.seconds || 5);
    if (!kind || !Number.isFinite(seconds) || seconds < 1 || seconds > 30) return res.status(400).json({ error: 'Use a JPEG, PNG or WebP photo under 8 MB, displayed for 1–30 seconds.' });
    const id = crypto.randomBytes(12).toString('hex');
    const source = path.join(directory, `photo-${id}.${kind}`);
    const destination = path.join(directory, `photo-${id}.mp4`);
    try {
      fs.writeFileSync(source, bytes);
      await photoToVideo(source, destination, seconds);
      const url = `/api/media/videos/photo-${id}.mp4`;
      await database.registerMedia(url, req.actor.id);
      res.json({ url, seconds, mediaKind: 'photo' });
    } catch (error) { try { fs.unlinkSync(destination); } catch {} fail(res, error, 'That photo could not be prepared.'); }
    finally { try { fs.unlinkSync(source); } catch {} }
  });

  // A recorded voice-over or a music track the cook has the right to use.
  app.post('/api/media/audio', express.raw({ type: () => true, limit: 15 * 1024 * 1024 }), async (req, res) => {
    if (!req.actor) return res.status(401).json({ error: 'Sign in to add sound to a video.' });
    if (!await limit(`studio-audio:${req.actor.id}`, 20)) return res.status(429).json({ error: 'Your hourly sound upload limit has been reached.' });
    const bytes = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    const kind = audioKind(bytes);
    if (!kind) return res.status(400).json({ error: 'Use an MP3, M4A, WebM, WAV or OGG audio file under 15 MB.' });
    res.json({ url: await save(bytes, kind, req.actor) });
  });

  app.get('/api/media/audio/:name', async(req,res)=>{
    const url=`/api/media/audio/${String(req.params.name||'')}`;
    if(!AUDIO_URL.test(url)||!await owns(url,req.actor))return res.status(404).json({error:'That sound is not available.'});
    const file=fileFor(url);if(!fs.existsSync(file))return res.status(404).json({error:'That sound is not available.'});
    res.set('Cache-Control','private, no-store');res.sendFile(path.resolve(file));
  });

  // AI narration from the cook's own script, always labeled as a synthetic voice.
  app.post('/api/media/narration', async (req, res) => {
    if (!req.actor) return res.status(401).json({ error: 'Sign in to create narration.' });
    if (!speak) return res.status(503).json({ error: 'AI narration is not configured.' });
    const script = String(req.body?.script || '').replace(/\s+/g, ' ').trim();
    if (script.length < 3 || script.length > 1500) return res.status(400).json({ error: 'Write a narration script of up to 1500 characters.' });
    const voice = ['alloy', 'nova', 'sage', 'verse'].includes(req.body?.voice) ? req.body.voice : 'nova';
    if (!await limit(`studio-narration:${req.actor.id}`, 10)) return res.status(429).json({ error: 'Your hourly AI narration limit has been reached.' });
    try { res.json({ url: await save(await speak(script, voice), 'mp3', req.actor), voice, synthetic: true }); }
    catch (error) { fail(res, error, 'The narration could not be created. Try a shorter script.'); }
  });

  // Captions from what is said in the clips. The audio goes to the transcription service only with consent.
  app.post('/api/media/captions', async (req, res) => {
    if (!req.actor) return res.status(401).json({ error: 'Sign in to make captions.' });
    if (!transcribe) return res.status(503).json({ error: 'Automatic captions are not configured.' });
    if (req.body?.consent !== true) return res.status(400).json({ error: 'Confirm that the sound in your clips may be sent for transcription.' });
    if (!await limit(`studio-captions:${req.actor.id}`, 8)) return res.status(429).json({ error: 'Your hourly caption limit has been reached.' });
    const temp = [];
    try {
      const clips = await clipsFrom(req.body?.clips, req.actor);
      const perClip = [];
      for (const clip of clips) {
        const target = path.join(directory, `speech-${crypto.randomBytes(8).toString('hex')}.m4a`);
        temp.push(target);
        try { await run('ffmpeg', ['-nostdin', '-y', '-v', 'error', '-ss', String(clip.start), '-t', String(clip.end - clip.start), '-i', fileFor(clip.url), '-vn', '-ac', '1', '-ar', '16000', '-c:a', 'aac', '-b:a', '48k', target]); }
        catch { perClip.push({ ...clip, segments: [] }); continue; }
        perClip.push({ ...clip, segments: await transcribe(fs.readFileSync(target), String(req.body?.language || '')) });
      }
      const transition = Math.min(1, Math.max(0, Number(req.body?.transitionSeconds) || 0));
      const captions = timelineCaptions(perClip, { transition });
      res.json({ captions, note: captions.length ? 'Check every caption before rendering. Transcription can mishear names and amounts.' : 'No speech was found in these clips.' });
    } catch (error) { fail(res, error, 'Captions could not be made from these clips.'); }
    finally { for (const file of temp) try { fs.unlinkSync(file); } catch {} }
  });

  app.post('/api/media/command-cuts', async (req,res)=>{
    if(!req.actor)return res.status(401).json({error:'Sign in to remove recording cues.'});
    if(req.body?.consent!==true)return res.status(400).json({error:'Confirm sending clip audio for transcription.'});
    if(!transcribe)return res.status(503).json({error:'Speech transcription is not configured.'});
    if(!await limit(`studio-command-cuts:${req.actor.id}`,8))return res.status(429).json({error:'Your hourly transcription limit has been reached.'});
    const temp=[];
    try{
      const clips=await clipsFrom(req.body.clips,req.actor);const plan=[];const audio=[];let removed=0;
      for(const clip of clips){
        const target=path.join(directory,`command-${crypto.randomBytes(12).toString('hex')}.m4a`);temp.push(target);
        try{await run('ffmpeg',['-nostdin','-y','-v','error','-ss',String(clip.start),'-t',String(clip.end-clip.start),'-i',fileFor(clip.url),'-vn','-ac','1','-ar','16000','-c:a','aac',target]);}catch{plan.push(clip);audio.push({...clip, mutes:[]});continue;}
        const segments=await transcribe(fs.readFileSync(target),'');
        const cuts=segments.filter(segment=>recordingCommand(segment.text)).map(segment=>[clip.start+Number(segment.start),clip.start+Number(segment.end)]);
        audio.push({ ...clip, mutes: cuts.map(([start, end]) => ({ start: Math.max(clip.start, start), end: Math.min(clip.end, end) })).filter((range) => range.end > range.start) });
        const ranges=cuts.length?keepRanges(clip.start,clip.end,cuts,{pad:0,minKeep:.4}):[[clip.start,clip.end]];
        ranges.forEach(([start,end])=>plan.push({url:clip.url,start,end}));removed+=cuts.length;
      }
      if (req.body?.audio_only === true) {
        return res.json({ clips: audio, note: removed ? `${removed} isolated voice cues muted. Video frames and other audio stay in the cut.` : 'No isolated voice cues found.' });
      }
      if(!plan.length)throw Object.assign(new Error('Only recording cues were found. Keep or trim the original clips manually.'),{status:400});
      if(plan.length>16)throw Object.assign(new Error('Too many cuts for one video. Trim these cues manually.'),{status:400});
      res.json({clips:plan,note:removed?`${removed} isolated recording cues marked for removal. Review the cuts; mixed speech is kept. Undo restores your original ranges.`:'No isolated recording cues found. Your clips are unchanged.'});
    }catch(error){fail(res,error,'Recording cues could not be reviewed. Your clips are unchanged.');}
    finally{for(const file of temp)try{fs.unlinkSync(file);}catch{}}
  });

  // Smart edit: cut the pauses, or keep the liveliest moments up to a target length. Returns a proposal.
  app.post('/api/media/smart-edit', async (req, res) => {
    if (!req.actor) return res.status(401).json({ error: 'Sign in to use smart editing.' });
    if (!await limit(`studio-smart:${req.actor.id}`, 20)) return res.status(429).json({ error: 'Your hourly smart edit limit has been reached.' });
    try {
      const clips = await clipsFrom(req.body?.clips, req.actor);
      if (req.body?.mode === 'highlights') {
        const target = Math.min(90, Math.max(8, Number(req.body?.target) || 30));
        const measured = [];
        for (const [index, clip] of clips.entries()) {
          const options = req.body?.clips?.[index];
          const marks = Array.isArray(options?.marks) ? options.marks.slice(0, 30).flatMap((mark) => {
            const at = Number(mark?.at);
            return Number.isFinite(at) ? [{ at, kind: mark.kind === 'plate' ? 'plate' : 'moment' }] : [];
          }) : [];
          measured.push({ ...clip, marks, locked: options?.locked === true, changes: await detectChanges(fileFor(clip.url), clip.start, clip.end) });
        }
        const plan = pickHighlights(measured, { target, playful: req.body?.look === 'Playful' });
        return res.json({ clips: plan, seconds: round(plan.reduce((sum, clip) => sum + clip.end - clip.start, 0)), note: 'The cut favors marked moments and motion and keeps locked takes. An opening shot uses a plate you marked. Review before rendering.' });
      }
      const plan = [];
      for (const clip of clips) {
        const kept = keepRanges(clip.start, clip.end, await detectSilences(fileFor(clip.url), clip.start, clip.end));
        (kept.length ? kept : [[clip.start, clip.end]]).forEach(([start, end]) => plan.push({ url: clip.url, start, end }));
      }
      const before = clips.reduce((sum, clip) => sum + clip.end - clip.start, 0), after = plan.reduce((sum, clip) => sum + clip.end - clip.start, 0);
      res.json({ clips: plan.slice(0, 16), removedSeconds: round(Math.max(0, before - after)), note: after < before ? 'Quiet pauses were cut. Your clips are unchanged until you render.' : 'No long pauses were found.' });
    } catch (error) { fail(res, error, 'Smart editing could not read these clips.'); }
  });
}
