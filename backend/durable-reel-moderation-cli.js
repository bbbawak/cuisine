import {readFile,writeFile,mkdir,stat} from 'node:fs/promises';
import {createHash} from 'node:crypto';import path from 'node:path';
import {fileURLToPath} from 'node:url';
import pg from 'pg';
import {databaseTarget} from './database-target.js';
import {openDurableReelDatabase} from './durable-reel-runtime.js';
import {createDurableSupabaseStorage} from './durable-reel-supabase.js';
import {createReelModerationOperator} from './durable-reel-moderation.js';
const env=process.env,dsn=env.CUISINE_REEL_MODERATOR_DATABASE_URL,appDsn=env.CUISINE_DURABLE_REEL_APP_DATABASE_URL;
const caPath=env.CUISINE_DURABLE_REEL_TLS_CA_PATH||fileURLToPath(new URL('./supabase-ca.pem',import.meta.url));
const target=databaseTarget(dsn),appTarget=databaseTarget(appDsn),role='chloe_reel_moderator';
if(!['production','staging'].includes(target)||target!==appTarget||env.VERCEL)throw Error('Use a private operator environment with matched scoped database roles.');
const u=new URL(dsn),ref=target==='production'?'krmxdqohgonudtllgzfm':'ebvxalfksspuclrfstmh';
if(!u.password||u.pathname!=='/postgres'||u.search||u.hash||(u.port&&u.port!=='5432')||decodeURIComponent(u.username)!==(u.hostname==='db.'+ref+'.supabase.co'?role:role+'.'+ref))throw Error('Use the separate moderator login.');
const ca=await readFile(caPath);const pool=new pg.Pool({connectionString:dsn,ssl:{ca,rejectUnauthorized:true},max:1,connectionTimeoutMillis:7000,statement_timeout:8000,options:'-c search_path=pg_catalog'});
let app;
try{
 const {rows:[r]}=await pool.query("select current_user as name,rolsuper,rolbypassrls,rolcreaterole,rolcreatedb,rolreplication,rolinherit,exists(select 1 from pg_auth_members m where m.member=pg_roles.oid) as member,has_column_privilege(current_user,'cuisine_reel_media.publication','moderation','UPDATE') as moderate,has_column_privilege(current_user,'cuisine_reel_media.publication','withdrawn_at','UPDATE') as withdraw,has_table_privilege(current_user,'cuisine_reel_media.upload','SELECT') as upload_read from pg_roles where rolname=current_user");
 if(!r||r.name!==role||r.rolsuper||r.rolbypassrls||r.rolcreaterole||r.rolcreatedb||r.rolreplication||r.rolinherit||r.member||!r.moderate||r.withdraw||r.upload_read)throw Error('Moderator role is not sufficiently scoped.');
 const storage=createDurableSupabaseStorage({env:{...env,DATABASE_URL:appDsn}});if(!storage)throw Error('Configure the app scoped private preview identity.');
 const operator=createReelModerationOperator({db:pool,readClip:async row=>{
  app??=await openDurableReelDatabase({connection:appDsn,role:'chloe_reel_app',caPath});
  const {rows:[clip]}=await app.db.query("select rendition_key,rendition_version from cuisine_reel_media.upload where id=$1 and owner_id=$2 and state='ready' and archived_at is null",[row.upload_id,row.owner_id]);
  if(!clip||clip.rendition_version!==row.rendition_version)throw Error('Review media unavailable.');
  const response=await storage.readRendition(clip.rendition_key,{ifMatch:clip.rendition_version});
  if(response?.status!==200||!response.body)throw Error('Review media unavailable.');
  const reader=response.body.getReader(),pieces=[];let size=0;
  try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>6291456)throw Error('Review media too large.');pieces.push(Buffer.from(value));}}finally{await reader.cancel().catch(()=>{});}
  return Buffer.concat(pieces);
 }});
 const [command,id,dir,confirmation]=process.argv.slice(2);
 if(command==='list'){for(const row of await operator.list())console.log(JSON.stringify(row));}
 else if(command==='review'&&id&&dir){
  const reviewDir=path.resolve(dir);await mkdir(reviewDir,{mode:0o700,recursive:false});
  const result=await operator.review(id);
  await writeFile(path.join(reviewDir,'preview.mp4'),result.bytes,{mode:0o600,flag:'wx'});
  await writeFile(path.join(reviewDir,'receipt.json'),JSON.stringify(result.receipt),{mode:0o600,flag:'wx'});
  await writeFile(path.join(reviewDir,'caption.json'),JSON.stringify(result.metadata),{mode:0o600,flag:'wx'});
  console.log('Private preview and caption saved. Review them before deciding.');
 }else if(['approve','reject'].includes(command)&&id&&dir&&confirmation==='--confirm-reviewed'){
  const reviewDir=path.resolve(dir),receipt=JSON.parse(await readFile(path.join(reviewDir,'receipt.json'),'utf8'));
  const clip=path.join(reviewDir,'preview.mp4');if((await stat(clip)).size>6291456||createHash('sha256').update(await readFile(clip)).digest('hex')!==receipt.clipSha256)throw Error('Reviewed file changed.');
  console.log(JSON.stringify(await operator.decide({id,decision:command==='approve'?'approved':'rejected',receipt,reviewedByHuman:true})));
 }else throw Error('Usage: list | review ID NEW_PRIVATE_DIR | approve/reject ID PRIVATE_DIR --confirm-reviewed');
}catch(e){console.error('Moderation operation failed:',e.message);process.exitCode=1;}
finally{await app?.close();await pool.end();}
