const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

async function main() {
  const handlers = new Map();
  const removed = [];
  const stored = [];
  let claimed = false;
  let skipped = false;
  const fetched = [];
  let online = true;
  const cache = {
    add: async request => stored.push({ path: request.url, cache: request.cache }),
    match: async path => path === '/offline.html' ? 'offline page' : undefined,
  };
  vm.runInNewContext(fs.readFileSync(require.resolve('../public/cuisine-sw.js'), 'utf8'), {
    URL,
    Response,
    Request: class { constructor(url, options) { this.url = url; this.cache = options.cache; } },
    fetch: async (request, options) => {
      fetched.push({ url: request.url, cache: options?.cache });
      if (!online) throw new Error('offline');
      return 'fresh response';
    },
    self: {
      location: { origin: 'https://cuisine.test' },
      addEventListener: (event, callback) => handlers.set(event, callback),
      clients: { claim: async () => { claimed = true; } },
      skipWaiting: async () => { skipped = true; },
    },
    caches: {
      open: async () => cache,
      keys: async () => ['cuisine-offline-old', 'cuisine-offline-__RELEASE__', 'unrelated-cache'],
      delete: async key => removed.push(key),
    },
  });
  const dispatch = (event, details = {}) => {
    let result;
    const capture = promise => { result = promise; };
    handlers.get(event)({ ...details, waitUntil: capture, respondWith: capture });
    return result;
  };
  await dispatch('install');
  assert.deepEqual(stored, [{ path: '/offline.html', cache: 'reload' }]);
  assert.equal(skipped, false);
  assert.equal(handlers.has('message'), false, 'Legacy clients cannot force an active-session update');
  assert.equal(skipped, false);
  await dispatch('activate');
  assert.deepEqual(removed, ['cuisine-offline-old']);
  assert.equal(claimed, true);

  const navigate = (path, method = 'GET') => dispatch('fetch', { request: {
    method, mode: 'navigate', url: new URL(path, 'https://cuisine.test').href,
  } });
  assert.equal(await navigate('/home'), 'fresh response');
  online = false;
  assert.equal(await navigate('/cook/caprese'), 'offline page');
  assert.equal(navigate('/api/groceries'), undefined);
  assert.equal(navigate('/sign-in', 'POST'), undefined);
  assert.equal(navigate('https://retailer.test/cart'), undefined);
  assert.deepEqual(fetched.map(x => x.cache), ['no-store', 'no-store']);
  console.log('PASS passive update, offline-only cache cleanup, no-store navigation and private request exclusions');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
