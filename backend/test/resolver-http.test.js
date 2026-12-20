import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { createServer as httpServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

describe('recipe resolver HTTP', function () {
  this.timeout(20000);
  let server, provider, directory, base;
  let generationCalls = 0;
  before(async () => {
    directory = await mkdtemp(join(tmpdir(), 'cuisine-resolver-test-'));
    const fixture = {
      id: 'qa-githeri', title: 'Githeri', description: 'Canned maize and beans simmered together until hot and tender. A Kenyan home plate.', cuisine: 'Kenyan', source: 'generated', aiAssisted: true, privacy: 'public',
      servings: 4, minutes: 35, prepMinutes: 10, cookMinutes: 25, waitMinutes: 0, image: '', equipment: ['Pot'],
      ingredients: [{ name: 'Canned maize', amount: '2', unit: 'cups' }, { name: 'Canned beans', amount: '2', unit: 'cups' }],
      steps: ['Drain and rinse the canned maize and canned beans for about 10 minutes.', 'Simmer the maize and beans over low heat for 25 minutes, until hot and tender.'],
      validation: { repairAttempted: true },
    };
    await writeFile(join(directory, 'generated-recipes.json'), JSON.stringify([fixture]));
    provider = httpServer(async (req, res) => {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const body = JSON.parse(Buffer.concat(chunks).toString());
      const request = JSON.parse(body.messages[1].content);
      res.setHeader('Content-Type', 'application/json');
      if (!/mofongo/i.test(request.query)) {
        res.statusCode = 503;
        return res.end(JSON.stringify({ error: { message: 'The recipe service is not configured.' } }));
      }
      generationCalls += 1;
      const ingredients = [
        { id: 'plantain', name: 'Green plantains', amount: '2', unit: 'pieces', preparation: 'peeled and sliced', optional: false },
        { id: 'oil', name: 'Oil', amount: '3', unit: 'tbsp', preparation: '', optional: false },
        { id: 'garlic', name: 'Garlic', amount: '2', unit: 'cloves', preparation: 'crushed', optional: false },
      ];
      const draft = {
        status: 'ready', canonicalName: 'Mofongo', canonicalDishId: request.canonicalDishId, region: '', title: 'Mofongo',
        description: 'Fried green plantains mashed with garlic.', servings: 2, prepMinutes: 10, cookMinutes: 15, restMinutes: 0,
        totalMinutes: 25, equipment: ['Pan', 'Mortar'], sourceIds: [], ingredients,
        provenance: 'ai-generated', verificationStatus: 'not-kitchen-tested',
        steps: [
          { number: 1, text: 'Peel and slice the green plantains and crush the garlic for about 10 minutes.', ingredientIds: ['plantain', 'garlic'], minutes: 10, heat: 'off', doneness: 'even slices' },
          { number: generationCalls === 1 ? 1 : 2, text: 'Heat the oil over medium heat and fry the plantains for about 15 minutes, until golden and tender. Remove from the heat and mash the plantains with the crushed garlic.', ingredientIds: ['plantain', 'oil', 'garlic'], minutes: 15, heat: 'medium', doneness: 'golden and tender' },
        ],
      };
      res.end(JSON.stringify({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(draft) } }] }));
    }).listen(0, '127.0.0.1');
    await once(provider, 'listening');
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
    throw new Error('Resolver test server did not start.');
  });
  after(async () => {
    if (server && server.exitCode === null && server.signalCode === null) {
      const closed = once(server, 'exit');
      server.kill();
      await closed;
    }
    if (provider) await new Promise((resolve) => provider.close(resolve));
    if (directory) await rm(directory, { recursive: true, force: true });
  });
  const resolve = async (q) => {
    const response = await fetch(base + '/api/recipes/resolve', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ q }),
    });
    assert.equal(response.status, 200);
    let body = await response.json();
    for (let attempt = 0; attempt < 40 && (body.status === 'resolving' || body.status === 'validating'); attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 250));
      const follow = await fetch(base + '/api/recipes/resolve/' + encodeURIComponent(body.jobId || ''));
      assert.equal(follow.status, 200);
      body = await follow.json();
    }
    return body;
  };

  it('reuses an exact saved recipe and opens the same stable record with no image', async () => {
    const first = await resolve('Githeri');
    assert.equal(first.status, 'ready', JSON.stringify(first));
    assert.equal(first.recipe.id, 'qa-githeri');
    const second = await resolve('  GITHERI  ');
    assert.equal(second.recipe.id, first.recipe.id);
    assert.equal((await resolve('Githeri from Kenya')).recipe?.id, first.recipe.id);
    const typo = await resolve('githeru');
    assert.equal(typo.recipe?.id, first.recipe.id);
    assert.match(first.jobId, /^[a-f0-9]{64}$/);
    const detail = await fetch(base + '/api/recipes/' + first.recipe.id);
    assert.equal(detail.status, 200);
    assert.equal((await detail.json()).recipe.id, first.recipe.id);
  });
  it('keeps a timed request separate and reports an unavailable provider', async () => {
    const quick = await resolve('Githeri under 30 minutes');
    assert.equal(quick.status, 'failed');
    assert.equal(quick.category, 'provider');
    assert.equal(quick.recipe, null);
    assert.equal(quick.persisted, false);
  });
  it('repairs a name-only dish, exposes a storage failure, then saves one reusable result', async () => {
    const temporary = join(directory, 'generated-recipes.json.tmp');
    await mkdir(temporary);
    const failed = await resolve('Mofongo');
    assert.equal(failed.status, 'failed', JSON.stringify(failed));
    assert.equal(failed.category, 'storage', JSON.stringify(failed));
    assert.equal(failed.persisted, false);
    assert.equal(generationCalls, 2);
    await rm(temporary, { recursive: true });
    const [first, second] = await Promise.all([resolve('Mofongo'), resolve('MOFONGO')]);
    const ready = [first, second].find((result) => result.status === 'ready');
    assert.ok(ready?.recipe?.id, JSON.stringify([first, second]));
    assert.equal(generationCalls, 3);
    assert.equal((await resolve('Mofongo')).recipe.id, ready.recipe.id);
    const saved = JSON.parse(await readFile(join(directory, 'generated-recipes.json'), 'utf8'));
    assert.equal(saved.filter((recipe) => recipe.title === 'Mofongo').length, 1);
    assert.equal((await fetch(base + '/api/recipes/' + ready.recipe.id)).status, 200);
  });
  it('offers named versions for ambiguous dishes', async () => {
    const result = await resolve('dumplings');
    assert.equal(result.status, 'needs_clarification');
    assert.ok(result.clarifications.some((choice) => choice.name === 'Pierogi'));
  });
});
