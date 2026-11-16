import assert from 'node:assert/strict';
import { buildAtlas, decodeAtlasCursor, presentCandidate } from '../country-atlas.js';

const country = { code: 'GM', name: 'Gambia' };
const indexed = (count) => Array.from({ length: count }, (_, i) => ({ kind: 'dish', id: `dish:d${i}`, name: `Dish ${i}`, recipeId: i % 2 ? 'r' : '' }));
const fakeSearch = (count) => async (q, { limit, offset }) => ({ place: { code: 'GM', name: 'Gambia' }, total: count, results: indexed(count).slice(offset, offset + limit) });
const cand = (name, extra = {}) => ({ id: `wikipedia:${name.toLowerCase()}`, name, countries: ['GM'], description: `${name} is a dish.`, url: `https://en.wikipedia.org/wiki/${name}`, license: 'CC BY-SA 4.0', review: 'unreviewed', confidence: 'medium', countryNamedInIntro: true, ...extra });
const store = (list, status = { status: 'done', country: { finishedAt: '2026-11-10T00:00:00Z', pagesRead: 12, truncated: false, source: { family: 'wikimedia' } }, job: null }) => ({ candidatesForCountry: async () => list, discoveryStatus: async () => status });

async function walk(args, limit) {
  const seen = [], pages = [];
  let cursor;
  do {
    const page = await buildAtlas({ country, cursor, limit, ...args });
    assert.ok(!page.error, page.error);
    pages.push(page); seen.push(...page.results); cursor = page.nextCursor;
    assert.ok(pages.length < 50, 'cursor must end');
  } while (cursor);
  return { seen, pages };
}

describe('country atlas', () => {
  it('pages every indexed dish and then every candidate once, in a stable order, across page sizes', async () => {
    for (const limit of [1, 2, 3, 4, 7, 11, 50]) {
      const { seen } = await walk({ searchWorld: fakeSearch(7), store: store([cand('Dibi'), cand('Lakh'), cand('Thiere')]) }, limit);
      assert.deepEqual(seen.map((item) => item.name), [...indexed(7).map((d) => d.name), 'Dibi', 'Lakh', 'Thiere'], `limit ${limit}`);
      assert.equal(new Set(seen.map((item) => item.id)).size, seen.length, 'no duplicates');
    }
  });

  it('is not capped at three dishes: 1,005 indexed dishes page all the way through', async () => {
    const { seen, pages } = await walk({ searchWorld: fakeSearch(1005), store: store([]) }, 50);
    assert.equal(seen.length, 1005);
    assert.equal(pages.length, 21);
  });

  it('separates the two kinds of entry and never presents a candidate as verified or as having a recipe', async () => {
    const { seen } = await walk({ searchWorld: fakeSearch(1), store: store([cand('Dibi'), cand('Lakh', { review: 'approved' })]) }, 10);
    const dibi = seen.find((item) => item.name === 'Dibi'), lakh = seen.find((item) => item.name === 'Lakh');
    assert.equal(dibi.kind, 'candidate');
    assert.equal(dibi.status, 'candidate');
    assert.equal(dibi.recipeId, '');
    assert.equal(dibi.originClaimed, false);
    assert.match(dibi.label, /Not reviewed\. No recipe yet/);
    assert.equal(lakh.status, 'reviewed');
    assert.ok(!seen.some((item) => item.status === 'verified'));
    assert.equal(dibi.sources[0].license, 'CC BY-SA 4.0');
  });

  it('keeps a probable duplicate out of the list and counts it, unless a person approved it', async () => {
    const page = await buildAtlas({ country, limit: 50, searchWorld: fakeSearch(0), store: store([cand('Peanut stew', { possibleDuplicateOf: 'groundnut-soup' }), cand('Dibi'), cand('Yassa (food)', { possibleDuplicateOf: 'yassa', review: 'approved' })]) });
    assert.deepEqual(page.results.map((item) => item.name).sort(), ['Dibi', 'Yassa (food)']);
    assert.equal(page.coverage.possibleDuplicatesHidden, 1);
  });

  it('says plainly when discovery never ran, failed, or covers few dishes', async () => {
    const never = await buildAtlas({ country, limit: 5, searchWorld: fakeSearch(3), store: store([], { status: 'never-run', country: null, job: null }) });
    assert.equal(never.coverage.discovery.status, 'never-run');
    assert.deepEqual(never.coverage.sourceFamilies, []);
    assert.match(never.coverage.note, /has not run/);
    const failed = await buildAtlas({ country, limit: 5, searchWorld: fakeSearch(3), store: store([], { status: 'failed', country: null, job: { lastError: 'Wikipedia answered 503' } }) });
    assert.equal(failed.coverage.discovery.lastError, 'Wikipedia answered 503');
    const ran = await buildAtlas({ country, limit: 5, searchWorld: fakeSearch(3), store: store([cand('Dibi')]) });
    assert.match(ran.coverage.note, /not a complete list|Neither is a complete list/);
    assert.equal(ran.coverage.indexedDishes, 3);
    assert.equal(ran.coverage.documentedCandidates, 1);
  });

  it('notes a candidate whose Wikipedia page never mentions the country', () => {
    assert.match(presentCandidate(cand('Oyster stew', { countryNamedInIntro: false }), 'GM').note, /does not mention GM/);
    assert.equal(presentCandidate(cand('Dibi'), 'GM').note, '');
  });

  it('rejects a bad cursor and a search that resolved a different country', async () => {
    assert.equal((await buildAtlas({ country, cursor: 'not-a-cursor', searchWorld: fakeSearch(1), store: store([]) })).status, 400);
    assert.equal(decodeAtlasCursor(Buffer.from(JSON.stringify({ phase: 'indexed', n: -1 })).toString('base64url')), null);
    assert.equal(decodeAtlasCursor(Buffer.from(JSON.stringify({ phase: 'x', n: 1 })).toString('base64url')), null);
    const wrong = await buildAtlas({ country, searchWorld: async () => ({ place: { code: 'GN' }, total: 1, results: indexed(1) }), store: store([]) });
    assert.equal(wrong.status, 503);
  });
});
