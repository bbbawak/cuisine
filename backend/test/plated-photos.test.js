import assert from 'node:assert/strict';
import { platedByTitle, platedPhoto } from '../../shared/plated-photos.js';
import { unpicturedRecipes } from '../../shared/dish-photo-fit.js';
import { chooseLicensedPhoto } from '../../shared/licensed-dish-photo.js';

describe('plated dish photographs', () => {
  it('uses a checked Pexels photograph only for the matching dish', () => {
    const paella = platedPhoto('paella');
    assert.match(paella.image, /^https:\/\/images\.pexels\.com\/photos\/37371285\//);
    assert.match(paella.credit, /Aleyna Yetkin/);
    assert.equal(paella.license, 'Pexels License');
    assert.equal(platedByTitle('Seafood Paella').source, paella.source);
    for (const id of ['curry', 'caprese', 'risotto', 'miso', 'ratatouille', 'bibimbap', 'jollof-cm']) assert.equal(platedPhoto(id), null);
    assert.equal(platedByTitle('Green Curry'), null);
    assert.equal(platedByTitle('Cameroon Jollof'), null);
    assert.equal(platedByTitle('Pad Thai with Shrimp'), null);
    assert.equal(chooseLicensedPhoto('Green Curry'), null);
    assert.ok(unpicturedRecipes.has('curry'));
    assert.ok(unpicturedRecipes.has('maccheese'));
    assert.equal(unpicturedRecipes.has('mbongotchobi'), false);
    assert.equal(unpicturedRecipes.has('aglio'), false);
    assert.equal(unpicturedRecipes.has('groundnut'), false);
  });
});
