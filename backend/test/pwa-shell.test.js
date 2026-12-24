import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

describe('Cuisine offline shell', () => {
  it('serves a static fallback for failed page navigation and leaves API and assets alone', async () => {
    const handlers = new Map();
    const offline = new Response('Offline');
    const requests = [];
    vm.runInNewContext(fs.readFileSync(new URL('../../public/cuisine-sw.js', import.meta.url), 'utf8'), {
      URL,
      Response,
      fetch: async (request, options) => {
        assert.equal(options.cache, 'no-store');
        requests.push(request.url);
        throw new Error('Offline');
      },
      self: {
        location: { origin: 'https://cuisine.example' },
        addEventListener: (name, handler) => handlers.set(name, handler),
      },
      caches: { open: async () => ({
        match: async key => {
          assert.equal(key, '/offline.html');
          return offline;
        },
      }) },
    });
    const fetchEvent = (path, mode = 'navigate') => {
      let response;
      handlers.get('fetch')({
        request: { method: 'GET', mode, url: 'https://cuisine.example' + path },
        respondWith: promise => { response = promise; },
      });
      return response;
    };
    assert.equal(await fetchEvent('/home'), offline);
    assert.equal(fetchEvent('/api/recipes'), undefined);
    assert.equal(fetchEvent('/static/app.js', 'cors'), undefined);
    assert.deepEqual(requests, ['https://cuisine.example/home']);
  });
});
