// A separate protected Preview surface, not the public Community composer.
export const rehearsalHTML=`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Chloe · Reel rehearsal</title>
<style>body{font:16px system-ui,sans-serif;background:#f8f7f1;color:#222;margin:0}main{max-width:36rem;margin:auto;padding:1.25rem}section{background:#fff;border:1px solid #ccc;border-radius:1rem;padding:1rem;margin:1rem 0}label{display:block;margin:.75rem 0}select,input:not([type=checkbox]),button{font:inherit;max-width:100%;min-height:44px}input:not([type=checkbox]){box-sizing:border-box;width:100%}button{background:#1b4936;color:white;border:0;border-radius:.5rem;padding:.5rem 1rem;margin:.25rem}button:disabled{opacity:.65}video{width:100%;max-height:65vh;background:#111}code{overflow-wrap:anywhere}</style>
<main><h1>Reel rehearsal</h1><p>Protected Preview only. Nothing is posted to public Community or Discover.</p>
<section><h2>Creator</h2><button id="refresh">Find my ready clips</button><div id="uploadBox" hidden><label>Test MP4 (up to 4 MB) <input type="file" id="clipFile" accept="video/mp4"></label><button id="upload">Queue test clip</button></div><label>Processed clip <select id="clips"></select></label>
<label><input id="rights" type="checkbox"> I have permission to share this video.</label>
<label><input id="visibility" type="checkbox"> I understand that a public release would be visible to everyone. This test shares only with authorized Preview accounts.</label>
<button id="publish">Share in rehearsal</button><button id="withdraw" hidden>Withdraw rehearsal sharing</button>
<p id="receipt" hidden>Share this rehearsal code only with the authorized test viewer: <code id="code"></code></p></section>
<section><h2>Test viewer</h2><label>Rehearsal code <input id="listing" autocomplete="off" spellcheck="false"></label><button id="watch">Load rehearsal clip</button><video id="video" controls playsinline hidden></video></section>
<p id="status" role="status" aria-live="polite"></p></main><script src="/api/staging/reels-rehearsal.js" defer></script></html>`;
export const rehearsalJS=`
const by=id=>document.getElementById(id), allowed=/^[a-f0-9]{32}$/;
const base='/api/staging/reels';
let active='', playerURL='';
function showActive(id){active=id;by('code').textContent=id;by('receipt').hidden=!id;by('withdraw').hidden=!id;}
function feedback(message){by('status').textContent=message;}
function stop(){
 if(playerURL)URL.revokeObjectURL(playerURL);
 playerURL='';by('video').removeAttribute('src');by('video').load();by('video').hidden=true;
}
async function request(path,method='GET',body){
 let session;try{session=JSON.parse(localStorage.getItem('cuisine.api.session'));}catch{}
 if(!session?.token||session.origin!==location.origin)throw Error('Sign in to Chloe in this same Preview first.');
 const response=await fetch(path,{method,credentials:'same-origin',cache:'no-store',redirect:'error',
  headers:{Authorization:'Bearer '+session.token,...(body?{'Content-Type':body instanceof Blob?'video/mp4':'application/json'}:{})},
  body:body instanceof Blob?body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(20000)});
 if(!response.ok)throw Error(response.status===404?'That rehearsal clip is unavailable.':'The rehearsal request did not complete.');
 return response;
}
function setup(id,action){by(id).addEventListener('click',async()=>{
 by(id).disabled=true;feedback('');
 try{await action();}catch(e){feedback(e instanceof TypeError?'Could not reach this Preview.':e.message);}
 finally{by(id).disabled=false;}
});}
setup('refresh',async()=>{
 by('clips').replaceChildren();
 const {clips,shared,uploadEnabled}=await (await request(base+'/ready')).json();
 by('uploadBox').hidden=uploadEnabled!==true;
 clips.forEach((item,i)=>{if(allowed.test(item.id)){const option=document.createElement('option');option.value=item.id;
 option.textContent='Ready clip '+(i+1)+' · '+item.id.slice(0,8);by('clips').append(option);}});
 const validShares=shared.filter(item=>allowed.test(item.id));
 showActive(validShares[0]?.id||'');
 feedback(active?'Existing rehearsal share loaded.':clips.length?'Select a clip and confirm both permissions.':'No processed fixture is ready. This rehearsal does not upload or process clips.');
});
setup('upload',async()=>{
 const clip=by('clipFile').files[0];
 if(!clip||clip.type!=='video/mp4'||clip.size<16||clip.size>4194304)throw Error('Choose a test MP4 up to 4 MB.');
 const result=await (await request(base+'/upload','POST',clip)).json();
 if(!allowed.test(result.id)||result.status!=='queued')throw Error('The test clip was not queued.');
 by('clipFile').value='';
 feedback('Test clip queued. After the staging worker runs, refresh ready clips.');
});
setup('publish',async()=>{
 if(active)throw Error('Withdraw your current rehearsal share first.');
 if(!by('rights').checked||!by('visibility').checked)throw Error('Confirm both permissions first.');
 if(!allowed.test(by('clips').value))throw Error('Select a ready clip first.');
 const id=Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('');
 const result=await (await request(base,'POST',{clipId:by('clips').value,approvalId:id,audience:'public',
  rightsConfirmed:true,confirmPublicVisibility:true})).json();
 if(result.id!==id||result.stagingOnly!==true)throw Error('A rehearsal share was not confirmed.');
 showActive(id);
 feedback('Shared with authorized Preview testers only.');
});
setup('withdraw',async()=>{
 await request(base+'/'+active,'DELETE');
 if(by('listing').value===active)stop();
 showActive('');feedback('Rehearsal sharing withdrawn.');
});
setup('watch',async()=>{
 stop();
 const id=by('listing').value.trim();
 if(!allowed.test(id))throw Error('Enter a valid rehearsal code.');
 const detail=await (await request(base+'/'+id)).json();
 const path=base+'/'+id+'/playback';
 if(detail.id!==id||detail.stagingOnly!==true||detail.playbackPath!==path)throw Error('The rehearsal clip was not verified.');
 const bytes=await (await request(path)).blob();
 if(bytes.type!=='video/mp4'||bytes.size>6291456)throw Error('Unexpected rehearsal media.');
 playerURL=URL.createObjectURL(bytes);by('video').src=playerURL;by('video').hidden=false;
 feedback('Clip ready to play.');
});
window.addEventListener('pagehide',stop);
`;
