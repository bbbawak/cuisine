import { privateVideoStagingConfig } from './private-reel-staging-config.js';
import { privateMediaRead } from './private-reel-staging-storage.js';
import { isManagedPrivateRenditionPath } from './private-video-rendition-policy.js';
import { strongVideoVersion } from './private-reel-staging-upload.js';

// Explicit staging rehearsal only. Caller must mount behind authenticated
// middleware, on an endpoint keyed by listing ID, never by storage path.
export function createStagingReelPlayback({env=process.env,listings,storage}={}) {
  const cfg=privateVideoStagingConfig(env);
  if (!cfg || env.VERCEL_ENV!=='preview' || env.CUISINE_STAGING_REEL_PLAYBACK_ENABLED!=='1' ||
      cfg.owners.length<2 || !listings?.resolvePlayback || !storage?.read) return null;
  const allowed=new Set(cfg.owners);
  return async (req,res) => {
    res.set('Cache-Control','private, no-store');
    const deny=()=>res.status(404).json({error:'That video is not available.'});
    if (!allowed.has(req.actor?.id) || !['GET','HEAD'].includes(req.method)) return deny();
    const id=req.params?.id;
    if (typeof id!=='string' || !/^[a-f0-9]{32}$/.test(id)) return deny();
    let target;
    try { target=await listings.resolvePlayback(id); }
    catch { return res.status(503).json({error:'Video storage is temporarily unavailable.'}); }
    if (!isManagedPrivateRenditionPath(target?.path) || !strongVideoVersion(target.version)) return deny();
    const request={method:req.method,path:'/'+target.path.split('/').at(-1),
      get:(name)=>req.get(name),privateVideoExpectedVersion:target.version};
    // Recheck visibility after contacting storage, before sending any bytes.
    // Already delivered bytes cannot be recalled.
    const read=privateMediaRead({async read(key,options){
      const upstream=await storage.read(key,options);
      if (!upstream) return null;
      let fresh;
      try { fresh=await listings.resolvePlayback(id); }
      catch(e) { await upstream.body?.cancel().catch(()=>{}); throw e; }
      if (fresh?.path!==target.path || fresh?.version!==target.version) {
        await upstream.body?.cancel().catch(()=>{});
        return null;
      }
      return upstream;
    }});
    return read(request,res,deny);
  };
}
