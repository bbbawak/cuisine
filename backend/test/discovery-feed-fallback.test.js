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
    let databaseAvailable = false;
    mountDiscovery(app, {
      file: path.join(mkdtempSync(path.join(tmpdir(), 'cuisine-discovery-')), 'recs.json'),
      database: { query: async () => {
        if (!databaseAvailable) throw new Error('relation missing');
        return { rows: [{ doc: { id: 'lentils', title: 'Lentil stew', image: '/lentils.jpg', ingredients: [{ name: 'Lentils' }] } }] };
      }, recipe: async () => null },
      feed: { list: () => [] },
      catalog: [
        { id: 'jollof', title: 'Jollof', image: '/photos/jollof.jpg', source: 'catalog', minutes: 45, ingredients: [{ name: 'Chicken' },{ name: 'Rice' }] },
        { id: 'beans', title: 'Bean stew', image: '/beans.jpg', minutes: 20, ingredients: [{ name: 'Black beans' }] },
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
      assert.deepEqual(body.items.map((item) => item.recipe.id).sort(), ['beans','jollof']);
      assert.equal(body.items[0].reason, 'From the Cuisine catalog');
      assert.equal(body.mode, 'foryou');
      assert.equal(body.personalized, false);
      const get = async (params) => (await fetch(`http://127.0.0.1:${port}/api/discovery/feed?${new URLSearchParams(params)}`)).json();
      for (const params of [{ format: 'reels' }, { mode: 'following' }, { mode: 'live' }]) {
        assert.deepEqual((await get(params)).items, []);
      }
      assert.deepEqual((await get({ mode: 'quick' })).items.map(item => item.recipe.id), ['beans']);
      assert.deepEqual((await get({ foodRules: JSON.stringify({ diets: ['vegan'] }) })).items.map(item => item.recipe.id), ['beans']);
      const pantry = await get({ pantry: JSON.stringify(['Chicken','Rice']), limit: '1', seed: 'pantry' });
      assert.equal(pantry.items[0].recipe.id, 'jollof');
      assert.match(pantry.items[0].reason, /chicken and rice/);
      const next = await get({ pantry: JSON.stringify(['Chicken','Rice']), seed: 'pantry', cursor: pantry.nextCursor });
      assert.deepEqual(next.items.map(item => item.recipe.id), ['beans']);
      databaseAvailable = true;
      const normal = await get({ pantry: JSON.stringify(['Black beans']), foodRules: JSON.stringify({ diets: ['vegan'] }), seed: 'pantry' });
      assert.deepEqual(normal.items.map(item => item.recipe.id), ['beans', 'lentils']);
      assert.match(normal.items[0].reason, /black beans/);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });
});
