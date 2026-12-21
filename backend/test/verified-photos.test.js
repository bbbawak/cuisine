import assert from 'node:assert/strict';
import { photoIsShipped } from '../photo-assets.js';
import { VERIFIED_PHOTOS, verifiedPhoto } from '../../shared/verified-photos.js';
import { recipePhotoWithheld, suppressUnmatchedRecipePhoto, unpicturedRecipes } from '../../shared/dish-photo-fit.js';
import { preferLicensedPhoto } from '../../shared/shown-photo.js';
import { DISH_PHOTOS } from '../../shared/dish-photos.js';

const generated = { url: '/photos/editorial-ndole.jpg', source: 'generated', status: 'approved', level: 2, label: 'AI-generated image. Not a photograph of this dish.', attribution: '' };

describe('photographs checked against their Commons page', () => {
  it('stores a served file with an author, a licence and a Commons page for each', () => {
    for (const [id, photo] of Object.entries(VERIFIED_PHOTOS)) {
      assert.equal(photoIsShipped(photo.image), true, `${id} names ${photo.image}, which is not served`);
      assert.match(photo.credit, /^Photo: .+ · (CC0|CC BY-SA 4\.0) · Wikimedia Commons$/);
      assert.match(photo.file, /^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
      assert.match(photo.label, /Not a photograph of this exact preparation\.$/);
    }
  });

  it('withholds the Ndolé photograph on the beef recipe and the unverified shrimp reference', () => {
    for (const id of ['ndole', 'ndole-shrimp']) {
      const recipe = { id, title: 'Ndolé' };
      const shown = preferLicensedPhoto(recipe, generated);
      assert.equal(shown.url, '');
      assert.equal(shown.attribution, '');
      assert.equal(suppressUnmatchedRecipePhoto(recipe, { image: '/photos/ndole-coco-lago.jpg', imageCredit: 'Coco lago' }).image, '');
    }
    assert.equal(verifiedPhoto('ndole').image, '/photos/ndole-coco-lago.jpg');
  });

  it('withholds the serving photo with assorted meats from the Egusi recipe cards', () => {
    for (const id of ['egusi', 'egusi-2', 'egusi-cm']) {
      const hidden = preferLicensedPhoto({ id, title: 'Egusi Soup' }, { ...generated, source: 'photograph', url: '/photos/editorial-egusi.jpg' });
      assert.equal(hidden.url, '');
    }
    assert.ok(unpicturedRecipes.has('egusi-cm'));
  });

  it('blocks the flagged Jollof variants and old cached variants of rejected files', () => {
    for (const id of ['jollof', 'jollof-cm']) {
      assert.equal(preferLicensedPhoto({ id, title: 'Jollof Rice' }, generated).url, '');
    }
    assert.equal(recipePhotoWithheld('legacy-copy', '/photos/sized/editorial-ndole.jpg-w640.webp?cache=1'), true);
    assert.equal(recipePhotoWithheld('bf-cm-achombo', '/photos/bf-cm-achombo.jpg'), false);
  });

  it('shows Koki with its own CC0 photograph instead of leaving the card empty', () => {
    assert.equal(unpicturedRecipes.has('koki'), false);
    const shown = preferLicensedPhoto({ id: 'koki', title: 'Koki' }, { url: '', source: '', status: '', level: 0, label: '', attribution: '' });
    assert.equal(shown.url, '/photos/koki.jpg');
    assert.equal(shown.attribution, 'Photo: Adesolive · CC0 · Wikimedia Commons');
  });

  it('puts a food photograph, not a banquet crowd or a bag of seeds, at the head of the Ekoki and Egusi pages', () => {
    assert.equal(DISH_PHOTOS.ekoki.image, '/photos/koki.jpg');
    assert.doesNotMatch(DISH_PHOTOS.ekoki.file, /gustation/i);
    assert.doesNotMatch(DISH_PHOTOS['egusi-soup'].file, /EGUSI\.JPG/i);
    assert.equal(photoIsShipped(DISH_PHOTOS['egusi-soup'].image), true);
  });
});
