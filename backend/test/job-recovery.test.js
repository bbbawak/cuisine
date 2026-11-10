import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { createServer } from 'node:net';
import { createServer as httpServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

function percentile(values, ratio) {
  const sorted = [...values].sort((a, b) => a - b);
  if (!sorted.length) return 0;
  return sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * ratio) - 1)];
}

function draftFor(query) {
  const title = String(query || 'Stew').replace(/\s+/g, ' ').trim();
  const ingredients = [
    { id: 'plantain', name: 'Green plantains', amount: '2', unit: 'pieces', preparation: 'peeled and sliced', optional: false },
    { id: 'oil', name: 'Oil', amount: '3', unit: 'tbsp', preparation: '', optional: false },
    { id: 'garlic', name: 'Garlic', amount: '2', unit: 'cloves', preparation: 'crushed', optional: false },
  ];
  return {
    status: 'ready', canonicalName: title, canonicalDishId: '', region: '', title,
    description: 'A household plate. Not kitchen-tested, and not a claim that this is the only traditional version.',
    servings: 2, prepMinutes: 10, cookMinutes: 15, restMinutes: 0, totalMinutes: 25, timeNote: '',
    equipment: ['Pan'], sourceIds: [], ingredients,
    provenance: 'ai-generated', verificationStatus: 'not-kitchen-tested',
    steps: [
      { number: 1, text: 'Peel and slice the green plantains and crush the garlic for about 10 minutes.', ingredientIds: ['plantain', 'garlic'], minutes: 10, heat: 'off', doneness: 'even slices' },
      { number: 2, text: 'Heat the oil over medium heat and fry the plantains for about 15 minutes, until golden and tender. Remove from the heat and mash the plantains with the crushed garlic.', ingredientIds: ['plantain', 'oil', 'garlic'], minutes: 15, heat: 'medium', doneness: 'golden and tender' },
    ],
  };
}

