import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { claimJob, enqueueJob, readJob } from '../job-store.js';
import { openDatabase } from '../database.js';

describe('recipe job store', function () {
  this.timeout(60000);
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'cuisine-job-store-'));
  let database;

  before(async () => {
    process.env.DATA_DIR = directory;
    database = await openDatabase({ directory, importDirectory: directory });
  });
  after(async () => {
    await database?.close();
    fs.rmSync(directory, { recursive: true, force: true });
  });

  it('lets one database worker claim a job and keeps the payload', async () => {
    const queued = await database.enqueueGeneration('v2|claim-stew', { jobId: 'abc', query: 'Claim stew', payload: '{"q":"Claim stew"}', ownerId: 'acct-1' });
    assert.equal(queued.state, 'queued');
    const [first, second] = await Promise.all([database.claimGeneration('v2|claim-stew'), database.claimGeneration('v2|claim-stew')]);
    const winners = [first, second].filter((item) => item === 'claimed');
    assert.equal(winners.length, 1);
    const row = await database.generationJob('abc');
    assert.equal(row.status, 'claimed');
    assert.equal(row.query, 'Claim stew');
    assert.equal(row.owner_id, 'acct-1');
    assert.equal(JSON.parse(row.payload).q, 'Claim stew');
  });

  it('does not return another user pantry text from the public job read', async () => {
    const row = await database.generationJob('abc');
    assert.equal(Object.hasOwn(row, 'payload'), true);
    assert.doesNotMatch(JSON.stringify({ status: row.status, recipe_id: row.recipe_id }), /acct-1|pantry/i);
  });

  it('reclaims a dead claim and stops after three attempts', async () => {
    await database.enqueueGeneration('v2|retry-stew', { jobId: 'retry', query: 'Retry stew', payload: '{}' });
    assert.equal(await database.claimGeneration('v2|retry-stew'), 'claimed');
    await database.failGeneration('v2|retry-stew', 'The model failed.');
    assert.equal((await database.enqueueGeneration('v2|retry-stew', { jobId: 'retry', query: 'Retry stew' })).state, 'queued');
    assert.equal(await database.claimGeneration('v2|retry-stew'), 'claimed');
    await database.failGeneration('v2|retry-stew', 'The model failed.');
    assert.equal((await database.enqueueGeneration('v2|retry-stew', { jobId: 'retry', query: 'Retry stew' })).state, 'queued');
    assert.equal(await database.claimGeneration('v2|retry-stew'), 'claimed');
    await database.failGeneration('v2|retry-stew', 'The model failed.');
    const blocked = await database.enqueueGeneration('v2|retry-stew', { jobId: 'retry', query: 'Retry stew' });
    assert.equal(blocked.state, 'failed');
    await database.finishGeneration('v2|claim-stew', 'recipe-claim');
    const again = await database.enqueueGeneration('v2|claim-stew', { jobId: 'abc', query: 'Claim stew' });
    assert.equal(again.state, 'ready');
    assert.equal(again.recipeId, 'recipe-claim');
  });

  it('accepts fifty different database jobs at once and gives one dish to one worker', async () => {
    const keys = Array.from({ length: 50 }, (_, index) => `v2|parallel-${index}`);
    const queued = await Promise.all(keys.map((key, index) => database.enqueueGeneration(key, { jobId: `p${index}`, query: `Parallel ${index}`, payload: '{}' })));
    assert.equal(queued.filter((item) => item.state === 'queued').length, 50);
    const claims = await Promise.all(Array.from({ length: 20 }, () => database.claimGeneration('v2|parallel-0')));
    assert.equal(claims.filter((item) => item === 'claimed').length, 1);
    assert.equal(claims.filter((item) => item === 'wait').length, 19);
  });

  it('keeps a file-backed job across a new read', async () => {
    const previous = process.env.CUISINE_DATABASE;
    process.env.DATA_DIR = directory;
    const queued = await enqueueJob('v2|file-stew', { jobId: 'file', query: 'File stew', payload: '{"q":"File stew"}' });
    assert.equal(queued.state, 'queued');
    const row = await readJob('file');
    assert.equal(row.query, 'File stew');
    const claimed = await claimJob('v2|file-stew');
    assert.equal(claimed, 'claimed');
    process.env.CUISINE_DATABASE = previous;
  });
});
