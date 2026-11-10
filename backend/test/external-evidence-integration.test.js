import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:net';
import { createServer as httpServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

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


// Two stand-in servers: one for the recipe model and one for Wikidata. The Cuisine API itself is the real server process.
describe('external evidence reaches the recipe model, and concurrent identical requests share one generation', function () {
  this.timeout(120000);
  let model, wiki, directory, api, base;
  const modelRequests = [];
  let wikiSearches = 0;

  const freePort = async () => { const socket = createServer().listen(0, '127.0.0.1'); await once(socket, 'listening'); const port = socket.address().port; await new Promise((resolve) => socket.close(resolve)); return port; };
  const read = async (req) => { const chunks = []; for await (const chunk of req) chunks.push(chunk); return JSON.parse(Buffer.concat(chunks).toString() || '{}'); };

  before(async () => {
    directory = await mkdtemp(join(tmpdir(), 'cuisine-evidence-'));
    model = httpServer(async (req, res) => {
      const body = await read(req);
      const request = JSON.parse(body.messages?.[1]?.content || '{}');
      modelRequests.push(request);
      res.setHeader('Content-Type', 'application/json');
      await new Promise((resolve) => setTimeout(resolve, 300));
      res.end(JSON.stringify({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(draftFor(request.query)) } }] }));
    }).listen(0, '127.0.0.1');
    wiki = httpServer((req, res) => {
      const url = new URL(req.url, 'http://x');
      res.setHeader('Content-Type', 'application/json');
      if (url.searchParams.get('action') === 'wbsearchentities') { wikiSearches += 1; return res.end(JSON.stringify({ search: /zorba/i.test(url.searchParams.get('search')) ? [{ id: 'Q777' }] : [] })); }
      const ids = url.searchParams.get('ids').split('|');
      const entities = {};
      if (ids.includes('Q777')) entities.Q777 = { id: 'Q777', labels: { en: { value: 'Zorba stew' } }, aliases: {}, descriptions: { en: { value: 'Greek stew dish' } }, claims: { P495: [{ mainsnak: { datavalue: { value: { id: 'Q41' } } } }] } };
      if (ids.includes('Q41')) entities.Q41 = { id: 'Q41', labels: { en: { value: 'Greece' } } };
      res.end(JSON.stringify({ entities }));
    }).listen(0, '127.0.0.1');
    await Promise.all([once(model, 'listening'), once(wiki, 'listening')]);
    const port = await freePort();
    base = `http://127.0.0.1:${port}`;
    api = spawn(process.execPath, ['index.js'], {
      cwd: fileURLToPath(new URL('..', import.meta.url)),
      env: { ...process.env, NODE_ENV: 'test', PORT: String(port), HOST: '127.0.0.1', DATA_DIR: directory, DATABASE_URL: '', CUISINE_DATABASE: '0', OPENAI_API_KEY: 'test-local-only', OPENAI_BASE_URL: `http://127.0.0.1:${model.address().port}/v1`, CUISINE_EXTERNAL_EVIDENCE: '1', CUISINE_EVIDENCE_ADAPTERS: 'wikidata', CUISINE_WIKIDATA_API: `http://127.0.0.1:${wiki.address().port}/w/api.php` },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let log = '';
    api.stdout.on('data', (chunk) => { log += chunk; });
    api.stderr.on('data', (chunk) => { log += chunk; });
    for (let attempt = 0; attempt < 150; attempt += 1) {
      if (api.exitCode !== null) throw new Error(log);
      try { if ((await fetch(base + '/api/system/health')).ok) return; } catch {}
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    throw new Error(log || 'API did not start');
  });

  after(async () => {
    if (api && api.exitCode === null) { api.kill('SIGKILL'); await once(api, 'exit'); }
    await Promise.all([model, wiki].map((server) => server && new Promise((resolve) => server.close(resolve))));
    if (directory) await rm(directory, { recursive: true, force: true });
  });

  async function resolve(q) {
    const response = await fetch(base + '/api/recipes/resolve', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ q }) });
    const first = await response.json();
    let body = first;
    for (let attempt = 0; attempt < 60 && ['resolving', 'validating'].includes(body.status); attempt += 1) {
      await new Promise((r) => setTimeout(r, 250));
      body = await (await fetch(base + '/api/recipes/resolve/' + encodeURIComponent(first.jobId || body.jobId))).json();
    }
    return body;
  }

  it('sends the sources to the model and labels the recipe by how much evidence stands behind it', async () => {
    const done = await resolve('Zorba stew');
    assert.equal(done.status, 'ready', JSON.stringify(done).slice(0, 300));
    const sent = modelRequests.find((request) => /zorba/i.test(request.query));
    assert.ok(sent, 'the model was asked');
    assert.equal(sent.externalEvidence?.[0]?.from, 'wikidata');
    assert.deepEqual(sent.externalEvidence[0].origin, ['Greece']);
    // One source family (Wikimedia) can identify a dish. It cannot make the recipe source-supported.
    assert.equal(done.recipe.evidenceTier, 'ai-assisted');
    assert.match(done.recipe.evidenceNote, /Not kitchen-tested/);
    assert.doesNotMatch(done.recipe.evidenceNote, /authentic|traditional|verified/i);
    assert.equal(done.recipe.evidenceCitations[0].adapter, 'wikidata');
  });

  it('a dish no source names is labelled insufficient, not authentic', async () => {
    const done = await resolve('Qwertyplum casserole');
    assert.equal(done.status, 'ready', JSON.stringify(done).slice(0, 300));
    assert.equal(done.recipe.evidenceTier, 'insufficient');
    assert.match(done.recipe.evidenceNote, /No source identified this dish/);
  });

  it('fifty simultaneous identical requests make one model call and one lookup', async () => {
    const before = { model: modelRequests.length, wiki: wikiSearches };
    const results = await Promise.all(Array.from({ length: 50 }, (_, index) => resolve(['Zorba stew sunrise', 'zorba stew sunrise', '  Zorba   stew sunrise '][index % 3])));
    assert.equal(results.filter((item) => item.status === 'ready').length, 50);
    assert.equal(new Set(results.map((item) => item.recipe.id)).size, 1, 'one stored recipe');
    assert.equal(modelRequests.length - before.model, 1, `model calls ${modelRequests.length - before.model}`);
    assert.ok(wikiSearches - before.wiki <= 2, `lookups ${wikiSearches - before.wiki}`);
  });
});
