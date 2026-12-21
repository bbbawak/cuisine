import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { privateVideoWorkerConfig } from './private-video-staging.js';
import { createSupabasePrivateVideoWorkerStorage } from './private-video-supabase-port.js';
import { createPrivateVideoWorkerQueue,createPrivateVideoProcessor } from './private-video-processor.js';
import { createPrivateVideoFfmpeg } from './private-video-ffmpeg.js';

async function connect(config) {
  const {default:pg}=await import('pg');
  const ca=readFileSync(new URL('./supabase-ca.pem',import.meta.url));
  const pool=new pg.Pool({connectionString:config.database,ssl:{ca,rejectUnauthorized:true},
    max:1,connectionTimeoutMillis:7000,idleTimeoutMillis:3000,statement_timeout:8000,
    query_timeout:9000,application_name:'chloe-private-video-staging-worker',options:'-c search_path=cuisine_runtime,public'});
  const db={
    query:(query,params)=>pool.query(query,params),
    async transaction(operation){
      const client=await pool.connect();
      try{
        await client.query('begin');
        const result=await operation({query:(query,params)=>client.query(query,params)});
        await client.query('commit');return result;
      }catch(error){await client.query('rollback').catch(()=>{});throw error;}
      finally{client.release();}
    },
  };
  try{
    const {rows:[role]}=await db.query(`select current_user as name, rolsuper, rolbypassrls, rolcreaterole, rolcreatedb,
      has_schema_privilege(current_user,'cuisine_runtime','CREATE') as can_create,
      has_table_privilege(current_user,to_regclass('cuisine_runtime.private_video_upload'),'SELECT')
        and has_table_privilege(current_user,to_regclass('cuisine_runtime.private_video_upload'),'UPDATE') as ledger_ready,
      has_table_privilege(current_user,to_regclass('cuisine_runtime.cuisine_media_uploads'),'INSERT') as media_ready
      from pg_roles where rolname=current_user`);
    if(!role||role.name!==config.role||role.rolsuper||role.rolbypassrls||role.rolcreaterole||role.rolcreatedb||role.can_create||
      !role.ledger_ready||!role.media_ready)throw Error('The staging media role or schema is not ready.');
    return {db,close:()=>pool.end()};
  }catch(error){await pool.end().catch(()=>{});throw error;}
}

export async function runPrivateVideoStagingOnce({
  env=process.env,explicit=false,open=connect,storageFactory=createSupabasePrivateVideoWorkerStorage,processorFactory=createPrivateVideoFfmpeg,
}={}) {
  const config=explicit&&privateVideoWorkerConfig(env);
  if(!config)return {status:'disabled'};
  const storage=storageFactory({env:{...env,DATABASE_URL:config.database}});
  const processor=storage&&processorFactory({storage,ffmpeg:config.ffmpeg,ffprobe:config.ffprobe});
  if(!processor)return {status:'unavailable'};
  const execution=await open(config);
  try{
    const queue=createPrivateVideoWorkerQueue(execution.db,{owners:config.owners});
    const worker=createPrivateVideoProcessor({queue,storage,processor});
    return await worker.once();
  }finally{await execution.close();}
}

// No timer, service, or auto-migration. Invocation handles at most one job and
// must be a deliberate command on a persistent staging-only worker host.
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  runPrivateVideoStagingOnce({explicit:process.argv.slice(2).join(' ')==='--run-once'}).then(result=>{
    console.log(JSON.stringify(result));
    if(result.status==='disabled'||result.status==='unavailable'||result.status==='failed')process.exitCode=1;
  }).catch(()=>{
    console.error(JSON.stringify({status:'failed',reason:'staging-worker-unavailable'}));
    process.exitCode=1;
  });
}
