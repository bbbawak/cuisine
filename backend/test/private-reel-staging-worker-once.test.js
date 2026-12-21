import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { workerConfig,runRehearsalWorkerOnce,probeRehearsalWorkerConnection,safeWorkerDiagnostic } from '../private-reel-staging-worker-once.js';
import { createSupabasePrivateVideoWorkerStorage } from '../private-reel-staging-supabase.js';
const ref='ebvxalfksspuclrfstmh', role='cuisine_reel_worker_abcdef123456';
const env={CUISINE_STAGING:'1',VERCEL_ENV:'preview',CUISINE_STAGING_REEL_WORKER_ENABLED:'1',CUISINE_STAGING_REEL_PLAYBACK_ENABLED:'1',
  CUISINE_STAGING_VIDEO_ENABLED:'1',CUISINE_STAGING_VIDEO_ACCOUNTS:'creator,viewer',CUISINE_PRIVATE_MEDIA_BUCKET:'chloe-stage-clip-123456abcdef',
  CUISINE_MEDIA_STORAGE_SECRET:'sb_secret_fixture',CUISINE_REEL_WORKER_DATABASE_URL:'postgres://'+role+':fixture@db.'+ref+'.supabase.co/postgres',
  CUISINE_REEL_WORKER_ROLE:role,CUISINE_REEL_WORKER_CA_FILE:'/tmp/fake.pem',CUISINE_VIDEO_FFMPEG:'/fixture/ffmpeg',CUISINE_VIDEO_FFPROBE:'/fixture/ffprobe'};
describe('staging one-shot reel runner',()=>{
  it('refuses production, cloud background, wrong role, or disabled gates before opening any transport',async()=>{
    let opened=0;const open=()=>{opened++;};
    for(const change of [{VERCEL_ENV:'production'},{VERCEL:'1'},{AWS_LAMBDA_FUNCTION_NAME:'some-app'},
      {CUISINE_REEL_WORKER_ROLE:'postgres'},{CUISINE_PRIVATE_MEDIA_BUCKET:'recipe-photos'},{CUISINE_STAGING_REEL_WORKER_ENABLED:'0'},
      {CUISINE_REEL_WORKER_DATABASE_URL:env.CUISINE_REEL_WORKER_DATABASE_URL.replace(ref,'krmxdqohgonudtllgzfm')}]) {
      assert.deepEqual(await runRehearsalWorkerOnce({env:{...env,...change},ownerId:'creator',explicit:true,open}),{status:'disabled'});
    }
    assert.equal(opened,0);
    assert.equal(createSupabasePrivateVideoWorkerStorage({env:{...env,DATABASE_URL:env.CUISINE_REEL_WORKER_DATABASE_URL,VERCEL_ENV:'production'}}),null);
  });
  it('pins a project-qualified pooler session and rejects 6543 and opportunistic TLS',()=>{
    const host='aws-0-us-east-1.pooler.supabase.com';
    const pooled={...env,CUISINE_REEL_WORKER_POOLER_HOST:host,
      CUISINE_REEL_WORKER_DATABASE_URL:'postgres://'+role+'.'+ref+':fixture@'+host+':5432/postgres'};
    assert.ok(workerConfig(pooled,'creator'));
    for(const transform of [s=>s.replace(':5432',':6543'),s=>s+'?sslmode=disable',s=>s.replace('.'+ref,'')]){
      assert.equal(workerConfig({...pooled,CUISINE_REEL_WORKER_DATABASE_URL:transform(pooled.CUISINE_REEL_WORKER_DATABASE_URL)},'creator'),null);
    }
  });
  it('runs once with an exact synthetic owner and closes the DB even if processing fails',async()=>{
    let opened=0,closed=0,attempted=0;
    const options={env,ownerId:'creator',explicit:true,open:async config=>{
      opened++;assert.equal(config.role,role);return {db:{},close:async()=>closed++};
    },storageFactory:({env})=>{assert.equal(env.DATABASE_URL,env.CUISINE_REEL_WORKER_DATABASE_URL);return {};},
    process:async({ownerId})=>{attempted++;assert.equal(ownerId,'creator');throw Error('fixture failure');}};
    await assert.rejects(runRehearsalWorkerOnce(options),{phase:'job-claim'});
    assert.deepEqual([opened,closed,attempted],[1,1,1]);
    assert.deepEqual(await runRehearsalWorkerOnce({...options,ownerId:'unknown'}),{status:'disabled'});
  });
  it('logs only phase and allowlisted SQLSTATE/transport categories even when exceptions contain secrets',async()=>{
    const params={env,ownerId:'creator',explicit:true,storageFactory:()=>({})};
    for(const [code,expected] of [['28P01',{sqlstate:'28P01'}],['ETIMEDOUT',{transport:'ETIMEDOUT'}],['secret-code',{}]]){
      await assert.rejects(runRehearsalWorkerOnce({...params,open:async()=>{throw Object.assign(new Error('secret endpoint and token'),{code});}}),error=>{
        assert.deepEqual(safeWorkerDiagnostic(error),{status:'failed',phase:'db-connect',...expected});
        assert.equal(error.message,'Staging reel worker check failed.');
        return true;
      });
    }
    assert.deepEqual(safeWorkerDiagnostic({phase:'unsafe freeform',code:'11111',message:'do not print'},'another secret'),
      {status:'failed',phase:'configuration'});
  });

  it('connection-only probe closes without querying a job or requiring a storage transport',async()=>{
    let opened=0,closed=0;
    const open=async()=>{opened++;return {db:{query(){throw Error('would claim');}},close:async()=>closed++};};
    assert.deepEqual(await probeRehearsalWorkerConnection({env,ownerId:'creator',open}),{status:'disabled'});
    assert.deepEqual(await probeRehearsalWorkerConnection({env,ownerId:'creator',open,explicit:true}),{status:'acl-ready'});
    assert.deepEqual([opened,closed],[1,1]);
  });

  it('actual one-shot CLI reads the default process environment without shadowing it',()=>{
    const script=fileURLToPath(new URL('../private-reel-staging-worker-once.js',import.meta.url));
    const child=spawnSync(process.execPath,[script,'--run-one-staging-reel'],{
      env:{VERCEL_ENV:'production'},encoding:'utf8',timeout:5000});
    assert.equal(child.status,1);assert.equal(child.stderr,'');
    assert.deepEqual(JSON.parse(child.stdout),{status:'disabled',phase:'configuration'});
  });

});
