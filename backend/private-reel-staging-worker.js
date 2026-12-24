import { privateVideoStagingConfig } from './private-reel-staging-config.js';
import { createPrivateVideoWorkerQueue,createPrivateVideoProcessor } from './private-reel-staging-processor.js';
import { createPrivateVideoFfmpeg } from './private-reel-staging-ffmpeg.js';

// Deliberately unmounted and not scheduled. Operator must inject a scoped
// database connection and version-fenced private storage implementation.
export async function processOneStagingReel({env=process.env,db,storage,ownerId}={}){
  const cfg=privateVideoStagingConfig(env);
  if(!cfg||env.VERCEL_ENV!=='preview'||env.CUISINE_STAGING_REEL_WORKER_ENABLED!=='1'||
    env.CUISINE_STAGING_REEL_PLAYBACK_ENABLED!=='1'||!cfg.owners.includes(ownerId)||
    !/^chloe-stage-clip-[a-f0-9]{12}$/.test(env.CUISINE_PRIVATE_MEDIA_BUCKET||'')||
    !db?.transaction||!storage?.readSource||!storage?.putRendition||!storage?.inspect)return {status:'disabled'};
  const processor=createPrivateVideoFfmpeg({storage,ffmpeg:env.CUISINE_VIDEO_FFMPEG,ffprobe:env.CUISINE_VIDEO_FFPROBE});
  if(!processor)return {status:'disabled'};
  const queue=createPrivateVideoWorkerQueue(db,{owners:[ownerId]});
  return createPrivateVideoProcessor({queue,storage,processor}).once();
}
