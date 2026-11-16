import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { artDirection, PROMPT_VERSION, reviewChecklist, styleFor } from '../../shared/image-art-direction.js';
import { cardPhoto } from '../../shared/card-photo.js';
import { createImageLedger } from '../image-ledger.js';
import { checkImage, createImageStorage, makeFiles } from '../image-files.js';
import { checklistFor, contentKey, findPhotographs, publishedView, queueRecipes, reviewAndPublish, runQueue } from '../image-pipeline.js';
import { imageReport } from '../image-report.js';
import { uploadObject } from '../photo-storage.js';

const recipe = (id, title, cuisine, names, steps = ['Simmer over low heat for 20 minutes until the sauce coats a spoon.']) => ({
  id, title, cuisine, servings: 4, ingredients: names.map((name) => ({ name, amount: '1', unit: 'cup' })), steps,
});
const JOLLOF = recipe('jollof', 'Jollof Rice', 'Nigeria', ['long grain rice', 'tomato paste', 'red pepper', 'onion', 'chicken stock', 'vegetable oil', 'salt'], ['Fry the tomato paste over medium heat for 8 minutes until the oil rises.', 'Simmer the rice over low heat for 25 minutes until the grains are tender.']);
const NDOLE = recipe('ndole', 'Ndole', 'Cameroon', ['bitter leaves', 'groundnut paste', 'shrimp', 'beef', 'onion', 'palm oil']);
const TURKEY = recipe('hol-roast-turkey', 'Roast Turkey', 'American', ['whole turkey', 'butter', 'thyme', 'garlic', 'salt'], ['Roast at 325 F for 3 hours until the thickest thigh reads 165 F.']);

// A synthetic test picture: a seeded random color grid, enlarged. Different seeds look different to the
// duplicate check. It is never a food photograph.
async function picture(seed = 1, width = 1536, height = 1024) {
  let state = seed * 2654435761 >>> 0;
  const next = () => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return state / 4294967296; };
  const cols = 24; const rows = 16;
  const grid = Buffer.alloc(cols * rows * 3);
  for (let i = 0; i < grid.length; i += 1) grid[i] = Math.floor(next() * 256);
  return sharp(grid, { raw: { width: cols, height: rows, channels: 3 } }).resize(width, height, { kernel: 'cubic' }).png().toBuffer();
}

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'image-pipeline-'));
const budget = () => { const calls = { reserve: 0, settle: 0, release: 0 }; return { calls, reserve: () => { calls.reserve += 1; return { ok: true }; }, settle: () => { calls.settle += 1; }, release: () => { calls.release += 1; } }; };

describe('image art direction', () => {
  it('builds each brief from the recipe, with a version and a hash', () => {
    const jollof = artDirection(JOLLOF);
    assert.equal(jollof.promptVersion, PROMPT_VERSION);
    assert.match(jollof.promptHash, /^[0-9a-f]{16}$/);
    assert.match(jollof.prompt, /Jollof Rice/);
    assert.match(jollof.prompt, /long grain rice/);
    assert.match(jollof.prompt, /Fry the tomato paste over medium heat/);
    assert.deepEqual(jollof.mustShow.slice(0, 3), ['long grain rice', 'tomato paste', 'red pepper']);
    assert.ok(!jollof.mustShow.includes('salt') && !jollof.mustShow.includes('vegetable oil'));
    assert.equal(jollof.form, 'grain');
    assert.equal(artDirection(JOLLOF).promptHash, jollof.promptHash);
  });

  it('styles each dish by its own tradition and its own shape', () => {
    assert.equal(styleFor(NDOLE).id, 'west-central-africa');
    assert.equal(styleFor(TURKEY).id, 'north-america');
    assert.equal(artDirection(NDOLE).form, 'saucy');
    assert.equal(artDirection(TURKEY).form, 'roasted');
    assert.notEqual(artDirection(NDOLE).prompt, artDirection(TURKEY).prompt);
    assert.match(artDirection(NDOLE).prompt, /bitter leaves/);
    assert.match(artDirection(NDOLE).prompt, /shrimp/);
  });

  it('does not forbid a food the recipe lists, and forbids unlisted additions', () => {
    const rice = artDirection(JOLLOF).mustNotShow.join(' ');
    assert.ok(!/\brice\b/.test(rice));
    assert.match(rice, /lemon wedges/);
    assert.match(rice, /watermarks/);
  });

  it('refuses a recipe too long to send whole instead of cutting steps', () => {
    assert.throws(() => artDirection({ ...JOLLOF, steps: Array.from({ length: 400 }, () => 'Stir the pot for a long time over steady heat until it is done. '.repeat(3)) }), /exceeds the image brief limit/);
  });

  it('gives a reviewer a checklist that names the dish and its main foods', () => {
    const list = reviewChecklist(NDOLE);
    assert.ok(list.some((item) => item.id === 'dish' && /Ndole/.test(item.label)));
    assert.ok(list.some((item) => item.id === 'ingredients' && /bitter leaves/.test(item.label)));
    assert.ok(list.some((item) => item.id === 'label'));
  });
});

