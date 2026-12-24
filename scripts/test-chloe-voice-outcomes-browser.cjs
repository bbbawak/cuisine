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
const recipes=[...dinners,goodLunch,badLunch,wrongCountry,goodBean,badBean,slowBean,dairyDinner];
const result={scope:'Actual web application keyboard UI, synthetic account and local/fixture storage. No actual live provider, transaction, contact, or camera/microphone.',cases:[],requests:[],pageErrors:[]};
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({...(process.env.CHLOE_CHROME?{executablePath:process.env.CHLOE_CHROME}:{}),headless:true,args:['--disable-background-networking']});
 const setup=async({enabled=false,profile='synthetic-account-a'}={})=>{
   const ctx=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce',serviceWorkers:'block'});
   let lists=[], failQuote=false, failSearch=false;
   await ctx.addInitScript(({origin,profile,enabled})=>{
     if(!localStorage.getItem('chefbuddy.onboarded')){
       localStorage.setItem('chefbuddy.onboarded','1');
       const pantry=[{id:'fixture-egg',name:'Eggs',amount:'8',unit:'piece',location:'fridge',updatedAt:new Date().toISOString()},{id:'fixture-rice',name:'Jasmine rice',amount:'400',unit:'g',location:'pantry',updatedAt:new Date().toISOString()}];
       if(enabled){const tomorrow=new Date();tomorrow.setDate(tomorrow.getDate()+1);const date=[tomorrow.getFullYear(),String(tomorrow.getMonth()+1).padStart(2,'0'),String(tomorrow.getDate()).padStart(2,'0')].join('-');pantry.push({id:'fixture-peppers',name:'Peppers',amount:'2',unit:'piece',location:'fridge',expires:date,updatedAt:new Date().toISOString()});localStorage.setItem('cuisine.chloe.mode.session.v1.'+profile+'.welcomeSuggestions','enabled');}
       localStorage.setItem('chefbuddy.pantry',JSON.stringify(pantry));
       localStorage.setItem('chefbuddy.studioYou',JSON.stringify({id:profile,name:'Fixture A',username:'fixturea'}));localStorage.setItem('cuisine.api.session',JSON.stringify({origin,token:'fixture-token'}));
     }
     navigator.mediaDevices.getUserMedia=async()=>{throw new DOMException('Fixture denied permission','NotAllowedError')};
   },{origin,profile,enabled});
   await ctx.route('**/*',async route=>{const req=route.request(),u=new URL(req.url());if(u.origin!==origin)return route.abort();if(!u.pathname.startsWith('/api/'))return route.continue();
     const json=(body,status=200)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(body)});
     result.requests.push({method:req.method(),path:u.pathname,query:[...u.searchParams]});
     if(u.pathname==='/api/catalog/search'){
       if(failSearch)return json({error:'synthetic source timeout'},503);
       const q=u.searchParams.get('q')||'';let rows=/japanese/i.test(q)?[goodLunch,badLunch,wrongCountry]:/bean/i.test(q)?[goodBean,badBean,slowBean,goodLunch]:recipes;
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
   const go=async()=>{await page.goto(origin+'/home',{waitUntil:'domcontentloaded'});await page.getByRole('button',{name:'Talk to Chloe',exact:true}).click({timeout:60000});await page.getByText('Microphone access is blocked. You can still type.',{exact:true}).waitFor({timeout:20000});};
   await go();
   const keyboard=async()=>{if(!(await page.getByLabel('Type to Chloe').count())){let type=page.getByText('Type a message',{exact:true});if(await type.count())await type.first().click();else await page.getByRole('button',{name:'Keyboard',exact:true}).click();}};
   const key='cuisine.chloe.mode.thread.v1.'+profile;
   const ask=async(question,pattern,shot)=>{await keyboard();const input=page.getByLabel('Type to Chloe');await input.fill(question);const send=page.getByRole('button',{name:'Send',exact:true});const visible=await send.evaluate(el=>{const r=el.getBoundingClientRect();return r.bottom<=innerHeight&&r.top>=0});assert(visible,'Send button must stay inside mobile viewport with action cards');await send.click();await page.waitForFunction(({key,question})=>{const rows=JSON.parse(localStorage.getItem(key)||'[]');const i=rows.findLastIndex(r=>r.role==='user'&&r.text===question);return i>=0&&rows.slice(i+1).some(r=>r.role==='chloe');},{key,question},{timeout:30000});const rows=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'[]'),key);const i=rows.findLastIndex(r=>r.role==='user'&&r.text===question);const actual=rows.slice(i+1).filter(r=>r.role==='chloe').map(r=>r.text).join(' | ');if(pattern)assert.match(actual,pattern);if(shot)await page.screenshot({path:path.join(out,shot)});return actual;};
   const get=k=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'null'),k);
   return {ctx,page,ask,get,go,lists:()=>lists,quoteFailure:()=>{failQuote=true;},searchFailure:()=>{failSearch=true;}};
 };
 const run=async(name,fn)=>{try{const detail=await fn();result.cases.push({name,status:'pass',...detail});console.log('PASS',name)}catch(e){result.cases.push({name,status:'fail',error:String(e.message).slice(0,800)});console.log('FAIL',name,e.message);}};
 try {
  const a=await setup();const {ask,page,get}=a;
  await run('verified Japanese lunch and visible recipe',async()=>{const q='Show me Japanese dishes for lunch',reply=await ask(q,/Fixture Japanese lunch bowl/,'japanese-lunch.png');assert.doesNotMatch(reply,/Fixture French lunch|Fixture Japanese dinner only/);assert(await page.getByText('Fixture Japanese lunch bowl',{exact:true}).count());return {q,reply};});
  await run('vegetarian bean meal uses actual dietary and time filters',async()=>{const q='Find a vegetarian bean dinner under 30 minutes, no peanuts',reply=await ask(q,/Fixture vegetarian bean dinner/,'vegetarian.png');assert.doesNotMatch(reply,/Fixture peanut bean|Fixture slow bean|Fixture Japanese lunch/);return {q,reply};});
  await run('pantry reads recorded quantity',async()=>{const q='Do I have any rice?',reply=await ask(q,/400 g Jasmine rice.*pantry/i);return {q,reply};});
  await run('batch pantry preview, approval, and independent readback',async()=>{const before=await get('chefbuddy.pantry');const q='I bought six eggs and two plantains',reply=await ask(q,/6 eggs.*2 plantains.*confirm/i,'batch-pantry-preview.png');assert.deepEqual(await get('chefbuddy.pantry'),before);await page.getByRole('button',{name:'Confirm pantry update',exact:true}).click();await page.getByText(/My Kitchen is updated/).last().waitFor({timeout:15000});const after=await get('chefbuddy.pantry');assert.equal(after.find(r=>r.name.toLowerCase()==='eggs').amount,'14');assert.equal(after.find(r=>r.name.toLowerCase()==='plantains').amount,'2');await page.screenshot({path:path.join(out,'batch-pantry-approved.png')});return {q,reply,confirmed:after.map(r=>[r.name,r.amount,r.location])};});
  await run('actual hosting invitation draft, no communication',async()=>{const q='I have eight guests plus me Saturday at 6; draft an invite',reply=await ask(q,/9 people total.*Invitation draft.*Saturday at 6:00.*Nothing has been sent/s,'invitation-draft.png');return {q,reply};});
  await run('hosting constraints preserved without adding invented dairy restriction',async()=>{const q='Four friends are coming; I have $70 and one hour to cook.',reply=await ask(q,/Dinner for 5.*60-minute.*not verified local prices against \$70/s,'hosting-plan.png');assert.doesNotMatch(reply,/dairy-free|dairy excluded/);const q2='Use my saved ZIP. One friend avoids dairy.',reply2=await ask(q2,/Dinner for 5.*dairy excluded/,'hosting-dairy.png');assert.doesNotMatch(reply2,/Fixture cream rice/);return {q,reply,q2,reply2};});
  await run('measured list preview and save',async()=>{const q='Make a grocery list with two limes and one bunch of cilantro',reply=await ask(q,/Save this list\?/i,'grocery-preview.png');assert.equal(a.lists().length,0);await page.getByRole('button',{name:'Save list',exact:true}).click();await page.getByText(/I saved Groceries/).last().waitFor({timeout:15000});assert.equal(a.lists().length,1);assert.equal(a.lists()[0].items.length,2);return {q,reply,saved:a.lists()[0].items};});
  await run('ZIP-and-pickup follow-up reaches actual quote adapter and preserves both foods',async()=>{const q='Find prices for limes and cilantro at Kroger and Walmart',reply=await ask(q,/ZIP code/);const q2='30253. Pickup.',reply2=await ask(q2,/\$4\.25/,'quote-positive.png');const requests=result.requests.filter(r=>r.path==='/api/shopping/prices');const actual=requests.at(-1);assert(actual.query.some(([k,v])=>k==='zip'&&v==='30253'));assert(actual.query.some(([k,v])=>k==='channel'&&v==='pickup'));assert.deepEqual(actual.query.filter(([k])=>k==='item').map(([,v])=>v),['limes','cilantro']);return {q,reply,q2,reply2,actual};});
  await run('retailer outage does not repeat stale price',async()=>{a.quoteFailure();const q='Check the prices again',reply=await ask(q,/didn’t complete|could not|couldn’t|unavailable/,'quote-failure.png');assert.doesNotMatch(reply,/\$4\.25/);return {q,reply};});
  await run('catalog outage distinguished from true no-match',async()=>{a.searchFailure();const q='Show me Japanese dishes for lunch',reply=await ask(q,/couldn’t reach the recipe catalog/i,'catalog-outage.png');assert.doesNotMatch(reply,/Fixture Japanese lunch bowl/);return {q,reply};});
  await run('no provider token or external purchase/post/message',async()=>{assert.equal(result.requests.filter(r=>r.path==='/api/voice/realtime').length,0);assert.deepEqual(result.requests.filter(r=>r.method!=='GET'&&!r.path.startsWith('/api/shopping/lists/')),[]);assert.deepEqual(result.pageErrors,[]);return {verified:true};});
  await a.ctx.close();
  const c=await setup({profile:'synthetic-account-camera-price-clarification'});
  await run('deictic grocery request opens a new photo review, not a text pantry write',async()=>{const before=await c.get('chefbuddy.pantry');const q='Add these groceries to My Kitchen.',reply=await c.ask(q,/new photo of the groceries/i,'grocery-photo-request.png');assert.deepEqual(await c.get('chefbuddy.pantry'),before);await c.page.getByRole('button',{name:'Skip',exact:true}).click();return {q,reply};});
  await run('ZIP-first without ingredients asks for items instead of zero basket total, then completes quote',async()=>{const before=result.requests.filter(r=>r.path==='/api/shopping/prices').length;const q='Find the cheapest groceries for dinner.',reply=await c.ask(q,/ZIP code/);const q2='30253. Pickup.',reply2=await c.ask(q2,/Which groceries should I compare.*haven’t priced an empty basket/is,'empty-price-clarification.png');assert.equal(result.requests.filter(r=>r.path==='/api/shopping/prices').length,before);assert.doesNotMatch(reply2,/\$0\.00/);const q3='Limes and cilantro.',reply3=await c.ask(q3,/\$4\.25/,'clarified-price-quote.png');assert.equal(result.requests.filter(r=>r.path==='/api/shopping/prices').length,before+1);return {q,reply,q2,reply2,q3,reply3};});
  await run('missing or malformed recipe response never exposes internal JavaScript failure',async()=>{const q='I want to make Bongo Chobi.',reply=await c.ask(q,/couldn’t verify|couldn’t load|Which version/);assert.doesNotMatch(reply,/Cannot read properties|undefined|TypeError/);return {q,reply};});
  await run('fire safety bypasses generic cookbook answer',async()=>{const q='Something is burning!',reply=await c.ask(q,/Stop cooking.*do not move the pan or use water.*call emergency services/s);return {q,reply};});
  await run('captions request does not become groceries',async()=>{const before=c.lists();const q='Add French captions and a voiceover.',reply=await c.ask(q,/Studio video-editing request.*not a grocery change/s);assert.deepEqual(c.lists(),before);assert.doesNotMatch(reply,/I added/);return {q,reply};});await c.ctx.close();
  const b=await setup({enabled:true,profile:'synthetic-account-proactive'});
  await run('opted-in foreground vegetable date suggestion',async()=>{const reply=await b.page.getByText(/My Kitchen has Peppers with a saved date/).first().textContent({timeout:15000});await b.page.screenshot({path:path.join(out,'proactive-opted-in.png')});return {reply};});
  await run('quiet mode persists and suppresses future hints',async()=>{const q='Stop suggesting things until I ask',reply=await b.ask(q,/pause welcome suggestions/);await b.go();assert.equal(await b.page.getByText(/My Kitchen has Peppers with a saved date/).count(),0);return {q,reply};});await b.ctx.close();
 } finally{await browser.close();server.closeAllConnections();server.close();fs.writeFileSync(path.join(out,'browser-receipt.json'),JSON.stringify(result,null,2));}
 if(result.cases.some(c=>c.status==='fail'))process.exitCode=1;
})().catch(e=>{console.error(e.stack);server.closeAllConnections();server.close();process.exitCode=1});
