import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createDurableReelWake} from './durable-reel-wake.js';
import {databaseTarget} from './database-target.js';
import {createDurableSupabaseStorage} from './durable-reel-supabase.js';
import {createDurableReelMetadataPolicy} from './durable-reel-metadata.js';
import {createDurableReelPublication} from './durable-reel-publication.js';
import {mountDurableReelRoutes} from './durable-reel-routes.js';
import {processOneDurableReel} from './durable-reel-worker.js';

const roles={app:'chloe_reel_app',worker:'chloe_reel_worker'};
export function durableReelDatabaseConfig(env=process.env,kind='app'){
 const role=roles[kind];if(!role||env.CUISINE_DURABLE_REELS_ENABLED!=='1')return null;
 const dsn=env[kind==='app'?'CUISINE_DURABLE_REEL_APP_DATABASE_URL':'CUISINE_DURABLE_REEL_WORKER_DATABASE_URL'];
 const target=databaseTarget(dsn);
 const caPath=env.CUISINE_DURABLE_REEL_TLS_CA_PATH||fileURLToPath(new URL('./supabase-ca.pem',import.meta.url));
 if(!['production','staging'].includes(target)||(target==='staging')!==(env.CUISINE_STAGING==='1')||
   (kind==='app'&&databaseTarget(env.DATABASE_URL)!==target)||!path.isAbsolute(caPath))return null;
 try{
   const u=new URL(dsn),project=target==='staging'?'ebvxalfksspuclrfstmh':'krmxdqohgonudtllgzfm';
   const username=decodeURIComponent(u.username);
   if(!['postgres:','postgresql:'].includes(u.protocol)||!u.password||u.pathname!=='/postgres'||(u.port&&u.port!=='5432')||
     u.search||u.hash||((u.hostname==='db.'+project+'.supabase.co')?username!==role:username!==role+'.'+project))return null;
   return {connection:dsn,target,role,caPath};
 }catch{return null;}
}
export async function openDurableReelDatabase(config){
 const {default:pg}=await import('pg');
 const bytes=await readFile(config.caPath);
 if(bytes.length>262144||!bytes.toString().includes('-----BEGIN CERTIFICATE-----'))throw Error('Invalid reel database TLS trust.');
 const pool=new pg.Pool({connectionString:config.connection,ssl:{ca:bytes,rejectUnauthorized:true},max:2,
   connectionTimeoutMillis:7000,idleTimeoutMillis:10000,statement_timeout:8000,query_timeout:9000,
   application_name:'chloe-durable-reel-'+config.role,options:'-c search_path=pg_catalog'});
 const db={query:(sql,args)=>pool.query(sql,args),async transaction(fn){
   const c=await pool.connect();try{await c.query('begin');const v=await fn(c);await c.query('commit');return v;}
   catch(e){await c.query('rollback').catch(()=>{});throw e;}finally{c.release();}
 }};
 try{
   const {rows:[r]}=await db.query(`select current_user name,rolsuper,rolbypassrls,rolcreaterole,rolcreatedb,rolreplication,rolinherit,
     exists(select 1 from pg_auth_members m where m.member=pg_roles.oid) as member,
     has_schema_privilege(current_user,'cuisine_reel_media','CREATE') as create_reel,
     case when to_regnamespace('cuisine_runtime') is null then false else has_schema_privilege(current_user,'cuisine_runtime','USAGE') end as shared_runtime,
     has_table_privilege(current_user,'cuisine_reel_media.upload','SELECT') as upload_read,
     has_column_privilege(current_user,'cuisine_reel_media.upload','source_key','INSERT') as upload_create,
     has_column_privilege(current_user,'cuisine_reel_media.upload','rendition_key','UPDATE') as rendition_write,
     has_column_privilege(current_user,'cuisine_reel_media.publication','moderation','UPDATE') as moderate,
     has_table_privilege(current_user,'cuisine_reel_media.publication','SELECT') as publication_read,
     has_column_privilege(current_user,'cuisine_reel_media.publication','withdrawn_at','UPDATE') as withdraw,
     has_table_privilege(current_user,'cuisine_reel_media.visible_publication','SELECT') as public_read,
     has_table_privilege(current_user,'cuisine_reel_media.reel_report','SELECT') as reports_read,
     has_column_privilege(current_user,'cuisine_reel_media.reel_report','publication_id','INSERT') as reports_write,
     (select count(*) from pg_class c join pg_namespace n on c.relnamespace=n.oid where n.nspname='cuisine_reel_media' and c.relname in ('upload','publication','reel_report') and c.relrowsecurity) as rls_count
     from pg_roles where rolname=current_user`);
   const app=config.role==='chloe_reel_app';
   if(!r||r.name!==config.role||r.rolsuper||r.rolbypassrls||r.rolcreaterole||r.rolcreatedb||r.rolreplication||r.rolinherit||
      r.member||r.create_reel||r.shared_runtime||!r.upload_read||r.moderate||Number(r.rls_count)!==3||
      (app?(!r.upload_create||r.rendition_write||!r.publication_read||!r.withdraw||!r.public_read||!r.reports_read||!r.reports_write):
       (r.upload_create||!r.rendition_write||r.publication_read||r.withdraw||r.public_read||r.reports_read||r.reports_write)))throw Error('Durable reel role is not sufficiently scoped.');
   return {db,close:()=>pool.end()};
 }catch(e){await pool.end().catch(()=>{});throw e;}
}

