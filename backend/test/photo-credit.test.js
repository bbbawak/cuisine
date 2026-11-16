import assert from 'node:assert/strict';
import { recipes } from '../data.js';
import { preferLicensedPhoto } from '../../shared/shown-photo.js';

const commons = /^https:\/\/(?:upload|thumb)\.wikimedia\.org\//;

describe('photographs from Wikimedia Commons keep the credit their licence requires', () => {
  const hosted = recipes.filter((recipe) => commons.test(String(recipe.image || '')));

  it('has Commons photographs to check', () => assert.ok(hosted.length >= 10, `${hosted.length} recipes`));

  it('returns author and licence for every one, even when the stored photo comes back without an attribution', () => {
    const missing = [];
    for (const recipe of hosted) {
      // The image library hands back the stored photograph with no attribution; this is the case that used to drop the credit.
      const shown = preferLicensedPhoto(recipe, { source: 'photograph', url: recipe.image, status: 'approved', level: 2, label: recipe.imageLabel || '' });
      // A picture withheld because it showed a different dish has no URL, so there is nothing to credit.
      if (shown.url && !/^Photo: .+ · (CC|Public domain)/.test(shown.attribution || '')) missing.push(`${recipe.id}: ${shown.attribution || '(none)'}`);
    }
    assert.deepEqual(missing, []);
  });

  it('does not give one photograph another photograph’s credit', () => {
    const [recipe] = hosted;
    const shown = preferLicensedPhoto(recipe, { source: 'photograph', url: '/photos/something-else.jpg', status: 'approved', level: 2, label: '' });
    assert.equal(shown.attribution || '', '', 'a local file keeps no Commons credit');
  });
});
