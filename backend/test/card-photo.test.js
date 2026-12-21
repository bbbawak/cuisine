import assert from 'node:assert/strict';
import { cardPhoto, photoCandidates } from '../../shared/card-photo.js';

import { localVariant } from '../../shared/card-photo.js';
import fs from 'node:fs';

describe('small copies of shipped photos', () => {
  it('names the copy that fits the slot and keeps the extension, since x.png and x.jpg can both exist', () => {
    assert.equal(localVariant('/photos/jollof.png', 100), '/photos/sized/jollof.png-w320.webp');
    assert.equal(localVariant('/photos/jollof.png', 248), '/photos/sized/jollof.png-w640.webp');
    assert.equal(localVariant('/photos/jollof.jpg', 248), '/photos/sized/jollof.jpg-w640.webp');
    assert.equal(localVariant('/photos/jollof.png', 900), '/photos/sized/jollof.png-w1280.webp');
    assert.equal(localVariant('/photos/managed/a-w1280.webp', 248), '');
    assert.equal(localVariant('https://upload.wikimedia.org/x.jpg', 248), '');
    assert.equal(localVariant('', 248), '');
  });

  it('has no two shipped photos that share a base name without the extension in the copy name', () => {
    const names = fs.readdirSync(new URL('../../web/photos', import.meta.url)).filter((name) => /\.(png|jpe?g)$/i.test(name));
    const copies = new Set(names.map((name) => localVariant(`/photos/${name}`, 248)));
    assert.equal(copies.size, names.length);
  });
});

describe('card photos', () => {
  it('asks Commons for a thumbnail near the card size', () => {
    const wide = 'https://upload.wikimedia.org/wikipedia/commons/e/ed/Poulet_D.G_du_Chef_Alex_Bella_Ola.jpeg?utm_source=fr.wikipedia.org';
    const sized = new URL(cardPhoto(wide, 248));
    assert.equal(sized.pathname, '/wikipedia/commons/thumb/e/ed/Poulet_D.G_du_Chef_Alex_Bella_Ola.jpeg/500px-Poulet_D.G_du_Chef_Alex_Bella_Ola.jpeg');
    // Tracking query strings are dropped: they break some Commons thumbnail replies.
    assert.equal(sized.search, '');
  });

  it('shrinks an existing 1280px thumbnail and leaves small files and local photos alone', () => {
    const thumb = 'https://upload.wikimedia.org/wikipedia/commons/thumb/c/cd/Koki.jpg/1280px-Koki.jpg';
    assert.match(cardPhoto(thumb, 248), /\/500px-Koki\.jpg$/);
    assert.equal(cardPhoto(thumb, 800), thumb);
    assert.equal(cardPhoto('/photos/akara.png', 248), '/photos/akara.png');
    assert.equal(cardPhoto('', 248), '');
  });
});


describe('photo fallbacks', () => {
  it('uses the configured native API origin for shipped photos without confusing network URLs', () => {
    const native = { web: false, origin: 'https://staging.example.test/' };
    assert.deepEqual(photoCandidates('/photos/jollof.png', 248, native), ['https://staging.example.test/photos/jollof.png']);
    assert.deepEqual(photoCandidates('/api/media/photos/123', 248, native), ['https://staging.example.test/api/media/photos/123']);
    assert.deepEqual(photoCandidates('file:///camera/1.jpeg', 248, native), ['file:///camera/1.jpeg']);
    assert.deepEqual(photoCandidates('  ', 248, native), []);
  });
  it('tries one smaller copy and then the original on web, keeping missing photos honest', () => {
    assert.deepEqual(photoCandidates('/photos/jollof.png', 248), [
      '/photos/sized/jollof.png-w640.webp', '/photos/sized/jollof.png-w320.webp', '/photos/jollof.png',
    ]);
    assert.deepEqual(photoCandidates('/photos/jollof.png', 120), [
      '/photos/sized/jollof.png-w320.webp', '/photos/jollof.png',
    ]);
  });
  it('does not rewrite a signed managed photo to a different object name', () => {
    const signed = 'https://cdn.example.test/cards/akara-w1280.webp?token=sample';
    assert.deepEqual(photoCandidates(signed, 248), [signed]);
  });
});
