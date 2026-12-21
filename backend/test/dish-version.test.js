import assert from 'node:assert/strict';
import { recipes } from '../data.js';
import { searchCatalog } from '../../shared/catalog-search.js';
import { recipeMatchKind } from '../../shared/dish-identity.js';
import { dishRecipePlan } from '../../shared/dish-recipe-plan.js';
import { definingGaps, explicitSimplified, requestedVersionMiss } from '../../shared/dish-version.js';
import { evidenceOutcome } from '../../shared/resolution-evidence.js';
import { indexedSupport } from '../../shared/source-agreement.js';
import { searchSourceLeads } from '../../shared/source-registry.js';

const byId = (id) => recipes.find((recipe) => recipe.id === id);

describe('dish version', () => {
  it('lets Waakye, Mapo tofu, and Kerala fish curry earn their names', () => {
    for (const id of ['waakye', 'mapo-tofu', 'fish-curry']) {
      const recipe = byId(id);
      assert.deepEqual(definingGaps(recipe), [], id);
      assert.equal(recipeMatchKind(recipe.title, recipe) === 'adaptation', false, id);
      assert.match(`${recipe.description || ''} ${recipe.originNote || ''} ${recipe.variant || ''}`, /not kitchen-tested/i, id);
    }
    assert.match(byId('waakye').ingredients.map((item) => item.name).join(' '), /sorghum/i);
    assert.match(byId('mapo-tofu').ingredients.map((item) => item.name).join(' '), /sichuan pepper/i);
    const kerala = byId('fish-curry').ingredients.map((item) => item.name).join(' ');
    assert.match(kerala, /curry leaves/i);
    assert.match(kerala, /tamarind/i);
  });

  it('keeps a simplified Thiéboudienne and Khao Soi as options and continues past them', () => {
    for (const [id, query] of [['thieboudienne', 'thieboudienne'], ['khao-soi', 'khao soi']]) {
      const recipe = byId(id);
      assert.equal(explicitSimplified(recipe), true, id);
      assert.ok(definingGaps(recipe).length, id);
      assert.equal(recipeMatchKind(query, recipe), 'adaptation', id);
      assert.equal(requestedVersionMiss(query, recipe), true, id);
      assert.equal(requestedVersionMiss(`simplified ${query}`, recipe), false, id);
    }
    const plan = dishRecipePlan({ dishName: 'Thieboudienne', recipes: [byId('thieboudienne')], query: 'thieboudienne' });
    assert.equal(plan.action, 'prepare');
    assert.equal(plan.others[0].id, 'thieboudienne');
    assert.equal(searchCatalog(recipes, { q: 'pad thai' }).recipes.some((recipe) => recipe.id === 'padthai'), true);
  });
});

// Dishes with no saved recipe as of December 2026. Replace a name here when the catalog gains that dish.
const MISSES = ['Achu', 'bobotie', 'burgoo', 'xiaolongbao', 'okonomiyaki', 'kitfo', 'sundae', 'pasteles', 'cachupa', 'pierogi', 'dosa', 'bigos', 'haggis', 'kontomire', 'mole negro', 'bunny chow', 'plov', 'mansaf', 'chakalaka', 'ugali', 'matoke', 'goulash', 'lahmacun', 'pelmeni', 'char kway teow', 'kottu', 'hoppers', 'momo', 'liboke', 'nihari'];

describe('catalog miss path', () => {
  it('sends every reported miss to the open web and separates a provider failure from an evidence gap', function misses() {
    // Thirty full catalog searches over about 2,000 recipes.
    this.timeout(60000);
    assert.equal(MISSES.length, 30);
    for (const query of MISSES) {
      const found = searchCatalog(recipes, { q: query });
      const satisfying = (found.recipes || []).filter((recipe) => ['exact', 'alias', 'variant', 'regional'].includes(recipeMatchKind(query, recipe)));
      assert.equal(satisfying.length, 0, query);
      const leads = searchSourceLeads({ query, limit: 4 });
      const indexed = indexedSupport({ records: [], leads: leads.matches || [], dish: query });
      assert.equal(indexed.supported, false, query);
      assert.equal(indexed.webSearch, true, query);
      const skipped = evidenceOutcome({ supported: false, pointers: indexed.pointers, assessment: { tier: 'insufficient', inconclusive: false, reasons: [] }, adapters: [] });
      assert.equal(skipped.category, 'provider', query);
      const failed = evidenceOutcome({ supported: false, pointers: indexed.pointers, assessment: { tier: 'insufficient', inconclusive: true, reasons: ['timeout'] }, adapters: [{ adapter: 'openai-web', ok: false, error: 'timeout' }] });
      assert.equal(failed.category, 'provider', query);
      const finished = evidenceOutcome({ supported: false, pointers: indexed.pointers, assessment: { tier: 'insufficient', inconclusive: false, reasons: ['No source names this dish.'] }, adapters: [{ adapter: 'wikidata', ok: true, count: 0 }, { adapter: 'openai-web', ok: true, count: 0, completed: true }] });
      assert.equal(finished.category, 'evidence', query);
    }
    const usable = evidenceOutcome({ supported: true, pointers: [{ title: 'Jollof', url: 'https://example.test/jollof', usable: false }], assessment: { tier: 'source-supported' }, adapters: [] });
    assert.equal(usable.stage, 'index');
    assert.equal(usable.webSearch, false);
  });
});
