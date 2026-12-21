import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { createDirectVideoUploads, supabaseDirectVideoStorage, UPLOAD_TICKET_TTL_MS, DIRECT_VIDEO_BYTES } from '../private-video-upload.js';
import { createPrivateVideoLedger, privateVideoLedgerSchema } from '../private-video-ledger.js';

const origin = 'https://ebvxalfksspuclrfstmh.supabase.co';
const bucket = 'private-videos';
const settings = { origin, bucket, secret: 'sb_secret_fake' };
const order = [];
const hosted = (overrides = {}) => supabaseDirectVideoStorage({
  settings,
  fetcher: async (url, init) => {
    order.push({ url, init });
    if (url.endsWith('/bucket/' + bucket)) {
      return Response.json({ id: bucket, public: false, file_size_limit: DIRECT_VIDEO_BYTES,
        allowed_mime_types: ['video/mp4'], ...overrides.bucket });
    }
    if (init.method === 'POST') {
      return Response.json({ url: overrides.signed ??
        url.replace(origin + '/storage/v1', '') + '?token=fake-signed-value' });
    }
    if (init.method === 'HEAD') {
      return new Response(null, { status: overrides.status || 200,
        headers: { 'content-length': '17', 'content-type': 'video/mp4', etag: '"immutable-version"', ...overrides.headers } });
    }
    throw Error('Unexpected fake request');
  },
});

describe('private direct video upload tickets and durable handoff', function() {
  this.timeout(12000);
  let db, ledger, api, tick, seq, next;
  before(async () => { db = new PGlite(); await db.exec(privateVideoLedgerSchema); });
  after(async () => { await db.close(); });
  beforeEach(async () => {
    tick = 10000000;
    seq = 0;
    next = () => (seq++).toString(16).padStart(32,'0');
    ledger = createPrivateVideoLedger(db, { now: () => tick });
    api = createDirectVideoUploads({ ledger, storage: hosted(), now: () => tick, createId: next });
    order.length = 0;
    await db.exec('truncate cuisine_runtime.private_video_upload, cuisine_runtime.private_video_upload_owner');
  });

  it('uses a server-generated key, no overwrite, and a short app ticket', async () => {
    const result = await api.issue({ id:'owner' }, { bytes: 17, type:'video/mp4', path:'ignore-client-path' });
    assert.equal(result.expiresAt, tick + UPLOAD_TICKET_TTL_MS);
    assert.equal(result.method, 'PUT');
    assert.equal(Object.hasOwn(result, 'ownerId'),false);
    assert.equal(new URL(result.uploadUrl).pathname, `/storage/v1/object/upload/sign/${bucket}/raw-${result.id}.mp4`);
    assert.equal(order[1].init.headers['x-upsert'], 'false');
    assert.equal(order[1].init.headers.apikey, 'sb_secret_fake');
    assert.equal(order[1].init.headers.Authorization, undefined);
  });
  it('requires a valid authenticated ticket and checks file format declaration and size before any provider access', async () => {
    await assert.rejects(api.issue(null, { bytes:17,type:'video/mp4' }), { status:401 });
    await assert.rejects(api.issue({ id:'owner' }, { bytes:17,type:'constructor' }), { status:400 });
    await assert.rejects(api.issue({ id:'owner' }, { bytes:DIRECT_VIDEO_BYTES+1,type:'video/mp4' }), { status:400 });
    assert.equal(order.length, 0);
  });
  it('never signs a public or uncapped bucket or trusts a provider URL outside the exact target path', async () => {
    for (const overrides of [{bucket:{public:true}}, {bucket:{file_size_limit:null}}, {signed:'https://elsewhere.invalid/object?token=ignored'}]) {
      const unsafe = createDirectVideoUploads({ ledger, storage:hosted(overrides), now:()=>tick, createId:next });
      await assert.rejects(unsafe.issue({id:'owner'}, {bytes:17,type:'video/mp4'}), {status:503});
    }
    const rows = await db.query('select status from cuisine_runtime.private_video_upload');
    assert.deepEqual(rows.rows.map(x=>x.status), ['canceled','canceled','canceled']);
  });
  it('never inspects an object for another owner or an expired ticket', async () => {
    const r = await api.issue({ id:'owner' }, { bytes:17, type:'video/mp4' });
    order.length = 0;
    await assert.rejects(api.complete({ id:'other' }, r.id), { status:404 });
    tick = r.expiresAt;
    await assert.rejects(api.complete({ id:'owner' }, r.id), { status:404 });
    assert.equal(order.length, 0);
  });
  it('rejects missing or size, MIME, or version mismatched objects without handing them to the worker', async () => {
    const r = await api.issue({id:'owner'}, {bytes:17,type:'video/mp4'});
    for(const overrides of [{status:404}, {headers:{'content-length':'18'}}, {headers:{'content-type':'video/webm'}}, {headers:{etag:''}}]){
      const mismatch = createDirectVideoUploads({ledger,storage:hosted(overrides),now:()=>tick});
      await assert.rejects(mismatch.complete({id:'owner'}, r.id), {status:409});
    }
    assert.equal((await ledger.findOwned({id:r.id,ownerId:'owner'})).status,'pending');
  });
  it('queues exactly once under concurrent completion and persists across adapter restarts', async () => {
    const r = await api.issue({ id:'owner' }, { bytes:17, type:'video/mp4' });
    const another = createDirectVideoUploads({ ledger:createPrivateVideoLedger(db,{now:()=>tick}), storage:hosted(), now:()=>tick });
    const result = await Promise.all([api.complete({id:'owner'}, r.id), another.complete({id:'owner'}, r.id)]);
    assert.deepEqual(result, [{id:r.id,status:'queued'}, {id:r.id,status:'queued'}]);
    const {rows} = await db.query("select object_version, status from cuisine_runtime.private_video_upload where status='queued'");
    assert.deepEqual(rows,[{object_version:'"immutable-version"',status:'queued'}]);
    order.length=0;
    assert.deepEqual(await another.complete({id:'owner'},r.id), {id:r.id,status:'queued'});
    assert.equal(order.length,0,'job lookup should not call the provider again');
  });
  it('caps available tickets per owner while allowing independent owners', async () => {
    for (let i=0; i<4; i++) await api.issue({id:'one'}, {bytes:17,type:'video/mp4'});
    await assert.rejects(api.issue({id:'one'}, {bytes:17,type:'video/mp4'}), {status:429});
    assert.ok((await api.issue({id:'two'}, {bytes:17,type:'video/mp4'})).id);
  });
});
