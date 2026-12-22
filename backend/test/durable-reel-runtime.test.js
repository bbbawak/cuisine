import assert from 'node:assert/strict';
import {durableReelDatabaseConfig,mountConfiguredDurableReels,runConfiguredDurableReelOnce} from '../durable-reel-runtime.js';
const proj='ebvxalfksspuclrfstmh',main='postgresql://postgres:fixture@db.'+proj+'.supabase.co/postgres';
const env={DATABASE_URL:main,CUISINE_STAGING:'1',CUISINE_DURABLE_REELS_ENABLED:'1',
 CUISINE_DURABLE_REEL_APP_DATABASE_URL:'postgresql://chloe_reel_app:fixture@db.'+proj+'.supabase.co/postgres',
 CUISINE_DURABLE_REEL_WORKER_DATABASE_URL:'postgresql://chloe_reel_worker:fixture@db.'+proj+'.supabase.co/postgres',
 CUISINE_DURABLE_REEL_TLS_CA_PATH:'/fixture/ca.pem',CUISINE_DURABLE_REEL_STORAGE:'1',
 CUISINE_DURABLE_REEL_STORAGE_SECRET:'sb_secret_fixture',CUISINE_DURABLE_REEL_BUCKET:'chloe-reels-staging-fixture1',
 CUISINE_VIDEO_FFMPEG:'/fixture/bin/ffmpeg',CUISINE_VIDEO_FFPROBE:'/fixture/bin/ffprobe'};
describe('Durable reel runtime guard',()=>{
 it('does not mount absent dedicated configuration or use main app DB',()=>{
  const denied={...env,CUISINE_DURABLE_REEL_APP_DATABASE_URL:main};
  assert.equal(durableReelDatabaseConfig(denied,'app'),null);
  assert.equal(durableReelDatabaseConfig({...env,CUISINE_STAGING:'0'},'app'),null);
  assert.equal(durableReelDatabaseConfig({...env,CUISINE_DURABLE_REEL_APP_DATABASE_URL:env.CUISINE_DURABLE_REEL_APP_DATABASE_URL+'?sslmode=disable'},'app'),null);
  assert.equal(durableReelDatabaseConfig(env,'app').role,'chloe_reel_app');
  assert.equal(mountConfiguredDurableReels({get(){throw Error('unexpected mount');}},{env:denied}),false);
 });
 it('only initializes separate worker outside serverless after explicit request; closes after job finishes',async()=>{
  let calls=0,closed=false;
  const open=async config=>{calls++;assert.equal(config.role,'chloe_reel_worker');return {db:{async query(sql){
    assert.equal(closed,false);if(sql.includes('with candidate'))return {rows:[]};return {rows:[],rowCount:0};
  }},close:async()=>{closed=true;}}};
  assert.deepEqual(await runConfiguredDurableReelOnce({env,open}),{status:'disabled'});
  assert.deepEqual(await runConfiguredDurableReelOnce({env:{...env,VERCEL:'1'},open,explicit:true}),{status:'disabled'});
  assert.equal(calls,0);
  assert.deepEqual(await runConfiguredDurableReelOnce({env,open,explicit:true}),{status:'idle'});
  assert.equal(calls,1);assert.equal(closed,true);
 });
});
