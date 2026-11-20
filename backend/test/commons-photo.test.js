import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { matchTitleForPage } from '../commons-photo.js';
import { commonsPhotoFrom } from '../../shared/commons-photo.js';

const info = { thumburl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a1/Mofongo.jpg/960px-Mofongo.jpg', width: 960, license: 'CC BY-SA 4.0', artist: 'Ada' };

describe('commons photographs', () => {
  it('keeps a free photograph whose file names the dish', () => {
    const photo = commonsPhotoFrom('Mofongo', { title: 'Mofongo', description: 'Puerto Rican dish', pageimage: 'Mofongo.jpg' }, info);
    assert.equal(photo.imageSource, 'photograph');
    assert.match(photo.imageCredit, /Ada/);
    assert.match(photo.imageCredit, /CC BY-SA 4.0/);
  });

  it('rejects a different dish, a non-free file, and a file that does not name the dish', () => {
    assert.equal(commonsPhotoFrom('Mole', { title: 'Guacamole', description: 'Avocado dish', pageimage: 'Guacamole.jpg' }, { ...info, thumburl: 'https://upload.wikimedia.org/wikipedia/commons/Guacamole.jpg' }), null);
    assert.equal(commonsPhotoFrom('Mofongo', { title: 'Mofongo', description: 'Puerto Rican dish', pageimage: 'Mofongo.jpg' }, { ...info, license: 'Fair use' }), null);
    assert.equal(commonsPhotoFrom('Mofongo', { title: 'Mofongo', description: 'Puerto Rican dish', pageimage: 'Plantain.jpg' }, info), null);
  });

  it('follows a Wikipedia redirect so Pizza Fries can use the Cheese fries photograph', () => {
    const matchAs = matchTitleForPage('Pizza Fries', { title: 'Cheese fries' }, [{ from: 'Pizza Fries', to: 'Cheese fries' }]);
    assert.equal(matchAs, 'Cheese fries');
    const photo = commonsPhotoFrom(matchAs, { title: 'Cheese fries', description: 'Fast-food dish of fries and cheese', pageimage: 'Shake_shack_cheese_fries.jpg' }, {
      thumburl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/0/03/Shake_shack_cheese_fries.jpg/960px-Shake_shack_cheese_fries.jpg',
      width: 960,
      license: 'CC BY 2.0',
      artist: 'Krista',
    });
    assert.equal(photo.imageSource, 'photograph');
    assert.match(photo.image, /wikimedia\.org/);
    assert.equal(matchTitleForPage('Mole', { title: 'Guacamole' }, [{ from: 'Mole', to: 'Mole (sauce)' }]), 'Mole');
  });
});