// Default off. Without a dedicated role and private bucket this adds no new
// production routes, and does not use the legacy app database for reel queries.
export function mountConfiguredDurableReels(app,{env=process.env,open=openDurableReelDatabase,resolveRecipe,resolveCreator}={}){
 const config=durableReelDatabaseConfig(env,'app'),storage=createDurableSupabaseStorage({env});
 if(!config||!storage||(typeof resolveRecipe!=='function'||typeof resolveCreator!=='function'))return false;
 let connection;
 const getDatabase=async()=>{if(!connection)connection=open(config).catch(()=>{connection=null;return null;});return (await connection)?.db??null;};
 const metadataPolicy=createDurableReelMetadataPolicy({resolveRecipe,resolveCreator});
 const wakeWorker=createDurableReelWake({env});
 // Production uploads are not useful without an authenticated processor wake path.
 if(config.target==='production'&&!wakeWorker)return false;
 const mounted=mountDurableReelRoutes(app,{enabled:true,getDatabase,storage,metadataPolicy,wakeWorker});
 if(mounted&&app.locals)app.locals.durableReelPosts=async viewerId=>{const db=await getDatabase();if(!db)throw Error('Durable reel store unavailable');return createDurableReelPublication({db,storage,metadataPolicy}).listVisible({viewerId,limit:100});};
 return mounted;
}

export async function runConfiguredDurableReelOnce({env=process.env,explicit=false,isolatedContainer=false,open=openDurableReelDatabase}={}){
 if(!explicit)return {status:'disabled'};
 // Only the dedicated, separately deployed container entry point can run on Vercel.
 // The main app has its own DB/API credentials and cannot process native media.
 if(env.VERCEL&&(!isolatedContainer||env.CUISINE_REEL_PROCESSOR_CONTAINER!=='1'||env.DATABASE_URL||env.CUISINE_DURABLE_REEL_APP_DATABASE_URL||env.CUISINE_DURABLE_REEL_STORAGE_SECRET||env.OPENAI_API_KEY||env.MEALME_API_KEY||env.SUPABASE_SERVICE_ROLE_KEY))return {status:'disabled'};
 const config=durableReelDatabaseConfig(env,'worker');
 if(!config||!path.isAbsolute(env.CUISINE_VIDEO_FFMPEG||'')||!path.isAbsolute(env.CUISINE_VIDEO_FFPROBE||''))return {status:'disabled'};
 const storage=createDurableSupabaseStorage({env:{...env,DATABASE_URL:config.connection}});
 if(!storage)return {status:'disabled'};
 const connection=await open(config);
 try{
   const {createDurableReelQueue}=await import('./durable-reel-queue.js');
   const queue=createDurableReelQueue(connection.db);
   await queue.retireExhausted();
   return await processOneDurableReel({queue,storage,ffmpeg:env.CUISINE_VIDEO_FFMPEG,ffprobe:env.CUISINE_VIDEO_FFPROBE});
 }finally{await connection.close();}
}
