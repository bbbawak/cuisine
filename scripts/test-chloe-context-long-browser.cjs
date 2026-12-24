// Run against an exported web-build; all requests are isolated fixtures, no external provider or production writes.
// node scripts/test-chloe-voice-outcomes-browser.cjs web-build /tmp/evidence
const {chromium}=require('../e2e/node_modules/playwright-core');
const fs=require('node:fs'),path=require('node:path'),{createServer}=require('node:http'),assert=require('node:assert/strict');
const root=path.resolve(process.argv[2]||'web-build'),out=path.resolve(process.argv[3]||'/tmp/chloe-voice-browser-evidence');fs.mkdirSync(out,{recursive:true});
const mime={'.js':'text/javascript','.css':'text/css','.html':'text/html','.ttf':'font/ttf','.woff2':'font/woff2','.jpg':'image/jpeg','.jpeg':'image/jpeg','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.wasm':'application/wasm','.json':'application/json'};
const server=createServer((req,res)=>{const u=new URL(req.url,'http://localhost');let file=path.resolve(root,'.'+decodeURIComponent(u.pathname));if(!(file===root||file.startsWith(root+path.sep))||!fs.existsSync(file)||!fs.statSync(file).isFile())file=path.join(root,'index.html');let body=fs.readFileSync(file);if(path.extname(file)==='.html')body=body.toString().replace('<head>','<head><meta name="cuisine-api-origin" content="http://127.0.0.1:'+server.address().port+'">');res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');res.end(body)});
const mock=(id,title,props={})=>({id,title,minutes:20,servings:2,cuisine:'Fixture cuisine',source:'written',meals:['dinner'],course:'main',ingredients:[{name:'Rice',amount:'1',unit:'cup'},{name:'Black beans',amount:'1',unit:'cup'}],steps:['Cook rice. Serve with beans.'],countries:[],cuisines:[],image:'',...props});
const dinners=Array.from({length:6},(_,i)=>mock('fixture-dinner-'+i,'Fixture dinner '+i,{minutes:20+i*5,cuisine:'Fixture cuisine '+i}));
const goodLunch=mock('fixture-japanese-lunch','Fixture Japanese lunch bowl',{cuisine:'Japanese',meals:['lunch']});
const badLunch=mock('fixture-japanese-dinner','Fixture Japanese dinner only',{cuisine:'Japanese'});
const wrongCountry=mock('fixture-france','Fixture French lunch',{cuisine:'French',meals:['lunch']});
const goodBean=mock('fixture-bean','Fixture vegetarian bean dinner');
const badBean=mock('fixture-peanut','Fixture peanut bean dinner',{ingredients:[...goodBean.ingredients,{name:'Peanut oil',amount:'1',unit:'tbsp'}]});
const slowBean=mock('fixture-slow','Fixture slow bean dinner',{minutes:90});
const dairyDinner=mock('fixture-dairy','Fixture cream rice',{ingredients:[{name:'Heavy cream',amount:'1',unit:'cup'}]});
const quick=mock('fixture-quick','Fixture quick bean rice',{minutes:9});
const spaghetti=mock('fixture-spaghetti','Spaghetti',{minutes:15,ingredients:[{name:'Spaghetti',amount:'200',unit:'g'},{name:'Tomatoes',amount:'2',unit:'piece'}]});
const meatSpaghetti=mock('fixture-spaghetti-meat','Chicken spaghetti',{minutes:12,ingredients:[{name:'Chicken',amount:'200',unit:'g'},{name:'Spaghetti',amount:'200',unit:'g'}]});
const mustardSpaghetti=mock('fixture-spaghetti-mustard','Spaghetti',{minutes:20,ingredients:[{name:'Spaghetti',amount:'200',unit:'g'},{name:'Dijon mustard',amount:'1',unit:'tbsp'}]});
const cilantroSpaghetti=mock('fixture-spaghetti-cilantro','Spaghetti',{minutes:17,ingredients:[{name:'Spaghetti',amount:'200',unit:'g'},{name:'Cilantro',amount:'1',unit:'bunch'}]});
const recipes=[...dinners,goodLunch,badLunch,wrongCountry,goodBean,badBean,slowBean,dairyDinner,quick,meatSpaghetti,spaghetti,mustardSpaghetti,cilantroSpaghetti];
const result={longJourneys:[],scope:'Actual web application keyboard UI and admitted synthetic realtime transcript events; synthetic account and local/fixture storage. No actual provider, speech recognition, playback audio, transaction, contact, or camera/microphone.',cases:[],requests:[],pageErrors:[]};
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({...(process.env.CHLOE_CHROME?{executablePath:process.env.CHLOE_CHROME}:{}),headless:true,args:['--disable-background-networking']});
 const setup=async({enabled=false,profile='synthetic-account-a',fakeVoice=false,mustardFirst=false}={})=>{
   const ctx=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce',serviceWorkers:'block'});
   let lists=[], failQuote=false, failSearch=false,delayCatalog=null;
   await ctx.addInitScript(({origin,profile,enabled,fakeVoice})=>{
     if(!localStorage.getItem('chefbuddy.onboarded')){
       localStorage.setItem('chefbuddy.onboarded','1');
       const pantry=[{id:'fixture-egg',name:'Eggs',amount:'8',unit:'piece',location:'fridge',updatedAt:new Date().toISOString()},{id:'fixture-rice',name:'Jasmine rice',amount:'400',unit:'g',location:'pantry',updatedAt:new Date().toISOString()}];
       if(enabled){const tomorrow=new Date();tomorrow.setDate(tomorrow.getDate()+1);const date=[tomorrow.getFullYear(),String(tomorrow.getMonth()+1).padStart(2,'0'),String(tomorrow.getDate()).padStart(2,'0')].join('-');pantry.push({id:'fixture-peppers',name:'Peppers',amount:'2',unit:'piece',location:'fridge',expires:date,updatedAt:new Date().toISOString()});localStorage.setItem('cuisine.chloe.mode.session.v1.'+profile+'.welcomeSuggestions','enabled');}
       localStorage.setItem('chefbuddy.pantry',JSON.stringify(pantry));
       localStorage.setItem('chefbuddy.studioYou',JSON.stringify({id:profile,name:'Fixture A',username:'fixturea'}));localStorage.setItem('cuisine.api.session',JSON.stringify({origin,token:'fixture-token'}));
     }
     if(!fakeVoice)navigator.mediaDevices.getUserMedia=async()=>{throw new DOMException('Fixture denied permission','NotAllowedError')};
     else {
       // Simulate *only* transport/control events. No microphone, audio generation, or external provider.
       const track=Object.assign(new EventTarget(),{enabled:true,muted:false,readyState:'live',stop(){this.readyState='ended';}});
       navigator.mediaDevices.getUserMedia=async()=>({getTracks:()=>[track],getAudioTracks:()=>[track]});
       window.__fixtureVoiceCommands=[];let ordinal=0;
       class Channel extends EventTarget {
         readyState='open';
         send(raw){const command=JSON.parse(raw);window.__fixtureVoiceCommands.push({...command,fixtureSentAt:performance.now()});if(command.type==='response.cancel'){setTimeout(()=>this.emit({type:'error',error:{code:'response_cancel_not_active'}}),0);}if(command.type==='response.create'){const id='fixture-response-'+(++ordinal);setTimeout(()=>{this.emit({type:'response.created',response:{id}});this.emit({type:'response.done',response:{id,status:'completed',output:[]}});},0);}}
         emit(value){this.onmessage?.({data:JSON.stringify(value)});}
         close(){this.readyState='closed';}
       }
       window.RTCPeerConnection=class extends EventTarget {constructor(){super();this.iceGatheringState='complete';this.connectionState='connected';} addTrack(){} createDataChannel(){const channel=new Channel();window.__fixtureVoiceChannel=channel;return channel;} async createOffer(){return {type:'offer',sdp:'fixture-no-audio'};} async setLocalDescription(offer){this.localDescription=offer;} async setRemoteDescription(){} close(){this.connectionState='closed';}};
       const realFetch=window.fetch.bind(window);window.fetch=async(url,opts)=>String(url)==='https://api.openai.com/v1/realtime/calls'?new Response('fixture-answer',{status:200}):realFetch(url,opts);
     }
   },{origin,profile,enabled,fakeVoice});
   await ctx.route('**/*',async route=>{const req=route.request(),u=new URL(req.url());if(u.origin!==origin)return route.abort();if(!u.pathname.startsWith('/api/'))return route.continue();
     const json=(body,status=200)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(body)});
     result.requests.push({method:req.method(),path:u.pathname,query:[...u.searchParams]});
     if(u.pathname==='/api/voice/realtime'&&fakeVoice)return json({token:'synthetic-no-provider',model:'synthetic-fixture'});
     if(u.pathname==='/api/catalog/search'){
       if(failSearch)return json({error:'synthetic source timeout'},503);
       const q=u.searchParams.get('q')||'';if(delayCatalog&&delayCatalog.pattern.test(q)){const held=delayCatalog;delayCatalog=null;await new Promise(resolve=>setTimeout(resolve,held.ms));}let rows=/spaghetti/i.test(q)?(mustardFirst?[mustardSpaghetti,cilantroSpaghetti,spaghetti]:[meatSpaghetti,spaghetti]):/japanese/i.test(q)?[goodLunch,badLunch,wrongCountry]:/bean/i.test(q)?[goodBean,badBean,slowBean,goodLunch]:recipes;
       return json({version:2,recipes:rows,hasMore:false,suggestions:[]});
     }
     if(u.pathname==='/api/recipes')return json({recipes,includesCommunity:true});
     if(u.pathname.startsWith('/api/recipes/'))return json({recipe:recipes.find(x=>x.id===u.pathname.split('/').at(-1))});
     if(u.pathname==='/api/shopping/prices'){
       if(failQuote)return json({error:'synthetic retailer unavailable'},503);
       const items=u.searchParams.getAll('item');const prices=items.map((_,i)=>i===0?1.50:2.75);const amount=prices.reduce((sum,price)=>sum+price,0);return json({checkedAt:new Date().toISOString(),quotes:items.map((item,i)=>({store:'Fixture Kroger',item,product:item,amount:prices[i],size:'1 pack',kind:'pickup',evidence:'local'})),baskets:[{complete:true,store:'Fixture Kroger',subtotal:amount,missing:[]}],places:[],unavailable:[],notConnected:[],incomplete:[],unsupported:[],comparison:{channel:'pickup',winner:{store:'Fixture Kroger',total:amount,count:items.length},partials:[],advertised:[]},connected:{kroger:true}});
     }
     if(u.pathname==='/api/shopping/lists'&&req.method()==='GET')return json({lists});
     if(u.pathname.startsWith('/api/shopping/lists/')&&req.method()==='PUT'){let list=req.postDataJSON().list;lists=[list,...lists.filter(x=>x.id!==list.id)];return json({saved:true,id:list.id})}
     if(req.method()!=='GET')return json({error:'fixture: external action blocked'},503);
     return json({recipes:[],items:[],data:[],posts:[],notices:[],requests:[],invites:[],rsvps:[],sessions:[],following:[],reels:[]});
   });
   const page=await ctx.newPage();page.on('pageerror',e=>result.pageErrors.push(e.message));
   const go=async()=>{await page.goto(origin+'/home',{waitUntil:'domcontentloaded'});await page.getByRole('button',{name:'Talk to Chloe',exact:true}).click({timeout:60000});if(fakeVoice)await page.getByText('Listening',{exact:true}).first().waitFor({timeout:20000});else await page.getByText('Microphone access is blocked. You can still type.',{exact:true}).waitFor({timeout:20000});};
   await go();
   const keyboard=async()=>{if(!(await page.getByLabel('Type to Chloe').count())){let type=page.getByText('Type a message',{exact:true});if(await type.count())await type.first().click();else await page.getByRole('button',{name:'Keyboard',exact:true}).click();}};
   const key='cuisine.chloe.mode.thread.v1.'+profile;
   const ask=async(question,pattern,shot)=>{await keyboard();const input=page.getByLabel('Type to Chloe');await input.fill(question);const send=page.getByRole('button',{name:'Send',exact:true});const visible=await send.evaluate(el=>{const r=el.getBoundingClientRect();return r.bottom<=innerHeight&&r.top>=0});assert(visible,'Send button must stay inside mobile viewport with action cards');await send.click();await page.waitForFunction(({key,question})=>{const rows=JSON.parse(localStorage.getItem(key)||'[]');const i=rows.findLastIndex(r=>r.role==='user'&&r.text===question);return i>=0&&rows.slice(i+1).some(r=>r.role==='chloe');},{key,question},{timeout:14000});const rows=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'[]'),key);const i=rows.findLastIndex(r=>r.role==='user'&&r.text===question);const actual=rows.slice(i+1).filter(r=>r.role==='chloe').map(r=>r.text).join(' | ');if(pattern)assert.match(actual,pattern);if(shot)await page.screenshot({path:path.join(out,shot)});return actual;};
   const speak=async(question,item,pattern)=>{await page.evaluate(({question,item})=>window.__fixtureVoiceChannel.emit({type:'conversation.item.input_audio_transcription.completed',transcript:question,item_id:item}),{question,item});await page.waitForFunction(({key,question})=>{const rows=JSON.parse(localStorage.getItem(key)||'[]');const i=rows.findLastIndex(r=>r.role==='user'&&r.text===question);return i>=0&&rows.slice(i+1).some(r=>r.role==='chloe');},{key,question},{timeout:14000});const rows=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'[]'),key);const i=rows.findLastIndex(r=>r.role==='user'&&r.text===question);const actual=rows.slice(i+1).filter(r=>r.role==='chloe').map(r=>r.text).join(' | ');if(pattern)assert.match(actual,pattern);return actual;};
   const get=k=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'null'),k);
   return {ctx,page,ask,speak,get,go,lists:()=>lists,quoteFailure:()=>{failQuote=true;},searchFailure:()=>{failSearch=true;},delayNextCatalog:(pattern,ms)=>{delayCatalog={pattern,ms};}};
 };
 const run=async(name,fn)=>{try{const detail=await fn();result.cases.push({name,status:'pass',...detail});console.log('PASS',name)}catch(e){result.cases.push({name,status:'fail',error:String(e.message).slice(0,800)});console.log('FAIL',name,e.message);}};
 try {
  const profile='synthetic-natural-long';const long=await setup({fakeVoice:true,profile});
  const stateKey='cuisine.chloe.mode.session.v1.'+profile,memoryKey='cuisine.chloe.local-preferences.v2.account.'+profile,pantryKey='chefbuddy.pantry',timerKey='cuisine.dinner.v1.'+profile;
  const inspect=async()=>{const session=await long.get(stateKey),memory=await long.get(memoryKey),stock=await long.get(pantryKey),timer=await long.get(timerKey);return {turnRevision:session?.turnRevision,lastInputMode:session?.lastInputMode,mealTask:session?.mealTask,activeRecipeId:session?.activeRecipeId,activeServings:session?.activeServings,pendingGrocery:session?.pendingGrocery,memory,pantry:stock,timers:timer?.timers||[]};};
  const counts=(state,n)=>assert.equal(state.mealTask?.requestedServings,n),veg=state=>{assert.equal(state.activeRecipeId,spaghetti.id);assert.ok(state.mealTask.diets.includes('vegetarian'));assert.equal(state.mealTask.vegetarianGuests,2);counts(state,6);};
  const pantryAmount=(state,food)=>state.pantry?.find(x=>x.name.toLowerCase()===food.toLowerCase())?.amount;
  const cases=[
    ['NATURAL-LONG-01',"Let's make spaghetti for four people tonight.",'voice',/Chicken spaghetti.*plan for 4 people/s,st=>{counts(st,4);assert.equal(st.mealTask.dish,'spaghetti');}],
    ['NATURAL-LONG-02','Actually six people.','text',/Chicken spaghetti.*plan for 6 people/s,st=>counts(st,6)],
    ['NATURAL-LONG-03','Two vegetarians.','voice',/Spaghetti.*2 vegetarian guests.*plan for 6 people/s,veg],
    ['NATURAL-LONG-04','No peanuts.','text',/no peanuts.*plan for 6 people/s,st=>{veg(st);assert(st.mealTask.avoid.includes('peanuts'));}],
    ['NATURAL-LONG-05','No oven.','voice',/without oven.*plan for 6 people/s,st=>{veg(st);assert(st.mealTask.gearMissing.includes('oven'));}],
    ['NATURAL-LONG-06',"Chloe, hold on. Someone's calling.",'text',/keep this meal/i,veg],
    ['NATURAL-LONG-07','Continue.','voice',/Spaghetti.*plan for 6 people/s,veg],
    ['NATURAL-LONG-08','Show me the recipe.','text',/Spaghetti.*plan for 6 people/s,veg],
    ['NATURAL-LONG-09','Do I have rice?','text',/400 g Jasmine rice/i,st=>{veg(st);assert.equal(pantryAmount(st,'Jasmine rice'),'400');}],
    ['NATURAL-LONG-10','I used three eggs.','text',/Subtract 3 eggs/i,st=>{veg(st);assert.equal(pantryAmount(st,'Eggs'),'8');}],
    ['NATURAL-LONG-11','Save it.','text',/My Kitchen is updated/i,st=>{veg(st);assert.equal(pantryAmount(st,'Eggs'),'5');}],
    ['NATURAL-LONG-12','Do I have eggs?','text',/5.*eggs/i,st=>{veg(st);assert.equal(pantryAmount(st,'Eggs'),'5');}],
    ['NATURAL-LONG-13','Remind me about frozen chicken tomorrow.','text',/What time.*AM or PM/s,veg],
    ['NATURAL-LONG-14','At 5 PM.','text',/Saved a reminder.*frozen chicken/s,st=>{veg(st);assert.equal(st.memory.reminders.filter(r=>!r.done&&!r.cancelled).length,1);}],
    ['NATURAL-LONG-15','Show my reminders.','text',/frozen chicken/i,veg],
    ['NATURAL-LONG-16','Remember my usual diet is vegetarian.','voice',/Remember this.*vegetarian.*Say yes/s,st=>{veg(st);assert.equal(st.memory?.memory?.diet,undefined);}],
    ['NATURAL-LONG-17','Yes.','text',/Saved usual diet: vegetarian/i,st=>{veg(st);assert.equal(st.memory.memory.diet.value,'vegetarian');}],
    ['NATURAL-LONG-18','Show my saved preferences.','text',/enabled.*vegetarian/s,veg],
    ['NATURAL-LONG-19','Remember my usual grocery budget is $60.','text',/Remember this.*budget: \$60/s,st=>{veg(st);assert.equal(st.memory.memory.budget,undefined);}],
    ['NATURAL-LONG-20','No.','text',/won’t save/i,st=>{veg(st);assert.equal(st.memory.memory.budget,undefined);}],
    ['NATURAL-LONG-21','Change my saved diet to vegan.','voice',/Remember this.*vegan/s,st=>{veg(st);assert.equal(st.memory.memory.diet.value,'vegetarian');}],
    ['NATURAL-LONG-22','Yes.','text',/Saved usual diet: vegan/i,st=>{veg(st);assert.equal(st.memory.memory.diet.value,'vegan');}],
    ['NATURAL-LONG-23','Show my saved preferences.','text',/vegan/i,veg],
    ['NATURAL-LONG-24','Disable memory.','text',/memory is disabled/i,st=>{veg(st);assert.equal(st.memory.memoryEnabled,false);}],
    ['NATURAL-LONG-25','Remember my usual diet is pescatarian.','text',/disabled.*haven’t saved/s,st=>{veg(st);assert.equal(st.memory.memory.diet.value,'vegan');}],
    ['NATURAL-LONG-26','Show my saved preferences.','text',/disabled.*vegan/s,veg],
    ['NATURAL-LONG-27','Forget my saved diet.','text',/removed.*diet preference/s,st=>{veg(st);assert.equal(st.memory.memory.diet,undefined);}],
    ['NATURAL-LONG-28','Enable memory.','text',/memory is enabled/i,st=>{veg(st);assert.equal(st.memory.memoryEnabled,true);}],
    ['NATURAL-LONG-28A','Remember I avoid eggs.','text',/Remember this.*eggs/s,st=>{veg(st);assert.equal(st.memory.memory.avoid,undefined);}],
    ['NATURAL-LONG-28B','Yes.','text',/Saved ingredients to avoid: eggs/i,st=>{veg(st);assert.equal(st.memory.memory.avoid.value,'eggs');}],
    ['NATURAL-LONG-28C','For six.','voice',/no eggs.*saved ingredient exclusions/s,st=>{veg(st);assert(st.mealTask.effectiveRestrictions.includes('no eggs'));assert(!st.mealTask.avoid.includes('eggs'));}],
    ['NATURAL-LONG-28D','Disable memory.','text',/memory is disabled/i,st=>{veg(st);assert.equal(st.memory.memoryEnabled,false);}],
    ['NATURAL-LONG-28E','For six.','text',/plan for 6 people/i,st=>{veg(st);assert(!st.mealTask.effectiveRestrictions.includes('no eggs'));assert(st.mealTask.avoid.includes('peanuts'));}],
    ['NATURAL-LONG-28F','Clear all my saved preferences.','text',/cleared/i,st=>{veg(st);assert.deepEqual(st.memory.memory,{});assert(st.memory.reminders.length);}],
    ['NATURAL-LONG-29','Turn off proactive suggestions.','text',/pause welcome suggestions/i,veg],
    ['NATURAL-LONG-30','What did we settle on?','voice',/Spaghetti.*plan for 6 people/s,veg],
    ['NATURAL-LONG-31','Where were we?','text',/Spaghetti.*plan for 6 people/s,veg],
    ['NATURAL-LONG-32','Set a rice timer for ten minutes.','text',/rice timer started.*10 minutes/i,st=>{veg(st);assert(st.timers.some(t=>t.label.toLowerCase()==='rice'));}],
    ['NATURAL-LONG-33','Set a pasta timer for eight minutes.','voice',/pasta timer started.*8 minutes/i,st=>{veg(st);assert.equal(st.timers.length,2);}],
    ['NATURAL-LONG-34','How much time is left on the rice timer?','text',/rice timer: .*left/i,st=>{veg(st);assert.equal(st.timers.length,2);}],
    ['NATURAL-LONG-35','Cancel the pasta timer.','text',/pasta timer canceled.*rice/s,st=>{veg(st);assert.equal(st.timers.length,1);assert(st.timers.some(t=>t.label.toLowerCase()==='rice'));}],
    ['NATURAL-LONG-36','What did we settle on?','text',/Spaghetti.*plan for 6 people/s,st=>{veg(st);assert.equal(st.timers.length,1);assert.equal(pantryAmount(st,'Eggs'),'5');}],
  ];
  for(const [id,question,mode,expected,check] of cases){
    if(id==='NATURAL-LONG-31')await long.go();
    const before=await inspect(),beforeRequests=result.requests.length;const begin=performance.now();const commandStart=mode==='voice'?await long.page.evaluate(()=>window.__fixtureVoiceCommands.length):0;let observed='',error='',after,voiceInstructions='';
    try{observed=mode==='voice'?await long.speak(question,id,/.+/):await long.ask(question,null);after=await inspect();assert.match(observed,expected);check(after);if(['NATURAL-LONG-08','NATURAL-LONG-31'].includes(id))assert(await long.page.getByRole('button',{name:'View recipe',exact:true}).count(),'verified recipe card is visible');assert((after.turnRevision||0)>(before.turnRevision||0),'shared turn revision advances');assert.equal(after.lastInputMode,mode);if(mode==='voice'){await long.page.waitForFunction(({start,reply})=>window.__fixtureVoiceCommands.slice(start).some(row=>row.type==='response.create'&&String(row.response?.instructions||'').includes(reply)),{start:commandStart,reply:observed},{timeout:5000});voiceInstructions=await long.page.evaluate(({start,reply})=>window.__fixtureVoiceCommands.slice(start).find(row=>row.type==='response.create'&&String(row.response?.instructions||'').includes(reply))?.response.instructions||'',{start:commandStart,reply:observed});assert(voiceInstructions,'exact displayed facts sent to provider transport');}}
    catch(e){error=String(e.message);after=await inspect();}
    const row={id,question,inputMode:mode,expected:expected.toString(),elapsedMs:Math.round(performance.now()-begin),latencyScope:'fixture transcript/control to observed reply/assertions; not acoustic audio',before,after,observedReply:observed,voiceInstructions,observedRequests:result.requests.slice(beforeRequests),status:error?'fail':'pass',error};result.longJourneys.push(row);console.log(row.status.toUpperCase(),id,question,error.slice(0,260));
    if(['NATURAL-LONG-03','NATURAL-LONG-07','NATURAL-LONG-18','NATURAL-LONG-31','NATURAL-LONG-35'].includes(id))await long.page.screenshot({path:path.join(out,id+'.png')}).catch(()=>null);
  }
  await long.page.evaluate(()=>localStorage.setItem('chefbuddy.studioYou',JSON.stringify({id:'synthetic-long-isolated-b',name:'Fixture B',username:'fixtureb'})));
  await long.go();const bThread='cuisine.chloe.mode.thread.v1.synthetic-long-isolated-b',bQuestion='What do you remember about me?';
  let bReply='',bError='';try{if(!(await long.page.getByLabel('Type to Chloe').count())){const prompt=long.page.getByText('Type a message',{exact:true});if(await prompt.count())await prompt.first().click();else await long.page.getByRole('button',{name:'Keyboard',exact:true}).click();}await long.page.getByLabel('Type to Chloe').fill(bQuestion);await long.page.getByRole('button',{name:'Send',exact:true}).click();await long.page.waitForFunction(({key,q})=>{const rows=JSON.parse(localStorage.getItem(key)||'[]');const i=rows.findLastIndex(x=>x.role==='user'&&x.text===q);return i>=0&&rows.slice(i+1).some(x=>x.role==='chloe');},{key:bThread,q:bQuestion},{timeout:14000});const rows=await long.get(bThread);bReply=rows.slice(rows.findLastIndex(x=>x.role==='user'&&x.text===bQuestion)+1).filter(x=>x.role==='chloe').map(x=>x.text).join(' | ');}catch(e){bError=String(e.message);}
  const unrelated=await long.get('cuisine.chloe.mode.session.v1.synthetic-long-isolated-b');const savedB=await long.get('cuisine.chloe.local-preferences.v2.account.synthetic-long-isolated-b');const historyB=await long.get(bThread);const preservedA=await long.get(stateKey);await long.ctx.close();
  result.accountIsolation={noOtherActiveRecipe:!unrelated?.activeRecipeId,noOtherMemory:!savedB?.memory||!Object.keys(savedB.memory).length,noOtherHistory:!(historyB||[]).some(row=>/spaghetti|frozen chicken|usual diet/i.test(row.text||'')),originalAccountPreserved:preservedA?.activeRecipeId===spaghetti.id,verifiedBReply:/No preferences are saved/i.test(bReply),bReply,bError};
  const race=await setup({profile:'synthetic-long-race',fakeVoice:true});const raceKey='cuisine.chloe.mode.session.v1.synthetic-long-race';
  try{
    race.delayNextCatalog(/spaghetti/i,2000);
    const old='Let’s make spaghetti for four people tonight.',newer='Actually six people.';
    await race.page.evaluate(q=>window.__fixtureVoiceChannel.emit({type:'conversation.item.input_audio_transcription.completed',transcript:q,item_id:'race-old'}),old);
    await race.page.waitForFunction(key=>JSON.parse(localStorage.getItem(key)||'null')?.mealTask?.status==='reading',raceKey,{timeout:10000});
    const before=await race.get(raceKey);const startCount=await race.page.evaluate(()=>window.__fixtureVoiceCommands.length);
    const reply=await race.speak(newer,'race-new',/plan for 6 people/);
    await race.page.waitForTimeout(2200);
    const after=await race.get(raceKey);const transcript=await race.get('cuisine.chloe.mode.thread.v1.synthetic-long-race');const i=transcript.findIndex(row=>row.role==='user'&&row.text===newer);
    const commands=await race.page.evaluate(start=>window.__fixtureVoiceCommands.slice(start),startCount);
    assert.equal(before.mealTask.requestedServings,4);assert.equal(after.mealTask.requestedServings,6);assert(!transcript.slice(i+1).some(row=>row.role==='chloe'&&/plan for 4 people/.test(row.text)));assert(commands.some(row=>row.type==='response.cancel'));assert(commands.some(row=>row.type==='output_audio_buffer.clear'));
    result.staleTurn={id:'NATURAL-LONG-RACE',status:'pass',old,newer,before:before.mealTask,after:after.mealTask,reply,commands:commands.map(row=>({type:row.type,fixtureSentAt:row.fixtureSentAt}))};
  }catch(e){result.staleTurn={id:'NATURAL-LONG-RACE',status:'fail',error:String(e.message)};}finally{await race.ctx.close();}
  const dev=await setup({profile:'synthetic-dev-paraphrase',fakeVoice:true,mustardFirst:true});const devKey='cuisine.chloe.mode.session.v1.synthetic-dev-paraphrase';
  result.developmentParaphrases=[];
  for(const [id,question,pattern,expectedId,check] of [
    ['DEV-01','Let’s make spaghetti for four people tonight.',/Spaghetti.*4 people/s,mustardSpaghetti.id,st=>assert.equal(st.mealTask.requestedServings,4)],
    ['DEV-02','I only have twenty-five minutes.',/Spaghetti.*4 people/s,mustardSpaghetti.id,st=>assert.equal(st.mealTask.minutes,25)],
    ['DEV-03','Also mustard allergy.',/mustard.*cross-contact/s,cilantroSpaghetti.id,st=>{assert(st.mealTask.allergenExclusions.includes('mustard'));assert(st.mealTask.excludedFoods.includes('mustard'));}],
    ['DEV-04','Skip cilantro just tonight.',/without cilantro.*mustard/s,spaghetti.id,st=>{assert(st.mealTask.excludedFoods.includes('cilantro'));assert(st.mealTask.allergenExclusions.includes('mustard'));}],
    ['DEV-05','Show me the recipe.',/Spaghetti.*4 people/s,spaghetti.id,st=>assert.equal(st.mealTask.requestedServings,4)],
  ]){let reply='',error='';let state;const before=await dev.get(devKey);try{reply=await dev.speak(question,id,pattern);state=await dev.get(devKey);assert.equal(state.activeRecipeId,expectedId);check(state);}catch(e){error=String(e.message);state=await dev.get(devKey);}result.developmentParaphrases.push({id,question,expected:pattern.toString(),expectedId,before,after:state,reply,status:error?'fail':'pass',error});console.log(error?'FAIL':'PASS',id,question,error.slice(0,200));}
  await dev.ctx.close();
  const forbidden=result.requests.filter(row=>row.method!=='GET'&&!['/api/voice/realtime'].includes(row.path));result.forbiddenRequests=forbidden;
  result.cases.push({name:'42 actual continued turns, state, reviewed memory and account isolation',status:result.longJourneys.every(x=>x.status==='pass')&&result.accountIsolation.noOtherActiveRecipe&&result.accountIsolation.noOtherMemory&&result.accountIsolation.noOtherHistory&&result.accountIsolation.originalAccountPreserved&&result.accountIsolation.verifiedBReply&&result.staleTurn?.status==='pass'&&result.developmentParaphrases.every(row=>row.status==='pass')&&!forbidden.length&&!result.pageErrors.length?'pass':'fail',passed:result.longJourneys.filter(x=>x.status==='pass').length,total:result.longJourneys.length});
 } finally{await browser.close();server.closeAllConnections();server.close();fs.writeFileSync(path.join(out,'browser-receipt.json'),JSON.stringify(result,null,2));}
 if(result.cases.some(c=>c.status==='fail'))process.exitCode=1;
})().catch(e=>{console.error(e.stack);server.closeAllConnections();server.close();process.exitCode=1});
