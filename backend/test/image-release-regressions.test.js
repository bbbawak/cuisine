import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { createHash } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { PROMPT_VERSION, reviewChecklist } from '../../shared/image-art-direction.js';
import { createImageLedger } from '../image-ledger.js';
import { createImageStorage, makeFiles } from '../image-files.js';
import { publishedView, queueRecipes, reviewAndPublish, runQueue } from '../image-pipeline.js';
import { uploadObject } from '../photo-storage.js';

const JOLLOF = {
  id: 'jollof', title: 'Jollof Rice', cuisine: 'Nigeria', servings: 4,
  ingredients: ['long grain rice', 'tomato paste', 'red pepper', 'onion', 'chicken stock', 'vegetable oil', 'salt'].map((name) => ({ name, amount: '1', unit: 'cup' })),
  steps: ['Fry the tomato paste over medium heat for 8 minutes until it darkens.', 'Simmer the rice in the stock for 25 minutes until the grains are tender.'],
};
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'image-release-'));
const budget = () => ({ reserve: () => ({ ok: true }), settle: () => {}, release: () => {} });
async function picture(seed) {
  let state = seed * 2654435761 >>> 0;
  const next = () => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return state / 4294967296; };
  const grid = Buffer.alloc(24 * 16 * 3);
  for (let i = 0; i < grid.length; i += 1) grid[i] = Math.floor(next() * 256);
  return sharp(grid, { raw: { width: 24, height: 16, channels: 3 } }).resize(1536, 1024, { kernel: 'cubic' }).png().toBuffer();
}

// A small server that speaks the part of the Supabase Storage HTTP interface Cuisine uses: authenticated upload with
// upsert, and public read. The real fetch() runs against it, so headers and paths are what Supabase would receive.
async function fakeSupabase({ key = 'service-key', bucket = 'recipe-photos', refuse = false } = {}) {
  const objects = new Map();
  const seen = [];
  const server = createServer((req, res) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => {
      const url = req.url || '';
      if (req.method === 'POST' && url.startsWith(`/storage/v1/object/${bucket}/`)) {
        seen.push({ path: url.slice(`/storage/v1/object/${bucket}/`.length), auth: req.headers.authorization, apikey: req.headers.apikey, upsert: req.headers['x-upsert'], type: req.headers['content-type'] });
        if (refuse || req.headers.authorization !== `Bearer ${key}`) { res.statusCode = 403; return res.end('{"message":"new row violates row-level security policy"}'); }
        const name = url.slice(`/storage/v1/object/${bucket}/`.length);
        if (objects.has(name) && req.headers['x-upsert'] !== 'true') { res.statusCode = 409; return res.end('{"message":"The resource already exists"}'); }
        objects.set(name, { bytes: Buffer.concat(chunks), type: req.headers['content-type'] });
        res.statusCode = 200; return res.end('{"Key":"ok"}');
      }
      if (req.method === 'GET' && url.startsWith(`/storage/v1/object/public/${bucket}/`)) {
        const found = objects.get(url.slice(`/storage/v1/object/public/${bucket}/`.length));
        if (!found) { res.statusCode = 404; return res.end('{}'); }
        res.setHeader('Content-Type', found.type); res.statusCode = 200; return res.end(found.bytes);
      }
      res.statusCode = 404; res.end('{}');
    });
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const url = `http://127.0.0.1:${server.address().port}`;
  const settings = { url, key, bucket, publicBase: `${url}/storage/v1/object/public/${bucket}/` };
  return { settings, objects, seen, close: () => new Promise((resolve) => server.close(resolve)) };
}

