import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, existsSync, readdirSync } from 'node:fs';
import { tmpdir, hostname } from 'node:os';
import path from 'node:path';
import { categoryNames, triage, knownIndex, discoverCountry, plainName, candidateId } from '../../shared/country-discovery.js';
import { enqueueCountry, claimNext, completeCountry, failJob, runNext, discoveryStatus, candidatesForCountry, rejectedForCountry, reviewCandidate, jobId, DISCOVERY_ATTEMPTS, DISCOVERY_LEASE_MS } from '../discovery-store.js';

const reply = (body, status = 200, headers = {}) => ({ ok: status < 300, status, headers: { get: (name) => headers[name.toLowerCase()] }, json: async () => body });
const noSleep = async () => {};

// A tiny stand-in for the Wikipedia API. Only these tests use it. The script uses the real API.
function wikipedia({ categories = {}, pages = {}, calls = [], rateLimitFirst = 0 } = {}) {
  let limited = 0;
  return async (url) => {
    const u = new URL(url);
    calls.push(u.searchParams.get('list') || u.searchParams.get('prop'));
    if (limited < rateLimitFirst) { limited += 1; return reply({}, 429, { 'retry-after': '1' }); }
    if (u.searchParams.get('list') === 'categorymembers') {
      const title = u.searchParams.get('cmtitle').replace('Category:', '');
      const all = categories[title] || [];
      const from = Number(u.searchParams.get('cmcontinue') || 0);
      const page = all.slice(from, from + 2);
      const next = from + 2 < all.length ? { cmcontinue: String(from + 2) } : undefined;
      return reply({ query: { categorymembers: page }, ...(next ? { continue: next } : {}) });
    }
    const titles = u.searchParams.get('titles').split('|');
    const out = {};
    titles.forEach((title, i) => { const p = pages[title]; out[i + 1] = p ? { title, extract: p.extract, ...(p.disambiguation ? { pageprops: { disambiguation: '' } } : {}) } : { title, missing: '' }; });
    return reply({ query: { pages: out } });
  };
}
const member = (title, ns = 0) => ({ title, ns });
const gambia = { name: 'Gambia', demonyms: ['Gambian'] };

describe('country discovery: triage', () => {
  const known = knownIndex([{ id: 'domoda', name: 'Domoda', aliases: [] }, { id: 'yassa', name: 'Yassa', aliases: ['Yassa poulet'] }, { id: 'groundnut-soup', name: 'Groundnut soup', aliases: ['Maafe'] }]);
  const run = (title, extract, extra = {}) => triage({ page: { title }, intro: { title, extract, ...extra }, known, place: gambia });

  it('rejects pages that are not food, even when they sit in a cuisine category', () => {
    assert.equal(run('Tapalapa', 'Tapalapa is a town and municipality in the Mexican state of Chiapas in southern Mexico.').status, 'rejected');
    assert.equal(run('Achu', 'Achu is a name. Notable people with the name include: Naomi Achu, Cameroonian singer.').status, 'rejected');
    assert.equal(run('Griot', 'A griot is a West African historian, storyteller, praise singer, poet, and/or musician.').status, 'rejected');
  });

  it('rejects overview, list and disambiguation pages with a reason', () => {
    assert.match(run('Gambian cuisine', 'Gambian cuisine is the food of The Gambia.').reason, /list or overview/);
    assert.match(run('List of Gambian dishes', 'This is a list of dishes.').reason, /list or overview/);
    assert.match(run('Yassa', 'Yassa may refer to:', { disambiguation: true }).reason, /disambiguation/);
    assert.equal(triage({ page: { title: 'Ghost' }, intro: undefined, known, place: gambia }).status, 'rejected');
  });

  it('recognizes a dish Cuisine already has, including a page title with a bracketed word', () => {
    assert.equal(run('Domoda', 'Domoda is a Senegalese dish.').dishId, 'domoda');
    assert.equal(run('Yassa (food)', 'Yassa is a spicy dish prepared with onions and marinated poultry.').dishId, 'yassa');
    assert.equal(run('Yassa poulet', 'Yassa poulet is a dish.').dishId, 'yassa');
  });

  it('keeps an unknown dish as a candidate, never as verified, with honest confidence', () => {
    const named = run('Dibi', 'Dibi is a Malian dish of fire-grilled meat, eaten in Senegal and The Gambia.');
    assert.equal(named.status, 'candidate');
    assert.equal(named.countryNamedInIntro, true);
    assert.equal(named.confidence, 'medium');
    const unnamed = run('Oyster stew', 'Oyster stew is a stew made with oysters.');
    assert.equal(unnamed.confidence, 'low');
    assert.equal(unnamed.countryNamedInIntro, false);
    assert.ok(!('verified' in named));
  });

  it('flags a probable duplicate from the page\'s own alternative name and does not invent one from a description', () => {
    assert.equal(run('Peanut stew', 'Peanut stew or groundnut stew, also known as maafe, is a staple food stew in Western Africa.').possibleDuplicateOf, 'groundnut-soup');
    assert.equal(run('Thiere', 'Thiere or thiéré is a millet-based couscous and an important staple food in Senegal.').possibleDuplicateOf, null);
  });

  it('strips a bracketed qualifier and makes stable ids', () => {
    assert.equal(plainName('Koki (food)'), 'Koki');
    assert.equal(candidateId('Dibi (food)'), candidateId('dibi (food)'));
  });

  it('builds category names from the country and its demonyms, skipping plural demonyms', () => {
    const names = categoryNames({ name: 'Gambia', demonyms: ['Gambian', 'Gambians'] });
    assert.ok(names.includes('Gambian cuisine') && names.includes('Cuisine of Gambia'));
    assert.ok(!names.includes('Gambians cuisine'));
  });
});

