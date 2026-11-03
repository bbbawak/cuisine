import assert from 'node:assert/strict';
import { historicalRecipe } from '../historical-recipes.js';
import { assessRecipe } from '../../shared/recipe-quality.js';

describe('historical public-domain recipes', () => {
  const record = {
    title: 'A Bengal Currie', slug: 'a-bengal-currie', collection: 'west-indies', culture: 'west-indies',
    author: '', source_title: "The Nabob's Cookery Book", source_url: 'https://archive.org/details/b28060799', source_year: '1900',
    body: '## Ingredients\n\n- two pounds of good mutton\n- butter\n\n## Directions\n\n1. Wash and cut up the mutton\n2. Let it stew gently for two hours\n',
  };

  it('keeps the book text and does not invent a measured amount', () => {
    const recipe = historicalRecipe(record);
    assert.equal(recipe.id, 'ora-west-indies-a-bengal-currie');
    assert.equal(recipe.ingredients[0].name, 'two pounds of good mutton');
    assert.equal(recipe.ingredients[0].amount, '');
    assert.equal(recipe.ingredients[1].name, 'butter');
    assert.deepEqual(recipe.steps, ['Wash and cut up the mutton', 'Let it stew gently for two hours']);
    assert.match(recipe.originNote, /1900/);
    assert.match(recipe.originNote, /not tested/i);
    assert.equal(recipe.originSources[0], record.source_url);
    assert.equal(recipe.minutes, 0);
  });

  it('does not treat a spelled-out book quantity as a missing amount', () => {
    const recipe = historicalRecipe(record);
    const report = assessRecipe(recipe);
    assert.equal(report.findings.some((finding) => finding.message.startsWith('two pounds')), false);
    assert.equal(report.findings.some((finding) => finding.message.startsWith('butter')), true);
  });
});
