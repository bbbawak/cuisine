import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createLibrary } from '../images.js';
import { makeRecipePicture } from '../recipe-picture.js';

const env = { SUPABASE_URL: 'https://demo.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'service-key' };
const recipe = { id: 'domoda', title: 'Domoda', cuisine: 'Gambian', ingredients: [{ name: 'peanut butter', amount: '120', unit: 'g' }], steps: ['Simmer the sauce.'] };
const plate = 'https://demo.supabase.co/storage/v1/object/public/recipe-photos/recipes/domoda.webp';

function deps(over = {}) {
  const saved = { ...process.env };
  Object.assign(process.env, env);
  const library = createLibrary();
  return {
    saved,
    library,
    commons: async () => null,
    allowModel: true,
    reserve: () => ({ ok: true }),
    settle() { this.settled = (this.settled || 0) + 1; },
    release() { this.released = (this.released || 0) + 1; },
    render: async () => ({ bytes: Buffer.from('picture'), model: 'gpt-image-1-mini', ext: 'webp', usage: { output_tokens: 10, input_tokens: 2 } }),
    save: async () => plate,
    ...over,
  };
}

describe('recipe picture', () => {
  it('keeps a licensed photograph and does not call the image model', async () => {
    let rendered = 0;
    const bag = deps({
      commons: async () => ({ image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a.jpg', imageCredit: 'Photo: Ada · CC BY-SA 4.0 · Wikimedia Commons', imageLabel: 'Domoda. Wikimedia Commons photograph of this dish, not a photograph of this exact preparation.' }),
      render: async () => { rendered += 1; },
    });
    try {
      const picture = await makeRecipePicture(recipe, bag);
      assert.equal(rendered, 0);
      assert.equal(picture.imageSource, 'photograph');
      assert.match(picture.image, /^https:\/\/upload\.wikimedia\.org\//);
    } finally {
      Object.assign(process.env, bag.saved);
    }
  });

  it('draws one labeled plate from the recipe when no photograph exists', async () => {
    const bag = deps();
    try {
      const first = makeRecipePicture(recipe, bag);
      const second = makeRecipePicture(recipe, bag);
      const [a, b] = await Promise.all([first, second]);
      assert.equal(a.image, plate);
      assert.equal(b.image, plate);
      assert.equal(a.imageSource, 'generated');
      assert.equal(a.imageLabel, 'AI-generated image. Not a photograph of this dish.');
      assert.equal(bag.settled, 1);
      assert.equal(bag.library.attach(recipe).url, plate);
    } finally {
      Object.assign(process.env, bag.saved);
    }
  });

  it('does not draw when the budget is closed or the model is off', async () => {
    let rendered = 0;
    const closedBag = deps({ reserve: () => ({ ok: false }), render: async () => { rendered += 1; } });
    const offBag = deps({ allowModel: false, render: async () => { rendered += 1; } });
    try {
      const closed = await makeRecipePicture({ ...recipe, id: 'closed' }, closedBag);
      const off = await makeRecipePicture({ ...recipe, id: 'off' }, offBag);
      assert.equal(rendered, 0);
      assert.equal(closed.image, '');
      assert.equal(off.image, '');
    } finally {
      Object.assign(process.env, closedBag.saved);
    }
  });

  it('releases the budget when the image service fails before a charge is settled', async () => {
    const bag = deps({ render: async () => { throw new Error('gpt-image-1-mini: 502 unavailable'); } });
    try {
      await assert.rejects(makeRecipePicture({ ...recipe, id: 'fail' }, bag), /unavailable/);
      assert.equal(bag.released, 1);
      assert.equal(bag.settled, undefined);
    } finally {
      Object.assign(process.env, bag.saved);
    }
  });
});
