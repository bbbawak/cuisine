import assert from 'node:assert/strict';
import { cardPhoto } from '../../shared/card-photo.js';

describe('card photos', () => {
  it('asks Commons for a thumbnail near the card size', () => {
    const wide = 'https://upload.wikimedia.org/wikipedia/commons/e/ed/Poulet_D.G_du_Chef_Alex_Bella_Ola.jpeg?utm_source=fr.wikipedia.org';
    const sized = new URL(cardPhoto(wide, 248));
    assert.equal(sized.pathname, '/wikipedia/commons/thumb/e/ed/Poulet_D.G_du_Chef_Alex_Bella_Ola.jpeg/500px-Poulet_D.G_du_Chef_Alex_Bella_Ola.jpeg');
    assert.equal(sized.search, '?utm_source=fr.wikipedia.org');
  });

  it('shrinks an existing 1280px thumbnail and leaves small files and local photos alone', () => {
    const thumb = 'https://upload.wikimedia.org/wikipedia/commons/thumb/c/cd/Koki.jpg/1280px-Koki.jpg';
    assert.match(cardPhoto(thumb, 248), /\/500px-Koki\.jpg$/);
    assert.equal(cardPhoto(thumb, 800), thumb);
    assert.equal(cardPhoto('/photos/akara.png', 248), '/photos/akara.png');
    assert.equal(cardPhoto('', 248), '');
  });
});
