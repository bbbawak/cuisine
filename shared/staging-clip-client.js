const ROOT='/api/staging/private-video';
const STORAGE='https://ebvxalfksspuclrfstmh.supabase.co';
const MAX=6*1024*1024;
const types = Object.freeze({'video/mp4':'mp4','video/quicktime':'mov','video/webm':'webm'});
const idPattern=/^[a-f0-9]{32}$/;
const signedPath=/^\/storage\/v1\/object\/upload\/sign\/chloe-stage-clip-[a-f0-9]{12}\/raw-([a-f0-9]{32})\.(mp4|mov|webm)$/;
const playbackPath=/^\/api\/media\/videos\/rendition-([a-f0-9]{32})-[a-f0-9]{32}\.mp4$/;
const states=new Set(['pending','queued','processing','ready','failed','archived','expired','canceled']);
const blocked=()=>new Error('Private rehearsal is not available for this account.');
const aborted=()=>Object.assign(new Error('Stopped waiting for the private clip.'),{name:'AbortError'});
const safeType=type=>typeof type==='string'&&Object.hasOwn(types,type);
const validId=id=>typeof id==='string'&&idPattern.test(id);

export function parseStagingClipCapability(value){
  if(value?.scope!=='staging-private'||value.acceptsTicketRequests!==true||value.archive!==true||value.publish!==false||
     !Number.isSafeInteger(value.maxBytes)||value.maxBytes<16||value.maxBytes>MAX||
     !Array.isArray(value.contentTypes)||!value.contentTypes.length||!value.contentTypes.every(safeType)||
     !Number.isSafeInteger(value.ticketLifetimeMs)||value.ticketLifetimeMs<1||value.ticketLifetimeMs>900000)return null;
  return {maxBytes:value.maxBytes,contentTypes:[...new Set(value.contentTypes)],ticketLifetimeMs:value.ticketLifetimeMs};
}

export function stagingClipUploadUrl(value,id,type){
  try{
    if(!validId(id)||!safeType(type)||typeof value!=='string'||value.length>4096)return null;
    const url=new URL(value);
    const match=signedPath.exec(url.pathname);
    if(url.origin!==STORAGE||url.username||url.password||url.hash||match?.[1]!==id||match?.[2]!==types[type]||
      Array.from(url.searchParams.keys()).join(',')!=='token'||!url.searchParams.get('token'))return null;
    return url.href;
  }catch{return null;}
}

function sameOrigin(value){
  try{
    const u=new URL(value);const local=['localhost','127.0.0.1'].includes(u.hostname);
    return ((!local&&u.protocol==='https:')||(local&&['http:','https:'].includes(u.protocol)))&&
      !u.username&&!u.password&&!u.hash&&!u.search&&u.pathname==='/'?u.origin:null;
  }catch{return null;}
}

function budget(signal,ms,action){
  if(signal?.aborted)return Promise.reject(aborted());
  const controller=new AbortController();
  return new Promise((resolve,reject)=>{
    const cancel=()=>{controller.abort();reject(aborted());};
    signal?.addEventListener('abort',cancel,{once:true});
    const timer=setTimeout(()=>{controller.abort();reject(new Error('The private rehearsal took too long.'));},ms);
    Promise.resolve().then(()=>action(controller.signal)).then(resolve,reject).finally(()=>{
      clearTimeout(timer);signal?.removeEventListener('abort',cancel);
    });
  });
}

function delay(ms,signal){
  if(signal?.aborted)return Promise.reject(aborted());
  return new Promise((resolve,reject)=>{
    const cancel=()=>{clearTimeout(timer);reject(aborted());};
    const timer=setTimeout(()=>{signal?.removeEventListener('abort',cancel);resolve();},ms);
    signal?.addEventListener('abort',cancel,{once:true});
  });
}

