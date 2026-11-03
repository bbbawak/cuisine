import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { autoEdit, discoverEligible, normalizeComposition, shotChecklist, splitClip } from '../../shared/studio-edit.js';
import { renderComposition } from '../video-processing.js';

const eru = {
  title: 'Eru',
  ingredients: [{ name: 'Eru leaves', amount: '400', unit: 'g' }, { name: 'Waterleaf', amount: '300', unit: 'g' }],
  steps: ['Cook the waterleaf until it softens, about 8 minutes.', 'Simmer the eru until it is tender, about 15 minutes.'],
};

describe('cooking video edit', () => {
  it('builds shot prompts from the written recipe', () => {
    const shots = shotChecklist(eru);
    assert.match(shots[0].prompt, /Introduce Eru/);
    assert.match(shots[1].prompt, /Eru leaves, Waterleaf/);
    assert.match(shots.map((shot) => shot.prompt).join(' '), /waterleaf/i);
    assert.doesNotMatch(shots.map((shot) => shot.prompt).join(' '), /preheat|oven|450/);
  });

  it('splits one clip into two ranges of the same footage', () => {
    const parts = splitClip({ id: 'clip', url: 'local', start: 0, end: 4, label: 'Greens' }, 2);
    assert.equal(parts[0].end, 2);
    assert.equal(parts[1].start, 2);
    assert.equal(parts[0].url, parts[1].url);
    assert.throws(() => splitClip({ id: 'clip', start: 0, end: 1 }, 0.1), /inside the clip/);
  });

  it('keeps clip order and does not invent steps', () => {
    const edited = autoEdit([{ id: 'a', label: 'take 1' }, { id: 'b', label: 'take 2' }], eru, 'Step-by-Step');
    assert.deepEqual(edited.clips.map((clip) => clip.id), ['a', 'b']);
    assert.match(edited.clips[0].label, /waterleaf/i);
    assert.equal(edited.steps.length, 2);
    assert.match(edited.note, /does not remove pauses or add ingredients/);
    assert.equal(autoEdit([], eru, 'Minimal').steps.length, 0);
    assert.equal(discoverEligible('public'), true);
    assert.equal(discoverEligible('followers'), false);
    assert.equal(discoverEligible('private'), false);
  });

  it('rejects a composition that is not a real upload', () => {
    assert.throws(() => normalizeComposition({ clips: [] }), /1 to 16/);
    assert.throws(() => normalizeComposition({ clips: [{ url: 'https://example.com/a.mp4', start: 0, end: 2 }] }), /uploaded/);
    const plan = normalizeComposition({ clips: [{ url: '/api/media/videos/abcd1234-clip.webm', start: 0, end: 2 }], template: 'Meal Prep', steps: eru.steps, title: 'Eru' });
    assert.equal(plan.template, 'Meal Prep');
    assert.equal(plan.steps.length, 2);
  });
});

describe('audio-preserving render', () => {
  it('joins two clips and keeps an audio stream', async function () {
    if (spawnSync('ffmpeg', ['-version'], { stdio: 'ignore' }).status !== 0) this.skip();
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cuisine-studio-'));
    const make = (name, tone) => {
      const file = path.join(dir, name);
      const result = spawnSync('ffmpeg', ['-nostdin', '-y', '-v', 'error', '-f', 'lavfi', '-i', 'testsrc=size=320x240:rate=30:duration=1.5', '-f', 'lavfi', '-i', `sine=frequency=${tone}:duration=1.5`, '-shortest', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', file], { stdio: 'ignore' });
      assert.equal(result.status, 0);
      return file;
    };
    const destination = path.join(dir, 'out.mp4');
    const rendered = await renderComposition({
      clips: [{ path: make('a.mp4', 440), start: 0, end: 1.2 }, { path: make('b.mp4', 660), start: 0, end: 1.2 }],
      destination,
      title: 'Eru',
      caption: 'Waterleaf first',
      template: 'Step-by-Step',
      steps: eru.steps,
    });
    const probe = JSON.parse(spawnSync('ffprobe', ['-v', 'error', '-show_format', '-show_streams', '-of', 'json', destination], { encoding: 'utf8' }).stdout);
    assert.equal(rendered.burnedText, true);
    assert.ok(probe.streams.some((stream) => stream.codec_type === 'audio'));
    assert.ok(Number(probe.format.duration) > 2 && Number(probe.format.duration) < 3.2);
    fs.rmSync(dir, { recursive: true, force: true });
  }).timeout(30000);
});
