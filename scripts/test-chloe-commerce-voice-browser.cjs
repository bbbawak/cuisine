// Run against an exported web-build; all requests are isolated fixtures, no external provider or production writes.
// node scripts/test-chloe-voice-outcomes-browser.cjs web-build /tmp/evidence
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'../e2e/node_modules/playwright-core');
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
const recipes=[];
const result={scope:'Actual exported ChloeMode browser keyboard plus synthetic admitted transcript transport; fixture authenticated MealMe API responses, no real microphone, audio or provider access',requests:[],pageErrors:[],turns:[],quoteBaskets:[]};
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({...(process.env.CHLOE_CHROME?{executablePath:process.env.CHLOE_CHROME}:{}),headless:true,args:['--disable-background-networking']});
 let diagnosticPage;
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
       return json({version:2,recipes:[],hasMore:false,suggestions:[]});
     }
     if(u.pathname==='/api/commerce/discovery'){
       const body=req.postDataJSON();assert.equal(body.zipCode,'30303');assert.equal(body.address,undefined);assert.equal(body.recipient,undefined);
       return json({status:'ok',stores:[{id:'fixture-market',name:'Fixture Market',orderable:true}],location:{latitude:33,longitude:-84}});
     }
     const menu={limes:{id:'lime',name:'Fresh lime',priceCents:100,requiresOptions:false},cilantro:{id:'cil',name:'Cilantro bunch',priceCents:200,requiresOptions:false},water:{id:'water',name:'Water case 24 pack',priceCents:1000,requiresOptions:false}};
     if(u.pathname==='/api/commerce/mealme/menu'){
       const b=req.postDataJSON();assert.equal(b.recipient,undefined);const item=menu[b.query];return json({items:item?[item]:[],orderable:true});
     }
     if(u.pathname==='/api/commerce/mealme/quote'){
       const b=req.postDataJSON();if(failQuote)return json({error:'Fixture provider unavailable'},503);
       result.quoteBaskets.push({items:b.items.map(i=>i.id+':'+i.quantity),fulfillment:b.fulfillment});
       return json({quoteId:'fixture-quote-'+result.quoteBaskets.length,totalCents:b.items.reduce((n,i)=>n+Object.values(menu).find(x=>x.id===i.id).priceCents*i.quantity,100),orderApiFeeCents:0,currency:'USD',expiresAt:new Date(Date.now()+600000).toISOString(),fulfillment:b.fulfillment,orderPlacementEnabled:false,fulfillmentEvidence:{etaMinutes:null}});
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
   const page=await ctx.newPage();diagnosticPage=page;page.on('pageerror',e=>result.pageErrors.push(e.message));
   const go=async()=>{await page.goto(origin+'/home',{waitUntil:'domcontentloaded'});await page.getByRole('button',{name:'Talk to Chloe',exact:true}).click({timeout:60000});if(fakeVoice)await page.getByText('Listening',{exact:true}).first().waitFor({timeout:20000});else await page.getByText('Microphone access is blocked. You can still type.',{exact:true}).waitFor({timeout:20000});};
   await go();console.log('Opened fixture Chloe screen',profile);
   const keyboard=async()=>{if(!(await page.getByLabel('Type to Chloe').count())){let type=page.getByText('Type a message',{exact:true});if(await type.count())await type.first().click();else await page.getByRole('button',{name:'Keyboard',exact:true}).click();}};
   const key='cuisine.chloe.mode.thread.v1.'+profile;
   const ask=async(question,pattern,shot)=>{await keyboard();const input=page.getByLabel('Type to Chloe');await input.fill(question);const send=page.getByRole('button',{name:'Send',exact:true});const visible=await send.evaluate(el=>{const r=el.getBoundingClientRect();return r.bottom<=innerHeight&&r.top>=0});assert(visible,'Send button must stay inside mobile viewport with action cards');await send.click();await page.waitForFunction(({key,question})=>{const rows=JSON.parse(localStorage.getItem(key)||'[]');const i=rows.findLastIndex(r=>r.role==='user'&&r.text===question);return i>=0&&rows.slice(i+1).some(r=>r.role==='chloe');},{key,question},{timeout:14000});const rows=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'[]'),key);const i=rows.findLastIndex(r=>r.role==='user'&&r.text===question);const actual=rows.slice(i+1).filter(r=>r.role==='chloe').map(r=>r.text).join(' | ');if(pattern)assert.match(actual,pattern);if(shot)await page.screenshot({path:path.join(out,shot)});return actual;};
   const speak=async(question,item,pattern)=>{await page.evaluate(({question,item})=>window.__fixtureVoiceChannel.emit({type:'conversation.item.input_audio_transcription.completed',transcript:question,item_id:item}),{question,item});await page.waitForFunction(({key,question})=>{const rows=JSON.parse(localStorage.getItem(key)||'[]');const i=rows.findLastIndex(r=>r.role==='user'&&r.text===question);return i>=0&&rows.slice(i+1).some(r=>r.role==='chloe');},{key,question},{timeout:14000});const rows=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'[]'),key);const i=rows.findLastIndex(r=>r.role==='user'&&r.text===question);const actual=rows.slice(i+1).filter(r=>r.role==='chloe').map(r=>r.text).join(' | ');if(pattern)assert.match(actual,pattern);return actual;};
   const get=k=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'null'),k);
   return {ctx,page,ask,speak,get,go,lists:()=>lists,quoteFailure:()=>{failQuote=true;},searchFailure:()=>{failSearch=true;},delayNextCatalog:(pattern,ms)=>{delayCatalog={pattern,ms};}};
 };

 try{
  const t=await setup({fakeVoice:true,profile:'fixture-commerce-a'}),page=t.page;
  const click=async name=>page.getByRole('button',{name,exact:true}).click({timeout:12000});
  const turn=async(mode,text,regex)=>{const actual=mode==='spoken'?await t.speak(text,'commerce-'+result.turns.length,regex):await t.ask(text,regex);result.turns.push({mode,text,actual});console.log('Observed turn',mode,text,actual);};
  const select=async items=>{
    await page.getByLabel('Discovery ZIP',{exact:true}).fill('30303');await click('Use ZIP and find stores');
    await click('Choose Fixture Market');
    for(const i of items)await click('Select exact product: '+i);
    const fields={'Recipient name':'Fixture','Phone':'2025550100','Street address':'Synthetic street','City':'Fixture city','State code':'GA'};
    for(const [label,v] of Object.entries(fields))await page.getByLabel(label,{exact:true}).fill(v);
    await click('Review address and request quote (no purchase)');
    await page.getByText(/Current provider receipt:/).waitFor({timeout:14000});
  };
  await turn('typed','Get me two limes and a bunch of cilantro before dinner',/actual time/i);
  await page.getByText('Chloe smart basket',{exact:true}).waitFor();
  await select(['Fresh lime','Cilantro bunch']);
  assert.match(await page.getByText(/Current provider receipt:/).innerText(),/\$5\.00/);
  assert.match(await page.getByText(/Total with known API fee:/).innerText(),/ETA: Not confirmed/);assert.equal(await page.getByRole('button',{name:'Approve exact quote review (no purchase)',exact:true}).isDisabled(),true);await page.getByText(/Before-dinner deadline requested/).waitFor();
  await turn('spoken','Add a case of water',/basket updated/i);
  await page.getByText(/Previous basket reference:/).waitFor();assert.equal(await page.getByText(/Current provider receipt:/).count(),0);
  await select(['Fresh lime','Cilantro bunch','Water case 24 pack']);
  assert.match(await page.getByText(/Current provider receipt:/).innerText(),/\$15\.00/);
  await turn('typed','Actually, remove the cilantro and make it pickup',/basket updated/i);
  await turn('spoken','Keep everything under $20',/basket updated/i);
  await page.getByText(/Fulfillment: pickup.*Budget: \$20\.00/).waitFor();
  await select(['Fresh lime','Water case 24 pack']);
  assert.match(await page.getByText(/Current provider receipt:/).innerText(),/\$13\.00/);
  assert.deepEqual(result.quoteBaskets,[{items:['lime:2','cil:1'],fulfillment:'delivery'},{items:['lime:2','cil:1','water:1'],fulfillment:'delivery'},{items:['lime:2','water:1'],fulfillment:'pickup'}]);
  await page.screenshot({path:path.join(out,'chloe-smart-basket-fixture.png')});
  await page.getByLabel('Street address',{exact:true}).fill('Different fixture street');await page.getByText(/Current provider receipt:/).waitFor({state:'hidden'});
  const b=await setup({fakeVoice:false,profile:'fixture-commerce-b'});
  assert.equal(await b.page.getByText('Chloe smart basket',{exact:true}).count(),0);
  await b.ctx.close();
  result.passed=true;result.accountIsolation=true;result.addressInvalidatesQuote=true;
  assert.equal(result.requests.filter(r=>/\/orders(?:$|\/)/.test(r.path)).length,0);
  await t.ctx.close();
 }catch(e){result.passed=false;result.error=String(e.stack||e);if(diagnosticPage){await diagnosticPage.screenshot({path:path.join(out,'failure.png')}).catch(()=>{});result.failureBody=await diagnosticPage.locator('body').innerText().catch(()=>null);}process.exitCode=1;}
 finally{await browser.close();server.close();fs.writeFileSync(path.join(out,'receipt.json'),JSON.stringify(result,null,2));console.log(JSON.stringify({passed:result.passed,turns:result.turns,quoteBaskets:result.quoteBaskets,error:result.error,pageErrors:result.pageErrors},null,2));}
})().catch(e=>{console.error(e);process.exitCode=1});
