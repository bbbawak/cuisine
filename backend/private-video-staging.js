import { isStagingDatabase, databaseTarget } from './database-target.js';
import { privateMediaSettings } from './private-media-storage.js';
import { createPrivateVideoLedger } from './private-video-ledger.js';
import { createDirectVideoUploads, supabaseDirectVideoStorage, DIRECT_VIDEO_BYTES, UPLOAD_TICKET_TTL_MS } from './private-video-upload.js';
import { ownedReadyRendition } from './private-video-rendition-policy.js';

const idPattern = /^[a-f0-9]{32}$/;
const ownerPattern = /^[A-Za-z0-9:_-]{3,120}$/;
const body = (value) => value && typeof value === 'object' && !Array.isArray(value) ? value : {};
function requestFields(value, actor) {
  const { personId, ...fields } = body(value);
  // The common authenticated API middleware adds this verified identity.
  // It is not accepted as an ownership selector by the upload routes.
  if (personId !== undefined && personId !== actor.id) throw error(400, 'Invalid request identity.');
  return fields;
}
const error = (status,message) => Object.assign(new Error(message), {status});
const notFound = () => error(404,'That upload is not available.');
const unavailable = () => error(503,'Staging private video is temporarily unavailable.');

export function privateVideoStagingConfig(env = process.env) {
  if (env.CUISINE_STAGING_VIDEO_ENABLED !== '1' || !isStagingDatabase(env) || !privateMediaSettings(env)) return null;
  const owners = String(env.CUISINE_STAGING_VIDEO_ACCOUNTS || '').split(',').map(x=>x.trim());
  if (!owners.length || owners.length > 12 || owners.some(x=>!ownerPattern.test(x)) || new Set(owners).size !== owners.length) return null;
  return { owners };
}

export function privateVideoWorkerConfig(env=process.env) {
  const database=env.CUISINE_VIDEO_STAGING_WORKER_DATABASE_URL;
  if (env.DATABASE_URL && databaseTarget(env.DATABASE_URL)!=='staging') return null;
  // A separately scoped worker does not need the application's database credentials.
  const staging=privateVideoStagingConfig({...env,DATABASE_URL:database});
  if(!staging||env.CUISINE_STAGING_VIDEO_WORKER_ENABLED!=='1'||env.VERCEL) return null;
  const role=env.CUISINE_VIDEO_STAGING_WORKER_ROLE;
  const ffmpeg=env.CUISINE_VIDEO_FFMPEG, ffprobe=env.CUISINE_VIDEO_FFPROBE;
  if(databaseTarget(database)!=='staging'||!/^cuisine_video_[a-z0-9_]{2,40}$/.test(role||'')||
    !ffmpeg?.startsWith('/')||!ffprobe?.startsWith('/')) return null;
  const url=new URL(database);
  const account=decodeURIComponent(url.username);
  if (!url.password || !['','5432','6543'].includes(url.port) || url.pathname!=='/postgres' ||
      !(account===role || account===role+'.ebvxalfksspuclrfstmh')) return null;
  url.search='';
  url.hash='';
  return { ...staging, database:url.toString(), role, ffmpeg, ffprobe };
}

export function mountPrivateVideoStagingRoutes(app,{
  env=process.env,getDatabase=()=>null,uploadStorage,
}={}) {
  const config=privateVideoStagingConfig(env);
  if(!config)return false;
  const store=uploadStorage||supabaseDirectVideoStorage({settings:privateMediaSettings(env)});
  if(!store)return false;
  const allowed = new Set(config.owners);
  const handler = fn => async(req,res)=>{
    res.set('Cache-Control','private, no-store');
    try{
      const actor=req.actor;
      if(!actor?.id)throw error(401,'Sign in to use the staging video test.');
      if(!allowed.has(actor.id))throw notFound();
      const db=getDatabase();
      if(!db)throw unavailable();
      const ledger=createPrivateVideoLedger(db);
      const uploads=createDirectVideoUploads({ledger,storage:store});
      await fn({req,res,actor,ledger,uploads,db});
    }catch(e){
      const status=[400,401,404,409,429].includes(e?.status)?e.status:503;
      res.status(status).json({error:status===503?'Staging private video is temporarily unavailable.':e.message});
    }
  };
  const root='/api/staging/private-video/tickets';
  app.get('/api/staging/private-video/capabilities',handler(async({res,ledger})=>{
    await ledger.composerSchemaReady();
    res.json({scope:'staging-private',acceptsTicketRequests:true,archive:true,publish:false,
      maxBytes:DIRECT_VIDEO_BYTES,contentTypes:['video/mp4','video/quicktime','video/webm'],
      ticketLifetimeMs:UPLOAD_TICKET_TTL_MS});
  }));
  app.post(root,handler(async({req,res,actor,uploads})=>{
    const input=requestFields(req.body,actor);
    if(Object.keys(input).some(k=>!['bytes','type'].includes(k)))throw error(400,'Provide only the video size and media type.');
    const ticket=await uploads.issue(actor,{bytes:input.bytes,type:input.type});
    res.status(201).json({ticket});
  }));
  app.post(root+'/:id/complete',handler(async({req,res,actor,uploads})=>{
    if(Object.keys(requestFields(req.body,actor)).length)throw error(400,'Complete the existing ticket without adding new data.');
    const job=await uploads.complete(actor,req.params.id);
    res.status(['queued','processing'].includes(job.status)?202:200).json({job});
  }));
  app.post(root+'/:id/archive',handler(async({req,res,actor,ledger})=>{
    const id=req.params.id;
    if(!idPattern.test(id))throw notFound();
    if(Object.keys(requestFields(req.body,actor)).length)throw error(400,'Archive the existing ticket without adding new data.');
    const status=await ledger.archiveOwned({id,ownerId:actor.id});
    if(status==='missing')throw notFound();
    if(status==='processing')throw error(409,'Wait for the active processing to finish before archiving this clip.');
    res.json({job:{id,status:'archived'}});
  }));
  app.get(root+'/:id',handler(async({req,res,actor,ledger,db})=>{
    const id=req.params.id;
    const ticket=idPattern.test(id)?await ledger.findOwned({id,ownerId:actor.id}):null;
    if(!ticket||ticket.ownerId!==actor.id)throw notFound();
    let status=ticket.archived?'archived':ticket.status==='pending'&&ticket.expiresAt<=Date.now()?'expired':ticket.status;
    let playbackPath;
    if (status==='ready') {
      const ready=await ownedReadyRendition({ actorId:actor.id,id,ledger,ownsMedia:(path, owner)=>db.ownsMedia(path,owner) });
      if (ready) playbackPath=ready.path;
      else status='failed';
    }
    // Only an app-relative owner-scoped path, never a Storage URL or signed token.
    res.json({job:{id,status,...(playbackPath?{playbackPath}:{})}});
  }));
  return true;
}
