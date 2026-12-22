import {createPrivateVideoFfmpeg} from './private-reel-staging-ffmpeg.js';
import {strongVideoVersion as strong,DIRECT_VIDEO_BYTES as max} from './private-reel-staging-upload.js';

const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
const extensions={'video/mp4':'mp4','video/quicktime':'mov','video/webm':'webm'};
const length=n=>Number.isSafeInteger(n)&&n>=16&&n<=max;
const compact=id=>id.replaceAll('-','');
// One task per call; an explicitly configured worker invokes this function.
// The established FFmpeg adapter only sees its legacy-shaped local aliases;
// all remote storage accesses are bound to the durable job's exact keys.
export async function processOneDurableReel({queue,storage,ffmpeg,ffprobe,rendererFactory=createPrivateVideoFfmpeg}={}){
  if(typeof queue?.claim!=='function'||typeof queue?.leaseCurrent!=='function'||typeof queue?.complete!=='function'||
    typeof queue?.fail!=='function'||typeof storage?.readSource!=='function'||typeof storage?.putRendition!=='function'||
    typeof storage?.inspect!=='function'||!ffmpeg?.startsWith('/')||!ffprobe?.startsWith('/'))return {status:'disabled'};
  const job=await queue.claim(300);
  if(!job)return {status:'idle'};
  const id=job.id,leaseId=job.lease_id,kind=extensions[job.source_type];
  const stop=async canRetry=>({status:(await queue.fail({id,leaseId,canRetry}))?.state??'lease-lost'});
  try{
    if(!uuid.test(id)||!uuid.test(leaseId)||!kind||job.source_key!==`raw/${id}.${kind}`||
      !length(job.source_bytes)||!strong(job.source_version))return stop(false);
    const sourceKey=job.source_key,targetKey=`rendition/${id}/${leaseId}.mp4`;
    const sourceAlias=`raw-${compact(id)}.${kind}`,targetAlias=`rendition-${compact(id)}-${compact(leaseId)}.mp4`;
    const lease=()=>queue.leaseCurrent({id,leaseId});
    if(!await lease())return {status:'lease-lost'};
    const bridge={
      readSource(key,options){if(key!==sourceAlias||options?.ifMatch!==job.source_version||options?.maxBytes!==job.source_bytes)throw Error('Invalid source');return storage.readSource(sourceKey,options);},
      putRendition(key,options){if(key!==targetAlias||options?.ifNoneMatch!=='*')throw Error('Invalid rendition');return storage.putRendition(targetKey,options);}
    };
    const renderer=rendererFactory({storage:bridge,ffmpeg,ffprobe,durationLimitMs:120000});
    if(!renderer)return stop(true);
    const out=await renderer.render({source:{key:sourceAlias,ifMatch:job.source_version,type:job.source_type,bytes:job.source_bytes},
      destination:{key:targetAlias,contentType:'video/mp4',upsert:false},renew:lease});
    if(out?.key!==targetAlias||out.sourceValidated!==true||out.sourceVersion!==job.source_version||
      out.type!=='video/mp4'||!length(out.bytes)||!strong(out.version)||!Number.isFinite(out.duration)||out.duration<0.4||out.duration>180)return stop(false);
    const metadata=await storage.inspect(targetKey,{type:'video/mp4'});
    if(!metadata||metadata.bytes!==out.bytes||metadata.version!==out.version||metadata.type!=='video/mp4')return stop(false);
    if(!await lease())return {status:'lease-lost'};
    const completed=await queue.complete({id,leaseId,key:targetKey,verifiedVersion:metadata.version});
    return {status:completed?.state==='ready'?'ready':'lease-lost'};
  }catch{return stop(true);}
}
