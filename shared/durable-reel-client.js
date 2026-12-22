const projects={
 'ebvxalfksspuclrfstmh.supabase.co':'staging',
 'krmxdqohgonudtllgzfm.supabase.co':'production'
};
const types={'video/mp4':'mp4','video/quicktime':'mov','video/webm':'webm'};
const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
const limit=6291456;
export function verifyDurableUploadTicket(ticket,type,now=Date.now()){
 if(!ticket||typeof ticket.id!=='string'||!uuid.test(ticket.id)||!types[type]||!(Date.parse(ticket.completionDeadline)>now))throw Error('The reel upload ticket expired.');
 const url=new URL(ticket.uploadUrl);
 const target=projects[url.hostname];
 const pattern=new RegExp('^/storage/v1/object/upload/sign/chloe-reels-'+target+'-[a-z0-9]{6,32}/raw/'+ticket.id+'\\.'+types[type]+'$');
 if(!target||url.protocol!=='https:'||url.port||url.username||url.password||url.hash||!pattern.test(url.pathname)||
   Array.from(url.searchParams.keys()).join(',')!=='token'||!url.searchParams.get('token'))throw Error('The reel storage address could not be verified.');
 return url.href;
}
export function createDurableReelClient({api,fetcher=fetch,delay=ms=>new Promise(r=>setTimeout(r,ms)),now=Date.now}={}){
 if(typeof api!=='function')throw TypeError('Provide Chloe’s authenticated API client.');
 const valid=id=>{if(typeof id!=='string'||!uuid.test(id))throw Error('Invalid reel upload.');return id;};
 const status=async id=>{
   const row=await api('/reels/uploads/'+valid(id));
   if(row?.id!==id||!['reserved','queued','processing','ready','failed','canceled','expired'].includes(row.state))throw Error('The video status could not be verified.');
   return row.state;
 };
 return {
   async capability(){try{const c=await api('/reels/capabilities');return c?.enabled===true&&c.maxBytes===limit;}catch{return false;}},
   async upload(file,{onReserved=()=>{},onProgress=()=>{}}={}){
     if(!file||!types[file.type]||!Number.isInteger(file.size)||file.size<16||file.size>limit)throw Error('Choose an MP4, MOV, or WebM video up to 6 MB.');
     onProgress('Reserving private storage…');
     const ticket=await api('/reels/uploads',{method:'POST',body:JSON.stringify({type:file.type,bytes:file.size})});
     const address=verifyDurableUploadTicket(ticket,file.type,now());
     await onReserved(ticket.id);
     onProgress('Uploading your video…');
     // Never forward Chloe session tokens, cookies or credentials to Storage.
     const cancel=new AbortController();const timer=setTimeout(()=>cancel.abort(),45000);
     let sent;try{sent=await fetcher(address,{method:'PUT',headers:{'Content-Type':file.type},credentials:'omit',redirect:'error',signal:cancel.signal,body:file});}finally{clearTimeout(timer);}
     if(!sent.ok)throw Error('The upload did not finish. Retry with the selected video.');
     try{const result=await api('/reels/uploads/'+ticket.id+'/complete',{method:'POST',body:'{}'});if(result?.id!==ticket.id||result.status!=='queued')throw Error('Queue receipt unavailable.');}
     catch(e){const current=await status(ticket.id).catch(()=>null);if(!['queued','processing','ready'].includes(current))throw e;}
     return ticket.id;
   },
   status,
   async waitReady(id,{onProgress=()=>{},attempts=120}={}){
     if(!Number.isInteger(attempts)||attempts<1||attempts>120)throw Error('Invalid reel polling limit.');
     for(let i=0;i<attempts;i++){
       const state=await status(id);
       if(state==='ready')return {id,state,previewPath:'/api/reels/uploads/'+id+'/preview'};
       if(['failed','canceled','expired','reserved'].includes(state))throw Error('The video is not queued or did not finish. Choose it again.');
       onProgress(state==='queued'?'Your video is queued…':'Preparing your video…');
       if(i+1<attempts)await delay(1000);
     }
     throw Error('Your video is still processing. Return to this draft to check again.');
   },
   async publish(id,metadata,rightsConfirmed,publicVisibilityConfirmed){
     if(rightsConfirmed!==true||publicVisibilityConfirmed!==true)throw Error('Confirm rights and public sharing before submitting a reel.');
     const row=await api('/reels/publications',{method:'POST',body:JSON.stringify({uploadId:valid(id),metadata,rightsConfirmed,publicVisibilityConfirmed})});
     if(!uuid.test(row?.id)||!['pending','approved','rejected'].includes(row.status))throw Error('The publication status could not be verified.');
     return row;
   },
   async publicationStatus(id){const result=await api('/reels/publications/'+valid(id));if(result?.id!==id||!['pending','approved','rejected','withdrawn'].includes(result.status))throw Error('Publication status unavailable.');return result;},
   async report(id){const result=await api('/reels/'+valid(id)+'/report',{method:'POST',body:'{}'});if(result?.id!==id||result.status!=='reported')throw Error('Report not verified.');return result;},
   async withdraw(id){const result=await api('/reels/publications/'+valid(id),{method:'DELETE'});if(result?.id!==id||result.status!=='withdrawn')throw Error('Withdrawal not verified.');return result;},
   async list(){const r=await api('/reels');if(!Array.isArray(r?.reels))throw Error('Reels could not load.');return r.reels.filter(x=>uuid.test(x?.id)&&x.playbackPath==='/api/reels/'+x.id+'/playback');}
 };
}
