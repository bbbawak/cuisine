// Cuisine Studio's sound, captions and smart editing. Everything here either measures the cook's own
// footage (silence, scene changes) or is created at the cook's request (voice-over upload, AI narration,
// transcription); nothing is applied to a video until the cook keeps it and renders.
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const AUDIO_URL = /^\/api\/media\/audio\/audio-[a-z0-9-]{8,80}\.(m4a|mp3|webm|wav|ogg)$/;

// What kind of audio a file holds, from its first bytes, so a renamed file cannot pass as audio.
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
export function pickHighlights(clips, { target = 30, window = 3 } = {}) {
  const windows = [];
  clips.forEach((clip, index) => {
    for (let at = clip.start; at < clip.end - 0.5; at += window) {
      const to = Math.min(clip.end, at + window);
      const score = (clip.changes || []).filter((time) => time >= at && time < to).length + (at === clip.start ? 0.5 : 0);
      windows.push({ index, url: clip.url, start: round(at), end: round(to), score });
    }
  });
  const chosen = [];
  let total = 0;
  for (const item of [...windows].sort((a, b) => b.score - a.score || a.index - b.index || a.start - b.start)) {
    if (total >= target) break;
    chosen.push(item);
    total += item.end - item.start;
  }
  chosen.sort((a, b) => a.index - b.index || a.start - b.start);
  const joined = [];
  for (const item of chosen) { const last = joined.at(-1); if (last && last.url === item.url && last.index === item.index && Math.abs(last.end - item.start) < 0.01) last.end = item.end; else joined.push({ ...item }); }
  return joined.map(({ url, start, end }) => ({ url, start, end }));
}

// Transcribed segments are timed against each clip's own audio; place them on the finished timeline.
export function timelineCaptions(perClip, { transition = 0 } = {}) {
  const captions = [];
  let offset = 0;
  perClip.forEach(({ start, end, segments }, index) => {
    for (const segment of segments || []) {
      const from = Math.max(start, Number(segment.start) + start), to = Math.min(end, Number(segment.end) + start);
      const text = String(segment.text || '').replace(/\s+/g, ' ').trim();
      if (text && to - from >= 0.3) captions.push({ start: round(offset + from - start), end: round(offset + to - start), text: text.slice(0, 90) });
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

export function mountStudioMedia(app, { database, directory, express, speak, transcribe }) {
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

  // A recorded voice-over or a music track the cook has the right to use.
  app.post('/api/media/audio', express.raw({ type: () => true, limit: 15 * 1024 * 1024 }), async (req, res) => {
    if (!req.actor) return res.status(401).json({ error: 'Sign in to add sound to a video.' });
    if (!await limit(`studio-audio:${req.actor.id}`, 20)) return res.status(429).json({ error: 'Your hourly sound upload limit has been reached.' });
    const bytes = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    const kind = audioKind(bytes);
    if (!kind) return res.status(400).json({ error: 'Use an MP3, M4A, WebM, WAV or OGG audio file under 15 MB.' });
    res.json({ url: await save(bytes, kind, req.actor) });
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

  // Smart edit: cut the pauses, or keep the liveliest moments up to a target length. Returns a proposal.
  app.post('/api/media/smart-edit', async (req, res) => {
    if (!req.actor) return res.status(401).json({ error: 'Sign in to use smart editing.' });
    if (!await limit(`studio-smart:${req.actor.id}`, 20)) return res.status(429).json({ error: 'Your hourly smart edit limit has been reached.' });
    try {
      const clips = await clipsFrom(req.body?.clips, req.actor);
      if (req.body?.mode === 'highlights') {
        const target = Math.min(90, Math.max(8, Number(req.body?.target) || 30));
        const measured = [];
        for (const clip of clips) measured.push({ ...clip, changes: await detectChanges(fileFor(clip.url), clip.start, clip.end) });
        const plan = pickHighlights(measured, { target });
        return res.json({ clips: plan, seconds: round(plan.reduce((sum, clip) => sum + clip.end - clip.start, 0)), note: 'These are the moments with the most movement. Review them before rendering.' });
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
