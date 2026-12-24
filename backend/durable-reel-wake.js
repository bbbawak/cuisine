// The free processor wakes only when a verified owner queues or checks a clip.
// No scheduled keepalive, no user-supplied URL or credentials, and no upload bytes.
export function createDurableReelWake({env=process.env,fetcher=fetch,now=Date.now,keepAlive}={}){
 const url=env.CUISINE_REEL_PROCESSOR_URL,token=env.CUISINE_REEL_PROCESSOR_TOKEN,bypass=env.CUISINE_REEL_PROCESSOR_VERCEL_BYPASS;
 if(!/^https:\/\/chloe-reel-processor(?:-[a-z0-9-]{1,42})?\.vercel\.app\/internal\/reels\/process$/.test(url||'')||
 !/^[A-Za-z0-9_-]{43,128}$/.test(token||'')||!/^[A-Za-z0-9_-]{32,128}$/.test(bypass||''))return null;
 let inFlight=null,last=-Infinity;
 const retain=keepAlive|| (async task=>{
  if(!env.VERCEL)return;
  const {waitUntil}=await import('@vercel/functions');
  waitUntil(task);
 });
 return async()=>{
  if(inFlight||now()-last<30000)return;
  last=now();
  const task=Promise.resolve().then(async()=>{
   const r=await fetcher(url,{method:'POST',redirect:'error',headers:{Authorization:'Bearer '+token,'x-vercel-protection-bypass':bypass},signal:AbortSignal.timeout(205000)});
   if(r.body)await r.body.cancel().catch(()=>{});
  }).catch(()=>{}).finally(()=>{inFlight=null;});
  inFlight=task;
  try{await retain(task);}catch{/* later owner poll can retry */}
 };
}
