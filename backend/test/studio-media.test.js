import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { audioKind, keepRanges, pickHighlights, timelineCaptions, detectSilences } from '../studio-media.js';
import { renderComposition } from '../video-processing.js';
import { normalizeComposition } from '../../shared/studio-edit.js';

const hasFfmpeg = spawnSync('ffmpeg', ['-version']).status === 0;

describe('Cuisine Studio media helpers', () => {
  it('recognises audio from its bytes, not its name', () => {
    assert.equal(audioKind(Buffer.from('ID3\u0004\u0000\u0000\u0000\u0000\u0000\u0000\u0000\u0000')), 'mp3');
    assert.equal(audioKind(Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypM4A \u0000\u0000')])), 'm4a');
    assert.equal(audioKind(Buffer.from('RIFF\u0000\u0000\u0000\u0000WAVEfmt ')), 'wav');
    assert.equal(audioKind(Buffer.from('<html>not audio</html>')), '');
  });
  it('cuts pauses and keeps the sound around them', () => {
    assert.deepEqual(keepRanges(0, 10, [[3, 6]]), [[0, 3.15], [5.85, 10]]);
    assert.deepEqual(keepRanges(0, 10, []), [[0, 10]]);
    assert.deepEqual(keepRanges(0, 10, [[0, 9.6]]), [], 'a nearly silent clip leaves nothing worth keeping');
  });
  it('picks the busiest windows in order, up to the target length', () => {
    const plan = pickHighlights([{ url: 'a', start: 0, end: 12, changes: [6.1, 6.5, 7.2, 8.0] }, { url: 'b', start: 0, end: 6, changes: [1] }], { target: 6, window: 3 });
    assert.deepEqual(plan, [{ url: 'a', start: 6, end: 9 }, { url: 'b', start: 0, end: 3 }]);
  });
  it('places transcribed lines on the finished timeline, allowing for transitions', () => {
    const captions = timelineCaptions([{ start: 2, end: 6, segments: [{ start: 0.5, end: 2, text: ' Fry the onions ' }] }, { start: 0, end: 4, segments: [{ start: 1, end: 3, text: 'Add rice' }] }], { transition: 0.5 });
    assert.deepEqual(captions, [{ start: 0.5, end: 2, text: 'Fry the onions' }, { start: 4.5, end: 6.5, text: 'Add rice' }]);
  });
  it('accepts the new composition settings and rejects unknown ones', () => {
    const plan = normalizeComposition({ clips: [{ url: '/api/media/videos/abcdefgh1.mp4', start: 0, end: 3 }], transition: 'spin', labelMotion: 'pop', narration: { url: 'https://evil.example/a.mp3' }, music: { url: '/api/media/audio/audio-abcdefgh.mp3', volume: 5 } });
    assert.equal(plan.transition, 'none');
    assert.equal(plan.labelMotion, 'pop');
    assert.equal(plan.narration, null);
    assert.equal(plan.music.volume, 1);
  });
});

(hasFfmpeg ? describe : describe.skip)('Cuisine Studio rendering with ffmpeg', function () {
  this.timeout(120000);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-'));
  const make = (name, args) => { const file = path.join(dir, name); const run = spawnSync('ffmpeg', ['-nostdin', '-y', '-v', 'error', ...args, file]); assert.equal(run.status, 0, String(run.stderr)); return file; };
  const probe = (file) => JSON.parse(spawnSync('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', file]).stdout);
  it('finds the pause in a clip', async () => {
    const clip = make('pause.mp4', ['-f', 'lavfi', '-i', 'testsrc=size=320x568:rate=30:duration=6', '-f', 'lavfi', '-i', "aevalsrc='if(between(t,2,4),0,0.4*sin(2*PI*440*t))':s=44100:d=6", '-shortest', '-c:v', 'libx264', '-c:a', 'aac']);
    const silences = await detectSilences(clip, 0, 6);
    assert.equal(silences.length, 1);
    assert(Math.abs(silences[0][0] - 2) < 0.2 && Math.abs(silences[0][1] - 4) < 0.2, JSON.stringify(silences));
  });
  it('renders transitions, captions, animated labels, narration and ducked music into one video', async () => {
    const a = make('a.mp4', ['-f', 'lavfi', '-i', 'testsrc=size=320x568:rate=30:duration=3', '-f', 'lavfi', '-i', 'sine=frequency=330:duration=3', '-shortest', '-c:v', 'libx264', '-c:a', 'aac']);
    const b = make('b.mp4', ['-f', 'lavfi', '-i', 'smptebars=size=320x568:rate=30:duration=3', '-c:v', 'libx264']);
    const voice = make('voice.mp3', ['-f', 'lavfi', '-i', 'sine=frequency=220:duration=4']);
    const tune = make('tune.mp3', ['-f', 'lavfi', '-i', 'sine=frequency=520:duration=2']);
    const destination = path.join(dir, 'out.mp4');
    const result = await renderComposition({ clips: [{ path: a, start: 0, end: 3 }, { path: b, start: 0, end: 3 }], destination, title: 'Jollof', caption: '', template: 'Quick Recipe', steps: [], labels: [{ kind: 'step', text: 'Fry the onions', start: 0, end: 2.5 }], cover: '', transition: 'fade', labelMotion: 'pop', captions: [{ start: 0.5, end: 2.5, text: 'Keep the heat at medium so the onions soften without burning' }], narration: { path: voice, synthetic: true }, music: { path: tune, volume: 0.2 }, originalVolume: 0.35 });
    const info = probe(destination);
    const duration = Number(info.format.duration);
    assert(Math.abs(duration - 5.5) < 0.25, `expected about 5.5 s after a 0.5 s fade, got ${duration}`);
    assert(info.streams.some((stream) => stream.codec_type === 'video') && info.streams.some((stream) => stream.codec_type === 'audio'));
    assert.equal(result.burnedText, true, 'labels and captions were drawn into the picture');
  });
});