describe('image files and checks', () => {
  it('makes a master and three widths, each readable', async () => {
    const files = await makeFiles(await picture(2));
    assert.deepEqual(files.variants.map((variant) => variant.width), [320, 640, 1280]);
    for (const variant of files.variants) {
      const meta = await sharp(variant.bytes).metadata();
      assert.equal(meta.format, 'webp');
      assert.equal(meta.width, variant.width);
    }
    assert.equal((await sharp(files.master.bytes).metadata()).width, 1536);
  });

  it('passes a real picture and fails blank, tiny, repeated and look-alike ones', async () => {
    const good = await picture(2);
    const first = await checkImage(good);
    assert.equal(first.passed, true, first.issues.join());
    const blank = await sharp({ create: { width: 1536, height: 1024, channels: 3, background: '#808080' } }).png().toBuffer();
    assert.ok((await checkImage(blank)).issues.includes('flat-or-blank'));
    assert.ok((await checkImage(await picture(2, 400, 300))).issues.some((issue) => issue.startsWith('too-small')));
    assert.equal((await checkImage(Buffer.from('not an image'))).issues[0], 'not-an-image');
    const same = await checkImage(good, { others: [{ recipeId: 'other', sha256: first.sha256, dhash: first.dhash }] });
    assert.ok(same.issues.includes('same-file-as-other'));
    const resized = await sharp(good).resize(1600, 1066).jpeg().toBuffer();
    assert.ok((await checkImage(resized, { others: [{ recipeId: 'other', dhash: first.dhash }] })).issues.includes('looks-like-other'));
  });

  it('stores the same fixed paths in a local folder and in Supabase, and refuses unsafe paths', async () => {
    const files = await makeFiles(await picture(3));
    const root = tmp();
    const local = createImageStorage({ settings: null, localRoots: [root] });
    const stored = await local.store('jollof', 'abc123', PROMPT_VERSION, files);
    assert.match(stored.variants[2].url, /^\/photos\/managed\/recipe-images\/jollof\/abc123-cuisine-editorial-v4-w1280\.webp$/);
    assert.ok(fs.existsSync(path.join(root, stored.variants[2].url)));
    const again = await local.store('jollof', 'abc123', PROMPT_VERSION, files);
    assert.deepEqual(again, stored);

    const sent = [];
    const settings = { url: 'https://project.supabase.co', key: 'service-key', bucket: 'recipe-photos', publicBase: 'https://project.supabase.co/storage/v1/object/public/recipe-photos/' };
    const cloud = createImageStorage({ settings, fetcher: async (url, init) => { sent.push({ url, init }); return { ok: true }; } });
    const remote = await cloud.store('ndole', 'k1', PROMPT_VERSION, files);
    assert.equal(sent.length, 4);
    assert.ok(sent.every((call) => call.init.headers['x-upsert'] === 'true' && call.init.headers.Authorization === 'Bearer service-key'));
    assert.ok(remote.variants[0].url.startsWith(settings.publicBase));
    await assert.rejects(() => uploadObject(Buffer.from('x'), '../escape.webp', 'image/webp', { settings, fetcher: async () => ({ ok: true }) }), /not allowed/);
    await assert.rejects(() => uploadObject(Buffer.from('x'), 'a/b.webp', 'text/html', { settings, fetcher: async () => ({ ok: true }) }), /not allowed/);
  });

  it('picks the card width from the file name', () => {
    assert.equal(cardPhoto('/photos/managed/a-w1280.webp', 248), '/photos/managed/a-w640.webp');
    assert.equal(cardPhoto('/photos/managed/a-w1280.webp', 100), '/photos/managed/a-w320.webp');
    assert.equal(cardPhoto('/photos/managed/a-w1280.webp', 900), '/photos/managed/a-w1280.webp');
    assert.equal(cardPhoto('/photos/jollof.png', 248), '/photos/jollof.png');
  });
});

