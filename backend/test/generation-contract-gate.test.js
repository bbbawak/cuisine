import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { createServer as httpServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

// A new recipe from the model must meet the recipe contract before it is saved. The model here is a local stand-in.
describe('generated recipes and the recipe contract', function () {
  this.timeout(30000);
  let server, provider, directory, base;
  const calls = [];

  const draft = (request, { unusedLime, paprika }) => {
    const ingredients = [
      { id: 'plantain', name: 'Green plantains', amount: '3', unit: 'pieces', preparation: 'peeled and sliced', optional: false },
      { id: 'oil', name: 'Oil', amount: '4', unit: 'tbsp', preparation: '', optional: false },
      { id: 'garlic', name: 'Garlic', amount: '2', unit: 'cloves', preparation: 'crushed', optional: false },
      { id: 'salt', name: 'Salt', amount: '1', unit: 'tsp', preparation: '', optional: false },
      ...(paprika ? [{ id: 'paprika', name: 'Smoked paprika', amount: '1', unit: 'tsp', preparation: '', optional: false }] : []),
      ...(unusedLime ? [{ id: 'lime', name: 'Lime', amount: '1', unit: 'piece', preparation: 'cut in wedges', optional: false }] : []),
    ];
    return {
      status: 'ready', canonicalName: 'Tostones', canonicalDishId: request.canonicalDishId, region: '', title: paprika ? 'Tostones with smoked paprika' : 'Tostones',
      description: 'Twice-fried green plantain discs, flattened between frying, salted and served with garlic.',
      servings: 4, prepMinutes: 10, cookMinutes: 15, restMinutes: 0, totalMinutes: 25, equipment: ['Frying pan'], sourceIds: [], ingredients,
      provenance: 'ai-generated', verificationStatus: 'not-kitchen-tested',
      steps: [
        { number: 1, text: 'Peel and slice the green plantains into thick discs and crush the garlic. This takes about 10 minutes.', ingredientIds: ['plantain', 'garlic'], minutes: 10, heat: 'off', doneness: 'discs about 2 cm thick' },
        { number: 2, text: 'Heat the oil in a frying pan over medium heat and fry the plantain discs for 3 minutes per side until pale gold. Press each one flat, return it to the pan for 2 minutes per side until deep golden and crisp, then toss with the garlic and salt. They are done when the edges are crisp and the centre gives under a fork.' + (paprika ? ' While hot, toss the cooked plantains with the smoked paprika.' : ''), ingredientIds: ['oil', 'plantain', 'garlic', 'salt', ...(paprika ? ['paprika'] : [])], minutes: 15, heat: 'medium', doneness: 'deep golden and crisp' },
      ],
    };
  };

  before(async () => {
    directory = await mkdtemp(join(tmpdir(), 'cuisine-contract-gate-'));
    await writeFile(join(directory, 'generated-recipes.json'), '[]');
    provider = httpServer(async (req, res) => {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const body = JSON.parse(Buffer.concat(chunks).toString());
      const request = JSON.parse(body.messages[1].content);
      res.setHeader('Content-Type', 'application/json');
      calls.push(request.query);
      const unusedLime = /tostones with lime/i.test(request.query);
      res.end(JSON.stringify({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(draft(request, { unusedLime, paprika: /smoked paprika/i.test(request.query) })) } }] }));
    }).listen(0, '127.0.0.1');
    await once(provider, 'listening');
    await startServer();
  });
  const startServer = async () => {
    const socket = createServer().listen(0, '127.0.0.1');
    await once(socket, 'listening');
    const port = socket.address().port;
    await new Promise((resolve) => socket.close(resolve));
    base = `http://127.0.0.1:${port}`;
    server = spawn(process.execPath, ['index.js'], {
      cwd: fileURLToPath(new URL('..', import.meta.url)),
      env: { ...process.env, NODE_ENV: 'test', PORT: String(port), HOST: '127.0.0.1', DATA_DIR: directory, DATABASE_URL: '', CUISINE_DATABASE: '0', OPENAI_API_KEY: 'test-local-only', OPENAI_BASE_URL: `http://127.0.0.1:${provider.address().port}/v1` },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let log = '';
    server.stdout.on('data', (chunk) => { log += chunk; });
    server.stderr.on('data', (chunk) => { log += chunk; });
    for (let attempt = 0; attempt < 100; attempt += 1) {
      if (server.exitCode !== null) throw new Error(log);
      try { if ((await fetch(base + '/api/system/health')).ok) return; } catch {}
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    throw new Error('Test server did not start.');
  };
  const stopServer = async () => {
    if (server && server.exitCode === null && server.signalCode === null) {
      const closed = once(server, 'exit');
      server.kill();
      await closed;
    }
    server = null;
  };
  after(async () => {
    await stopServer();
    if (provider) await new Promise((resolve) => provider.close(resolve));
    if (directory) await rm(directory, { recursive: true, force: true });
  });
  const resolve = async (q) => {
    const response = await fetch(base + '/api/recipes/resolve', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ q }) });
    assert.equal(response.status, 200);
    let body = await response.json();
    for (let attempt = 0; attempt < 40 && (body.status === 'resolving' || body.status === 'validating'); attempt += 1) {
      await new Promise((done) => setTimeout(done, 250));
      body = await (await fetch(base + '/api/recipes/resolve/' + encodeURIComponent(body.jobId || ''))).json();
    }
    return body;
  };

  it('does not save a draft whose method never uses a listed ingredient', async () => {
    const result = await resolve('Tostones with lime');
    assert.equal(result.status, 'failed', JSON.stringify(result));
    assert.equal(result.recipe, null);
    assert.equal(result.persisted, false);
    assert.ok(calls.length >= 1);
  });

  it('saves a draft that meets every cooking check', async () => {
    const priorCalls = calls.length;
    const result = await resolve('Tostones with smoked paprika');
    assert.equal(result.status, 'ready', JSON.stringify(result));
    assert.ok(calls.length > priorCalls, 'The fixture must exercise generation rather than a catalog hit.');
    assert.ok(result.recipe?.contract, 'The generated recipe must carry its contract.');
    assert.notEqual(result.recipe.contract.status, 'incomplete', JSON.stringify(result.recipe.contract));
  });

  it('preserves the generated contract on durable ready POST replay and GET after a process restart', async () => {
    const query = 'Tostones with smoked paprika';
    // Establish the record first, even when this test runs alone. Its in-process
    // result may be racing the durable ready transition; replay must not omit the contract.
    const established = await resolve(query);
    assert.equal(established.status, 'ready', JSON.stringify(established));
    assert.ok(established.jobId);
    const priorCalls = calls.length;
    const replay = await resolve(query);
    assert.equal(replay.status, 'ready', JSON.stringify(replay));
    assert.equal(replay.recipe.id, established.recipe.id);
    assert.ok(replay.recipe?.contract, 'Durable ready POST replay must carry the recipe contract.');
    assert.notEqual(replay.recipe.contract.status, 'incomplete', JSON.stringify(replay.recipe.contract));
    assert.equal(calls.length, priorCalls, 'A ready replay must not call the provider.');

    // Restart the real server while preserving its private temporary data directory;
    // this deterministically bypasses the in-memory resolution and exercises durable GET.
    await stopServer();
    await startServer();
    const response = await fetch(base + '/api/recipes/resolve/' + encodeURIComponent(established.jobId));
    assert.equal(response.status, 200);
    const resumed = await response.json();
    assert.equal(resumed.status, 'ready', JSON.stringify(resumed));
    assert.equal(resumed.recipe.id, established.recipe.id);
    assert.deepEqual(resumed.recipe.contract, replay.recipe.contract, 'Durable ready GET must carry the same contract after restart.');
    assert.equal(calls.length, priorCalls, 'Reading a durable ready job must not call the provider.');
  });
});