export function createStagingClipClient({appOrigin,getToken,fetcher=fetch,now=Date.now,delayFor=delay}){
  const origin=sameOrigin(appOrigin);
  const authorized=async(url,signal,options={})=>{
    const token=await getToken(url);
    if(!token||signal.aborted)throw signal.aborted?aborted():blocked();
    return fetcher(url,{ ...options,signal,credentials:'omit',redirect:'error',
      headers:{Authorization:`Bearer ${token}`,...options.headers}});
  };
  const api=(route,signal,body)=>budget(signal,12000,async local=>{
    if(!origin)throw blocked();
    const response=await authorized(origin+ROOT+route,local,body===undefined?{}:{
      method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),
    });
    if(!response.ok){void response.body?.cancel().catch(()=>{});throw blocked();}
    return response.json();
  });
  const validateJob=(response,id)=>{
    const job=response?.job;
    if(job?.id!==id||!states.has(job.status))throw blocked();
    const safe=job.status==='ready'&&playbackPath.exec(job.playbackPath||'')?.[1]===id;
    return {id,status:job.status,...(safe?{playbackPath:job.playbackPath}:{})};
  };
  async function capability(signal){
    try{return parseStagingClipCapability(await api('/capabilities',signal));}
    catch{return null;}
  }
  return {
    capability,
    async upload(file,limits,signal,onTicket){
      const cap=await capability(signal);
      if(!cap)throw signal?.aborted?aborted():blocked();
      if(!file||!Number.isSafeInteger(file.size)||file.size<16||file.size>Math.min(cap.maxBytes,limits.maxBytes)||
        !cap.contentTypes.includes(file.type)||!limits.contentTypes.includes(file.type))throw new Error('Choose a supported small video for this test.');
      const result=await api('/tickets',signal,{bytes:file.size,type:file.type});
      const t=result?.ticket;
      const url=stagingClipUploadUrl(t?.uploadUrl,t?.id,file.type);
      const remaining=t?.expiresAt-now();
      if(!url||t.method!=='PUT'||t.contentType!==file.type||!Number.isFinite(remaining)||remaining<=0||remaining>cap.ticketLifetimeMs+60000)throw blocked();
      onTicket?.(t.id);
      await budget(signal,Math.min(remaining,30000),async local=>{
        // Do not send Chloe session credentials (or cookies) to Supabase.
        const response=await fetcher(url,{method:'PUT',headers:{'Content-Type':file.type},body:file,
          credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal:local});
        void response.body?.cancel().catch(()=>{});
        if(![200,201].includes(response.status))throw new Error('The private upload did not complete.');
      });
      return validateJob(await api(`/tickets/${t.id}/complete`,signal,{}),t.id);
    },
    async poll(id,signal,onStatus){
      if(!validId(id))throw blocked();
      return budget(signal,60000,async local=>{
        let job;
        for(let i=0;i<24;i++){
          job=validateJob(await api(`/tickets/${id}`,local),id);
          onStatus?.(job);
          if(!['queued','processing'].includes(job.status))return job;
          if(i<23)await delayFor(2500,local);
        }
        return job;
      });
    },
    async preview(job,signal){
      if(!origin||!validId(job?.id)||job.status!=='ready'||playbackPath.exec(job.playbackPath||'')?.[1]!==job.id)throw blocked();
      return budget(signal,15000,async local=>{
        const response=await authorized(origin+job.playbackPath,local);
        const type=response.headers.get('content-type');
        const declared=response.headers.get('content-length');
        if(!response.ok||type?.split(';')[0].trim()!=='video/mp4'||
          (declared!==null&&(!/^\d+$/.test(declared)||Number(declared)>MAX))||!response.body) {
          void response.body?.cancel().catch(()=>{});throw blocked();
        }
        const reader=response.body.getReader();const chunks=[];let total=0;
        try{
          while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>MAX)throw blocked();chunks.push(value);}
          if(total<16||(declared!==null&&total!==Number(declared)))throw blocked();
          return new Blob(chunks,{type:'video/mp4'});
        }finally{void reader.cancel().catch(()=>{});}
      });
    },
    async archive(id,signal){
      if(!validId(id))throw blocked();
      const job=validateJob(await api(`/tickets/${id}/archive`,signal,{}),id);
      if(job.status!=='archived')throw blocked();
      return job;
    },
  };
}