describe('image ledger', () => {
  const direction = artDirection(JOLLOF);
  const key = contentKey(JOLLOF);

  it('queues once, and a repeat returns the same open record', () => {
    const ledger = createImageLedger();
    const first = ledger.queue(JOLLOF, direction, key);
    const second = ledger.queue(JOLLOF, direction, key);
    assert.equal(first.created, true);
    assert.equal(second.created, false);
    assert.equal(second.record.id, first.record.id);
    assert.equal(ledger.records.length, 1);
  });

  it('puts an interrupted job back in the queue after its lease runs out', () => {
    let time = Date.parse('2026-11-13T10:00:00Z');
    const file = path.join(tmp(), 'image-ledger.json');
    const clock = () => new Date(time).toISOString();
    const ledger = createImageLedger({ file, clock });
    const { record } = ledger.queue(JOLLOF, direction, key);
    ledger.lease(record.id, 60_000);
    assert.equal(ledger.find(record.id).state, 'generating');
    time += 120_000;
    const reopened = createImageLedger({ file, clock });
    assert.equal(reopened.find(record.id).state, 'queued');
    assert.ok(reopened.find(record.id).history.some((entry) => entry.event === 'lease-expired'));
  });

  it('cannot approve without every checklist item, without a reviewer, or before generation', async () => {
    const ledger = createImageLedger();
    const { record } = ledger.queue(JOLLOF, direction, key);
    const items = reviewChecklist(JOLLOF);
    assert.equal(ledger.approve(record.id, { reviewer: 'ada', checklist: {}, items }).error, 'cannot-approve-queued');
    ledger.lease(record.id);
    ledger.complete(record.id, { model: 'm', usage: null, dollars: NaN, files: { variants: [{ name: 'hero', width: 1280, url: '/x-w1280.webp' }] }, checks: { passed: true, issues: [] }, direction });
    assert.equal(ledger.approve(record.id, { reviewer: '', checklist: {}, items }).error, 'reviewer-required');
    const partial = Object.fromEntries(items.map((item) => [item.id, item.id !== 'nothing-extra']));
    const refused = ledger.approve(record.id, { reviewer: 'ada', checklist: partial, items });
    assert.equal(refused.error, 'checklist-incomplete');
    assert.deepEqual(refused.missing, ['nothing-extra']);
    assert.equal(ledger.find(record.id).state, 'generated');
  });

  it('records a rejected picture and keeps it out of use', () => {
    const ledger = createImageLedger();
    const { record } = ledger.queue(JOLLOF, direction, key);
    ledger.lease(record.id);
    ledger.complete(record.id, { model: 'm', files: { variants: [{ name: 'hero', url: '/h' }] }, checks: { passed: true, issues: [] }, direction });
    assert.equal(ledger.reject(record.id, { reviewer: 'ada', reason: '' }).error, 'reviewer-and-reason-required');
    assert.equal(ledger.reject(record.id, { reviewer: 'ada', reason: 'Shows plantain the recipe does not list.' }).record.state, 'rejected');
    assert.equal(ledger.publishedFor('jollof'), null);
    assert.equal(ledger.queue(JOLLOF, direction, key).created, true, 'a rejected picture can be queued again as a new attempt');
    assert.match(ledger.records[1].id, /:2$/);
  });
});

