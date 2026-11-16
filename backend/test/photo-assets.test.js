import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PHOTO_FILES } from '../photo-files.js';
import { photoIsShipped, shippedPicture, withoutMissingPicture } from '../photo-assets.js';
import { recipes as catalog } from '../data.js';
import { holidayRecipes } from '../holiday-recipes.js';
import { mealRecipes } from '../../shared/meal-recipes.js';
import { shippedRecipes } from '../../shared/shipped-recipes.js';

const folder = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'web', 'photos');

describe('pictures a deploy serves', () => {
  it('lists exactly the files under web/photos (run node scripts/photo-files.cjs after changing them)', () => {
    const onDisk = fs.readdirSync(folder).filter((name) => /\.(jpe?g|png|webp)$/i.test(name)).sort();
    assert.deepEqual(PHOTO_FILES, onDisk);
  });

  it('serves a file for every picture the shipped recipes name', () => {
    const missing = [];
    for (const recipe of [...catalog, ...holidayRecipes, ...mealRecipes(), ...shippedRecipes()]) {
      if (recipe.image && !photoIsShipped(recipe.image)) missing.push(`${recipe.id} ${recipe.image}`);
    }
    assert.deepEqual(missing, []);
  });

  it('knows a shipped file from a path nothing serves', () => {
    assert.equal(photoIsShipped('/photos/hol-pot-roast.jpg'), true);
    assert.equal(photoIsShipped('/photos/dish-pot-roast.png'), false);
    assert.equal(photoIsShipped('/photos/../index.html'), false);
    assert.equal(photoIsShipped('https://upload.wikimedia.org/a.jpg'), true);
    assert.equal(photoIsShipped(''), false);
  });

  it('replaces a stale database picture with the one the shipped recipe names', () => {
    // Production listed Pot Roast with /photos/dish-pot-roast.png, a file no deploy shipped, while its page showed hol-pot-roast.jpg.
    const stale = { id: 'hol-pot-roast', title: 'Pot Roast', image: '/photos/dish-pot-roast.png', imageSource: 'generated' };
    const live = { id: 'hol-pot-roast', image: '/photos/hol-pot-roast.jpg', imageSource: 'generated' };
    assert.equal(shippedPicture(stale, live).image, '/photos/hol-pot-roast.jpg');
    assert.equal(shippedPicture(stale, live).title, 'Pot Roast');
  });

  it('keeps the database picture when the shipped recipe names a file that is not served, or another recipe', () => {
    const stored = { id: 'x', image: '/photos/editorial-jollof.jpg' };
    assert.equal(shippedPicture(stored, { id: 'x', image: '/photos/not-a-file.jpg' }), stored);
    assert.equal(shippedPicture(stored, { id: 'y', image: '/photos/hol-pot-roast.jpg' }), stored);
    assert.equal(shippedPicture(stored, undefined), stored);
  });

  it('shows "no picture yet" instead of a path that answers with the app page', () => {
    const shown = withoutMissingPicture({ id: 'hol-x', image: '/photos/dish-never-made.png', imageSource: 'generated', imageLabel: 'AI-generated image', imageId: 'img-1', imageLevel: 2, imageStatus: 'approved' });
    assert.equal(shown.image, '');
    assert.equal(shown.imageLabel, '');
    assert.equal(shown.imageId, '');
    assert.equal(shown.imageLevel, 0);
    const fine = { id: 'ok', image: '/photos/hol-pot-roast.jpg', imageLabel: 'kept' };
    assert.equal(withoutMissingPicture(fine), fine);
  });
});
