// Actual exported Chloe web UI. Fake capture/recognition, backend, device speech and TTS.
// No audio is synthesized/played, no external provider/auth/payment calls.
const {chromium}=require(process.env.CHLOE_PLAYWRIGHT||'../e2e/node_modules/playwright-core');
const fs=require('node:fs'),path=require('node:path'),{createServer}=require('node:http'),assert=require('node:assert/strict');
const root=path.resolve(process.argv[2]||'web-build'),out=path.resolve(process.argv[3]||'browser-fallback-evidence');
fs.mkdirSync(out,{recursive:true});
const mime={'.js':'text/javascript','.css':'text/css','.html':'text/html','.ttf':'font/ttf','.woff2':'font/woff2','.jpg':'image/jpeg','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.wasm':'application/wasm','.json':'application/json'};
const server=createServer((req,res)=>{const u=new URL(req.url,'http://localhost');let file=path.resolve(root,'.'+decodeURIComponent(u.pathname));if(!(file===root||file.startsWith(root+path.sep))||!fs.existsSync(file)||!fs.statSync(file).isFile())file=path.join(root,'index.html');let body=fs.readFileSync(file);if(path.extname(file)==='.html')body=body.toString().replace('<head>','<head><meta name="cuisine-api-origin" content="http://127.0.0.1:'+server.address().port+'">');res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');res.end(body);});
const mock={id:'fixture-spaghetti',title:'Fixture slow spaghetti',minutes:20,servings:4,cuisine:'Italian',source:'written',meals:['dinner'],course:'main',ingredients:[{name:'Spaghetti',amount:'200',unit:'g'},{name:'Tomatoes',amount:'2',unit:'piece'}],steps:['Cook spaghetti.'],countries:[],cuisines:[],image:''};
const result={scope:'Actual exported app UI, simulated browser recognition and speech-control callbacks; no acoustic ASR/playback, real microphone, TTS/provider, actual shopping or orders.',cases:[],requests:[],pageErrors:[]};
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({headless:true,...(process.env.CHLOE_CHROME?{executablePath:process.env.CHLOE_CHROME}:{})});
 try{
 const ctx=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce',serviceWorkers:'block'});
 await ctx.addInitScript(()=>{
  localStorage.setItem('chefbuddy.onboarded','1');
  localStorage.setItem('chefbuddy.shop','[]');
  const f=window.__fallback={instances:[],starts:0,aborts:0,spoken:[],active:null,throwNext:false,captured:0};
  class Recognition{
    constructor(){f.instances.push(this);}
    start(){if(f.throwNext){f.throwNext=false;throw Error('fixture restart failed');}f.starts++;f.active=this;}
    abort(){f.aborts++;if(f.active===this)f.active=null;setTimeout(()=>this.onend?.(),20);}
    emit(text){const part=[{transcript:text}];part.isFinal=true;this.onresult?.({results:[part]});if(f.active===this)f.active=null;this.onend?.();}
    fail(code){this.onerror?.({error:code});if(f.active===this)f.active=null;this.onend?.();}
  }
  window.SpeechRecognition=Recognition;window.webkitSpeechRecognition=Recognition;
  navigator.mediaDevices.getUserMedia=async()=>{f.captured++;const track=Object.assign(new EventTarget(),{enabled:true,readyState:'live',stop(){this.readyState='ended';}});return {getTracks:()=>[track],getAudioTracks:()=>[track]};};
  // Existing app may attempt a silent unlock clip; intercept media play/pause
  // and synth.speak. Record only text commands, never play any generated sound.
  HTMLMediaElement.prototype.play=async()=>{};HTMLMediaElement.prototype.pause=()=>{};
  window.SpeechSynthesisUtterance=class{constructor(text){this.text=text;}};
  Object.defineProperty(window,'speechSynthesis',{configurable:true,value:{
   speaking:false,getVoices:()=>[{name:'Fixture voice',lang:'en-US'}],
   cancel(){},resume(){},addEventListener(){},removeEventListener(){},
   speak(u){f.spoken.push(u.text);setTimeout(()=>u.onend?.(),30);}
  }});
 });
 const page=await ctx.newPage();page.on('pageerror',e=>result.pageErrors.push(e.message));
 let delayed=null, releaseDelay=null;
 await ctx.route('**/*',async route=>{
  const req=route.request(),u=new URL(req.url());if(u.origin!==origin)return route.abort();if(!u.pathname.startsWith('/api/'))return route.continue();
  result.requests.push({method:req.method(),path:u.pathname,q:u.searchParams.get('q')||''});
  const json=(body,status=200)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(body)});
  if(u.pathname==='/api/voice/realtime')return json({error:'synthetic authorization failure',reason:'voice_authorization_failed'},503);
  if(u.pathname==='/api/voice/tts')return json({error:'no audio fixture',reason:'not_configured'},503);
  if(u.pathname==='/api/catalog/search'){
   if(delayed&&/spaghetti/i.test(u.searchParams.get('q')||'')){delayed=false;await new Promise(r=>{releaseDelay=r;});}
   return json({version:2,recipes:[mock],hasMore:false,suggestions:[]});
  }
  if(u.pathname==='/api/recipes')return json({recipes:[mock],includesCommunity:true});
  if(u.pathname.startsWith('/api/recipes/'))return json({recipe:mock});
  if(u.pathname==='/api/agent'){if(delayed){delayed=false;await new Promise(r=>{releaseDelay=r;});}return json({reply:'LATE_OLD_FIXTURE_REPLY'});}
  if(req.method()!=='GET')return json({error:'fixture: writes disabled'},503);
  return json({recipes:[],items:[],data:[],posts:[],notices:[],requests:[],users:[],lists:[],favorites:[]});
 });
 const state=()=>page.evaluate(()=>({starts:__fallback.starts,active:__fallback.active!==null,aborts:__fallback.aborts,spoken:__fallback.spoken.slice(),captured:__fallback.captured,list:JSON.parse(localStorage.getItem('chefbuddy.shop')||'[]'),threads:Object.keys(localStorage).filter(k=>k.includes('cuisine.chloe.mode.thread.v1')).map(k=>JSON.parse(localStorage.getItem(k)||'[]'))}));
 const record=async(id,fn)=>{try{await fn();result.cases.push({id,status:'pass',state:await state()});console.log('PASS',id);}catch(e){result.cases.push({id,status:'fail',error:e.message,state:await state()});console.log('FAIL',id,e.message);throw e;}};
 const waitStarts=(n)=>page.waitForFunction(n=>__fallback.starts>=n,n,{timeout:20000});
 const start=()=>page.getByRole('button',{name:'Reconnect voice',exact:true}).click({timeout:20000});
 const stop=()=>page.getByRole('button',{name:'Stop',exact:true}).click({timeout:20000});
 const utter=q=>page.evaluate(q=>__fallback.active.emit(q),q);
 const text=()=>page.locator('body').innerText();
 try{
  await page.goto(origin+'/home',{waitUntil:'domcontentloaded',timeout:60000});await page.getByRole('button',{name:'Talk to Chloe',exact:true}).click({timeout:60000});
  await record('fallback-start-on-provider-503',async()=>{await waitStarts(1);await page.getByText('Listening',{exact:true}).first().waitFor({timeout:20000});});
  await record('stale-recognition-end-and-pending-answer-after-stop-restart',async()=>{
   delayed=true;await utter('Let’s make spaghetti for four people tonight.');
   await new Promise((resolve,reject)=>{let n=0;const t=setInterval(()=>{if(releaseDelay){clearInterval(t);resolve();}else if(++n>120){clearInterval(t);reject(Error('delayed catalog/agent request not reached'));}},100);});
   await stop();await start();await waitStarts(2);
   await page.evaluate(()=>{const old=__fallback.instances[0];old.onresult?.({results:[Object.assign([{transcript:'OLD_RECOGNIZER_CALLBACK'}],{isFinal:true})]});old.onend?.();});
   releaseDelay();await page.waitForTimeout(700);
   const s=await state();assert.equal(s.starts,2);assert.equal(s.active,true);assert(!s.spoken.join(' ').includes('Fixture slow spaghetti'));assert(!s.spoken.join(' ').includes('LATE_OLD_FIXTURE_REPLY'));assert(!s.threads.flat().some(x=>/OLD_RECOGNIZER_CALLBACK|LATE_OLD_FIXTURE_REPLY/.test(x.text||'')));
  });
  await record('exactly-one-grocery-action-and-device-speech-command',async()=>{
   await utter('Add two milk to my grocery list');await waitStarts(3);await page.waitForFunction(()=>JSON.parse(localStorage.getItem('chefbuddy.shop')||'[]').some(x=>/milk/i.test(x.name)),null,{timeout:10000});
   const s=await state();const milk=s.list.filter(x=>/milk/i.test(x.name));assert.equal(milk.length,1);assert.match(milk[0].amount,/2/);assert(s.spoken.some(t=>/milk/i.test(t)));assert(!s.spoken.some(t=>/delivery ETA|will arrive at/i.test(t)));
  });
  await record('failed-recognition-restart-releases-active-state',async()=>{
   await page.evaluate(()=>{__fallback.throwNext=true;});await utter('How much have I spent?');
   await page.getByText(/Browser voice could not restart/i).first().waitFor({timeout:20000});
   assert(await page.getByRole('button',{name:'Reconnect voice',exact:true}).count());assert.equal((await state()).active,false);
   await start();await waitStarts(4);
  });
  await record('network-recognition-error-and-retry',async()=>{
   await page.evaluate(()=>__fallback.active.fail('network'));await page.getByText(/Browser speech recognition stopped/i).first().waitFor({timeout:10000});
   assert.equal((await state()).active,false);await start();await waitStarts(5);
  });
  await record('no-speech-bounded-restart-and-close',async()=>{
   await page.evaluate(()=>__fallback.active.fail('no-speech'));await waitStarts(6);
   await page.evaluate(()=>__fallback.active.fail('no-speech'));await page.getByText(/I didn’t catch that\. Tap the microphone/i).first().waitFor({timeout:10000});assert.equal((await state()).active,false);
   await start();await waitStarts(7);await page.getByRole('button',{name:'Close Chloe',exact:true}).click({timeout:10000});await page.waitForTimeout(500);assert.equal((await state()).active,false);assert.equal((await state()).starts,7);
  });
 }finally{releaseDelay?.();await page.screenshot({path:path.join(out,'final.png')}).catch(()=>{});await ctx.close();}
 }finally{await browser.close();server.close();fs.writeFileSync(path.join(out,'receipt.json'),JSON.stringify(result,null,2));}
})().catch(e=>{console.error(e.message);process.exitCode=1;});
