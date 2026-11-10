import assert from 'node:assert/strict';
import { gatherExternalEvidence, assessEvidence, checkAgainstEvidence, tierLabel, wikidataAdapter, wikipediaAdapter, namesDish } from '../../shared/external-evidence.js';

// Test doubles stand in for the public APIs here only. The server uses the real adapters.
const reply = (body, status = 200, headers = {}) => ({ ok: status < 300, status, headers: { get: (name) => headers[name.toLowerCase()] }, json: async () => body });

function wikimediaFetch(table) {
  return async (url) => {
    const u = new URL(url);
    if (u.host === 'www.wikidata.org') {
      const action = u.searchParams.get('action');
      if (action === 'wbsearchentities') {
        const hit = table[u.searchParams.get('search').toLowerCase()];
        return reply({ search: hit ? [{ id: hit.id }] : [] });
      }
      const ids = u.searchParams.get('ids').split('|');
      const entities = {};
      for (const id of ids) {
        const found = Object.values(table).find((item) => item.id === id);
        if (found) entities[id] = { id, labels: { en: { value: found.label } }, aliases: { en: (found.aliases || []).map((value) => ({ value })) }, descriptions: { en: { value: found.description } }, claims: { P495: found.country ? [{ mainsnak: { datavalue: { value: { id: 'C1' } } } }] : [] } };
        if (id === 'C1') entities.C1 = { id: 'C1', labels: { en: { value: 'The Gambia' } } };
      }
      return reply({ entities });
    }
    return reply({}, 404);
  };
}

const quick = { timeoutMs: 1000, store: new Map() };

describe('external evidence', () => {
  it('names a dish only when a source title or alias equals the asked name', async () => {
    const fetchImpl = wikimediaFetch({ domoda: { id: 'Q1', label: 'Domoda', aliases: ['Mafe'], description: 'Gambian peanut stew', country: true } });
    const found = await gatherExternalEvidence('Domoda', { ...quick, fetchImpl, adapters: [wikidataAdapter], store: new Map() });
    assert.equal(found.sources.length, 1);
    assert.equal(found.sources[0].claims.countries[0], 'The Gambia');
    assert.equal(namesDish('mafe', found.sources[0]), true);
    assert.equal(namesDish('Domodas', found.sources[0]), false);
  });

  it('ignores an item that is not a food', async () => {
    const fetchImpl = wikimediaFetch({ jollof: { id: 'Q2', label: 'Jollof', description: 'Swedish footballer' } });
    const found = await gatherExternalEvidence('Jollof', { ...quick, fetchImpl, adapters: [wikidataAdapter], store: new Map() });
    assert.equal(found.sources.length, 0);
  });

  it('a failing source is reported and does not throw or count as "no such dish"', async () => {
    const found = await gatherExternalEvidence('Tapalapa', { ...quick, fetchImpl: async () => reply({}, 500), adapters: [wikidataAdapter, wikipediaAdapter], store: new Map() });
    assert.equal(found.adapters.every((adapter) => adapter.ok === false), true);
    const judged = assessEvidence('Tapalapa', found);
    assert.equal(judged.tier, 'insufficient');
    assert.equal(judged.inconclusive, true);
  });

  it('retries a 429 once the host says how long to wait', async () => {
    let calls = 0;
    const fetchImpl = async (url) => {
      calls += 1;
      if (calls === 1) return reply({}, 429, { 'retry-after': '0' });
      return reply({ search: [] });
    };
    const found = await gatherExternalEvidence('Plasas', { ...quick, fetchImpl, adapters: [wikidataAdapter], store: new Map() });
    assert.equal(found.adapters[0].ok, true);
    assert.equal(calls >= 2, true);
  });

  it('does not remember an incomplete run, and does remember a clean one', async () => {
    const store = new Map();
    let calls = 0;
    const fail = async () => { calls += 1; return reply({}, 500); };
    await gatherExternalEvidence('Yassa', { ...quick, fetchImpl: fail, adapters: [wikipediaAdapter], store });
    assert.equal(store.size, 0);
    const ok = async () => { calls += 1; return reply({}, 404); };
    await gatherExternalEvidence('Yassa', { ...quick, fetchImpl: ok, adapters: [wikipediaAdapter], store });
    const again = await gatherExternalEvidence('Yassa', { ...quick, fetchImpl: ok, adapters: [wikipediaAdapter], store });
    assert.equal(again.cached, true);
  });
});

describe('evidence tiers', () => {
  const source = (adapter, extra = {}) => ({ kind: 'external', adapter, id: adapter, title: 'Domoda', license: 'x', retrievedAt: 'now', claims: { aliases: [], description: 'stew', countries: ['The Gambia'], ingredients: ['peanut', 'tomato', 'palm oil'], ...extra } });
  const answered = (...names) => names.map((adapter) => ({ adapter, ok: true, count: 1 }));

  it('Wikidata and Wikipedia together are one source, so they cannot make a recipe source-supported', () => {
    const judged = assessEvidence('Domoda', { sources: [source('wikidata'), source('wikipedia')], adapters: answered('wikidata', 'wikipedia') });
    assert.equal(judged.tier, 'ai-assisted');
  });

  it('two independent sources with an origin make it source-supported', () => {
    const judged = assessEvidence('Domoda', { sources: [source('wikidata'), source('themealdb')], adapters: answered('wikidata', 'themealdb') });
    assert.equal(judged.tier, 'source-supported');
    assert.match(tierLabel(judged.tier, judged), /Not kitchen-tested/);
    assert.doesNotMatch(tierLabel(judged.tier, judged), /authentic|traditional|verified/i);
  });

  it('a stored reviewed recipe is the only way to reach verified', () => {
    assert.equal(assessEvidence('Domoda', { sources: [source('wikidata'), source('themealdb')], adapters: answered('wikidata', 'themealdb') }).tier, 'source-supported');
    assert.equal(assessEvidence('Domoda', { storedVerified: true }).tier, 'verified');
  });

  it('a dish nobody names is insufficient, and conclusive when every source answered', () => {
    const judged = assessEvidence('zzqxv', { sources: [], adapters: answered('wikidata', 'wikipedia') });
    assert.equal(judged.tier, 'insufficient');
    assert.equal(judged.inconclusive, false);
  });

  it('a dish with a Cuisine record but no outside source is ai-assisted, not insufficient', () => {
    assert.equal(assessEvidence('Egusi', { dishRecord: { kind: 'shared-food' } }).tier, 'ai-assisted');
  });

  it('flags a draft that uses almost none of the ingredients the sources list', () => {
    const judged = assessEvidence('Domoda', { sources: [source('wikidata'), source('themealdb')], adapters: answered('wikidata', 'themealdb') });
    assert.equal(checkAgainstEvidence({ title: 'Domoda', ingredients: [{ name: 'rice' }, { name: 'chicken' }] }, judged).length, 1);
    assert.equal(checkAgainstEvidence({ title: 'Domoda', ingredients: [{ name: 'peanut butter' }, { name: 'tomato' }, { name: 'palm oil' }] }, judged).length, 0);
  });
});