describe('image storage over HTTP, as Supabase receives it', () => {
  it('uploads the master and three widths with the service key, then reads them back from the public URL', async () => {
    const supabase = await fakeSupabase();
    try {
      const files = await makeFiles(await picture(3));
      const storage = createImageStorage({ settings: supabase.settings });
      const stored = await storage.store('jollof', 'abc123', PROMPT_VERSION, files);
      assert.equal(storage.kind, 'supabase');
      assert.equal(supabase.seen.length, 4);
      for (const request of supabase.seen) {
        assert.equal(request.auth, 'Bearer service-key');
        assert.equal(request.apikey, 'service-key');
        assert.equal(request.upsert, 'true');
        assert.equal(request.type, 'image/webp');
        assert.match(request.path, /^recipe-images\/jollof\/abc123-cuisine-editorial-v\d+(?:-w(?:320|640|1280)|-master)\.webp$/);
      }
      assert.deepEqual(stored.variants.map((variant) => variant.width), [320, 640, 1280]);
      for (const variant of stored.variants) {
        assert.ok(variant.url.startsWith(supabase.settings.publicBase));
        const response = await fetch(variant.url);
        assert.equal(response.status, 200);
        assert.equal(response.headers.get('content-type'), 'image/webp');
        const bytes = Buffer.from(await response.arrayBuffer());
        const original = files.variants.find((item) => item.width === variant.width).bytes;
        assert.equal(createHash('sha256').update(bytes).digest('hex'), createHash('sha256').update(original).digest('hex'));
        assert.equal((await sharp(bytes).metadata()).format, 'webp');
      }
      // The same job run again rewrites the same paths (upsert) instead of failing or adding copies.
      await storage.store('jollof', 'abc123', PROMPT_VERSION, files);
      assert.equal(supabase.objects.size, 4);
    } finally { await supabase.close(); }
  });

  it('turns a refused upload into a clear error and stores nothing', async () => {
    const supabase = await fakeSupabase({ refuse: true });
    try {
      const files = await makeFiles(await picture(4));
      await assert.rejects(() => createImageStorage({ settings: supabase.settings }).store('jollof', 'k', PROMPT_VERSION, files), /refused the picture \(403\)/);
      assert.equal(supabase.objects.size, 0);
    } finally { await supabase.close(); }
  });

  it('refuses a wrong service key without sending the picture on', async () => {
    const supabase = await fakeSupabase({ key: 'the-real-key' });
    try {
      await assert.rejects(() => uploadObject(Buffer.from('x'.repeat(100)), 'recipe-images/a/b-w320.webp', 'image/webp', { settings: { ...supabase.settings, key: 'wrong' } }), /refused the picture \(403\)/);
      assert.equal(supabase.objects.size, 0);
    } finally { await supabase.close(); }
  });

  it('says so before uploading a file over the bucket limit of 5 MB', async () => {
    const supabase = await fakeSupabase();
    try {
      await assert.rejects(() => uploadObject(Buffer.alloc(5 * 1024 * 1024 + 1, 1), 'recipe-images/a/b-master.webp', 'image/webp', { settings: supabase.settings }), /over the 5 MB/);
      assert.equal(supabase.seen.length, 0);
    } finally { await supabase.close(); }
  });

  it('gives a regenerated picture its own path, so a cached rejected picture is never reused', async () => {
    const supabase = await fakeSupabase();
    try {
      const root = tmp();
      const ledger = createImageLedger({ file: path.join(root, 'image-ledger.json') });
      const storage = createImageStorage({ settings: supabase.settings });
      let seed = 10;
      const render = async () => { seed += 1; return { bytes: await picture(seed), model: 'stand-in', usage: { output_tokens: 1000, input_tokens: 500 }, promptVersion: PROMPT_VERSION, promptHash: 'x', size: '1536x1024' }; };
      const go = () => runQueue({ ledger, recipes: [JOLLOF], render, storage, budget: budget(), limit: 1, maxDollars: 1, estimateDollars: 0.1, authorized: true, by: 'test' });
      queueRecipes({ ledger, recipes: [JOLLOF] });
      await go();
      const first = ledger.records[0];
      assert.equal(ledger.reject(first.id, { reviewer: 'ada', reason: 'The rice looks like fried rice.' }).record.state, 'rejected');
      queueRecipes({ ledger, recipes: [JOLLOF] });
      await go();
      const second = ledger.records.find((record) => record.id.endsWith(':2'));
      assert.ok(second, 'a second attempt was made');
      const hero = (record) => record.files.variants.find((variant) => variant.name === 'hero').url;
      assert.notEqual(hero(first), hero(second));
      assert.match(hero(second), /-a2-w1280\.webp$/);
    } finally { await supabase.close(); }
  });
});

describe('image ledger across server instances', () => {
  it('shows a picture published on one instance after another instance reloads the shared record', async () => {
    const rootA = tmp();
    const ledgerA = createImageLedger({ file: path.join(rootA, 'image-ledger.json') });
    const storage = createImageStorage({ settings: null, localRoots: [rootA] });
    queueRecipes({ ledger: ledgerA, recipes: [JOLLOF] });
    await runQueue({ ledger: ledgerA, recipes: [JOLLOF], render: async () => ({ bytes: await picture(21), model: 'stand-in', usage: { output_tokens: 1, input_tokens: 1 }, promptVersion: PROMPT_VERSION, promptHash: 'x', size: '1536x1024' }), storage, budget: budget(), limit: 1, maxDollars: 1, estimateDollars: 0.1, authorized: true });

    // A second instance holds an older copy: the candidate, not yet published.
    const ledgerB = createImageLedger({ file: path.join(tmp(), 'image-ledger.json') });
    ledgerB.reload(JSON.parse(JSON.stringify(ledgerA.records)));
    assert.equal(publishedView(ledgerB.publishedFor('jollof')), null);

    const all = Object.fromEntries(reviewChecklist(JOLLOF).map((item) => [item.id, true]));
    reviewAndPublish({ ledger: ledgerA, id: ledgerA.records[0].id, recipe: JOLLOF, reviewer: 'ada', decision: 'approve', checklist: all, current: { image: '/photos/jollof.png', source: 'generated' } });
    assert.equal(publishedView(ledgerB.publishedFor('jollof')), null, 'instance B is stale until it reloads');

    assert.equal(ledgerB.reload(JSON.parse(JSON.stringify(ledgerA.records))), true);
    assert.match(publishedView(ledgerB.publishedFor('jollof')).image, /-w1280\.webp$/);

    // A rollback on A reaches B the same way.
    ledgerA.withdraw('jollof', { by: 'ada', reason: 'The plate looks wrong on a phone.' });
    ledgerB.reload(JSON.parse(JSON.stringify(ledgerA.records)));
    assert.equal(ledgerB.publishedFor('jollof'), null);
    assert.equal(ledgerB.reload('not a list'), false);
  });
});
