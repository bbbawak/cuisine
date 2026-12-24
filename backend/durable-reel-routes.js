import {createDurableReelQueue} from './durable-reel-queue.js';
import {createDurableReelUploads} from './durable-reel-upload.js';
import {createDurableReelPlayback,createDurableReelPublication} from './durable-reel-publication.js';

// Explicit mount only. Caller supplies the separately scoped application
// database and private storage. req.actor comes from Chloe's verified auth.
export function mountDurableReelRoutes(app,{enabled=false,getDatabase,storage,metadataPolicy,wakeWorker}={}){
 if(!enabled||typeof getDatabase!=='function'||!storage?.origin||!storage?.bucket||!metadataPolicy)return false;
 const base='/api/reels';
 const wake=async()=>{if(typeof wakeWorker==='function')try{await wakeWorker();}catch{/* durable queue survives a wake failure */}};
 const invoke=(handler,{authenticated=true}={})=>async(req,res)=>{
   res.set({'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'});
   if(authenticated&&!req.actor?.id)return res.status(401).json({error:'Sign in to manage your reels.'});
   try{
     const db=await getDatabase();
     if(!db)return res.status(503).json({error:'Reels are temporarily unavailable.'});
     const queue=createDurableReelQueue(db);
     const uploads=createDurableReelUploads({queue,storage,storageOrigin:storage.origin,bucket:storage.bucket});
     const publication=createDurableReelPublication({db,storage,metadataPolicy});
     await handler(req,res,{uploads,publication});
   }catch(e){
     if(res.headersSent)return res.destroy();
     const code=[400,401,404,409,429].includes(e?.status)?e.status:503;
     res.status(code).json({error:code===503?'Reels are temporarily unavailable.':e.message});
   }
 };
 const body=(req,allowed)=>{
   const raw=req.body;
   if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Object.assign(Error('Invalid reel request.'),{status:400});
   const {personId,...rest}=raw;
   if((personId!==undefined&&personId!==req.actor.id)||Object.keys(rest).some(key=>!allowed.includes(key)))throw Object.assign(Error('Invalid reel request.'),{status:400});
   return rest;
 };
 app.get(base+'/capabilities',invoke(async(_req,res)=>res.json({enabled:true,maxBytes:6291456}),{authenticated:false}));
 app.post(base+'/uploads',invoke(async(req,res,{uploads})=>res.status(201).json(await uploads.issue(req.actor,body(req,['bytes','type'])))));
 app.post(base+'/uploads/:id/complete',invoke(async(req,res,{uploads})=>{
   body(req,[]);const receipt=await uploads.complete(req.actor,req.params.id);await wake();return res.status(202).json(receipt);
 }));
 app.get(base+'/uploads/:id',invoke(async(req,res,{publication})=>{const status=await publication.ownerStatus(req.actor,req.params.id);if(['queued','processing'].includes(status.state))await wake();return res.json(status);}));
 app.get(base+'/uploads/:id/preview',invoke((req,res,{publication})=>createDurableReelPlayback({publication:{resolvePlayback:id=>publication.resolveOwnedPlayback(req.actor,id)},storage})(req,res)));
 app.post(base+'/publications',invoke(async(req,res,{publication})=>res.status(202).json(await publication.requestPublication(req.actor,body(req,['uploadId','rightsConfirmed','publicVisibilityConfirmed','metadata'])))));
 app.get(base+'/publications/:id',invoke(async(req,res,{publication})=>res.json(await publication.ownerPublicationStatus(req.actor,req.params.id))));
 app.post(base+'/:id/report',invoke(async(req,res,{publication})=>res.json(await publication.report(req.actor,req.params.id))));
 app.delete(base+'/publications/:id',invoke(async(req,res,{publication})=>{return res.json(await publication.withdraw(req.actor,req.params.id));}));
 app.get(base,invoke(async(req,res,{publication})=>res.json({reels:await publication.listVisible({viewerId:req.actor?.id||''})}),{authenticated:false}));
 app.get(base+'/:id',invoke(async(req,res,{publication})=>{const post=await publication.getVisible(req.params.id,req.actor?.id||'');return post?res.json({post}):res.status(404).json({error:'That video is not available.'});},{authenticated:false}));
 app.get(base+'/:id/playback',invoke((req,res,{publication})=>createDurableReelPlayback({publication:{resolvePlayback:id=>publication.resolvePlayback(id,req.actor?.id||'')},storage})(req,res),{authenticated:false}));
 return true;
}
