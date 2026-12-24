import express from 'express';
import { randomUUID } from 'node:crypto';
import { rehearsalHTML, rehearsalJS } from './private-reel-rehearsal-ui.js';
import { privateVideoStagingConfig } from './private-reel-staging-config.js';
import { createPrivateMediaStorage, privateMediaSettings } from './private-reel-staging-storage.js';
import { supabaseDirectVideoStorage,createDirectVideoUploads,UPLOAD_TICKET_TTL_MS } from './private-reel-staging-upload.js';
import { createPrivateVideoLedger } from './private-reel-staging-ledger.js';
import { createPrivateReelPublicConsentStore, createPrivateReelConsentService } from './private-reel-public-consent.js';
import { createPrivateReelPublicationStore } from './private-reel-publication.js';
import { createStagingReelPlayback } from './private-reel-staging-playback.js';

export function mountStagingReels(app,{env=process.env,getDatabase=()=>null,storage,metadata}={}) {
  const cfg=privateVideoStagingConfig(env);
  if (!cfg||cfg.owners.length<2||env.VERCEL_ENV!=='preview'||env.CUISINE_STAGING_REEL_PLAYBACK_ENABLED!=='1')return false;
  const settings=privateMediaSettings(env);
  storage ||= createPrivateMediaStorage({settings});
  metadata ||= supabaseDirectVideoStorage({settings});
  const base='/api/staging/reels';
  const shell=(type,body)=>(_req,res)=>{
    res.set({'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY',
      'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'self'; media-src blob:; frame-ancestors 'none'"});
    res.type(type).send(body);
  };
  app.get('/api/staging/reels-rehearsal',shell('html',rehearsalHTML));
  app.get('/api/staging/reels-rehearsal.js',shell('js',rehearsalJS));
  const serve=fn=>async(req,res)=>{
    res.set('Cache-Control','private, no-store');
    if (!cfg.owners.includes(req.actor?.id))return res.status(404).end();
    try {
      const db=getDatabase();
      if(!db)return res.status(503).end();
      const ledger=createPrivateVideoLedger(db);
      const service=createPrivateReelConsentService({env,store:createPrivateReelPublicConsentStore(db),
        ledger,ownsMedia:ledger.ownsRendition,storage:metadata});
      const listings=createPrivateReelPublicationStore(db,{verifyBeforePublicWrite:service.verifyBeforePublicWrite});
      await fn(req,res,service,listings);
    } catch (e) {
      return res.status([400,401,404].includes(e.status)?e.status:503).end();
    }
  };
  if(env.CUISINE_STAGING_REEL_UPLOAD_ENABLED==='1'&&/^chloe-stage-clip-[a-f0-9]{12}$/.test(settings.bucket)){
    const upload=serve(async(req,res)=>{
      const type='video/mp4',body=req.body, db=getDatabase();
      if (!Buffer.isBuffer(body)||body.length<16||body.toString('ascii',4,8)!=='ftyp')return res.status(400).end();
      const ledger=createPrivateVideoLedger(db), id=randomUUID().replaceAll('-',''), key='raw-'+id+'.mp4';
      if(!await ledger.reserve({id,ownerId:req.actor.id,key,type,bytes:body.length,expiresAt:Date.now()+UPLOAD_TICKET_TTL_MS}))return res.status(429).end();
      try{
        await metadata.putRaw(key,{type,body});
        const receipt=await createDirectVideoUploads({ledger,storage:metadata}).complete(req.actor,id);
        return res.status(202).json({id:receipt.id,status:receipt.status});
      }catch(e){await ledger.cancel({id,ownerId:req.actor.id}).catch(()=>{});throw e;}
    });
    const raw=express.raw({type:'video/mp4',limit:4*1024*1024,inflate:false});
    app.post(base+'/upload',(req,res,next)=>{
      if(!cfg.owners.includes(req.actor?.id))return res.status(404).end();
      raw(req,res,error=>error?res.status(error.status===413?413:400).end():next());
    },upload);
  }
  app.get(base+'/ready',serve(async(req,res)=>{
    const {rows:clips}=await getDatabase().query(`select v.id from cuisine_reel_rehearsal.private_video_upload v
      join cuisine_reel_rehearsal.rendition_registration r on r.path=v.rendition_path and r.owner_id=v.owner_id
      where v.owner_id=$1 and v.status='ready' and v.archived_at is null order by v.created_at desc,v.id limit 20`,[req.actor.id]);
    const {rows:shared}=await getDatabase().query(`select id from cuisine_reel_rehearsal.visible_private_reel_publication where owner_id=$1 order by created_at desc,id limit 20`,[req.actor.id]);
    res.json({clips,shared,uploadEnabled:env.CUISINE_STAGING_REEL_UPLOAD_ENABLED==='1'&&/^chloe-stage-clip-[a-f0-9]{12}$/.test(settings.bucket)});
  }));
  app.post(base,serve(async(req,res,service,listings)=>{
    const {personId,clipId,...input}=req.body||{};
    if(clipId!==undefined){
      if(typeof clipId!=='string'||!/^[a-f0-9]{32}$/.test(clipId)||input.renditionPath!==undefined)return res.status(400).end();
      const ledger=createPrivateVideoLedger(getDatabase());
      const clip=await ledger.readyOwnedRendition({ownerId:req.actor.id,id:clipId});
      if(!clip)return res.status(404).end();
      input.renditionPath=clip.path;
    }
    if(personId!==undefined&&personId!==req.actor.id)return res.status(400).end();
    const consent=await service.request(req.actor,input);
    const listing=await listings.publish(req.actor,{id:consent.id,approvalId:consent.id});
    if(!listing)return res.status(404).end();
    res.json({id:listing.id,stagingOnly:true});
  }));
  app.get(base+'/:id',serve(async(req,res,_service,listings)=>{
    const row=await listings.getVisible(req.params.id);
    if(!row)return res.status(404).end();
    res.json({id:row.id,playbackPath:base+'/'+row.id+'/playback',stagingOnly:true});
  }));
  app.get(base+'/:id/playback',serve((req,res,_service,listings)=>
    createStagingReelPlayback({env,listings,storage})(req,res)));
  app.delete(base+'/:id',serve(async(req,res,service)=>{
    await service.withdraw(req.actor,req.params.id);
    res.status(204).end();
  }));
  return true;
}
