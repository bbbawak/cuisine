import assert from 'node:assert/strict';
import { isStoredPhoto, photoName, storageSettings, uploadPhoto } from '../photo-storage.js';
import { createLibrary } from '../images.js';

const env = { SUPABASE_URL: 'https://demo.supabase.co/', SUPABASE_SERVICE_ROLE_KEY: 'service-key' };

describe('recipe photo storage', () => {
  it('stays off until the server has a Supabase address and service key', () => {
    assert.equal(storageSettings({}), null);
    assert.equal(storageSettings({ SUPABASE_URL: 'http://demo.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'k' }), null);
    assert.equal(storageSettings(env).publicBase, 'https://demo.supabase.co/storage/v1/object/public/recipe-photos/');
  });
  it('trusts only pictures in its own bucket', () => {
    const settings = storageSettings(env);
    assert(isStoredPhoto('https://demo.supabase.co/storage/v1/object/public/recipe-photos/recipes/soup-1.webp', settings));
    assert(!isStoredPhoto('https://other.supabase.co/storage/v1/object/public/recipe-photos/recipes/soup-1.webp', settings));
    assert(!isStoredPhoto('https://demo.supabase.co/storage/v1/object/public/recipe-photos/../secret.webp', settings));
    assert(!isStoredPhoto('https://demo.supabase.co/storage/v1/object/public/recipe-photos/x.webp', null));
  });
  it('names files safely and uploads with the service key', async () => {
    assert.match(photoName('Butternut Squash/Soup', 'webp'), /^recipes\/butternut-squash-soup-[a-z0-9]+\.webp$/);
    assert.throws(() => photoName('soup', 'gif'));
    let sent;
    const url = await uploadPhoto(Buffer.from('picture'), 'soup', 'webp', { settings: storageSettings(env), fetcher: async (address, init) => { sent = { address, init }; return { ok: true }; } });
    assert.match(sent.address, /^https:\/\/demo\.supabase\.co\/storage\/v1\/object\/recipe-photos\/recipes\/soup-/);
    assert.equal(sent.init.headers.Authorization, 'Bearer service-key');
    assert.equal(sent.init.headers['Content-Type'], 'image/webp');
    assert(url.startsWith('https://demo.supabase.co/storage/v1/object/public/recipe-photos/recipes/soup-'));
    await assert.rejects(uploadPhoto(Buffer.from('x'), 'soup', 'webp', { settings: storageSettings(env), fetcher: async () => ({ ok: false, status: 403, text: async () => 'denied' }) }), /refused the picture \(403\)/);
    await assert.rejects(uploadPhoto(Buffer.from('x'), 'soup', 'webp', { settings: null }), /not connected/);
  });
  it('shows a stored picture as AI-generated once it is attached', () => {
    const saved = { ...process.env };
    Object.assign(process.env, env);
    try {
      const library = createLibrary();
      const recipe = { id: 'soup', title: 'Soup', cuisine: '', ingredients: [{ name: 'squash' }], steps: ['Simmer the squash.'] };
      const first = library.attach(recipe);
      assert.equal(first.url, '');
      const url = 'https://demo.supabase.co/storage/v1/object/public/recipe-photos/recipes/soup-1.webp';
      assert(library.acceptGenerated(first.id, url, 'gpt-image-1-mini'));
      const shown = library.attach(recipe);
      assert.equal(shown.url, url);
      assert.match(shown.label, /AI-generated image/);
      assert.equal(library.acceptGenerated(first.id, 'https://evil.example/x.webp', 'm'), null);
    } finally {
      for (const key of Object.keys(env)) if (saved[key] === undefined) delete process.env[key]; else process.env[key] = saved[key];
    }
  });
});