describe('country discovery: retrieval', () => {
  const pages = {
    Domoda: { extract: 'Domoda is a Senegalese dish. It is eaten in The Gambia.' },
    Dibi: { extract: 'Dibi is a Malian dish of grilled meat eaten in Gambia.' },
    Tapalapa: { extract: 'Tapalapa is a town in Chiapas, Mexico.' },
    Lakh: { extract: 'Lakh is a Gambian porridge dish made from millet.' },
    'Gambian cuisine': { extract: 'Gambian cuisine is the food of The Gambia.' },
    'Gambian breads': { extract: 'x' },
    Ghost: undefined,
  };

  it('follows pagination and one level of food subcategories, de-duplicates, and reads every page', async () => {
    const calls = [];
    const fetchImpl = wikipedia({ calls, pages, categories: {
      'Gambian cuisine': [member('Gambian cuisine'), member('Domoda'), member('Dibi'), member('Tapalapa'), member('Category:Gambian breads', 14), member('Category:Gambian politicians', 14)],
      'Gambian breads': [member('Lakh'), member('Domoda')],
    } });
    const result = await discoverCountry({ code: 'GM', ...gambia, known: [{ id: 'domoda', name: 'Domoda' }], fetchImpl, sleep: noSleep, minGapMs: 0 });
    assert.deepEqual(result.candidates.map((c) => c.name).sort(), ['Dibi', 'Lakh']);
    assert.deepEqual(result.known.map((c) => c.dishId), ['domoda']);
    assert.deepEqual(result.rejected.map((c) => c.name).sort(), ['Gambian cuisine', 'Tapalapa']);
    assert.equal(result.pagesRead, 5, 'Domoda appears twice and is read once');
    assert.ok(calls.filter((call) => call === 'categorymembers').length >= 3, 'paginated and followed a subcategory');
    for (const item of result.candidates) assert.equal(item.originClaimed, false);
    assert.ok(!JSON.stringify(result).includes('Politicians'), 'did not follow a non-food subcategory');
  });

  it('waits and retries when Wikipedia answers 429', async () => {
    const sleeps = [];
    const fetchImpl = wikipedia({ pages, rateLimitFirst: 2, categories: { 'Gambian cuisine': [member('Dibi')] } });
    const result = await discoverCountry({ code: 'GM', ...gambia, known: [], fetchImpl, sleep: async (ms) => { sleeps.push(ms); }, minGapMs: 0 });
    assert.equal(result.candidates.length, 1);
    assert.ok(sleeps.filter((ms) => ms >= 30000).length >= 2, 'backed off at least 30 s after each 429');
  });

  it('reads more than 20 pages in batches', async () => {
    const many = Object.fromEntries(Array.from({ length: 45 }, (_, i) => [`Dish ${i}`, { extract: `Dish ${i} is a Gambian stew.` }]));
    const fetchImpl = wikipedia({ pages: many, categories: { 'Gambian cuisine': Object.keys(many).map((t) => member(t)) } });
    const result = await discoverCountry({ code: 'GM', ...gambia, known: [], fetchImpl, sleep: noSleep, minGapMs: 0 });
    assert.equal(result.candidates.length, 45);
  });

  it('throws when Wikipedia stays unreachable, instead of reporting an empty country as covered', async () => {
    await assert.rejects(discoverCountry({ code: 'GM', ...gambia, known: [], fetchImpl: async () => { throw new Error('offline'); }, sleep: noSleep, minGapMs: 0 }), /offline/);
  });
});

