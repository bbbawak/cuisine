import assert from 'node:assert/strict';
import { agreeSources, indexedSupport, canonicalSourceUrl, auditAnchorDraft } from '../../shared/source-agreement.js';
import { searchSourceLeads } from '../../shared/source-registry.js';

function source(extra = {}) {
  return {
    url: extra.url,
    title: extra.title || 'Jollof Rice',
    region: extra.region || 'Ghana',
    origin: extra.origin || '',
    publisher: extra.publisher || 'Kitchen',
    servings: 4,
    technique: extra.technique || 'simmer',
    ingredients: extra.ingredients || [
      { name: 'Rice', amount: '2', unit: 'cups', role: 'defining' },
      { name: 'Tomato', amount: '4', unit: 'whole', role: 'required' },
    ],
    actions: extra.actions || ['simmer the rice', 'rest off the heat'],
    originGroup: extra.originGroup || '',
    syndicationOf: extra.syndicationOf || '',
    rating: extra.rating,
    tested: extra.tested,
    ...extra.rest,
  };
}

describe('source agreement', () => {
  it('collapses syndicated copies so one recipe cannot outvote independent recipes', () => {
    const decision = agreeSources([
      source({ url: 'https://a.example/jollof', originGroup: 'wire', ingredients: [{ name: 'Rice', amount: '2', unit: 'cups', role: 'defining' }, { name: 'Maggi', amount: '1', unit: 'cube', role: 'required' }] }),
      source({ url: 'https://b.example/jollof', originGroup: 'wire' }),
      source({ url: 'https://c.example/jollof', originGroup: 'wire' }),
      source({ url: 'https://d.example/jollof', publisher: 'Home' }),
      source({ url: 'https://e.example/jollof', publisher: 'Market' }),
    ], { dish: 'jollof', region: 'Ghana' });
    assert.equal(decision.supported, true);
    assert.equal(decision.agreement.count, 3);
    assert.equal(decision.agreement.common.some((item) => item.name === 'Maggi'), false);
    assert.equal(decision.agreement.common.some((item) => item.name === 'Rice'), true);
    assert.equal(decision.webSearch, false);
  });

  it('keeps materially different methods as named versions when support is tied', () => {
    const decision = agreeSources([
      source({ url: 'https://stew.example/jollof', technique: 'simmer' }),
      source({ url: 'https://bake.example/jollof', technique: 'bake', actions: ['bake covered', 'rest off the heat'] }),
    ], { dish: 'jollof', region: 'Ghana' });
    assert.equal(decision.conflict, true);
    assert.equal(decision.supported, false);
    assert.equal(decision.webSearch, false);
    assert.equal(decision.versions.length, 2);
  });

  it('selects the better-supported method and can follow the version the cook asked for', () => {
    const simmer = (n) => source({ url: `https://simmer-${n}.example/jollof`, technique: 'simmer', publisher: `Simmer ${n}` });
    const bake = (n) => source({ url: `https://bake-${n}.example/jollof`, technique: 'bake', actions: ['bake covered', 'rest off the heat'], publisher: `Bake ${n}` });
    const stronger = agreeSources([simmer(1), simmer(2), simmer(3), simmer(4), bake(1), bake(2)], { dish: 'jollof', region: 'Ghana' });
    assert.equal(stronger.conflict, false);
    assert.equal(stronger.agreement.count, 4);
    assert.match(stronger.agreement.selection, /simmer/i);
    assert.equal(stronger.agreement.alternatives.length, 1);
    const asked = agreeSources([simmer(1), simmer(2), simmer(3), simmer(4), bake(1), bake(2)], { dish: 'jollof', region: 'Ghana', method: 'bake' });
    assert.equal(asked.agreement.count, 2);
    assert.match(asked.agreement.selection, /requested/i);
  });

  it('refuses a draft that drops a defining ingredient or cites an unknown source', () => {
    const agreement = agreeSources([source({ url: 'https://one.example/jollof' })], { dish: 'jollof', region: 'Ghana' }).agreement;
    const dropped = auditAnchorDraft({ title: 'Jollof', ingredients: [{ name: 'Tomato' }], steps: ['Simmer the tomato.'] }, agreement);
    assert.match(dropped.join(' '), /Rice/);
    const cited = auditAnchorDraft({ title: 'Jollof Rice', ingredients: [{ name: 'Rice' }, { name: 'Tomato' }], steps: ['Simmer the rice.'], edits: [{ field: 'amount', supported: false, sourceId: 'https://other.example/no' }] }, agreement);
    assert.match(cited.join(' '), /without support/);
  });

  it('treats one strong source as source-backed and leaves a missing rating unknown', () => {
    const decision = agreeSources([
      source({ url: 'https://one.example/jollof', origin: 'West Africa' }),
    ], { dish: 'jollof', region: 'Ghana' });
    assert.equal(decision.support, 'source-backed');
    assert.equal(decision.agreement.label, 'Source-backed recipe');
    assert.equal(decision.agreement.ratings, 'unknown');
    assert.equal(decision.agreement.tested, null);
    assert.deepEqual(decision.agreement.documentedOrigin, ['West Africa']);
    assert.equal(decision.agreement.versionTradition, 'Ghana');
    assert.equal(decision.agreement.originUncertain, false);
    assert.equal(decision.webSearch, false);
    assert.match(decision.agreement.note, /One independent recipe/);
    assert.doesNotMatch(decision.agreement.note, /kitchen-tested|authentic|traditional/i);
  });

  it('keeps conflicting origin accounts uncertain and still uses the requested method', () => {
    const decision = agreeSources([
      source({ url: 'https://one.example/jollof', origin: 'Senegal', technique: 'bake', actions: ['bake covered', 'rest off the heat'] }),
      source({ url: 'https://two.example/jollof', origin: 'Mali', technique: 'bake', actions: ['bake covered', 'rest off the heat'] }),
      source({ url: 'https://three.example/jollof', technique: 'simmer' }),
    ], { dish: 'jollof', region: 'Ghana', method: 'bake' });
    assert.equal(decision.agreement.count, 2);
    assert.equal(decision.agreement.originUncertain, true);
    assert.deepEqual(decision.agreement.documentedOrigin.sort(), ['Mali', 'Senegal']);
    assert.match(decision.agreement.selection, /requested/i);
  });

  it('does not let a title-only indexed URL support a recipe or skip the open web', () => {
    const leads = searchSourceLeads({ query: 'jollof', limit: 4 });
    const decision = indexedSupport({ records: [], leads: leads.matches, dish: 'jollof' });
    assert.equal(decision.supported, false);
    assert.equal(decision.webSearch, true);
    if (leads.available) {
      assert.ok(decision.pointers.length > 0);
      assert.equal(decision.pointers.every((item) => item.usable === false && item.rating === null), true);
    }
  });

  it('uses an indexed usable recipe without asking for the open web', () => {
    const decision = indexedSupport({
      records: [source({ url: 'https://indexed.example/jollof?utm_source=ad' })],
      leads: [{ title: 'Jollof rice', url: 'https://example.test/lead', country: 'Ghana' }],
      dish: 'jollof',
      region: 'Ghana',
    });
    assert.equal(decision.supported, true);
    assert.equal(decision.webSearch, false);
    assert.equal(decision.sources.length, 1);
    assert.equal(canonicalSourceUrl('https://www.indexed.example/jollof?utm_source=ad'), 'https://indexed.example/jollof');
  });

  it('ignores a name-only record, a wrong region, and a fragment', () => {
    const decision = agreeSources([
      { url: 'https://name.example/jollof', title: 'Jollof Rice', region: 'Ghana' },
      source({ url: 'https://wrong.example/jollof', region: 'Nigeria' }),
      source({ url: 'https://fragment.example/jollof', actions: ['cook'] }),
    ], { dish: 'jollof', region: 'Ghana' });
    assert.equal(decision.supported, false);
    assert.equal(decision.webSearch, true);
  });
});
