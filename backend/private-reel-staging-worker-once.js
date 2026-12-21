import { readFileSync,realpathSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { privateVideoStagingConfig } from './private-reel-staging-config.js';
import { createSupabasePrivateVideoWorkerStorage } from './private-reel-staging-supabase.js';
import { processOneStagingReel } from './private-reel-staging-worker.js';

const ref='ebvxalfksspuclrfstmh';
const phases=new Set(['configuration','storage-init','tls-file','db-connect','acl-preflight','job-claim','close']);
const sqlstates=new Set(['08001','08004','08006','0A000','22023','28000','28P01','3D000','3F000','42501','42601','42703','42P01','53300','55P03','57014','57P01']);
const transportCodes=new Set(['ENOTFOUND','EAI_AGAIN','ECONNREFUSED','ECONNRESET','ETIMEDOUT','CERT_HAS_EXPIRED',
  'DEPTH_ZERO_SELF_SIGNED_CERT','SELF_SIGNED_CERT_IN_CHAIN','UNABLE_TO_VERIFY_LEAF_SIGNATURE','ERR_TLS_CERT_ALTNAME_INVALID']);
const statuses=new Set(['disabled','idle','ready','lease-lost','queued','failed','acl-ready']);
function tagged(error,phase){
  return Object.assign(new Error('Staging reel worker check failed.'),{
    phase:phases.has(error?.phase)?error.phase:phase,
    sqlstate:sqlstates.has(error?.sqlstate)?error.sqlstate:sqlstates.has(error?.code)?error.code:undefined,
    transport:transportCodes.has(error?.transport)?error.transport:transportCodes.has(error?.code)?error.code:undefined,
  });
}
export function safeWorkerDiagnostic(error,fallback='configuration'){
  const wrapped=tagged(error,phases.has(fallback)?fallback:'configuration');
  return {status:'failed',phase:wrapped.phase,...(wrapped.sqlstate&&{sqlstate:wrapped.sqlstate}),
    ...(wrapped.transport&&{transport:wrapped.transport})};
}
export function workerConfig(env,ownerId) {
  if(env.VERCEL||env.AWS_LAMBDA_FUNCTION_NAME||env.VERCEL_ENV!=='preview'||
    env.CUISINE_STAGING_REEL_WORKER_ENABLED!=='1'||env.CUISINE_STAGING_REEL_PLAYBACK_ENABLED!=='1'||
    !/^chloe-stage-clip-[a-f0-9]{12}$/.test(env.CUISINE_PRIVATE_MEDIA_BUCKET||''))return null;
  const role=env.CUISINE_REEL_WORKER_ROLE,raw=env.CUISINE_REEL_WORKER_DATABASE_URL,caFile=env.CUISINE_REEL_WORKER_CA_FILE;
  if(!/^cuisine_reel_worker_[a-f0-9]{12}$/.test(role||'')||!caFile?.startsWith('/'))return null;
  if(env.DATABASE_URL&&env.DATABASE_URL!==raw)return null;
  let url,username;
  try{url=new URL(raw);username=decodeURIComponent(url.username);}catch{return null;}
  if(!['postgres:','postgresql:'].includes(url.protocol)||url.pathname!=='/postgres'||url.search||url.hash||!url.password)return null;
  const direct=url.hostname==='db.'+ref+'.supabase.co'&&username===role&&(!url.port||url.port==='5432');
  const pooler=env.CUISINE_REEL_WORKER_POOLER_HOST;
  const session=/^aws-[0-9]+-[a-z0-9]+(?:-[a-z0-9]+)+[.]pooler[.]supabase[.]com$/.test(pooler||'')&&
    url.hostname===pooler&&username===role+'.'+ref&&url.port==='5432';
  if(!direct&&!session)return null;
  const workerEnv={...env,DATABASE_URL:raw};
  const cfg=privateVideoStagingConfig(workerEnv);
  if(!cfg?.owners.includes(ownerId)||!env.CUISINE_VIDEO_FFMPEG?.startsWith('/')||!env.CUISINE_VIDEO_FFPROBE?.startsWith('/'))return null;
  return {workerEnv,role,raw,caFile,ownerId};
}

async function connect(config){
  const {default:pg}=await import('pg');
  let ca;
  try{
    ca=readFileSync(config.caFile,'utf8');
    if(ca.length>262144||!ca.includes('-----BEGIN CERTIFICATE-----'))throw Error('Invalid worker TLS trust file.');
  }catch(error){throw tagged(error,'tls-file');}
  const pool=new pg.Pool({connectionString:config.raw,ssl:{ca,rejectUnauthorized:true},max:1,
    connectionTimeoutMillis:7000,idleTimeoutMillis:3000,statement_timeout:8000,query_timeout:9000,
    application_name:'chloe-staged-reel-once',options:'-c search_path=pg_catalog'});
  const db={
    query:(sql,args)=>pool.query(sql,args),
    async transaction(fn){
      const conn=await pool.connect();
      try{await conn.query('begin');const value=await fn(conn);await conn.query('commit');return value;}
      catch(e){await conn.query('rollback').catch(()=>{});throw e;}
      finally{conn.release();}
    },
  };
  try{
    try{const connection=await pool.connect();connection.release();}
    catch(error){throw tagged(error,'db-connect');}
    const {rows:[role]}=await db.query(`select current_user as name,rolsuper,rolbypassrls,rolcreaterole,rolcreatedb,rolreplication,rolinherit,
      has_schema_privilege(current_user,'cuisine_reel_rehearsal','CREATE') as can_create,
      has_schema_privilege(current_user,'cuisine_runtime','USAGE') as shared_usage,
      has_table_privilege(current_user,to_regclass('cuisine_reel_rehearsal.private_video_upload'),'SELECT') and
        has_table_privilege(current_user,to_regclass('cuisine_reel_rehearsal.private_video_upload'),'UPDATE') as ledger_ok,
      has_table_privilege(current_user,to_regclass('cuisine_reel_rehearsal.rendition_registration'),'INSERT') and
        has_table_privilege(current_user,to_regclass('cuisine_reel_rehearsal.rendition_registration'),'SELECT') as register_ok,
      exists(select 1 from pg_auth_members m join pg_roles r on r.oid=m.member where r.rolname=current_user) as member
      from pg_roles where rolname=current_user`);
    if(!role||role.name!==config.role||role.rolsuper||role.rolbypassrls||role.rolcreaterole||role.rolcreatedb||
      role.rolreplication||role.rolinherit||role.member||role.can_create||role.shared_usage||!role.ledger_ok||!role.register_ok)
      throw Error('The isolated worker role is not scoped as required.');
    return {db,close:()=>pool.end()};
  }catch(e){await pool.end().catch(()=>{});throw tagged(e,'acl-preflight');}
}

export async function runRehearsalWorkerOnce({env=process.env,explicit=false,ownerId,open=connect,
  storageFactory=createSupabasePrivateVideoWorkerStorage,process:processJob=processOneStagingReel}={}){
  const config=explicit&&workerConfig(env,ownerId);
  if(!config)return {status:'disabled'};
  let storage,execution;
  try{storage=storageFactory({env:config.workerEnv});}
  catch(error){throw tagged(error,'storage-init');}
  if(!storage)return {status:'disabled'};
  try{execution=await open(config);}
  catch(error){throw tagged(error,'db-connect');}
  // Runner reports only a fixed phase/status. Provider/renderer failures owned
  // by the processor are reduced to its bounded status, never raw logs.
  let outcome,error;
  try{outcome=await processJob({env:config.workerEnv,db:execution.db,storage,ownerId});}
  catch(cause){error=tagged(cause,'job-claim');}
  try{await execution.close();}
  catch(cause){if(!error)error=tagged(cause,'close');}
  if(error)throw error;
  return outcome;
}
export async function probeRehearsalWorkerConnection({env=process.env,explicit=false,ownerId,open=connect}={}){
  const config=explicit&&workerConfig(env,ownerId);
  if(!config)return {status:'disabled'};
  let execution;
  try{execution=await open(config);}
  catch(error){throw tagged(error,'db-connect');}
  try{await execution.close();}
  catch(error){throw tagged(error,'close');}
  return {status:'acl-ready'};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(realpathSync(process.argv[1])).href){
  try{
    const command=process.argv.slice(2).join(' ');
    const probe=command==='--probe-staging-reel-connection';
    const execute=probe?probeRehearsalWorkerConnection:runRehearsalWorkerOnce;
    const result=await execute({explicit:probe||command==='--run-one-staging-reel',ownerId:process.env.CUISINE_REEL_WORKER_SYNTHETIC_OWNER});
    console.log(JSON.stringify({status:statuses.has(result?.status)?result.status:'failed',phase:result?.status==='disabled'?'configuration':probe?'acl-preflight':'job'}));
    if(!['ready','idle','acl-ready'].includes(result.status))process.exitCode=1;
  }catch(error){
    console.error(JSON.stringify(safeWorkerDiagnostic(error)));process.exitCode=1;
  }
}
