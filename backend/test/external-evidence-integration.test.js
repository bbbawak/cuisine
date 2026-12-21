import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { createServer as httpServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { validateRecipe } from '../../shared/recipe-pipeline.js';
import { pantryReadiness, parseQuantity, recipeForServings } from '../../shared/pantry-match.js';
import { voiceSessionConfig } from '../voice-realtime.js';

const sourceUrl = 'https://www.justonecookbook.com/candied-sweet-potatoes/';
const sourceRecipe = {
  id: 'documented-daigaku-imo-shallow-fry', title: 'Daigaku Imo', aliases: ['大学芋'],
  cuisine: 'Japan', description: 'Skin-on Japanese sweet potatoes shallow-fried in a sweet soy glaze.',
  servings: 4, prepMinutes: 15, cookMinutes: 20, waitMinutes: 15, minutes: 50,
  equipment: ['Knife', 'Bowl', 'Frying pan with lid'],
  ingredients: [
    { name: 'Japanese sweet potato', amount: '11', unit: 'oz' },
    { name: 'Neutral oil', amount: '3', unit: 'tbsp' },
    { name: 'Sugar', amount: '5', unit: 'tbsp' },
    { name: 'Soy sauce', amount: '1/4', unit: 'tsp' },
    { name: 'Unseasoned rice vinegar', amount: '1/4', unit: 'tsp' },
    { name: 'Toasted black sesame seeds', amount: '1', unit: 'tsp' },
  ],
  steps: [
    'Cut the unpeeled Japanese sweet potato into angled chunks. Soak in water for 15 minutes, then drain and pat dry.',
    'Combine the sugar, neutral oil, soy sauce, and unseasoned rice vinegar in a cold frying pan. Add the dry sweet potato chunks and cover over medium heat.',
    'When the liquid bubbles, reduce the heat to low. Turn the chunks every 2 to 3 minutes until golden and a skewer slides through, about 8 to 10 minutes.',
    'Transfer the glazed chunks to a plate and scatter the toasted black sesame seeds over them while the glaze is warm.',
  ],
};

const brokenNdole = {
  id: 'ndole', title: 'Ndole', cuisine: 'Cameroon', description: 'Bitter greens cooked with groundnuts.',
  servings: 4, minutes: 70, prepMinutes: 20, cookMinutes: 50, equipment: ['Pot'],
  ingredients: [
    { name: 'Bitterleaf', amount: '300', unit: 'g' },
    { name: 'Peanut butter', amount: '4', unit: 'tbsp' },
    { name: 'Onion', amount: '1', unit: 'pcs' },
    { name: 'Oil', amount: '2', unit: 'tbsp' },
    { name: 'Reserved meat cooking liquid', amount: '1', unit: 'cup', note: 'Unsalted broth from boiling the meat/fish, or a light unsalted store broth. Not a seasoning cube and not stockfish. This page does not cook broth from scratch.' },
  ],
  steps: [
    'Wash the bitterleaf and boil it in plenty of water for about 15 minutes, then squeeze it dry so the bitterness is milder and the leaves are tender.',
    'Warm the oil in a pot over medium heat. Cook the chopped onion until it is soft and translucent, about 5 minutes.',
    'Stir the peanut butter into the hot reserved cooking liquid until it loosens into a smooth mixture, then pour that into the pot.',
    'Simmer the peanut sauce, stirring, for about 15 minutes, until it thickens and a little oil shows on the surface.',
    'Fold in the squeezed bitterleaf and cook on low heat for about 10 minutes, until the sauce coats the leaves. Spinach is a different green and is not a substitute here.',
  ],
};

describe('recipe verification acceptance', () => {
  it('blocks the original Ndolé card as the documented raw-groundnut version', () => {
    const result = validateRecipe(brokenNdole, { sources: [{ kind: 'catalog', id: 'ndole-raw', title: 'Ndole', requirements: [
      { ingredient: 'Raw shelled groundnuts', substitutes: ['Peanut butter'] },
      { ingredient: 'Bitterleaf', preparation: 'Use ready-washed leaves and weigh after draining.' },
    ] }] });
    assert.deepEqual({
      confidence: result.confidence,
      defects: result.quality.findings.map((finding) => finding.code).filter((code) => ['unsupported-substitution', 'ingredient-preparation', 'missing-subpreparation'].includes(code)).sort(),
    }, { confidence: 'blocked', defects: ['ingredient-preparation', 'missing-subpreparation', 'unsupported-substitution'] });
  });
});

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
    await writeFile(join(directory, 'documented-recipes.json'), JSON.stringify([{ url: sourceUrl, recipe: sourceRecipe }]));
    model = httpServer(async (req, res) => {
      const body = await read(req);
      if (req.url === '/v1/responses') {
        res.setHeader('Content-Type', 'application/json');
        return res.end(JSON.stringify({
          output: [{ type: 'web_search_call', status: 'completed' }],
        }));
      }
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
      if (ids.includes('Q777')) entities.Q777 = { id: 'Q777', labels: { en: { value: 'Zorba stew' } }, aliases: { en: [{ value: 'Zorba stew sunrise' }] }, descriptions: { en: { value: 'Greek stew dish' } }, claims: { P495: [{ mainsnak: { datavalue: { value: { id: 'Q41' } } } }] } };
      if (ids.includes('Q41')) entities.Q41 = { id: 'Q41', labels: { en: { value: 'Greece' } } };
      res.end(JSON.stringify({ entities }));
    }).listen(0, '127.0.0.1');
    await Promise.all([once(model, 'listening'), once(wiki, 'listening')]);
    const port = await freePort();
    base = `http://127.0.0.1:${port}`;
    api = spawn(process.execPath, ['index.js'], {
      cwd: fileURLToPath(new URL('..', import.meta.url)),
      env: { ...process.env, NODE_ENV: 'test', PORT: String(port), HOST: '127.0.0.1', DATA_DIR: directory, DATABASE_URL: '', CUISINE_DATABASE: '0', OPENAI_API_KEY: 'test-local-only', OPENAI_BASE_URL: `http://127.0.0.1:${model.address().port}/v1`, CUISINE_EXTERNAL_EVIDENCE: '1', CUISINE_OPENAI_WEB_SEARCH: '1', CUISINE_EVIDENCE_ADAPTERS: 'wikidata', CUISINE_WIKIDATA_API: `http://127.0.0.1:${wiki.address().port}/w/api.php` },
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

  it('asks which documented dish or regional version the cook means before drafting', async () => {
    const callsBefore = modelRequests.length;
    const cases = [
      ['bitterleaf soup', ['Ndolé (Cameroon)', 'Ofe Onugbu (Nigeria)']],
      ['arroz con pollo', ['Peruvian arroz con pollo', 'Puerto Rican arroz con pollo']],
    ];
    for (const [query, expected] of cases) {
      const result = await resolve(query);
      assert.equal(result.status, 'needs_clarification', query);
      // Every documented version is offered; more regional versions may be on file.
      const offered = result.clarifications.map(({ label }) => label);
      for (const label of expected) assert.ok(offered.includes(label), `${query}: ${label}`);
      assert.equal(result.recipe || null, null, query);
    }
    assert.equal(modelRequests.length, callsBefore);
  });

  it('discovers an unseen documented dish from a typo and keeps card, groceries, and Chloe faithful to its source', async () => {
    const callsBefore = modelRequests.length;
    const done = await resolve('Daigkau Imo');
    assert.equal(done.status, 'ready', JSON.stringify(done).slice(0, 350));
    const response = await fetch(base + '/api/recipes/' + encodeURIComponent(done.recipe.id));
    assert.equal(response.status, 200);
    const { recipe } = await response.json();
    assert.equal(recipe.title, 'Daigaku Imo');
    assert.equal(modelRequests.length, callsBefore, 'the documented version should not need to be rewritten');
    assert.equal(recipe.servings, 4);
    assert.match(recipe.revision, /^[a-f0-9]{64}$/);
    assert.ok(recipe.originSources.includes(sourceUrl));
    // Source of truth transcribed independently from the page’s second version.
    const expected = [
      ['japanese sweet potato', 11, 'oz'], ['neutral oil', 3, 'tbsp'], ['sugar', 5, 'tbsp'],
      ['soy sauce', 0.25, 'tsp'], ['unseasoned rice vinegar', 0.25, 'tsp'], ['toasted black sesame seeds', 1, 'tsp'],
    ];
    assert.deepEqual(recipe.ingredients.map(({ name, amount, unit }) => [name.toLowerCase(), parseQuantity(amount), unit]), expected);
    const groceries = pantryReadiness(recipe, [], { assumeStaples: false }).missing;
    assert.deepEqual(groceries.map(({ name, amount, unit }) => [name.toLowerCase(), amount, unit]), expected);
    const instructions = voiceSessionConfig(recipe, 1, { mode: 'chloe' }).instructions;
    const contextLine = instructions.split('\n').find((line) => line.startsWith('Chosen recipe and current zero-based step: '));
    const coached = JSON.parse(contextLine.slice(contextLine.indexOf('{')));
    assert.deepEqual(coached.ingredients, recipe.ingredients);
    assert.deepEqual(coached.steps, recipe.steps);
    assert.equal(coached.currentStep, 1);
    assert.equal(coached.revision, recipe.revision);
    assert.equal(coached.servings, 4);
    assert.match(coached.steps[0], /soak.*15 minutes.*dry/i);
    assert.match(coached.steps[1], /sugar.*oil.*soy sauce.*vinegar.*cold/i);
    assert.match(coached.steps[2], /low.*golden.*skewer.*8 to 10 minutes/i);
    assert.match(coached.steps[3], /sesame.*glaze.*warm/i);

    const exact = await resolve('Daigaku Imo');
    assert.equal(exact.status, 'ready');
    assert.equal(exact.recipe.id, recipe.id, 'exact spelling and typo resolve to one card');
    const reread = await (await fetch(base + '/api/recipes/' + encodeURIComponent(exact.recipe.id))).json();
    assert.equal(reread.recipe.revision, recipe.revision);
    assert.equal(modelRequests.length, callsBefore, 'repeat lookup reused the indexed version');

    const scaled = recipeForServings(recipe, 8);
    const expectedDouble = [
      ['japanese sweet potato', 22, 'oz'], ['neutral oil', 6, 'tbsp'], ['sugar', 10, 'tbsp'],
      ['soy sauce', 0.5, 'tsp'], ['unseasoned rice vinegar', 0.5, 'tsp'], ['toasted black sesame seeds', 2, 'tsp'],
    ];
    assert.deepEqual(scaled.ingredients.map(({ name, amount, unit }) => [name.toLowerCase(), parseQuantity(amount), unit]), expectedDouble);
    assert.deepEqual(pantryReadiness(recipe, [], { servings: 8, assumeStaples: false }).missing.map(({ name, amount, unit }) => [name.toLowerCase(), amount, unit]), expectedDouble);
    assert.equal(scaled.revision, recipe.revision, 'serving adjustment preserves the base revision');
    assert.equal(scaled.minutes, 50);
    const scaledContext = voiceSessionConfig(scaled, 1, { mode: 'chloe' }).instructions;
    const scaledLine = scaledContext.split('\n').find((line) => line.startsWith('Chosen recipe and current zero-based step: '));
    const scaledCoach = JSON.parse(scaledLine.slice(scaledLine.indexOf('{')));
    assert.equal(scaledCoach.servings, 8);
    assert.deepEqual(scaledCoach.ingredients, scaled.ingredients);
    assert.match(scaledCoach.steps[2], /8 to 10 minutes/i);
  });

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

  it('reports insufficient evidence without drafting when a completed search finds no source', async () => {
    const before = modelRequests.length;
    const done = await resolve('Qwertyplum casserole');
    assert.equal(done.status, 'failed', JSON.stringify(done).slice(0, 300));
    assert.equal(done.category, 'evidence');
    assert.match(done.error, /did not find enough/);
    assert.equal(done.recipe, null);
    assert.equal(modelRequests.length, before);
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
