import assert from 'node:assert/strict';
import { chooseLicensedPhoto, explainPhotoCredit } from '../../shared/licensed-dish-photo.js';

const photos = {
  jollof: { image: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/0/0a/Jollof_Rice_with_Stew.jpg/1280px-Jollof_Rice_with_Stew.jpg', credit: 'Photo: Ada · CC BY-SA 4.0 · Wikimedia Commons', file: 'File:Jollof_Rice_with_Stew.jpg', article: 'https://en.wikipedia.org/wiki/Jollof_rice' },
  eru: { image: 'https://example.com/eru.jpg', credit: 'not commons', file: 'File:Eru.jpg' },
  ndole: { image: 'https://upload.wikimedia.org/wikipedia/commons/ndole.jpg', credit: '', file: 'File:Ndole.jpg' },
  kwacoco: { image: 'https://upload.wikimedia.org/wikipedia/commons/Eba_served_with_banga.jpg', credit: 'Photo: Ada · CC BY-SA 4.0', file: 'File:Eba_served_with_banga.jpg', article: 'https://en.wikipedia.org/wiki/Kwacoco' },
  ekoki: { image: 'https://upload.wikimedia.org/wikipedia/commons/Koki_banane_poyo.jpg', credit: 'Photo: Ada · CC BY-SA 4.0', file: 'File:Koki_banane_poyo.jpg', article: 'https://en.wikipedia.org/wiki/Koki_(food)' },
  fufu: { image: 'https://upload.wikimedia.org/wikipedia/commons/Wrapped_fufu.jpg', credit: 'Photo: Ada · CC BY-SA 4.0', file: 'File:Wrapped_fufu.jpg', article: 'https://en.wikipedia.org/wiki/Fufu' },
  'groundnut-soup': { image: 'https://upload.wikimedia.org/wikipedia/commons/Fufu.jpg', credit: 'Photo: Ada · CC BY-SA 4.0', file: 'File:Fufu.jpg', article: 'https://en.wikipedia.org/wiki/Groundnut_soup' },
};

describe('licensed dish photos', () => {
  it('uses a Commons photograph for the dish and for a longer recipe title', () => {
    assert.equal(chooseLicensedPhoto('Jollof', photos).credit.includes('CC BY-SA'), true);
    assert.equal(chooseLicensedPhoto('Jollof Rice', photos).image.includes('wikimedia.org'), true);
  });
  it('rejects a picture that is not a credited Commons file', () => {
    assert.equal(chooseLicensedPhoto('Eru', photos), null);
    assert.equal(chooseLicensedPhoto('Ndole', photos), null);
    assert.equal(chooseLicensedPhoto('Sushi', photos), null);
  });
  it('keeps the shoyu ramen photograph and names the Latin credit as the photographer', () => {
    const photo = chooseLicensedPhoto('Ramen');
    assert.match(photo.file, /Shoyu_Ramen/i);
    assert.match(photo.credit, /Photographer: Quercus acuta/);
    assert.match(photo.credit, /photograph of Ramen/i);
    assert.equal(explainPhotoCredit('Photo: Quercus acuta · CC BY-SA 4.0 · Wikimedia Commons', 'Ramen').includes('oak'), false);
    const oak = { image: 'https://upload.wikimedia.org/wikipedia/commons/Quercus_acuta.jpg', credit: 'Photo: Quercus acuta · CC BY-SA 4.0', file: 'File:Quercus_acuta.jpg', article: 'https://en.wikipedia.org/wiki/Quercus_acuta' };
    assert.equal(chooseLicensedPhoto('Ramen', { ramen: oak }), null);
    assert.match(chooseLicensedPhoto('Chicken Shoyu Ramen').file, /Shoyu_Ramen/i);
    assert.equal(chooseLicensedPhoto('Miso Ramen with Pork and Vegetables'), null);
  });
  it('rejects a Commons file that shows a different food', () => {
    assert.equal(chooseLicensedPhoto('Kwacoco', photos), null);
    assert.equal(chooseLicensedPhoto('Ekoki', photos), null);
    assert.equal(chooseLicensedPhoto('Groundnut soup', photos), null);
    assert.equal(chooseLicensedPhoto('Fufu', photos).file.includes('fufu'), true);
  });
});
