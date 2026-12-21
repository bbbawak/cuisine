import { privateVideoStagingConfig } from './private-reel-staging-config.js';
import { createPrivateMediaStorage, privateMediaSettings } from './private-reel-staging-storage.js';
import { supabaseDirectVideoStorage } from './private-reel-staging-upload.js';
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
  app.post(base,serve(async(req,res,service,listings)=>{
    const {personId,...input}=req.body||{};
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