describe('controlled run on three dishes with a stand-in image service', () => {
  async function setup(usage = { output_tokens: 1000, input_tokens: 500 }) {
    const root = tmp();
    const ledger = createImageLedger({ file: path.join(root, 'image-ledger.json') });
    const recipes = [JOLLOF, NDOLE, TURKEY];
    const storage = createImageStorage({ settings: null, localRoots: [root] });
    let seed = 0;
    const renders = [];
    const render = async (item) => { renders.push(item.id); seed += 1; return { bytes: await picture(seed + 1), model: 'stand-in', usage, promptVersion: PROMPT_VERSION, promptHash: 'x', size: '1536x1024' }; };
    return { root, ledger, recipes, storage, render, renders };
  }

  it('refuses to spend without authorization, a cap and an estimate', async () => {
    const { ledger, recipes, storage, render } = await setup();
    queueRecipes({ ledger, recipes });
    const b = budget();
    await assert.rejects(() => runQueue({ ledger, recipes, render, storage, budget: b, limit: 3, maxDollars: 1, estimateDollars: 0.1 }), /explicit authorization/);
    await assert.rejects(() => runQueue({ ledger, recipes, render, storage, budget: b, limit: 3, authorized: true }), /dollar cap/);
    assert.equal(b.calls.reserve, 0);
    assert.equal(ledger.counts().queued, 3);
  });

  it('generates, checks and stores three candidates; nothing is shown until each is approved', async () => {
    const { root, ledger, recipes, storage, render, renders } = await setup();
    assert.equal(queueRecipes({ ledger, recipes }).queued.length, 3);
    assert.equal(queueRecipes({ ledger, recipes }).queued.length, 0, 'a second queue call adds nothing');
    const b = budget();
    const run = await runQueue({ ledger, recipes, render, storage, budget: b, limit: 3, maxDollars: 1, estimateDollars: 0.1, authorized: true, by: 'test' });
    assert.equal(run.processed.length, 3);
    assert.deepEqual(renders, ['jollof', 'ndole', 'hol-roast-turkey']);
    assert.equal(ledger.counts().generated, 3);
    assert.equal(ledger.publishedFor('jollof'), null);
    assert.equal(publishedView(ledger.find(ledger.records[0].id)), null);
    assert.equal(b.calls.settle, 3);
    const record = ledger.records[0];
    assert.equal(record.model, 'stand-in');
    assert.equal(record.cost.measured, true);
    assert.ok(Math.abs(record.cost.dollars - (1000 * 30 + 500 * 5) / 1_000_000) < 1e-9);
    assert.equal(record.promptVersion, PROMPT_VERSION);
    assert.equal(record.files.variants.length, 3);
    for (const item of ledger.records) for (const variant of item.files.variants) assert.ok(fs.existsSync(path.join(root, variant.url)), variant.url);
  });

  it('runs again without repeating work, and stops at the run cap', async () => {
    const { ledger, recipes, storage, render, renders } = await setup({ output_tokens: 5000, input_tokens: 0 }); // $0.15 each
    queueRecipes({ ledger, recipes });
    const b = budget();
    const first = await runQueue({ ledger, recipes, render, storage, budget: b, limit: 3, maxDollars: 0.35, estimateDollars: 0.1, authorized: true });
    assert.equal(first.processed.length, 2);
    assert.equal(first.stopped, 'run-cap');
    const second = await runQueue({ ledger, recipes, render, storage, budget: b, limit: 3, maxDollars: 1, estimateDollars: 0.1, authorized: true });
    assert.equal(second.processed.length, 1);
    assert.equal(second.stopped, 'queue-empty');
    assert.equal(renders.length, 3);
    const third = await runQueue({ ledger, recipes, render, storage, budget: b, limit: 3, maxDollars: 1, estimateDollars: 0.1, authorized: true });
    assert.equal(third.processed.length, 0);
    assert.equal(renders.length, 3);
  });

  it('stops at the first error, returns the budget hold, and keeps the record', async () => {
    const { ledger, recipes, storage } = await setup();
    queueRecipes({ ledger, recipes });
    const b = budget();
    const run = await runQueue({ ledger, recipes, storage, budget: b, limit: 3, maxDollars: 1, estimateDollars: 0.1, authorized: true, render: async () => { throw Object.assign(new Error('Billing hard limit reached. sk-abcdefghijk'), { status: 429 }); } });
    assert.equal(run.stopped, 'error');
    assert.equal(b.calls.release, 1);
    assert.equal(ledger.records[0].state, 'failed');
    assert.ok(!/sk-abcdefghijk/.test(ledger.records[0].lastError));
    assert.equal(ledger.records[1].state, 'queued');
  });

  it('rejects a picture that repeats another recipe, without storing it', async () => {
    const { ledger, recipes, storage } = await setup();
    queueRecipes({ ledger, recipes });
    const bytes = await picture(7);
    const run = await runQueue({ ledger, recipes, storage, budget: budget(), limit: 2, maxDollars: 1, estimateDollars: 0.1, authorized: true, render: async () => ({ bytes, model: 'stand-in', usage: null }) });
    assert.equal(run.processed.length, 2);
    assert.equal(ledger.records[0].state, 'generated');
    assert.equal(ledger.records[1].state, 'rejected');
    assert.match(ledger.records[1].review.reason, /same-file-as-jollof/);
    assert.equal(ledger.records[1].files, null);
  });

  it('publishes an approved picture, replaces the older one, and rolls back', async () => {
    const { ledger, recipes, storage, render } = await setup();
    queueRecipes({ ledger, recipes, ids: ['jollof'] });
    await runQueue({ ledger, recipes, render, storage, budget: budget(), limit: 1, maxDollars: 1, estimateDollars: 0.1, authorized: true });
    const id = ledger.records[0].id;
    const items = reviewChecklist(JOLLOF);
    const all = Object.fromEntries(items.map((item) => [item.id, true]));
    const done = reviewAndPublish({ ledger, id, recipe: JOLLOF, reviewer: 'ada', decision: 'approve', checklist: all, current: { image: '/photos/jollof.png', source: 'generated' } });
    assert.equal(done.record.state, 'published');
    assert.deepEqual(done.record.replaces, { image: '/photos/jollof.png', source: 'generated' });
    const view = publishedView(ledger.publishedFor('jollof'));
    assert.match(view.image, /-w1280\.webp$/);
    assert.equal(view.imageSource, 'generated');
    assert.match(view.imageLabel, /AI-generated image/);
    assert.equal(view.imageVariants.length, 3);
    assert.equal(ledger.withdraw('jollof', { by: 'ada', reason: '' }).error, 'reviewer-and-reason-required');
    assert.equal(ledger.withdraw('jollof', { by: 'ada', reason: 'Plate looks wrong on a phone.' }).record.state, 'withdrawn');
    assert.equal(ledger.publishedFor('jollof'), null);
  });
});

