import assert from 'node:assert/strict';
import { importableSources, sourceDecision } from '../../shared/recipe-sources.js';

describe('recipe source rights', () => {
  it('keeps research scrapes out of the public catalog', () => {
    for (const id of ['recipenlg', 'xiachufang', 'recipe1m', 'wikibooks', 'themealdb']) {
      assert.equal(sourceDecision(id).decision, 'withheld');
    }
  });

  it('allows the sources whose rights are already settled', () => {
    const ids = importableSources().map((source) => source.id);
    assert.deepEqual(ids, ['wikidata', 'open-recipe-archive', 'cuisine-catalog', 'openfoodfacts', 'usda', 'community']);
  });
});
