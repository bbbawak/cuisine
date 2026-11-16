import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import express from 'express';
import { mountDiscovery } from '../discovery-routes.js';

// A database failure used to become a 503. The catch referred to `mode`, which was declared inside the try,
// so the fallback itself threw and the error handler replaced the catalog with "temporarily unavailable".
describe('discovery feed fallback', () => {
  it('returns catalog recipes when the database query fails', async () => {
    const app = express();
    mountDiscovery(app, {
      file: path.join(mkdtempSync(path.join(tmpdir(), 'cuisine-discovery-')), 'recs.json'),
      database: { query: async () => { throw new Error('relation missing'); }, recipe: async () => null },
      feed: { list: () => [] },
      catalog: [
        { id: 'jollof', title: 'Jollof', image: '/photos/jollof.jpg', source: 'catalog' },
        { id: 'archive', title: 'Old', image: '/photos/old.jpg', source: 'historical' },
        { id: 'blank', title: 'No photo', image: '', source: 'catalog' },
      ],
      studioStore: { follows: [], profiles: [] },
      listSessions: () => [],
      searchProfiles: () => [],
      withFollow: (post) => post,
    });
    const server = await new Promise((resolve) => { const listening = app.listen(0, () => resolve(listening)); });
    try {
      const { port } = server.address();
      const response = await fetch(`http://127.0.0.1:${port}/api/discovery/feed`);
      const body = await response.json();
      assert.equal(response.status, 200);
      assert.deepEqual(body.items.map((item) => item.recipe.id), ['jollof']);
      assert.equal(body.items[0].reason, 'From the Cuisine catalog');
      assert.equal(body.mode, 'foryou');
      assert.equal(body.personalized, false);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });
});