describe('licensed photographs', () => {
  const credit = 'Photo: A. Cook · CC BY-SA 4.0 · Wikimedia Commons';
  async function setup() {
    const root = tmp();
    const ledger = createImageLedger({ file: path.join(root, 'image-ledger.json') });
    const storage = createImageStorage({ settings: null, localRoots: [root] });
    const fetched = [];
    let seed = 40;
    const fetchBytes = async (url) => { fetched.push(url); seed += 1; return picture(seed); };
    return { ledger, storage, fetched, fetchBytes };
  }

  it('puts a licensed photo up for review at no cost, and shows it only after approval with its credit', async () => {
    const { ledger, storage, fetchBytes } = await setup();
    const find = async (title) => (title === 'Ndole' ? { image: 'https://upload.wikimedia.org/ndole.jpg', imageCredit: credit, imageSource: 'photograph' } : null);
    const run = await findPhotographs({ ledger, recipes: [JOLLOF, NDOLE], find, fetchBytes, storage });
    assert.deepEqual(run.none, ['jollof']);
    assert.equal(run.found.length, 1);
    const record = ledger.find(run.found[0]);
    assert.equal(record.state, 'generated');
    assert.equal(record.source, 'photograph');
    assert.equal(record.license, 'CC BY-SA 4.0');
    assert.equal(record.cost.dollars, 0);
    assert.equal(ledger.publishedFor('ndole'), null, 'nothing is shown before approval');
    // The license box is required for a photograph.
    const items = checklistFor(NDOLE, record);
    assert.ok(items.some((item) => item.id === 'license'));
    const withoutLicense = Object.fromEntries(items.filter((item) => item.id !== 'license').map((item) => [item.id, true]));
    assert.equal(reviewAndPublish({ ledger, id: record.id, recipe: NDOLE, reviewer: 'ada', decision: 'approve', checklist: withoutLicense }).error, 'checklist-incomplete');
    const all = Object.fromEntries(items.map((item) => [item.id, true]));
    assert.equal(reviewAndPublish({ ledger, id: record.id, recipe: NDOLE, reviewer: 'ada', decision: 'approve', checklist: all }).record.state, 'published');
    const view = publishedView(ledger.publishedFor('ndole'));
    assert.equal(view.imageSource, 'photograph');
    assert.equal(view.imageCredit, credit);
    assert.doesNotMatch(view.imageLabel, /AI-generated/);
  });

  it('skips a recipe that already has a picture under review, and ignores a photo with no credit', async () => {
    const { ledger, storage, fetchBytes, fetched } = await setup();
    const find = async () => ({ image: 'https://upload.wikimedia.org/x.jpg', imageCredit: '', imageSource: 'photograph' });
    const first = await findPhotographs({ ledger, recipes: [TURKEY], find, fetchBytes, storage });
    assert.deepEqual(first.none, ['hol-roast-turkey'], 'a photo without a credit is not used');
    assert.equal(fetched.length, 0);
    const credited = async () => ({ image: 'https://upload.wikimedia.org/turkey.jpg', imageCredit: credit, imageSource: 'photograph' });
    await findPhotographs({ ledger, recipes: [TURKEY], find: credited, fetchBytes, storage });
    const again = await findPhotographs({ ledger, recipes: [TURKEY], find: credited, fetchBytes, storage });
    assert.deepEqual(again.skipped, ['hol-roast-turkey']);
    assert.equal(ledger.forRecipe('hol-roast-turkey').length, 1);
  });
});

