import assert from 'node:assert/strict';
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
});
