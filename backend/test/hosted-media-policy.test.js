import assert from 'node:assert/strict';
import { blockEphemeralMediaWrite as blocked } from '../hosted-media-policy.js';

describe('hosted media preservation', () => {
  const hostedWrite = { serverless: true, method: 'POST' };
  it('cannot accept media generated or saved only to function-local storage', () => {
    for (const path of ['videos','photo-clips','audio','narration','jobs','compositions']) {
      assert.equal(blocked({ ...hostedWrite, path: '/api/media/' + path }), true);
    }
  });
  it('does not publish a previously uploaded ephemeral video while hosted', () => {
    assert.equal(blocked({ ...hostedWrite, path: '/API/feed/', body: { video: { url: '/api/media/videos/sample.mp4' } } }), true);
  });
  it('preserves normal persistent-host editing, recipe posts, and existing read paths', () => {
    assert.equal(blocked({ ...hostedWrite, serverless: false, path: '/api/media/videos' }), false);
    assert.equal(blocked({ ...hostedWrite, path: '/api/feed', body: { recipeId: 'sample' } }), false);
    assert.equal(blocked({ ...hostedWrite, method: 'GET', path: '/api/media/videos' }), false);
  });
});