describe('image report', () => {
  it('counts what recipes show from files on disk and flags a missing file and a shared file', async () => {
    const root = tmp();
    fs.mkdirSync(path.join(root, 'photos'));
    fs.writeFileSync(path.join(root, 'photos', 'a.jpg'), Buffer.from('same bytes'));
    fs.writeFileSync(path.join(root, 'photos', 'b.jpg'), Buffer.from('same bytes'));
    const recipes = [
      { ...recipe('a', 'Dish A', 'Ghana', ['rice']), image: '/photos/a.jpg', imageSource: 'generated', imageModel: 'm' },
      { ...recipe('b', 'Dish B', 'Ghana', ['beans']), image: '/photos/b.jpg', imageSource: 'generated' },
      { ...recipe('c', 'Dish C', 'Ghana', ['yam']), image: '/photos/gone.jpg', imageSource: 'generated' },
      recipe('d', 'Dish D', 'Ghana', ['plantain']),
    ];
    const report = imageReport({ recipes, libraryRecords: [], ledger: createImageLedger(), roots: [root], holidayIds: ['a', 'd'] });
    assert.equal(report.recipes, 4);
    assert.equal(report.withoutPicture, 1);
    assert.equal(report.status['legacy-file-missing'], 1);
    assert.equal(report.status.missing, 1);
    assert.deepEqual(report.sharedFiles, [['a', 'b']]);
    assert.equal(report.holiday.recipes, 2);
    assert.equal(report.provenance['generated-unrecorded'] + report.provenance['library-model-only'], 3);
  });
});
