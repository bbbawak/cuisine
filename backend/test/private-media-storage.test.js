import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { privateMediaSettings, createPrivateMediaStorage, privateMediaRead } from '../private-media-storage.js';

const ref = 'ebvxalfksspuclrfstmh';
const stageUrl = `postgres://postgres@db.${ref}.supabase.co/postgres`;
const staging = { DATABASE_URL: stageUrl, CUISINE_STAGING: '1', CUISINE_PRIVATE_MEDIA_BUCKET: 'private-clips', CUISINE_MEDIA_STORAGE_SECRET: 'sb_secret_test' };
const fixture = 'my-test-clip.mp4';
const metadata = (isPublic = false) => Response.json({ id: 'private-clips', public: isPublic });

describe('private Community media gateway', () => {
  it('is off by default and derives its pinned project from the database', () => {
    assert.equal(privateMediaSettings({}), null);
    assert.equal(privateMediaSettings({ ...staging, CUISINE_PRIVATE_MEDIA_BUCKET: 'recipe-photos' }), null);
    assert.equal(privateMediaSettings({ ...staging, DATABASE_URL: 'postgres://localhost/postgres' }), null);
    assert.equal(privateMediaSettings(staging).origin, `https://${ref}.supabase.co`);
  });
  it('checks privacy before fetching and refuses public buckets', async () => {
    const called = [];
    const s = createPrivateMediaStorage({ settings: privateMediaSettings(staging), fetcher: async (url) => { called.push(url); return metadata(true); } });
    await assert.rejects(s.read(fixture, { method: 'GET' }), /not verified/);
    assert.equal(called.length, 1);
    assert.match(called[0], /\/storage\/v1\/bucket\/private-clips$/);
  });
  it('forwards only the authorized single byte range to a private endpoint', async () => {
    const called = [];
    const s = createPrivateMediaStorage({ settings: privateMediaSettings(staging), fetcher: async (url, opt) => {
      called.push([url, opt]);
      return called.length === 1 ? metadata() : new Response('part', { status: 206, headers: { 'content-range': 'bytes 0-3/10' } });
    } });
    await s.read(fixture, { method: 'GET', range: 'bytes=0-3' });
    await s.read(fixture, { method: 'HEAD' });
    assert.equal(called.length, 3, 'cached privacy check');
    assert.match(called[1][0], /\/object\/authenticated\/private-clips\/my-test-clip\.mp4$/);
    assert.equal(called[1][1].headers.Range, 'bytes=0-3');
    assert.equal(called[1][1].redirect, 'error');
    assert.equal(called[1][1].headers.apikey, 'sb_secret_test');
    assert.equal(called[1][1].headers.Authorization, undefined);
  });
  it('keeps the unconfigured app working and rejects unsupported paths or multiple ranges', async () => {
    let next = 0, calls = 0, status = 200;
    const res = { set() {}, status(n) { status=n; return this; }, json() {}, end() {} };
    await privateMediaRead(null)({ method: 'GET' }, res, () => { next++; });
    assert.equal(next, 1);
    const handler = privateMediaRead({ async read() { calls++; } });
    await handler({ method: 'GET', path: '/nested/my-test-clip.mp4', get: () => undefined }, res);
    assert.equal(status, 404);
    await handler({ method: 'GET', path: '/' + fixture, get: () => 'bytes=0-1,3-4' }, res);
    assert.equal(status, 416);
    assert.equal(calls, 0);
  });
  it('streams partial bytes only after authorization and keeps the upstream URL private', async () => {
    const fetched = [];
    const handler = privateMediaRead({ async read(key, options) {
      fetched.push({ key, ...options });
      return new Response(Buffer.from('part'), {
        status: 206,
        headers: { 'content-range': 'bytes 0-3/10', 'content-length': '4', location: 'https://storage.invalid/internal' },
      });
    } });
    const server = createServer((req, res) => {
      if (req.headers['x-test-account'] !== 'owner') { res.writeHead(404); return res.end(); }
      req.path = req.url;
      req.get = (key) => req.headers[key];
      res.set = (key, value) => { res.setHeader(key, value); return res; };
      res.status = (value) => { res.statusCode = value; return res; };
      res.json = (value) => res.end(JSON.stringify(value));
      void handler(req, res, () => res.end());
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const url = 'http://127.0.0.1:' + server.address().port + '/' + fixture;
    try {
      const privateResult = await fetch(url, { headers: { 'x-test-account': 'viewer', range: 'bytes=0-3' } });
      assert.equal(privateResult.status, 404);
      assert.equal(fetched.length, 0);
      const allowed = await fetch(url, { headers: { 'x-test-account': 'owner', range: 'bytes=0-3' } });
      assert.equal(allowed.status, 206);
      assert.equal(allowed.headers.get('content-range'), 'bytes 0-3/10');
      assert.equal(allowed.headers.get('cache-control'), 'private, no-store');
      assert.equal(allowed.headers.get('location'), null);
      assert.equal(await allowed.text(), 'part');
      assert.deepEqual(fetched, [{ key: fixture, method: 'GET', range: 'bytes=0-3' }]);
    } finally {
      server.closeAllConnections();
      await new Promise(resolve => server.close(resolve));
    }
  });
});
