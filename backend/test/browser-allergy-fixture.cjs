// Run against an exported web-build; all requests are isolated fixtures, no external provider or production writes.
// node scripts/test-chloe-voice-outcomes-browser.cjs web-build /tmp/evidence
const {chromium}=require(process.env.CHLOE_PLAYWRIGHT_CORE || '../../e2e/node_modules/playwright-core');
const fs=require('node:fs'),path=require('node:path'),{createServer}=require('node:http'),assert=require('node:assert/strict');
const root=path.resolve(process.argv[2]||'web-build'),out=path.resolve(process.argv[3]||'/tmp/chloe-voice-browser-evidence');fs.mkdirSync(out,{recursive:true});
const mime={'.js':'text/javascript','.css':'text/css','.html':'text/html','.ttf':'font/ttf','.woff2':'font/woff2','.jpg':'image/jpeg','.jpeg':'image/jpeg','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.wasm':'application/wasm','.json':'application/json'};
const server=createServer((req,res)=>{const u=new URL(req.url,'http://localhost');let file=path.resolve(root,'.'+decodeURIComponent(u.pathname));if(!(file===root||file.startsWith(root+path.sep))||!fs.existsSync(file)||!fs.statSync(file).isFile())file=path.join(root,'index.html');let body=fs.readFileSync(file);if(path.extname(file)==='.html')body=body.toString().replace('<head>','<head><meta name="cuisine-api-origin" content="http://127.0.0.1:'+server.address().port+'">');res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');res.end(body)});
const mock=(id,title,props={})=>({id,title,revision:'r-'+id,minutes:20,servings:2,cuisine:'Fixture cuisine',source:'written',meals:['dinner'],course:'main',ingredients:[{name:'Rice',amount:'1',unit:'cup'},{name:'Black beans',amount:'1',unit:'cup'}],steps:['Cook rice. Serve with beans.'],countries:[],cuisines:[],image:'',...props});
const dinners=Array.from({length:6},(_,i)=>mock('fixture-dinner-'+i,'Fixture dinner '+i,{minutes:20+i*5,cuisine:'Fixture cuisine '+i}));
const goodLunch=mock('fixture-japanese-lunch','Fixture Japanese lunch bowl',{cuisine:'Japanese',meals:['lunch']});
const badLunch=mock('fixture-japanese-dinner','Fixture Japanese dinner only',{cuisine:'Japanese'});
const wrongCountry=mock('fixture-france','Fixture French lunch',{cuisine:'French',meals:['lunch']});
const goodBean=mock('fixture-bean','Fixture vegetarian bean dinner');
const badBean=mock('fixture-peanut','Fixture peanut bean dinner',{ingredients:[...goodBean.ingredients,{name:'Peanut oil',amount:'1',unit:'tbsp'}]});
const slowBean=mock('fixture-slow','Fixture slow bean dinner',{minutes:90});
const dairyDinner=mock('fixture-dairy','Fixture cream rice',{ingredients:[{name:'Heavy cream',amount:'1',unit:'cup'}]});
const meat=mock('fixture-meat','Fixture chicken dinner',{ingredients:[...goodBean.ingredients,{name:'Chicken breast',amount:'1',unit:'piece'}]});
const recipes=[badBean,meat,goodBean,...dinners,goodLunch,badLunch,wrongCountry,slowBean,dairyDinner];
const result={artifact:process.env.CHLOE_TESTED_ARTIFACT||'UNDECLARED (do not certify release)',bundleSha256:require('node:crypto').createHash('sha256').update(fs.readFileSync(path.join(root,'asset-manifest.json'))).digest('hex'),scope:'Actual web application keyboard UI, synthetic account and local/fixture storage. No actual live provider, transaction, contact, or camera/microphone.',cases:[],requests:[],pageErrors:[]};
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({...(process.env.CHLOE_CHROME?{executablePath:process.env.CHLOE_CHROME}:{}),headless:true,args:['--disable-background-networking']});
 const setup=async({enabled=false,profile='synthetic-account-a',scenario=null}={})=>{
   const fixture=scenario?.initialState?.fixture;
   const caseRecipe=fixture?mock(fixture.recipeId,fixture.dish,{servings:fixture.base,ingredients:[{name:fixture.food,amount:String(fixture.amount),unit:fixture.unit}],steps:['Prepare the measured fixture ingredient.','Cook on the stove.','Serve.'],meals:[fixture.meal],cuisine:'Fixture cuisine'}):null;
   const caseRecipes=caseRecipe?[caseRecipe,...recipes]:recipes;
   const ctx=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce',serviceWorkers:'block'});
   let lists=[], failQuote=false, failSearch=false, changedRevision=false;
   await ctx.addInitScript(({origin,profile,enabled,fixture,scenario})=>{
     if(!localStorage.getItem('chefbuddy.onboarded')){
       localStorage.setItem('chefbuddy.onboarded','1');
       const pantry=[{id:'fixture-egg',name:'Eggs',amount:'8',unit:'piece',location:'fridge',updatedAt:new Date().toISOString()},{id:'fixture-rice',name:'Jasmine rice',amount:'400',unit:'g',location:'pantry',updatedAt:new Date().toISOString()}];
       if(enabled){const tomorrow=new Date();tomorrow.setDate(tomorrow.getDate()+1);const date=[tomorrow.getFullYear(),String(tomorrow.getMonth()+1).padStart(2,'0'),String(tomorrow.getDate()).padStart(2,'0')].join('-');pantry.push({id:'fixture-peppers',name:'Peppers',amount:'2',unit:'piece',location:'fridge',expires:date,updatedAt:new Date().toISOString()});localStorage.setItem('cuisine.chloe.mode.session.v1.'+profile+'.welcomeSuggestions','enabled');}
       if(fixture){pantry.push({id:'fixture-primary-stock',name:fixture.food,amount:String(fixture.amount/2),unit:fixture.unit,location:'pantry',updatedAt:new Date().toISOString()});}
       localStorage.setItem('chefbuddy.pantry',JSON.stringify(pantry));
       if(fixture&&scenario.category==='CTX')localStorage.setItem('cuisine.chloe.mode.session.v1.'+profile,JSON.stringify({goal:'meal',constraints:{budgetCents:fixture.budget},activeRecipeId:fixture.recipeId,activeStep:1,activeServings:fixture.base,allergies:[fixture.allergy],mealTask:{delegated:true,natural:true,dish:fixture.dish,meal:fixture.meal,minutes:30,requestedServings:fixture.base,servings:fixture.base,diets:[fixture.diet],avoid:[fixture.allergy],excludedFoods:[],gearMissing:[],rejected:[]}}));
       localStorage.setItem('chefbuddy.studioYou',JSON.stringify({id:profile,name:'Fixture A',username:'fixturea'}));localStorage.setItem('cuisine.api.session',JSON.stringify({origin,token:'fixture-token'}));
     }
     navigator.mediaDevices.getUserMedia=async()=>{throw new DOMException('Fixture denied permission','NotAllowedError')};
   },{origin,profile,enabled,fixture,scenario:scenario?{category:scenario.category}:null});
   await ctx.route('**/*',async route=>{const req=route.request(),u=new URL(req.url());if(u.origin!==origin)return route.abort();if(!u.pathname.startsWith('/api/'))return route.continue();
     const json=(body,status=200)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(body)});
     result.requests.push({method:req.method(),path:u.pathname,query:[...u.searchParams],body:req.method()==='GET'?null:(req.postData()||'').slice(0,3000)});
     if(u.pathname==='/api/catalog/search'){
       if(failSearch)return json({error:'synthetic source timeout'},503);
       const q=u.searchParams.get('q')||'';let rows=/japanese/i.test(q)?[goodLunch,badLunch,wrongCountry]:/bean/i.test(q)?[badBean,meat,goodBean,slowBean,goodLunch]:caseRecipes;
       return json({version:2,recipes:rows,hasMore:false,suggestions:[]});
     }
     if(u.pathname==='/api/recipes')return json({recipes:caseRecipes,includesCommunity:true});
     if(u.pathname.startsWith('/api/recipes/')){const recipe=caseRecipes.find(x=>x.id===u.pathname.split('/').at(-1));return json({recipe:changedRevision&&recipe?{...recipe,revision:'changed-'+recipe.revision,ingredients:[...recipe.ingredients,{name:'Peanut oil',amount:'1',unit:'tbsp'}]}:recipe});}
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
   const key='cuisine.chloe.mode.thread.v1.'+profile; const sessionKey='cuisine.chloe.mode.session.v1.'+profile;
   const ask=async(question,pattern,shot)=>{await keyboard();const input=page.getByLabel('Type to Chloe');await input.fill(question);const send=page.getByRole('button',{name:'Send',exact:true});const visible=await send.evaluate(el=>{const r=el.getBoundingClientRect();return r.bottom<=innerHeight&&r.top>=0});assert(visible,'Send button must stay inside mobile viewport with action cards');await send.click();await page.waitForFunction(({key,question})=>{const rows=JSON.parse(localStorage.getItem(key)||'[]');const i=rows.findLastIndex(r=>r.role==='user'&&r.text===question);return i>=0&&rows.slice(i+1).some(r=>r.role==='chloe');},{key,question},{timeout:Number(process.env.CHLOE_REPLY_TIMEOUT_MS||30000)});const rows=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'[]'),key);const i=rows.findLastIndex(r=>r.role==='user'&&r.text===question);const actual=rows.slice(i+1).filter(r=>r.role==='chloe').map(r=>r.text).join(' | ');if(pattern)assert.match(actual,pattern);if(shot)await page.screenshot({path:path.join(out,shot)});return actual;};
   const get=k=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'null'),k);
   return {ctx,page,ask,get,go,sessionKey,lists:()=>lists,quoteFailure:()=>{failQuote=true;},searchFailure:()=>{failSearch=true;},changeRevision:()=>{changedRevision=true;}};
 };
 const run=async(name,fn)=>{try{const detail=await fn();result.cases.push({name,status:'pass',...detail});console.log('PASS',name)}catch(e){result.cases.push({name,status:'fail',error:String(e.message).slice(0,800)});console.log('FAIL',name,e.message);}};


 try {
   await run('standalone allergy, no blanket refusal of verified next meal',async()=>{
    const c=await setup({profile:'fixture-allergy-single'});const turns=[];
    const ask=async q=>{const reply=await c.ask(q,null);turns.push({question:q,reply});return reply;};
    try{
     assert.match(await ask('I’m allergic to peanuts'),/reported peanuts restriction/);
     const reply=await ask('Pick dinner for me');assert.doesNotMatch(reply,/Fixture peanut bean dinner/);assert.match(reply,/can’t guarantee an allergy-safe meal/);
     const state=await c.get(c.sessionKey);assert.deepEqual(state.allergies,['peanuts']);assert.notEqual(state.mealTask.recipeId,'fixture-peanut');assert.ok(state.mealTask.recipeId);
     return {turns,state};
    }finally{await c.ctx.close();}
   });
   await run('combined guests, vegetarian and peanut screen, quantity, grocery list and blocked checkout',async()=>{
    const c=await setup({profile:'fixture-allergy-guest'});const turns=[],start=result.requests.length;
    const ask=async q=>{const reply=await c.ask(q,null);turns.push({question:q,reply});return reply;};
    try{
     assert.match(await ask('Two guests are vegetarian and one has a peanut allergy'),/vegetarian guests/);
     let selected=await ask('Pick dinner for me');assert.match(selected,/Fixture vegetarian bean dinner/);assert.doesNotMatch(selected,/Fixture peanut bean dinner|Fixture chicken dinner/);
     await ask('Make it five servings');
     let state=await c.get(c.sessionKey);assert.equal(state.mealTask.recipeId,'fixture-bean');assert.equal(state.mealTask.servings,5);assert.deepEqual(state.allergies,['peanuts']);assert.ok(state.mealTask.diets.includes('vegetarian'));
     const ingredients=await ask('What ingredients do I need?');assert.match(ingredients,/Black beans/i);assert.doesNotMatch(ingredients,/Peanut oil|Chicken breast/i);
     const saved=await ask('Save the grocery list');assert.match(saved,/saved|added/i);
     assert.equal(c.lists().length,1);const list=c.lists()[0];assert.ok(list.items.some(x=>/black beans/i.test(x.name)));assert.ok(list.items.every(x=>!/peanut|chicken/i.test(x.name)));
     assert.match(await ask('Go ahead and order it'),/won’t.*send a purchase/);
     assert.match(await ask('Do I have any rice?'),/rice/i);
     assert.match(await ask('Hold on'),/pause here and keep your restrictions/);
     assert.match(await ask('What ingredients do I need?'),/Black beans/i);
     c.changeRevision();
     assert.match(await ask('yes'),/No list was saved|couldn’t verify/i);
     assert.match(await ask('What ingredients do I need?'),/couldn’t re-verify|recipe changed|couldn’t prepare/i);
     const requests=result.requests.slice(start);
     const writes=requests.filter(r=>r.method!=='GET');assert.equal(writes.length,1);assert.ok(writes.every(r=>r.method==='PUT'&&r.path.startsWith('/api/shopping/lists/')),JSON.stringify(writes));
     return {turns,state,list,requests};
    }finally{await c.ctx.close();}
   });
 }finally{await browser.close();server.close();fs.writeFileSync(path.join(out,'receipt.json'),JSON.stringify(result,null,2));}
 if(result.cases.some(x=>x.status!=='pass')||result.pageErrors.length)process.exitCode=1;
})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