describe('durable recipe jobs', function () {
  this.timeout(300000);
  let provider, directory, server, base;
  let calls = 0;
  const seen = [];
  let mode = 'ready';
  let failBroken = false;

  async function listenPort() {
    const socket = createServer().listen(0, '127.0.0.1');
    await once(socket, 'listening');
    const port = socket.address().port;
    await new Promise((resolve) => socket.close(resolve));
    return port;
  }

  function startApi(port) {
    const child = spawn(process.execPath, ['index.js'], {
      cwd: fileURLToPath(new URL('..', import.meta.url)),
      env: { ...process.env, NODE_ENV: 'test', PORT: String(port), HOST: '127.0.0.1', DATA_DIR: directory, DATABASE_URL: '', CUISINE_DATABASE: '0', OPENAI_API_KEY: 'test-local-only', OPENAI_BASE_URL: `http://127.0.0.1:${provider.address().port}/v1` },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let log = '';
    child.stdout.on('data', (chunk) => { log += chunk; });
    child.stderr.on('data', (chunk) => { log += chunk; });
    child.log = () => log;
    return child;
  }

  async function waitHealthy(child) {
    for (let attempt = 0; attempt < 100; attempt += 1) {
      if (child.exitCode !== null) throw new Error(child.log());
      try { if ((await fetch(base + '/api/system/health')).ok) return; } catch {}
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    throw new Error(child.log() || 'API did not start');
  }

  async function stop(child) {
    if (!child || child.exitCode !== null) return;
    child.kill('SIGKILL');
    await once(child, 'exit');
  }

  before(async () => {
    directory = await mkdtemp(join(tmpdir(), 'cuisine-job-recovery-'));
    provider = httpServer(async (req, res) => {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const body = JSON.parse(Buffer.concat(chunks).toString() || '{}');
      const request = JSON.parse(body.messages?.[1]?.content || '{}');
      const query = String(request.query || '');
      calls += 1;
      seen.push(query);
      res.setHeader('Content-Type', 'application/json');
      if (mode === 'down' || /broken stew again/i.test(query) || (failBroken && /broken stew/i.test(query))) {
        res.statusCode = 503;
        return res.end(JSON.stringify({ error: { message: 'The recipe service is unavailable.' } }));
      }
      if (/timeout stew/i.test(query) && mode === 'timeout') {
        res.statusCode = 504;
        return res.end(JSON.stringify({ error: { message: 'Request timed out' } }));
      }
      if (/slow stew/i.test(query) && mode === 'slow') await new Promise((resolve) => setTimeout(resolve, 8000));
      res.end(JSON.stringify({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(draftFor(query)) } }] }));
    }).listen(0, '127.0.0.1');
    await once(provider, 'listening');
    const port = await listenPort();
    base = `http://127.0.0.1:${port}`;
    server = startApi(port);
    await waitHealthy(server);
  });

  after(async () => {
    await stop(server);
    if (provider) await new Promise((resolve) => provider.close(resolve));
    if (directory) await rm(directory, { recursive: true, force: true });
  });

  async function post(q) {
    const started = Date.now();
    const response = await fetch(base + '/api/recipes/resolve', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ q }) });
    const body = await response.json();
    return { status: response.status, ms: Date.now() - started, body };
  }

  async function poll(jobId, limit = 40) {
    let body = { status: 'resolving', jobId };
    for (let attempt = 0; attempt < limit && (body.status === 'resolving' || body.status === 'validating'); attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 250));
      const follow = await fetch(base + '/api/recipes/resolve/' + encodeURIComponent(jobId));
      body = await follow.json();
      body.http = follow.status;
    }
    return body;
  }

  it('recovers a job after the API process is killed', async () => {
    mode = 'slow';
    const posted = await post('Slow Stew');
    assert.equal(posted.status, 200);
    assert.equal(posted.body.status, 'resolving');
    assert.ok(posted.ms < 3000, `acceptance took ${posted.ms}ms`);
    const jobs = JSON.parse(await readFile(join(directory, 'generation-jobs.json'), 'utf8'));
    const row = Object.values(jobs).find((item) => /slow stew/i.test(item.query || ''));
    assert.ok(row, 'the request was stored before the response returned');
    assert.match(row.status, /queued|claimed/);
    const callsBeforeRestart = calls;
    await stop(server);
    mode = 'ready';
    server = startApi(new URL(base).port);
    await waitHealthy(server);
    const done = await poll(posted.body.jobId, 60);
    assert.equal(done.status, 'ready', JSON.stringify(done));
    assert.match(done.recipe.title, /Slow Stew/i);
    const saved = JSON.parse(await readFile(join(directory, 'generated-recipes.json'), 'utf8'));
    const copies = saved.filter((recipe) => /slow stew/i.test(recipe.title || ''));
    assert.equal(copies.length, 1);
    assert.ok(calls > callsBeforeRestart);
  });

  it('uses one model call when the same dish is submitted twice', async () => {
    mode = 'ready';
    const before = calls;
    const [first, second] = await Promise.all([post('Shared Stew'), post('Shared Stew')]);
    assert.equal(first.status, 200);
    assert.equal(second.status, 200);
    const done = await Promise.all([poll(first.body.jobId || second.body.jobId), poll(second.body.jobId || first.body.jobId)]);
    assert.equal(done.filter((item) => item.status === 'ready').length, 2);
    assert.equal(done[0].recipe.id, done[1].recipe.id);
    const made = seen.filter((query) => /shared stew/i.test(query)).length;
    assert.equal(made, 1, `model calls ${calls - before}, titles ${made}`);
    const saved = JSON.parse(await readFile(join(directory, 'generated-recipes.json'), 'utf8'));
    assert.equal(saved.filter((recipe) => /shared stew/i.test(recipe.title || '')).length, 1);
  });

  it('retries a provider failure and stops after the attempt limit', async () => {
    failBroken = true;
    const first = await post('Broken Stew');
    const failed = await poll(first.body.jobId, 20);
    assert.equal(failed.status, 'failed');
    assert.equal(failed.retry, true);
    failBroken = false;
    const second = await post('Broken Stew');
    const ready = await poll(second.body.jobId || first.body.jobId, 40);
    assert.equal(ready.status, 'ready', JSON.stringify(ready));
    const exhausted = [];
    for (let attempt = 0; attempt < 4; attempt += 1) {
      const posted = await post('Broken Stew Again');
      exhausted.push(posted.body.status === 'failed' ? posted.body : await poll(posted.body.jobId, 20));
    }
    assert.equal(exhausted.at(-1).status, 'failed');
    assert.equal(exhausted.at(-1).retry, false);
    const saved = JSON.parse(await readFile(join(directory, 'generated-recipes.json'), 'utf8'));
    assert.equal(saved.filter((recipe) => /broken stew again/i.test(recipe.title || '')).length, 0);
    assert.equal(saved.filter((recipe) => /^Broken Stew$/i.test(recipe.title || '')).length, 1);
  });

  it('records a model timeout as a retryable failure and then completes', async () => {
    mode = 'timeout';
    const posted = await post('Timeout Stew');
    const failed = await poll(posted.body.jobId, 20);
    assert.equal(failed.status, 'failed');
    assert.equal(failed.category, 'timeout');
    assert.equal(failed.retry, true);
    mode = 'ready';
    const again = await post('Timeout Stew');
    const ready = await poll(again.body.jobId || posted.body.jobId, 40);
    assert.equal(ready.status, 'ready', JSON.stringify(ready));
    const saved = JSON.parse(await readFile(join(directory, 'generated-recipes.json'), 'utf8'));
    assert.equal(saved.filter((recipe) => /timeout stew/i.test(recipe.title || '')).length, 1);
  });

  it('accepts growing concurrent users until the API breaks', async () => {
    mode = 'ready';
    const levels = [1, 5, 10, 25, 50, 75, 100, 150, 200, 300, 400];
    const report = [];
    let broke = null;
    for (const count of levels) {
      const started = Date.now();
      const posts = await Promise.all(Array.from({ length: count }, (_, index) => post(`Load Dish ${count} ${index + 1}`).catch((error) => ({ status: 0, ms: Date.now() - started, body: { error: error.message } }))));
      const accepted = posts.filter((item) => item.status === 200 && item.body.jobId);
      const completions = [];
      const outcomes = await Promise.all(accepted.map(async (item) => {
        const done = await poll(item.body.jobId, 80);
        completions.push(Date.now() - started);
        return done;
      }));
      const ready = outcomes.filter((item) => item.status === 'ready').length;
      const row = {
        users: count,
        accepted: accepted.length,
        ready,
        acceptP50: percentile(posts.map((item) => item.ms), 0.5),
        acceptP95: percentile(posts.map((item) => item.ms), 0.95),
        endP50: percentile(completions, 0.5),
        endP95: percentile(completions, 0.95),
        endP99: percentile(completions, 0.99),
        failedPosts: posts.length - accepted.length,
      };
      report.push(row);
      console.log('CONCURRENCY ' + JSON.stringify(row));
      if (ready !== count || accepted.length !== count) {
        broke = row;
        break;
      }
    }
    console.log('CONCURRENCY BREAK ' + JSON.stringify(broke));
    assert.ok(report.length > 0);
    assert.equal(report[0].ready, 1);
    const fifty = report.find((row) => row.users === 50);
    if (!broke) assert.equal(fifty.ready, 50);
    else assert.ok(broke.users > 1);
  });
});