describe('country discovery: durable queue', () => {
  let previous;
  beforeEach(() => { previous = process.env.DATA_DIR; process.env.DATA_DIR = mkdtempSync(path.join(tmpdir(), 'discovery-')); });
  afterEach(() => { if (previous === undefined) delete process.env.DATA_DIR; else process.env.DATA_DIR = previous; });
  const result = (names = ['Dibi'], rejected = []) => ({ source: { id: 'wikipedia-category' }, categories: [{ title: 'Gambian cuisine', members: names.length }], pagesRead: names.length, truncated: false, known: [], rejected, candidates: names.map((name) => ({ id: candidateId(name), name, countries: ['GM'], status: 'candidate', description: `${name} is a dish.`, url: `https://en.wikipedia.org/wiki/${name}`, license: 'CC BY-SA 4.0', originClaimed: false })) });

  it('creates one job for a country however many times and however concurrently it is requested', async () => {
    const outcomes = await Promise.all(Array.from({ length: 20 }, () => enqueueCountry('gm')));
    assert.equal(outcomes.filter((item) => item.created).length, 1);
    assert.equal((await discoveryStatus('GM')).status, 'queued');
  });

  it('runs a job once, stores candidates once, and skips a country that is still fresh', async () => {
    await enqueueCountry('GM');
    const run = await runNext({ discover: async () => result(['Dibi', 'Lakh']) });
    assert.deepEqual([run.ran, run.added, run.refreshed], [true, 2, 0]);
    assert.equal((await discoveryStatus('GM')).status, 'done');
    assert.equal((await enqueueCountry('GM')).reason, 'fresh');
    assert.equal((await runNext({ discover: async () => result() })).ran, false);
    const forced = await enqueueCountry('GM', { force: true });
    assert.equal(forced.created, true);
    const again = await runNext({ discover: async () => result(['Dibi', 'Lakh']) });
    assert.deepEqual([again.added, again.refreshed], [0, 2], 'rediscovery adds nothing new');
    assert.equal((await candidatesForCountry('GM')).length, 2);
  });

  it('keeps a person\'s review when the country is discovered again, and hides a rejected candidate', async () => {
    await enqueueCountry('GM'); await runNext({ discover: async () => result(['Dibi', 'Lakh']) });
    await reviewCandidate(candidateId('Dibi'), 'approved', { reviewer: 'tester' });
    await reviewCandidate(candidateId('Lakh'), 'rejected', { reviewer: 'tester' });
    await enqueueCountry('GM', { force: true }); await runNext({ discover: async () => result(['Dibi', 'Lakh']) });
    const shown = await candidatesForCountry('GM');
    assert.deepEqual(shown.map((item) => [item.name, item.review]), [['Dibi', 'approved']]);
    await assert.rejects(reviewCandidate(candidateId('Dibi'), 'verified'), /review must be/);
  });

  it('records rejected candidates for review and merges a dish found in two countries', async () => {
    await enqueueCountry('GM'); await runNext({ discover: async () => result(['Peanut stew'], [{ id: 'wikipedia:tapalapa', name: 'Tapalapa', countries: ['GM'], reason: 'town' }]) });
    await enqueueCountry('CM'); await runNext({ discover: async () => ({ ...result(['Peanut stew']), candidates: [{ ...result(['Peanut stew']).candidates[0], countries: ['CM'] }] }) });
    assert.deepEqual((await candidatesForCountry('GM')).map((item) => item.countries), [['GM', 'CM']]);
    assert.equal((await rejectedForCountry('GM'))[0].reason, 'town');
  });

  it('retries with a delay after a failure, then stops after the attempt limit', async () => {
    await enqueueCountry('GM');
    let clock = 1_000_000;
    for (let attempt = 1; attempt <= DISCOVERY_ATTEMPTS; attempt += 1) {
      const run = await runNext({ discover: async () => { throw new Error('Wikipedia answered 503'); }, now: () => clock });
      assert.equal(run.failed, true);
      assert.equal(run.status, attempt < DISCOVERY_ATTEMPTS ? 'queued' : 'failed');
      if (attempt < DISCOVERY_ATTEMPTS) { assert.equal((await runNext({ discover: async () => result(), now: () => clock })).ran, false, 'not retried before its delay'); clock += 2 ** attempt * 30000 + 1; }
    }
    assert.equal((await discoveryStatus('GM')).status, 'failed');
    assert.equal((await discoveryStatus('GM')).job.lastError, 'Wikipedia answered 503');
    assert.equal((await runNext({ discover: async () => result(), now: () => clock + 1e9 })).ran, false);
  });

  it('recovers a job whose worker died, without running it twice when the worker is alive', async () => {
    await enqueueCountry('GM');
    const file = path.join(process.env.DATA_DIR, 'discovery.json');
    const state = JSON.parse(readFileSync(file, 'utf8'));
    state.jobs[jobId('GM')] = { ...state.jobs[jobId('GM')], status: 'claimed', attempt: 1, claimedAt: Date.now(), host: hostname(), pid: process.pid };
    writeFileSync(file, JSON.stringify(state));
    assert.equal(await claimNext(), null, 'a live worker keeps its job');
    state.jobs[jobId('GM')].pid = 2147483646;
    writeFileSync(file, JSON.stringify(state));
    const recovered = await claimNext();
    assert.equal(recovered.code, 'GM');
    assert.equal(recovered.attempt, 2);
    const current = JSON.parse(readFileSync(file, 'utf8'));
    assert.equal(current.jobs[jobId('GM')].attempt, 2);
    current.jobs[jobId('GM')] = { ...current.jobs[jobId('GM')], status: 'claimed', host: 'another-machine', pid: 1, claimedAt: Date.now() - DISCOVERY_LEASE_MS - 1 };
    writeFileSync(file, JSON.stringify(current));
    assert.equal((await claimNext()).attempt, 3, 'an expired lease on another machine is reclaimable');
    const last = JSON.parse(readFileSync(file, 'utf8'));
    last.jobs[jobId('GM')] = { ...last.jobs[jobId('GM')], status: 'claimed', host: 'another-machine', pid: 1, claimedAt: Date.now() - DISCOVERY_LEASE_MS - 1 };
    writeFileSync(file, JSON.stringify(last));
    assert.equal(await claimNext(), null, 'a job out of attempts is not reclaimed forever');
  });

  it('leaves no temporary or lock files behind and always a readable store', async () => {
    await Promise.all(['GM', 'CM', 'NG', 'SN', 'ET'].map((code) => enqueueCountry(code)));
    for (let i = 0; i < 5; i += 1) await runNext({ discover: async (job) => ({ ...result([`Dish ${job.code}`]), candidates: [{ ...result([`Dish ${job.code}`]).candidates[0], countries: [job.code] }] }) });
    const files = readdirSync(process.env.DATA_DIR);
    assert.deepEqual(files, ['discovery.json']);
    assert.equal(Object.keys(JSON.parse(readFileSync(path.join(process.env.DATA_DIR, 'discovery.json'), 'utf8')).countries).length, 5);
  });
});
