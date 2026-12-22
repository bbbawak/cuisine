import { randomUUID } from 'node:crypto';

const types=new Map([['video/mp4','mp4'],['video/quicktime','mov'],['video/webm','webm']]);
const fail=(status,message)=>Object.assign(new Error(message),{status});
const unavailable=()=>fail(503,'Reel storage is temporarily unavailable.');
const missing=()=>fail(404,'This reel upload was not found.');
const actorId=actor=>{
  const id=actor?.id;
  if(typeof id!=='string'||!id.trim()||id.length>160)throw fail(401,'Sign in to upload a reel.');
  return id;
};

// Protected application port, intentionally not mounted. The concrete signer
// owns bucket policy and uses a backend-only credential. No provider input comes
// from the request, and upload URLs must bind the exact reserved object.
export function createDurableReelUploads({queue,storage,storageOrigin,bucket,newId=randomUUID}={}) {
  const origin=new URL(storageOrigin);
  if(origin.protocol!=='https:'||origin.origin!==storageOrigin||!/^[a-z0-9][a-z0-9-]{2,62}$/.test(bucket)||
     typeof queue?.reserve!=='function'||typeof queue?.findReserved!=='function'||typeof queue?.queue!=='function'||
     typeof queue?.cancelReserved!=='function'||typeof storage?.signUpload!=='function'||typeof storage?.inspect!=='function') throw new TypeError('Configure protected storage and a durable upload queue.');
  return {
    async issue(actor,input) {
      const ownerId=actorId(actor);
      if(!input||Object.keys(input).some(k=>k!=='type'&&k!=='bytes')||!types.has(input.type)||
         !Number.isInteger(input.bytes)||input.bytes<16||input.bytes>6291456)throw fail(400,'Use an MP4, MOV, or WebM reel up to 6 MB.');
      const id=newId(), key=`raw/${id}.${types.get(input.type)}`;
      const reserved=await queue.reserve({ id,ownerId,key,type:input.type,bytes:input.bytes });
      if(!reserved)throw fail(429,'Too many recent reel uploads. Try again later.');
      try{
        const signed=await storage.signUpload(key,{type:input.type,bytes:input.bytes,upsert:false});
        const url=new URL(signed);
        if(url.origin!==storageOrigin||url.username||url.password||url.hash||
           url.pathname!==`/storage/v1/object/upload/sign/${bucket}/${key}`||!url.searchParams.get('token'))throw unavailable();
        return { id,uploadUrl:url.href,completionDeadline:reserved.expires_at };
      }catch{ await queue.cancelReserved({id,ownerId});throw unavailable(); }
    },
    async complete(actor,id) {
      const ownerId=actorId(actor);
      const reserved=await queue.findReserved({id,ownerId});
      if(!reserved)throw missing();
      let found;
      try { found=await storage.inspect(reserved.source_key,{type:reserved.source_type}); }
      catch { throw unavailable(); }
      if(!found||found.type!==reserved.source_type||found.bytes!==reserved.source_bytes)throw fail(409,'The uploaded reel does not match the reserved file.');
      const row=await queue.queue({id,ownerId,bytes:found.bytes,type:found.type,verifiedVersion:found.version});
      if(!row)throw fail(409,'This upload could not be queued. Reopen the reel composer and try again.');
      return { id,status:row.state };
    },
  };
}
